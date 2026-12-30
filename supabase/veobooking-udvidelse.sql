-- VEO-booking: mail ved venteliste, frist for fortrinsret og nye holdnavne.
--
-- Køres én gang i Supabase' SQL Editor efter supabase/veobooking-hold.sql.
-- Kan køres igen uden skade.

-- Bestillerens mail, så et hold får besked, når det rykkes på venteliste.
alter table veo_bookinger add column if not exists email text
  check (email is null or (char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));

-- Indstillinger for VEO-booking. Én række.
create table if not exists veo_indstillinger (
  id          int primary key default 1 check (id = 1),
  -- Fortrinsretten gælder kun for bookinger lavet mindst så mange dage før kampdagen.
  frist_dage  int not null default 4 check (frist_dage between 0 and 60),
  aendret     timestamptz not null default now()
);
insert into veo_indstillinger (id, frist_dage) values (1, 4) on conflict (id) do nothing;

-- Kun vores serverkode læser og skriver, med service_role.
alter table veo_indstillinger enable row level security;
revoke all on veo_indstillinger from anon, authenticated;
grant select, insert, update, delete on veo_indstillinger to service_role;

-- Holdenes nye navne. Bookingerne følger med.
update veo_bookinger set hold = case hold
  when 'C-Liga' then 'C-Ligaen Kvinder'
  when 'Kvindeserien' then 'Serie 1 Kvinder'
  else hold || ' Piger' end
where hold in ('C-Liga', 'Kvindeserien', 'U17', 'U15', 'U14', 'U13', 'U12');

update veo_hold set navn = case navn
  when 'C-Liga' then 'C-Ligaen Kvinder'
  when 'Kvindeserien' then 'Serie 1 Kvinder'
  else navn || ' Piger' end
where navn in ('C-Liga', 'Kvindeserien', 'U17', 'U15', 'U14', 'U13', 'U12');

-- Alle pigehold ned til U6 kan booke. Nederst på listen, i den rækkefølge.
insert into veo_hold (navn, raekkefoelge)
select n, (select coalesce(max(raekkefoelge), 0) from veo_hold) + i
from unnest(array['U11 Piger', 'U10 Piger', 'U9 Piger', 'U8 Piger', 'U7 Piger', 'U6 Piger']) with ordinality as t(n, i)
on conflict (navn) do nothing;

-- Hold, der ikke er sat til at booke, beholder deres plads i rækkefølgen, men
-- kan ikke vælges på bookingsiden. Alle starter med at kunne booke.
alter table veo_hold add column if not exists kan_booke boolean not null default true;
