-- Mails, der ikke kunne sendes (Kim 31.12.2026).
--
-- sendMail i features/lokalebooking/mail.ts gemmer en række her, hver gang en
-- afsendelse fejler, og forsiden i Admin viser dem i en rød boks med "Send igen".
-- Koder og engangslinks gemmes uden indhold (gensend = false): de kan kun ses,
-- ikke sendes igen.
create table if not exists public.mail_fejl (
  id              uuid primary key default gen_random_uuid(),
  oprettet        timestamptz not null default now(),
  modul           text not null,
  til             text not null,
  emne            text not null,
  html            text,
  tekst           text,
  svar_til        text,
  cc              text,
  fra_navn        text,
  konto           text,
  gensend         boolean not null default true,
  ref_tabel       text check (ref_tabel in ('lokale_bookinger', 'veo_bookinger')),
  ref_id          text,
  grund           text not null,
  forsoeg         int not null default 1,
  sidst_forsoegt  timestamptz not null default now(),
  sendt_igen      timestamptz,
  skjult          timestamptz
);

create index if not exists mail_fejl_aabne on public.mail_fejl (oprettet desc)
  where sendt_igen is null and skjult is null;

-- Indeholder navne og adresser: kun serveren (service_role) må læse og skrive.
alter table public.mail_fejl enable row level security;
revoke all on public.mail_fejl from anon, authenticated;
grant select, insert, update, delete on public.mail_fejl to service_role;
