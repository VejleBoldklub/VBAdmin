-- Adressen på den skjulte banebookingside gemmes i indstillingerne, ikke i
-- koden, da koden er offentlig på GitHub. Værdien sættes i Admin > VEO-booking
-- > Indstillinger (eller direkte i Supabase), aldrig i en fil i repoet.
alter table public.veo_indstillinger add column if not exists banebooking_side text;
