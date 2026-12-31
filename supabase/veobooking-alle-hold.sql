-- Kørt i produktion 31.12.2026. En ansvarlig for alle hold (fx Jan), også hold oprettet senere.
alter table public.veo_ansvarlige add column if not exists alle_hold boolean not null default false;
