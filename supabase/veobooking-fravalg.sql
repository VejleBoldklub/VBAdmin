-- VEO: en træner kan markere en DBU-kamp som "Skal ikke bruge VEO".
-- Kampen forsvinder så fra listen over ubookede kampe og fra kalenderen.
-- Valget kan fortrydes og bliver stående, hvis DBU flytter kampen.
alter table public.veo_kampe add column if not exists fravalgt timestamptz;
alter table public.veo_kampe add column if not exists fravalgt_af text
  check (fravalgt_af is null or char_length(fravalgt_af) <= 80);
