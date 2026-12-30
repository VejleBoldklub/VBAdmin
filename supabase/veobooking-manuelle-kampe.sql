-- VEO-booking: kampe skrevet ind i Admin og tjek for dubletter.
--
-- Køres én gang i Supabase' SQL Editor efter supabase/veobooking-kampe.sql.
-- Kan køres igen uden skade. Ingen nye tabeller, så ingen nye grants.

-- Kampen er skrevet ind i Admin, ikke hentet fra DBU. Nattens hentning
-- ændrer den ikke. Id'et er "m-" og en uuid.
alter table public.veo_kampe add column if not exists manuel boolean not null default false;
-- Kampslut, når den er skrevet ind. Ellers regnes den ud fra holdet.
alter table public.veo_kampe add column if not exists kl_slut time;
-- En DBU-kamp, som måske er den samme som denne fra Admin. "nej:<id>", når
-- Admin har afgjort, at det er to kampe.
alter table public.veo_kampe add column if not exists mulig_dublet text
  check (mulig_dublet is null or char_length(mulig_dublet) <= 44);
-- Vis kampen i kalenderen, selv om holdets kampe ellers ikke vises.
alter table public.veo_kampe add column if not exists vis_altid boolean not null default false;
create index if not exists veo_kampe_manuel on public.veo_kampe (dato) where manuel;
