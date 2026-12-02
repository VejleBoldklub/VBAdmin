-- Lokalebooking: åbningstider pr. lokale
-- ======================================
--
-- Kør hele filen i Supabase → SQL Editor. Den er idempotent og kan køres igen.
--
-- Ændringen:
--   Mødelokale  kl. 08.00–22.00 alle ugens dage            (før: som cafeteriet)
--   Cafeteria   kl. 14.00–22.00 hverdage, 09.00–22.00 weekend  (uændret)
--
-- Det eneste sted i databasen, åbningstiden håndhæves, er WITH CHECK i policyen
-- "offentlig oprettelse af bookinger" (anon). Der er ingen constraint, trigger
-- eller security definer-funktion, der kender åbningstiden: adminfladen og
-- serier skriver med service_role uden om rækkesikkerheden, og der håndhæves
-- reglerne af tjekTidsrum() i features/lokalebooking/regler.ts.
--
-- Bagudkompatibel, og derfor sikker at køre FØR den nye kode er i produktion:
-- den nye policy afviser intet, den gamle tillod. Cafeteriet er helt uændret,
-- og mødelokalet får kun flere tilladte tider (08.00–14.00 på hverdage og
-- 08.00–09.00 i weekenden). Den kørende kode sender aldrig noget, den nye policy
-- afviser. Omvendt SKAL filen være kørt, før den nye kode går live — ellers
-- afviser databasen de nye morgentider i mødelokalet med 42501.
--
-- Drop og create står i én transaktion, så der aldrig er et øjeblik uden policy.
-- (Uden policy ville anon slet ikke kunne indsætte, så et hul ville ikke åbne
-- noget — men en booking i det øjeblik ville fejle.)
--
-- Policyen er i øvrigt identisk med den i lokalebooking-skema.sql, som er rettet
-- tilsvarende, så en senere genkørsel af skemaet ikke ruller ændringen tilbage.

begin;

drop policy if exists "offentlig oprettelse af bookinger" on lokale_bookinger;

create policy "offentlig oprettelse af bookinger"
  on lokale_bookinger for insert to anon
  with check (
    -- Cafeteria SKAL starte som afventende. Uden dette kunne enhver oprette en
    -- allerede bekræftet cafeteria-booking og dermed omgå godkendelsen helt.
    (
      (lokale = 'cafeteria'   and status = 'afventer')
      or
      (lokale = 'moedelokale' and status = 'bekraeftet')
    )

    -- Felter som kun serverkode må sætte
    and godkend_token_hash is null
    and slet_token_hash    is null
    and besluttet_af       is null
    and besluttet_tid      is null
    and afvisningsgrund    is null

    -- Tidsvindue. Disse to kan ikke være constraints, fordi de bruger now().
    and start_tid >= now()
    and start_tid <= now() + interval '6 months'

    -- Starten skal ligge inden for lokalets åbningstid på sin egen ugedag, i
    -- dansk tid. isodow: 1 = mandag ... 7 = søndag.
    --
    -- Et ukendt lokale giver null i case-udtrykket, og sammenligningen bliver
    -- dermed null — altså afvist. (Check-reglen på kolonnen afviser det også.)
    --
    -- Skal stemme med AABNINGSTIDER i features/lokalebooking/regler.ts.
    and (start_tid at time zone 'Europe/Copenhagen')::time >= case
          when lokale = 'moedelokale'
            then time '08:00'
          when lokale = 'cafeteria'
           and extract(isodow from start_tid at time zone 'Europe/Copenhagen') <= 5
            then time '14:00'
          when lokale = 'cafeteria'
            then time '09:00'
        end

    -- Slutningen må ikke ligge efter kl. 22 på STARTDAGEN. Samme for begge
    -- lokaler.
    --
    -- Bevidst formuleret som en sammenligning af tidsstempler frem for som
    -- (slut_tid ...)::time <= '22:00', som ville lade en booking, der slutter
    -- præcis ved midnat, slippe igennem. Se lokalebooking-skema.sql.
    and (slut_tid at time zone 'Europe/Copenhagen')
        <= ((start_tid at time zone 'Europe/Copenhagen')::date + time '22:00')
  );

commit;


-- Kontrol
-- =======
--
-- Findes policyen, og indeholder den de nye tider? Der skal stå én række, og
-- udtrykket skal nævne 08:00, 14:00 og 09:00:
--   select policyname, cmd, roles, with_check from pg_policies
--    where tablename = 'lokale_bookinger';
--
-- Praktisk prøve som anon (kør hver blok for sig; alt rulles tilbage). Datoerne
-- skal ligge inden for de næste 6 måneder — ret dem efter behov.
--
-- 1) Mødelokale onsdag kl. 08.00–09.00 skal LYKKES:
--   begin;
--   set local role anon;
--   insert into lokale_bookinger (lokale,start_tid,slut_tid,status,formaal,navn,email,mobil)
--   values ('moedelokale','2027-01-13 08:00 Europe/Copenhagen','2027-01-13 09:00 Europe/Copenhagen',
--           'bekraeftet','Test','Test Tester','test@example.com','12345678');
--   rollback;
--
-- 2) Mødelokale lørdag kl. 08.00–09.00 skal LYKKES (samme, dato 2027-01-16).
--
-- 3) Mødelokale onsdag kl. 07.45–08.30 skal AFVISES med 42501
--    ("new row violates row-level security policy").
--
-- 4) Cafeteria onsdag kl. 13.45–15.00 skal AFVISES med 42501, og kl. 14.00–15.00
--    skal LYKKES (status 'afventer').
--
-- 5) Cafeteria lørdag kl. 08.45–10.00 skal AFVISES, og kl. 09.00–10.00 LYKKES.
