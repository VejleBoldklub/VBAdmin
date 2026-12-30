-- VEO-booking: kampe hentet fra DBU (dbujylland.dk) og svaradresse til mails.
--
-- Køres én gang i Supabase' SQL Editor efter supabase/veobooking-udvidelse.sql.
-- Kan køres igen uden skade.

-- Kampene for klubbens hold, som de stod hos DBU ved sidste hentning.
create table if not exists veo_kampe (
  -- DBU's nøgle fra kamplinket, fx "755797_508825" (kampnr_pulje).
  id          text primary key check (char_length(id) between 3 and 40),
  kampnr      text not null,
  hold        text not null,
  raekke      text not null default '',
  dato        date not null,
  kl          time,
  sted        text not null check (sted in ('hjemme', 'ude')),
  modstander  text not null,
  spillested  text not null default '',
  -- Sat, når kampen ikke længere står i DBU's kampprogram.
  forsvundet  timestamptz,
  hentet      timestamptz not null default now()
);
create index if not exists veo_kampe_dato on veo_kampe (dato);

alter table veo_kampe enable row level security;
revoke all on veo_kampe from anon, authenticated;
grant select, insert, update, delete on veo_kampe to service_role;

-- En booking kan høre til en kamp. Flytter DBU kampen, flytter bookingen med.
alter table veo_bookinger add column if not exists kamp_id text;
create unique index if not exists veo_bookinger_en_pr_kamp
  on veo_bookinger (kamp_id) where kamp_id is not null and slettet is null;

-- Hold, hvis kampe vises i kalenderen, så de kan bookes med ét klik.
alter table veo_hold add column if not exists vis_kampe boolean not null default false;

-- Svar på VEO-mails går hertil. Tom: svar går til afsenderen.
alter table veo_indstillinger add column if not exists svar_til text
  check (svar_til is null or (char_length(svar_til) <= 120 and svar_til ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
-- Sidste hentning fra DBU, til Admin og til at hentningen ikke kan kaldes for tit.
alter table veo_indstillinger add column if not exists kampe_hentet timestamptz;
alter table veo_indstillinger add column if not exists kampe_status text;
-- Adressen til VEO-kalenderen på vejleboldklub.dk (bag Trænerlogin), som kan
-- kopieres i Admin og deles i trænernes Facebook-gruppe.
alter table veo_indstillinger add column if not exists kalender_link text
  check (kalender_link is null or kalender_link ~ '^https://([a-z0-9-]+\.)*vejleboldklub\.dk/');
