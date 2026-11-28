-- Vejledninger (Flowguides): trin-for-trin vejledninger til trænerne, vist som
-- interaktive rutediagrammer på /guides og /guides/<slug>.
--
--   guides       én række pr. vejledning: titel, kategori, ikon og om den er
--                publiceret
--   guide_nodes  trinene. Et trin er et 'step' (gør noget, og gå videre), et
--                'question' (ja/nej) eller et 'end' (her slutter vejen)
--
-- Trinene peger på hinanden med deres nøgle inden for samme vejledning, ikke
-- med id. Nøglen er læsbar ("start", "q1"), så seed og fejlbeskeder kan forstås,
-- og en kopi af en vejledning kan tages uden at oversætte henvisningerne.
--
-- Skærmbilleder ligger i Supabase Storage i bucketen 'vejledninger'. Trinet
-- peger på filen med sin sti.
--
-- Filen kan køres flere gange uden at overskrive noget, der er rettet siden.

-- ---------------------------------------------------------------------------
-- Modulnøglen
-- ---------------------------------------------------------------------------

-- 'vejledninger' skal kunne gives til en bruger, der ikke er administrator.
alter table admin_users drop constraint if exists admin_users_allowed_modules_check;
alter table admin_users add constraint admin_users_allowed_modules_check
  check (allowed_modules <@ array['baneplan', 'lokalebooking', 'infoskaerm', 'signage', 'vejledninger']::text[]);

-- ---------------------------------------------------------------------------
-- Filerne
-- ---------------------------------------------------------------------------

-- Offentlig til læsning, som infoskærmens billeder: vejledningerne kræver ikke
-- login. Der oprettes ingen policies på storage.objects, så kun service_role
-- kan lægge op og slette — og det sker kun fra adminfladens handlinger, efter
-- at de har kontrolleret adgangen.
--
-- Adminfladen skalerer billedet ned i browseren, før det sendes. Grænsen på
-- 5 MB er et loft for en fejl, ikke en forventning.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vejledninger',
  'vejledninger',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Vejledningerne
-- ---------------------------------------------------------------------------

create table if not exists guides (
  id uuid primary key default gen_random_uuid(),

  -- Den offentlige adresse er /guides/<slug>. Kan rettes, men et link, der er
  -- delt med trænerne, holder så op med at virke.
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),

  titel text not null check (char_length(titel) between 1 and 120),

  -- Listen af kategorier står i features/vejledninger/kategorier.ts, ikke her.
  -- En ny kategori skal ikke kræve en migration.
  kategori text not null check (char_length(kategori) between 1 and 60),

  -- Navnet på et Tabler-ikon, fx 'calendar-plus'. Adminfladen tilbyder kun de
  -- ikoner, siden kan tegne — se features/vejledninger/ikoner.tsx.
  ikon text not null default 'route' check (ikon ~ '^[a-z0-9-]{1,40}$'),

  beskrivelse text not null default '' check (char_length(beskrivelse) <= 300),

  -- Hvor lang tid vejledningen cirka tager. Null betyder, at den ikke vises.
  estimeret_minutter integer check (estimeret_minutter between 1 and 240),

  sortering integer not null default 0,

  -- Kun publicerede vejledninger kan ses uden login. Adminfladen tillader kun
  -- at publicere en vejledning, hvor alle veje ender i et slut-trin.
  publiceret boolean not null default false,

  oprettet_at timestamptz not null default now(),
  opdateret_at timestamptz not null default now()
);

create or replace function guides_set_opdateret_at()
returns trigger as $$
begin
  new.opdateret_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists guides_set_opdateret_at on guides;
create trigger guides_set_opdateret_at
  before update on guides
  for each row execute function guides_set_opdateret_at();

-- ---------------------------------------------------------------------------
-- Trinene
-- ---------------------------------------------------------------------------

create table if not exists guide_nodes (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references guides(id) on delete cascade,

  noegle text not null check (noegle ~ '^[a-z0-9][a-z0-9_-]{0,39}$'),

  type text not null check (type in ('step', 'question', 'end')),
  farve text not null default 'neutral' check (farve in ('neutral', 'red', 'green', 'warning')),
  ikon text check (ikon ~ '^[a-z0-9-]{1,40}$'),

  overskrift text not null check (char_length(overskrift) between 1 and 160),

  -- Markdown i det omfang, siden forstår: afsnit, punktlister, **fed** og
  -- links (http, https og mailto). Alt andet vises som tekst.
  broedtekst text not null default '' check (char_length(broedtekst) <= 2000),

  -- Sti i bucketen 'vejledninger', fx '<guide_id>/<uuid>.jpg'.
  billede_sti text check (char_length(billede_sti) <= 200),

  -- Henvisninger til andre trin i samme vejledning, med deres nøgle.
  --   step      naeste
  --   question  ja og nej
  --   end       ingen
  --
  -- Må være tomme på en kladde. At alle veje ender i et slut-trin, kontrolleres
  -- af adminfladen, før en vejledning kan publiceres — det er en egenskab ved
  -- hele grafen og kan ikke udtrykkes som en regel på én række.
  naeste text,
  ja text,
  nej text,

  sortering integer not null default 0,

  unique (guide_id, noegle),

  constraint guide_nodes_henvisninger_passer_til_type check (
    case type
      when 'step' then ja is null and nej is null
      when 'question' then naeste is null
      else naeste is null and ja is null and nej is null
    end
  )
);

-- Ingen døde henvisninger. Et trin kan kun pege på et trin, der findes i samme
-- vejledning. Udskudt til commit, så en hel vejledning kan gemmes i én omgang
-- uden at rækkefølgen af indsættelserne betyder noget.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'guide_nodes_naeste_findes') then
    alter table guide_nodes add constraint guide_nodes_naeste_findes
      foreign key (guide_id, naeste) references guide_nodes (guide_id, noegle)
      on update cascade deferrable initially deferred;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'guide_nodes_ja_findes') then
    alter table guide_nodes add constraint guide_nodes_ja_findes
      foreign key (guide_id, ja) references guide_nodes (guide_id, noegle)
      on update cascade deferrable initially deferred;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'guide_nodes_nej_findes') then
    alter table guide_nodes add constraint guide_nodes_nej_findes
      foreign key (guide_id, nej) references guide_nodes (guide_id, noegle)
      on update cascade deferrable initially deferred;
  end if;
end $$;

create index if not exists guide_nodes_guide_id on guide_nodes (guide_id, sortering);

-- ---------------------------------------------------------------------------
-- Rækkesikkerhed
-- ---------------------------------------------------------------------------

-- Den offentlige side læser med anon-nøglen og må kun se publicerede
-- vejledninger og deres trin. Skrivning sker udelukkende med service_role fra
-- adminfladen.
alter table guides enable row level security;
alter table guide_nodes enable row level security;

drop policy if exists "Public kan læse publicerede vejledninger" on guides;
create policy "Public kan læse publicerede vejledninger"
  on guides
  for select
  to anon
  using (publiceret);

drop policy if exists "Public kan læse trin i publicerede vejledninger" on guide_nodes;
create policy "Public kan læse trin i publicerede vejledninger"
  on guide_nodes
  for select
  to anon
  using (exists (select 1 from guides g where g.id = guide_id and g.publiceret));

-- ---------------------------------------------------------------------------
-- Gem en hel vejledning i én transaktion
-- ---------------------------------------------------------------------------

-- Editoren sender vejledningen og alle dens trin på én gang. Trinene skiftes ud
-- i samme transaktion, så en vejledning aldrig står halvt gemt, og de udskudte
-- fremmednøgler kontrollerer først henvisningerne, når alt er på plads.
--
-- Kun service_role må kalde den. Adgangen kontrolleres i adminfladens handling,
-- før den kaldes.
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
    (guide_id, noegle, type, farve, ikon, overskrift, broedtekst, billede_sti, naeste, ja, nej, sortering)
  select
    p_guide_id, n.noegle, n.type, n.farve, n.ikon, n.overskrift, coalesce(n.broedtekst, ''),
    n.billede_sti, n.naeste, n.ja, n.nej, n.sortering
  from jsonb_to_recordset(p_noder) as n(
    noegle text, type text, farve text, ikon text, overskrift text, broedtekst text,
    billede_sti text, naeste text, ja text, nej text, sortering integer
  );
end;
$$;

revoke all on function gem_vejledning(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function gem_vejledning(uuid, jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Seed: de to første vejledninger
-- ---------------------------------------------------------------------------

-- on conflict do nothing. Køres filen igen, efter at nogen har rettet i
-- vejledningerne, må den ikke sætte dem tilbage til udgangspunktet.
insert into guides (slug, titel, kategori, ikon, beskrivelse, estimeret_minutter, sortering, publiceret)
values
  (
    'oprette-traeningskamp', 'Oprette træningskamp', 'Kampe', 'calendar-plus',
    'Sådan opretter du en træningskamp i Kampklar, så kampfordeleren kan finde en bane.',
    5, 10, true
  ),
  (
    'aflyse-en-kamp', 'Aflyse en kamp', 'Kampe', 'calendar-x',
    'Hvem skal kontaktes, når en kamp må aflyses — og hvem klarer resten.',
    3, 20, true
  )
on conflict (slug) do nothing;

-- Trinene indsættes kun for en vejledning, der endnu ikke har nogen.
insert into guide_nodes (guide_id, noegle, type, farve, ikon, overskrift, broedtekst, naeste, ja, nej, sortering)
select g.id, n.noegle, n.type, n.farve, n.ikon, n.overskrift, n.broedtekst, n.naeste, n.ja, n.nej, n.sortering
from guides g
join (values
  ('start', 'step', 'neutral', 'login', 'Log ind på Kampklar',
   'Vælg ''Træningskamp'' i menuen i venstre side.', 'q1', null, null, 10),
  ('q1', 'question', 'neutral', null, 'Kan du se punktet ''Træningskamp'' i din menu?',
   '', null, 's2', 's1b', 20),
  ('s1b', 'step', 'warning', 'key', 'Få adgang hos kampfordeleren',
   'Skriv til [kampfordeler@vejleboldklub.dk](mailto:kampfordeler@vejleboldklub.dk), som tildeler adgang til funktionen. Afvent til du får adgangen.',
   'start', null, null, 30),
  ('s2', 'step', 'neutral', 'map-pin', 'Tjek om der er plads',
   'Se [baneplanen](https://www.vejleboldklub.dk/baneplan/) og [banebooking-oversigten](https://www.vejleboldklub.dk/traener-login/banebooking-oversigt/). Bemærk: en ledig bane er ikke en garanti, da der kan være reservationer der ikke er færdiggjort – men det giver dig et overblik.',
   's3', null, null, 40),
  ('s3', 'step', 'neutral', 'forms', 'Udfyld alle felter markeret med *',
   '', 's4', null, null, 50),
  ('s4', 'step', 'neutral', 'clock', 'Angiv tidspunkt',
   'I ''Spilletidspunkt og sted'' angives foretrukket tidspunkt, og i kommentarfeltet angives alternative tidspunkt(er).',
   's5', null, null, 60),
  ('s5', 'step', 'neutral', 'list-details', 'Udfyld gerne flere felter',
   'Jo mere der er udfyldt, des nemmere er det for kampfordeler.', 'q2', null, null, 70),
  ('q2', 'question', 'neutral', null, 'Er der bane til rådighed?',
   '', null, 'e1', 'e2', 80),
  ('e1', 'end', 'green', 'circle-check', 'Træningskampen godkendes',
   'Den vil være synlig i Kampklar.', null, null, null, 90),
  ('e2', 'end', 'warning', 'phone', 'Kampfordeler kontakter dig',
   'Kampfordeler kontakter arrangøren for at aftale, hvordan det kan løses.', null, null, null, 100)
) as n(noegle, type, farve, ikon, overskrift, broedtekst, naeste, ja, nej, sortering) on true
where g.slug = 'oprette-traeningskamp'
  and not exists (select 1 from guide_nodes x where x.guide_id = g.id);

insert into guide_nodes (guide_id, noegle, type, farve, ikon, overskrift, broedtekst, naeste, ja, nej, sortering)
select g.id, n.noegle, n.type, n.farve, n.ikon, n.overskrift, n.broedtekst, n.naeste, n.ja, n.nej, n.sortering
from guides g
join (values
  ('start', 'step', 'neutral', 'message-circle', 'Kontakt modstanderen',
   'Kontakt modstanderholdets træner og/eller kampfordeler (se kontaktinfo i Kampklar-appen eller på DBU Jyllands hjemmeside i kampsøgningen).',
   'q1', null, null, 10),
  ('q1', 'question', 'neutral', null, 'Er det en hjemmekamp?',
   '', null, 'q2', 'e1', 20),
  ('e1', 'end', 'green', 'circle-check', 'Modstanderklubben klarer afbuddet',
   'Ved udebanekampe er det modstanderklubben, der varetager afbuddet.', null, null, null, 30),
  ('q2', 'question', 'neutral', null, 'Er det en weekendkamp, og er klokken over fredag kl. 14.00?',
   '', null, 'e2', 'e3', 40),
  ('e2', 'end', 'red', 'alert-triangle', 'Kontakt dommervagten',
   'Skriv til [dommervagten](mailto:dommervagten@dbujylland.dk) med info om afbuddet. Oplys kampnr., årgang, modstander samt spilletidspunkt.',
   null, null, null, 50),
  ('e3', 'end', 'green', 'circle-check', 'Kampfordeler klarer resten',
   'Kampfordeler håndterer afbuddet og kontakter DBU Jylland og dommervagten. **HUSK:** modstanderen har du selv kontaktet.',
   null, null, null, 60)
) as n(noegle, type, farve, ikon, overskrift, broedtekst, naeste, ja, nej, sortering) on true
where g.slug = 'aflyse-en-kamp'
  and not exists (select 1 from guide_nodes x where x.guide_id = g.id);
