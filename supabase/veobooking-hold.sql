-- Veo-booking: holdene og deres fortrinsret, redigeret i Admin.
--
-- Køres én gang i Supabase' SQL Editor efter supabase/veobooking.sql. Kan køres
-- igen uden at overskrive en rækkefølge, der er rettet i Admin.

create table if not exists veo_hold (
  navn          text primary key check (char_length(navn) between 1 and 40),
  -- 1 går forrest, når begge kameraer er optaget.
  raekkefoelge  int not null,
  oprettet      timestamptz not null default now()
);

-- Kun vores serverkode læser og skriver, med service_role.
alter table veo_hold enable row level security;
revoke all on veo_hold from anon, authenticated;
grant select, insert, update, delete on veo_hold to service_role;

-- Startlisten. "on conflict do nothing", så en kørsel mere ikke nulstiller Admin.
insert into veo_hold (navn, raekkefoelge) values
  ('C-Liga', 1), ('Kvindeserien', 2), ('U17', 3), ('U15', 4),
  ('U14', 5), ('U13', 6), ('U12', 7)
on conflict (navn) do nothing;

-- 'veobooking' skal kunne gives til en bruger, der ikke er administrator.
alter table admin_users drop constraint if exists admin_users_allowed_modules_check;
alter table admin_users add constraint admin_users_allowed_modules_check
  check (allowed_modules <@ array['baneplan', 'lokalebooking', 'infoskaerm', 'signage', 'vejledninger', 'veobooking']::text[]);
