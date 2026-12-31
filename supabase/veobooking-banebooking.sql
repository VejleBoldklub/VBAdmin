-- VEO-booking: kampe fra klubbens banebooking (KlubOffice) ved siden af DBU's.
-- 'dbu' = DBU's kampprogram, 'banebooking' = den skjulte banebookingside på vejleboldklub.dk (adressen står i veo_indstillinger.banebooking_side).
-- Manuelle kampe (manuel = true) har også 'dbu', men læses aldrig som kilde.
-- Ingen ny tabel, så ingen nye grants.
alter table public.veo_kampe add column if not exists kilde text not null default 'dbu';
alter table public.veo_kampe drop constraint if exists veo_kampe_kilde_check;
alter table public.veo_kampe add constraint veo_kampe_kilde_check check (kilde in ('dbu', 'banebooking'));
create index if not exists veo_kampe_kilde_dato on public.veo_kampe (kilde, dato);
