-- Kørt i produktion 31.12.2026. Holdets udekampe har samme fortrinsret som hjemmekampene,
-- når feltet er sandt (standard). Ellers kommer de efter alle kampe med fortrinsret.
alter table public.veo_hold add column if not exists ude_taeller boolean not null default true;
