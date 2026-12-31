-- VEO: fortrinsret pr. hold for hjemme- og udekampe hver for sig (Kim 31.12.2026).
-- Erstatter fluebenet "Udekampe tæller med" (ude_taeller bliver stående, men bruges
-- kun, hvis pladserne ikke er sat).
alter table public.veo_hold add column if not exists rang_hjemme integer;
alter table public.veo_hold add column if not exists rang_ude integer;

-- Kims udgangspunkt.
update public.veo_hold h set rang_hjemme = v.hj, rang_ude = v.ud
from (values
  ('C-Ligaen Kvinder', 1, 2),
  ('U17 Piger', 3, 5),
  ('U15 Piger', 4, 6),
  ('Serie 1 Kvinder', 7, 10),
  ('U14 Piger', 8, 11),
  ('U13 Piger', 9, 12),
  ('U12 Piger', 13, 20),
  ('U11 Piger', 14, 21),
  ('U10 Piger', 15, 22),
  ('U9 Piger', 16, 23),
  ('U8 Piger', 17, 24),
  ('U7 Piger', 18, 25),
  ('U6 Piger', 19, 26)
) as v(navn, hj, ud)
where h.navn = v.navn;
