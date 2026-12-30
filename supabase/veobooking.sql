-- Veo-booking: klubbens to Veo-kameraer, booket af trænerne.
--
-- Køres én gang i Supabase' SQL Editor. Kan køres igen uden at gøre skade.
--
-- Modsat lokalebookingen skriver anon-nøglen IKKE i denne tabel. Al læsning og
-- skrivning går gennem vores egen serverkode med service_role, se
-- features/veobooking/. Derfor:
--   - rækkesikkerhed er slået til, uden policies, så anon og authenticated
--     intet kan, heller ikke hvis nogen en dag giver dem en rettighed ved et uheld
--   - service_role får sine rettigheder eksplicit. Fra 30. oktober 2026 får nye
--     tabeller i "public" ikke længere rettigheder til Data API automatisk.
--
-- Der er ingen udelukkelsesregel som i lokalebookingen. To kameraer betyder, at
-- to bookinger gerne må overlappe, og en tredje kommer på venteliste frem for at
-- blive afvist. Hvem der har et kamera, regnes ud af listen hver gang, se
-- features/veobooking/koe.ts.

create table if not exists veo_bookinger (
  id          uuid primary key default gen_random_uuid(),
  hold        text not null check (char_length(hold) between 1 and 40),
  dato        date not null,
  sted        text not null check (sted in ('hjemme', 'ude')),
  modstander  text not null check (char_length(modstander) between 1 and 60),

  -- Kameraets tid. For en udekamp inklusive transport.
  start_kl    time not null,
  slut_kl     time not null,

  -- Selve kampen ved udekampe. Tom ved hjemmekampe, hvor kameraets tid er kampen.
  kamp_start  time,
  kamp_slut   time,

  navn        text not null check (char_length(navn) between 2 and 60),
  mobil       text not null check (char_length(mobil) between 8 and 16),

  -- Afgør rækkefølgen mellem to bookinger fra samme hold. Ændres ikke, når en
  -- booking rettes, så man ikke mister sin plads i køen ved at rette en stavefejl.
  oprettet    timestamptz not null default now(),
  aendret     timestamptz,

  -- Sletning er blød, så en booking, der er slettet ved en fejl, kan findes og
  -- sættes tilbage. Siden kan fortryde en sletning i et kvarter.
  slettet     timestamptz,

  check (start_kl < slut_kl),
  check (
    (kamp_start is null and kamp_slut is null)
    or (kamp_start < kamp_slut and start_kl <= kamp_start and kamp_slut <= slut_kl)
  )
);

create index if not exists veo_bookinger_dato
  on veo_bookinger (dato) where slettet is null;

alter table veo_bookinger enable row level security;

revoke all on veo_bookinger from anon, authenticated;
grant select, insert, update, delete on veo_bookinger to service_role;
