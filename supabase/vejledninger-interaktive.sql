-- Vejledninger: interaktive trin.
--
-- Køres efter supabase/vejledninger.sql. Tilføjer:
--
--   guide_nodes.handlinger  knapper på et trin: ring, mail, sms, link, kopiér
--   guide_nodes.felter      felter på et input-trin, fx kampnr og dato
--   to nye trintyper        'input' og 'send-anmodning'
--   guide_anmodninger       anmodninger sendt fra en vejledning, behandlet af
--                           kampfordeleren under Vejledninger → Anmodninger
--
-- og opdaterer indholdet i de to publicerede vejledninger, så de får knapperne.
--
-- Skema-delen kan køres flere gange. Indholdsdelen nederst overskriver de
-- berørte trin i "Aflyse en kamp" og "Oprette træningskamp" — kør den ikke
-- igen, efter at nogen har rettet i de trin fra adminfladen.

-- ---------------------------------------------------------------------------
-- Knapper og felter
-- ---------------------------------------------------------------------------

alter table guide_nodes
  add column if not exists handlinger jsonb not null default '[]'::jsonb,
  add column if not exists felter jsonb not null default '[]'::jsonb;

-- Indholdet kontrolleres af adminfladen; her sikres kun, at det er lister.
alter table guide_nodes drop constraint if exists guide_nodes_handlinger_er_liste;
alter table guide_nodes add constraint guide_nodes_handlinger_er_liste
  check (jsonb_typeof(handlinger) = 'array' and jsonb_array_length(handlinger) <= 6);

alter table guide_nodes drop constraint if exists guide_nodes_felter_er_liste;
alter table guide_nodes add constraint guide_nodes_felter_er_liste
  check (jsonb_typeof(felter) = 'array' and jsonb_array_length(felter) <= 12);

-- ---------------------------------------------------------------------------
-- Nye trintyper
-- ---------------------------------------------------------------------------

alter table guide_nodes drop constraint if exists guide_nodes_type_check;
alter table guide_nodes add constraint guide_nodes_type_check
  check (type in ('step', 'question', 'input', 'send-anmodning', 'end'));

-- input og send-anmodning fører videre med én pil, som et almindeligt trin.
alter table guide_nodes drop constraint if exists guide_nodes_henvisninger_passer_til_type;
alter table guide_nodes add constraint guide_nodes_henvisninger_passer_til_type check (
  case type
    when 'question' then naeste is null
    when 'end' then naeste is null and ja is null and nej is null
    else ja is null and nej is null
  end
);

-- ---------------------------------------------------------------------------
-- Gem en hel vejledning — nu med knapper og felter
-- ---------------------------------------------------------------------------

create or replace function gem_vejledning(p_guide_id uuid, p_guide jsonb, p_noder jsonb)
returns void
language plpgsql
as $$
begin
  update guides set
    slug = p_guide->>'slug',
    titel = p_guide->>'titel',
    kategori = p_guide->>'kategori',
    ikon = p_guide->>'ikon',
    beskrivelse = coalesce(p_guide->>'beskrivelse', ''),
    estimeret_minutter = (p_guide->>'estimeret_minutter')::integer,
    sortering = coalesce((p_guide->>'sortering')::integer, 0),
    publiceret = coalesce((p_guide->>'publiceret')::boolean, false)
  where id = p_guide_id;

  if not found then
    raise exception 'Vejledningen findes ikke.' using errcode = 'P0002';
  end if;

  delete from guide_nodes where guide_id = p_guide_id;

  insert into guide_nodes
    (guide_id, noegle, type, farve, ikon, overskrift, broedtekst, billede_sti, naeste, ja, nej, sortering,
     handlinger, felter)
  select
    p_guide_id, n.noegle, n.type, n.farve, n.ikon, n.overskrift, coalesce(n.broedtekst, ''),
    n.billede_sti, n.naeste, n.ja, n.nej, n.sortering,
    coalesce(n.handlinger, '[]'::jsonb), coalesce(n.felter, '[]'::jsonb)
  from jsonb_to_recordset(p_noder) as n(
    noegle text, type text, farve text, ikon text, overskrift text, broedtekst text,
    billede_sti text, naeste text, ja text, nej text, sortering integer,
    handlinger jsonb, felter jsonb
  );
end;
$$;

revoke all on function gem_vejledning(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function gem_vejledning(uuid, jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Anmodninger
-- ---------------------------------------------------------------------------

create table if not exists guide_anmodninger (
  id uuid primary key default gen_random_uuid(),

  -- Vejledningen kan slettes, anmodningen skal blive stående. Titlen gemmes
  -- derfor også, som den var, da anmodningen blev sendt.
  guide_id uuid references guides(id) on delete set null,
  guide_titel text not null check (char_length(guide_titel) <= 120),

  -- [{noegle, label, type, vaerdi}] — feltets tekst og type gemmes med, så en
  -- gammel anmodning kan læses, selv om vejledningen er rettet siden.
  data jsonb not null default '[]'::jsonb check (jsonb_typeof(data) = 'array'),

  status text not null default 'ny' check (status in ('ny', 'godkendt', 'afvist')),
  kommentar text check (char_length(kommentar) <= 2000),

  traener_navn text not null check (char_length(traener_navn) between 2 and 120),
  traener_mail text not null check (char_length(traener_mail) between 3 and 200),

  oprettet timestamptz not null default now(),
  besluttet_at timestamptz,
  besluttet_af text,

  -- En beslutning har altid et tidspunkt, og en ny anmodning har ingen.
  constraint guide_anmodninger_beslutning_passer check (
    (status = 'ny') = (besluttet_at is null)
  )
);

create index if not exists guide_anmodninger_status on guide_anmodninger (status, oprettet desc);

-- Indeholder trænerens navn og mail. Ingen policies: anon og authenticated kan
-- hverken læse eller skrive. Den offentlige side indsætter med service_role
-- efter at have kontrolleret anmodningen, og adminfladen læser og beslutter
-- med service_role efter at have kontrolleret adgangen.
alter table guide_anmodninger enable row level security;

-- ---------------------------------------------------------------------------
-- Indhold: Aflyse en kamp
-- ---------------------------------------------------------------------------

update guide_nodes n set
  overskrift = 'Er det en weekendkamp, og er klokken over fredag kl. 12.00?'
from guides g
where g.id = n.guide_id and g.slug = 'aflyse-en-kamp' and n.noegle = 'q2';

update guide_nodes n set
  broedtekst = 'Ring til dommervagten og meld afbuddet. Hav kampnr., årgang, modstander og spilletidspunkt klar — du kan kopiere teksten herunder.',
  handlinger = '[
    {"type": "ring", "label": "Ring til dommervagten", "vaerdi": "89 39 99 70",
     "mailemne": "", "mailtekst": "", "primaer": true},
    {"type": "kopier", "label": "Kopiér tekst",
     "vaerdi": "Afbud – kampnr. ___, årgang ___, modstander ___, spilletidspunkt ___",
     "mailemne": "", "mailtekst": "", "primaer": false}
  ]'::jsonb
from guides g
where g.id = n.guide_id and g.slug = 'aflyse-en-kamp' and n.noegle = 'e2';

update guide_nodes n set
  handlinger = jsonb_build_array(jsonb_build_object(
    'type', 'mail',
    'label', 'Skriv mail til kampfordeler',
    'vaerdi', 'kampfordeler@vejleboldklub.dk',
    'mailemne', 'Aflysning – kampnr. ___',
    'mailtekst', E'Hej kampfordeler\n\nVi må desværre aflyse følgende kamp:\n\nKampnr.: ___\nÅrgang: ___\nModstander: ___\nSpilletidspunkt: ___\nÅrsag: ___\n\nModstanderen er kontaktet.\n\nVenlig hilsen\n',
    'primaer', true
  ))
from guides g
where g.id = n.guide_id and g.slug = 'aflyse-en-kamp' and n.noegle = 'e3';

-- ---------------------------------------------------------------------------
-- Indhold: Oprette træningskamp
-- ---------------------------------------------------------------------------

-- Kampklar findes i DBU's app "Fodbold"; der er ingen fast weblogin at linke
-- til, så knappen peger på DBU's side om Kampklar. Kan rettes i editoren.
update guide_nodes n set
  handlinger = '[
    {"type": "link", "label": "Åbn Kampklar", "vaerdi": "https://klubservice.dbu.dk/kampklar",
     "mailemne": "", "mailtekst": "", "primaer": false}
  ]'::jsonb
from guides g
where g.id = n.guide_id and g.slug = 'oprette-traeningskamp' and n.noegle = 'start';

update guide_nodes n set
  handlinger = '[
    {"type": "link", "label": "Se baneplanen", "vaerdi": "https://www.vejleboldklub.dk/baneplan/",
     "mailemne": "", "mailtekst": "", "primaer": false},
    {"type": "link", "label": "Banebooking-oversigt", "vaerdi": "https://www.vejleboldklub.dk/traener-login/banebooking-oversigt/",
     "mailemne": "", "mailtekst": "", "primaer": false}
  ]'::jsonb
from guides g
where g.id = n.guide_id and g.slug = 'oprette-traeningskamp' and n.noegle = 's2';
