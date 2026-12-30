-- VEO: kameraets reserverede tid omkring kampen, i minutter. Sættes i Admin.
-- Hjemmekamp: 30 min før kampstart og 30 min efter kampslut.
-- Udekamp: 3 timer før og 3 timer efter (transport).
alter table public.veo_indstillinger add column if not exists hjemme_foer int not null default 30 check (hjemme_foer between 0 and 360);
alter table public.veo_indstillinger add column if not exists hjemme_efter int not null default 30 check (hjemme_efter between 0 and 360);
alter table public.veo_indstillinger add column if not exists ude_foer int not null default 180 check (ude_foer between 0 and 360);
alter table public.veo_indstillinger add column if not exists ude_efter int not null default 180 check (ude_efter between 0 and 360);
