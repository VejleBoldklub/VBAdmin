-- Vejledninger: søgning ("Hvad skal du?").
--
-- Søgefeltet på klubbens Træner login-side søger både i vejledningerne og i en
-- liste af links til Træner login-siderne. Listen ligger her, så den kan rettes
-- under Vejledninger → Søgelinks uden en kodeændring.
--
-- Køres efter supabase/vejledninger.sql. Kan køres flere gange: tabellen
-- oprettes kun, hvis den mangler, og seed-linkene indsættes kun, hvis
-- adressen ikke findes i forvejen — et rettet link overskrives ikke.
--
-- "Nyt"-mærket på oversigten bruger guides.oprettet_at og guides.opdateret_at,
-- som allerede findes. Der er ingen ændring af guides her.

create table if not exists traener_links (
  id uuid primary key default gen_random_uuid(),
  titel text not null check (char_length(titel) between 1 and 120),

  -- Den fulde adresse, fx https://www.vejleboldklub.dk/traener-login/…
  -- Kun https, så et link fra søgningen aldrig kan pege på noget andet end en
  -- almindelig webside.
  url text not null unique check (url ~ '^https://' and char_length(url) <= 500),

  -- Ord, der skal give et hit, adskilt af komma, fx "kørsel, godtgørelse".
  noegleord text not null default '' check (char_length(noegleord) <= 500),

  sortering integer not null default 0,
  oprettet timestamptz not null default now(),
  opdateret timestamptz not null default now()
);

create or replace function traener_links_set_opdateret()
returns trigger as $$
begin
  new.opdateret = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists traener_links_set_opdateret on traener_links;
create trigger traener_links_set_opdateret
  before update on traener_links
  for each row execute function traener_links_set_opdateret();

-- Linkene er offentlige — de peger på sider, alle trænere kan se. Den
-- offentlige søgning læser med anon-nøglen; skrivning sker kun med
-- service_role fra adminfladen.
alter table traener_links enable row level security;

drop policy if exists "Public kan læse trænerlinks" on traener_links;
create policy "Public kan læse trænerlinks"
  on traener_links
  for select
  to anon
  using (true);

-- Seed: siderne under Træner login på vejleboldklub.dk.
insert into traener_links (titel, url, noegleord, sortering) values
  ('Booking af cafeteria', 'https://www.vejleboldklub.dk/traener-login/booking-af-lokaler/booking-af-cafeteria/', 'cafeteria, lokale, booking', 10),
  ('Booking af mødelokale', 'https://www.vejleboldklub.dk/traener-login/booking-af-lokaler/booking-af-moedelokale/', 'mødelokale, møde, lokale', 20),
  ('Banebooking oversigt', 'https://www.vejleboldklub.dk/traener-login/banebooking-oversigt/', 'bane, booking, ledig', 30),
  ('VB Parken de næste 4 måneder', 'https://www.vejleboldklub.dk/traener-login/vb-parken-de-naeste-4-maaneder/', 'kalender, kampe, aktiviteter', 40),
  ('Information fra kampfordeler', 'https://www.vejleboldklub.dk/traener-login/information-fra-kampfordeler/', 'kampfordeler, kampflytning, deadline', 50),
  ('DBU Kampklar', 'https://www.vejleboldklub.dk/traener-login/traenerinfo/dbu-kampklar/', 'kampklar, dbu', 60),
  ('Infoskærm i VB Parken', 'https://www.vejleboldklub.dk/traener-login/infoskaerm-i-vb-parken/', 'infoskærm, skærm', 70),
  ('Ny træner i VB', 'https://www.vejleboldklub.dk/traener-login/traener-i-vb/ny-traener-i-vb/', 'ny træner, start', 80),
  ('Tjekliste – ny sæson', 'https://www.vejleboldklub.dk/traener-login/traener-i-vb/tjekliste-ny-saeson/', 'sæson, tjekliste', 90),
  ('Praktiske forhold i VB Parken', 'https://www.vejleboldklub.dk/traener-login/traener-i-vb/praktiske-forhold-i-vb-parken/', 'nøgler, omklædning, praktisk', 100),
  ('Retningslinjer for kunstbanerne', 'https://www.vejleboldklub.dk/traener-login/traener-i-vb/retningslinjer-for-kunstbanerne/', 'kunstgræs, regler', 110),
  ('Vejledning til kørselsgodtgørelse', 'https://www.vejleboldklub.dk/traener-login/traenerinfo/vejledning-til-koerselsgodtgoerelse/', 'kørsel, godtgørelse, penge', 120),
  ('Procedure for ind- og udmeldelse', 'https://www.vejleboldklub.dk/traener-login/traenerinfo/procedure-for-ind-og-udmeldelse/', 'medlem, indmeld, udmeld', 130)
on conflict (url) do nothing;
