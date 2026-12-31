-- Kørt i produktion 31.12.2026. Mails til ansvarlige/bestillere er slået fra, til VEO er officielt i gang.
alter table public.veo_indstillinger add column if not exists mails_til_ansvarlige boolean not null default false;
