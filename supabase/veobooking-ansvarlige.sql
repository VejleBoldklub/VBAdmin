-- VEO-booking: ansvarlige pr. hold og login med engangskode på trænersiden.
--
-- Køres én gang i Supabase' SQL Editor. Kan køres igen uden skade.
--
-- Kun et holds ansvarlige kan booke og rette for holdet på trænersiden. Et hold
-- uden ansvarlige kan kun bookes fra Admin.
-- Alt læses og skrives med service_role fra features/veobooking/. Tabellerne
-- har rækkesikkerhed uden policies, så anon og authenticated kan intet.

create table if not exists public.veo_ansvarlige (
  id        uuid primary key default gen_random_uuid(),
  navn      text not null check (char_length(navn) between 2 and 60),
  email     text not null unique
            check (email = lower(email) and char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  mobil     text not null default '' check (char_length(mobil) <= 20),
  hold      text[] not null default '{}' check (cardinality(hold) <= 40),
  oprettet  timestamptz not null default now()
);

-- Engangskoder sendt på mail. Kun koden hashet gemmes. Højst 5 forsøg pr. kode.
create table if not exists public.veo_koder (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (char_length(email) <= 120),
  kode_hash  text not null,
  udloeber   timestamptz not null,
  forsoeg    int not null default 0,
  brugt      timestamptz,
  oprettet   timestamptz not null default now()
);
create index if not exists veo_koder_email on public.veo_koder (email, oprettet desc);

-- En browser, der er logget ind som ansvarlig. Kun tokenets hash gemmes.
create table if not exists public.veo_sessioner (
  token_hash    text primary key,
  ansvarlig_id  uuid not null references public.veo_ansvarlige (id) on delete cascade,
  udloeber      timestamptz not null,
  oprettet      timestamptz not null default now()
);

alter table public.veo_ansvarlige enable row level security;
alter table public.veo_koder enable row level security;
alter table public.veo_sessioner enable row level security;
revoke all on public.veo_ansvarlige, public.veo_koder, public.veo_sessioner from anon, authenticated;
grant select, insert, update, delete on public.veo_ansvarlige to service_role;
grant select, insert, update, delete on public.veo_koder to service_role;
grant select, insert, update, delete on public.veo_sessioner to service_role;
