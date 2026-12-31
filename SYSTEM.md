# Vejle Boldklub Admin — systemgrundlag

## 1. Dokumentets status

Dette dokument er projektets faste grundlag for udviklingen af **Vejle Boldklub Admin (VBAdmin)**. Det beskriver de beslutninger og regler, som skal følges ved alle fremtidige ændringer.

Hvis en opgave strider mod dette dokument, skal modstriden afklares, før arbejdet fortsætter. Dokumentet må kun ændres bevidst og i en særskilt pull request med en tydelig begrundelse.

## 2. Formål

VBAdmin skal være Vejle Boldklubs fælles, webbaserede indgang til administrative værktøjer. Systemet skal være enkelt at bruge, sikkert at videreudvikle og kunne udvides modul for modul uden at eksisterende funktioner bygges om unødigt.

Den første prioritet er at etablere et stabilt fundament og et baneplanmodul. Senere kan systemet udvides med lokalebooking, historik, brugeradministration og andre klubfunktioner.

## 3. Overordnede arkitekturprincipper

- Projektet bygges som en Next.js-applikation med App Router.
- TypeScript anvendes i hele kodebasen.
- Tailwind CSS anvendes til styling.
- Vercel anvendes til hosting, preview-deployments og production-deployment.
- GitHub-repositoryet `VejleBoldklub/VBAdmin` er kilden til kode og versionshistorik.
- Klientkode, serverkode, domænelogik og integrationer skal holdes tydeligt adskilt.
- Server Components er standard. Client Components bruges kun, når browserinteraktivitet kræver det.
- Eksterne systemer skal tilgås gennem afgrænsede integrationslag, ikke direkte fra vilkårlige UI-komponenter.
- Der må ikke bygges falske integrationer, dummy-login eller knapper, som foregiver at udføre handlinger.
- Nye arkitekturvalg skal dokumenteres, hvis de ændrer projektets grundlæggende struktur.

## 4. Faste moduler

VBAdmin skal som minimum have følgende moduler:

1. **Dashboard**
2. **Baneplan**
   - Efterår / Forår
   - Vinter
3. **Lokalebooking**
   - Mødelokale
   - Cafeteria
4. **Historik**
5. **Administration**

Fremtidige moduler, eksempelvis cafeteria og kassesystem, skal kunne tilføjes uden at ændre de eksisterende modulers ansvar.

## 5. Dashboard

Dashboardet er en enkel indgang til systemets moduler.

Dashboardet må ikke indeholde:

- nyheder eller meddelelser
- statistik
- aktivitetsfeeds
- tilfældige widgets
- vejrinformation eller andet uvedkommende indhold

Dashboardet skal kun vise relevante modulkort og tydelig navigation. Moduler, som endnu ikke er implementeret, skal markeres ærligt som **Kommer senere** og må ikke fremstå som fungerende.

## 6. Baneplan

Der findes to permanente baneplantyper:

- **Efterår / Forår**
- **Vinter**

De offentlige ruter er faste og må ikke indeholde årstal:

- `/baneplan/efteraar-foraar`
- `/baneplan/vinter`

Begge ruter skal kunne anvendes samtidig i Klub CMS i overgangsperioder. URL'erne genbruges fra sæson til sæson, og disse offentlige sider i VBAdmin er dem, der fortsat vises i DBU Klub CMS' iframe.

De synlige sæsontitler må ændres årligt, eksempelvis:

- `Efterår '26 / Forår '27`
- `Vinter '26 / '27`

Sæsontitlen er indhold og må ikke bruges som en del af den permanente URL.

### Dataflow for baneplan

Baneplanen redigeres direkte i VBAdmin, ikke i et eksternt system. Det faste dataflow er:

`Live plan → kopi til kladde ("sandkasse") → redigering → preview → publicering → manuel indtastning i KlubOffice`

En redigering tager altid udgangspunkt i en kopi af den aktuelt gældende (live) plan. Kladden ligger i en afgrænset "sandkasse" og påvirker aldrig den offentlige/live plan, før den aktivt publiceres af en bruger.

Når en kladde publiceres, bliver den den nye live-plan på den faste offentlige rute, og den forrige live-plan arkiveres (den overskrives ikke, men bevares i historikken).

Efter publicering i VBAdmin indtaster brugeren planen manuelt i KlubOffice, så den vises korrekt på de enkelte holds undersider. **KlubOffice er ikke en datakilde til VBAdmin**, og der skal ikke bygges nogen import eller synkronisering fra KlubOffice til VBAdmin.

Airtable må **ikke** anvendes som datakilde til baneplanen.

## 7. Lokalebooking

Modulet erstatter den tidligere SuperSaaS-baserede rumbooking. Datakilden er Supabase, ikke Airtable — begrundelsen står i afsnittet om Airtable nedenfor.

Der findes to bookbare lokaler med hver sine regler:

- **Mødelokale (1. sal)** — bookes direkte og er bekræftet med det samme
- **Cafeteria** — oprettes som `afventer` og skal godkendes af klubben, før bookingen er endelig

Offentlige ruter, beregnet til at vises i en iframe på klubbens hjemmeside:

- `/lokalebooking/moedelokale`
- `/lokalebooking/cafeteria`

Adminfladen er én samlet rute bag login, ikke en side pr. lokale:

- `/admin/lokalebooking` — alle bookinger for begge lokaler, med filtre på lokale, status og periode i URL'en, og en fremhævet kø over cafeteria-bookinger, der venter på godkendelse

Mail-linkene fra notifikationen har hver sin rute, uden for login:

- `/godkend/<token>`
- `/afvis/<token>`

Fra adminfladen kan en booking desuden **annulleres**, uanset lokale, og uanset om den afventer eller allerede er bekræftet. Den får status `aflyst`, ikke `afvist`: `afvist` er svaret på en cafeteria-forespørgsel, som aldrig blev til noget, mens `aflyst` er en booking, klubben tager tilbage. Forskellen kan læses i listen bagefter, og den forsvinder, hvis begge dele hedder det samme. En allerede afvist eller aflyst booking kan ikke annulleres — der er ikke noget at tage tilbage. Bookeren får en mail om annulleringen.

Godkendelse og afvisning skrives med service_role. Afvisning kan ledsages af en begrundelse, som gemmes på bookingen og kommer med i afslagsmailen, men den er **valgfri**: er feltet tomt, gemmes `null`, og bookeren får den almindelige afslagstekst. Det gælder begge indgange — adminfladen og afvis-linket i notifikationsmailen — fordi det er den samme beslutning truffet af den samme person. Begge dele sætter `besluttet_af = 'admin'` og `besluttet_tid`. Opdateringen er betinget af, at bookingen stadig afventer, så to administratorer ikke kan overskrive hinandens beslutning.

Handlingerne kontrollerer selv, at kaldet kommer fra en indlogget administrator. At `proxy.ts` beskytter `/admin` er ikke nok: en server action er et POST-endepunkt, der slås op på sit id og derfor kan forsøges ramt fra enhver rute i appen — også de offentlige, som med vilje ikke er bag login. Af samme grund ligger læsningen af bookinger i et modul **uden** `"use server"`: den returnerer navn, mail og mobil, og et `"use server"`-modul ville gøre hver eksport til et endepunkt.

Ugen står i URL'en som `?uge=2026-W32`, så et link til en bestemt uge kan deles. Er ugen ugyldig, vises den aktuelle uge frem for en fejlside.

Bookingregler: kvarterers præcision, åbningstider pr. lokale (mødelokalet kl. 08.00–22.00 alle ugens dage; cafeteriet kl. 14.00–22.00 på hverdage og kl. 09.00–22.00 i weekenden), mindst 15 minutter og højst 8 timer, højst 6 måneder frem, og en booking må ikke strække sig over midnat. Alle tider er danske, uanset hvor brugeren eller serveren står.

**Reglerne håndhæves i databasen, ikke i brugerfladen.** Den offentlige rute bruger anon-nøglen, og enhver kan kalde Supabase' API direkte med den. At siden ligger bag klubbens Trænerlogin i en iframe er en bekvemmelighed for brugerne, ikke en sikkerhedsgrænse. Derfor ligger spærrerne i `supabase/lokalebooking-skema.sql`:

- dobbeltbooking er umulig, håndhævet af en udelukkelsesregel på tabellen
- en afventende cafeteria-booking holder tidsrummet, så to personer ikke kan få håb om samme tid
- rækkesikkerheden afviser en cafeteria-booking, der forsøger at starte som `bekraeftet`
- anons insert-rettighed er kolonnebegrænset, så token- og beslutningsfelter ikke kan sættes udefra
- anon har ingen select-rettighed på bookingtabellen, og skal ikke have det. Viewet `lokale_optagethed` findes fortsat og indeholder kun tidsrum og status

### Gentagne bookinger, oprettet fra adminfladen

Adminfladen har sin egen oprettelsesformular på `/admin/lokalebooking/ny`. Den offentlige rute er urørt og kan fortsat kun oprette én booking ad gangen; det er et bevidst valg, fordi den ligger i en iframe på klubbens hjemmeside og skriver med anon-nøglen bag rækkesikkerhed.

Fra adminfladen kan en booking gentages **ugentligt, hver anden uge eller månedligt**, og serien slutter enten på en slutdato eller efter et antal bookinger — admin vælger den ene metode. Månedsmønstret klemmer ikke datoen ind i en kortere måned: den 31. januar følges af den 31. marts, og februar springes over. En serie kan højst bestå af 52 bookinger, og de almindelige bookingregler gælder hver eneste dato — herunder at der højst kan bookes 6 måneder frem.

**Alle datoer i serien tjekkes for konflikter, før noget gemmes.** Findes der konflikter, gemmes ingenting: admin får listen over de optagede datoer og vælger enten at oprette de øvrige og springe dem over, eller at annullere hele oprettelsen. Selve indsættelsen sker som én forespørgsel, så der ikke kan blive efterladt en halv serie, hvis en tid bliver taget undervejs — og udelukkelsesreglen er stadig den eneste egentlige garanti mod dobbeltbooking.

Hver forekomst er en helt almindelig, selvstændig række i `lokale_bookinger` med samme datamodel som en enkeltbooking. Kolonnen `serie_id` er det eneste, der binder dem sammen. Den er **ikke** med i anons kolonnebegrænsede insert-rettighed og skal ikke blive det: kunne den offentlige rute sætte den, kunne enhver hægte sin booking på en andens serie og få den aflyst sammen med den.

To ting er anderledes for en booking oprettet herfra:

- **Den er bekræftet med det samme, også i cafeteriet.** Den er lagt ind af den, der ellers skulle godkende den, og en tur gennem godkendelseskøen ville være en formalitet, klubben selv skulle klikke sig igennem. Derfor skrives den med service_role: rækkesikkerhedspolicyen kræver med vilje, at en cafeteria-booking oprettet udefra starter som `afventer`. Konsekvensen er, at policyens regler ikke gælder for denne vej, og at de derfor håndhæves i koden i stedet — se `features/lokalebooking/admin-opret.ts`.
- **Bookeren får én samlet mail**, ikke én pr. dato. Tyve enslydende mails om den samme aftale ville blive læst som en fejl. Det samme gælder, når en hel serie aflyses.

I adminlisten er en booking i en serie mærket med seriens omfang, og annulleringen spørger, hvad den skal ramme: **kun den ene dato**, så resten af rækken bliver stående, eller **hele serien** på én gang. Der slettes ikke noget — status bliver `aflyst`, ligesom for enkeltbookinger, og sporet bliver stående i listen.

### Bookingoplysninger er offentlige i kalenderen

Ugekalenderen på de offentlige ruter viser **formål, hold, navn og mobil** på den, der har booket. Siden kræver ikke login.

**E-mailadressen er ikke med.** Navn og mobil er nok til at fange den, der har lokalet, mens en mailadresse på en offentlig side er det, adressehøstere leder efter. Adressen hentes slet ikke fra databasen til den offentlige side — den står altså hverken i teksten, i en `title` eller i sidens data. At skjule den i en `title` ville ikke have hjulpet: attributten ligger i kildekoden og kan læses lige så let som alt andet.

Adressen gemmes og bruges uændret server-side til kvitteringer, notifikationer og godkendelsesflowet. Den forlader bare aldrig serveren mod browseren.

Det er en bevidst beslutning truffet af klubben, så trænere kan se i kalenderen, hvem der har lokalet, uden først at logge ind. Det er ikke sådan modulet blev bygget: oprindeligt viste kalenderen kun "Optaget" og "Afventer", og den læste viewet `lokale_optagethed` netop for at kontaktoplysninger ikke kunne slippe ud.

Konsekvensen skal stå tydeligt, fordi den er let at overse: **enhver med adressen kan se klubmedlemmers kontaktoplysninger.** Iframen bag Trænerlogin er ingen spærre — det har den aldrig været, og det er samme grund til, at bookingreglerne ligger i databasen.

Læsningen sker med service_role fra serverkoden, ikke med anon-nøglen. Det er med vilje den strammere af to veje: udvidede vi i stedet viewet, kunne enhver med anon-nøglen hente hele bookingtabellens persondata direkte fra API'et. Nu er det kun vores egen serverkode, der kan hente dem, og dermed kun vores egen kode, der bestemmer hvad der vises.

Skal beslutningen laves om, er vejen tilbage kort: `features/lokalebooking/optagethed.ts` skal læse viewet frem for tabellen. Resten kan blive stående.

Kontrollerne i `features/lokalebooking/` er derfor til for brugerens skyld: de giver en forståelig besked frem for en rå databasefejl, og de gør det muligt at tegne kalenderen. De to sæt regler skal holdes i takt, og enhver ændring i det ene sted skal spejles i det andet.

Fordi anon ikke kan læse rækken tilbage, genererer serverkoden selv bookingens UUID og sender det med ved oprettelsen. Id'et skal bruges til links i de mails, modulet senere sender.

Spam-forsvar: et skjult honeypot-felt og en tælling af forsøg pr. IP-adresse. Kun en saltet hash af adressen gemmes, aldrig adressen selv, og rækkerne ryddes efter et døgn. Grænsen er sat højere end funktionens default, fordi klubbens medlemmer booker fra samme net. Mangler `BOOKING_IP_SALT`, afvises alle bookinger.

Nye kolonner, som brugeren skal kunne udfylde, skal både oprettes i skemaet og tilføjes i `grant insert`-listen. Glemmes det sidste, fejler oprettelsen med en rettighedsfejl.

### Mails

Mails sendes med Resend fra et domæne, der er verificeret der. De vigtigste mails:

1. **Kvittering til bookeren** ved oprettelse — bekræftet med det samme for mødelokalet, "afventer godkendelse" for cafeteriet
2. **Notifikation til den lokaleansvarlige** ved en cafeteria-booking, med et godkend- og et afvis-link
3. **Svar til bookeren**, når nogen har taget stilling — ved et afslag med begrundelsen, hvis der blev skrevet en. Afvisning kræver ikke en begrundelse, men den kan gives
4. **Annullering**: til bookeren, når klubben eller bookeren selv annullerer, og til den lokaleansvarlige, når bookeren selv annullerer en cafeteria-booking — med bookerens begrundelse

Reply-To er den lokaleansvarlige, hvor der findes en. For cafeteriet er det `cafeteria@vejleboldklub.dk`, og det betyder mest på svarmailen: det er der, en træner kan få et afslag og have brug for at spørge hvorfor. Mødelokalet har ingen ansvarlig og bliver aldrig afvist; dets mails har ingen Reply-To, og de lover derfor heller ikke, at man kan svare. Notifikationen til den ansvarlige har bookeren som Reply-To, så et spørgsmål kan stilles direkte, før der tages stilling.

**Ingen mail må kunne vælte det, den handler om.** En booking, der er skrevet i databasen, står, selv om mailserveren er nede — afsendelsen logger og går videre. Det samme gælder en beslutning: den er truffet, når den står i databasen, uanset om svaret nåede frem.

Links i mails er absolutte og bygges ud fra den forespørgsel, mailen udspringer af, så et preview-deployment laver links til sig selv. `APP_BASE_URL` kan sættes, hvis de altid skal pege ét bestemt sted hen.

### Godkendelse fra et mail-link

Linket viser en side; først et tryk på siden udfører beslutningen. Opdelingen er ikke pynt: mailklienter og sikkerhedsfiltre henter links på forhånd for at tjekke dem, og var beslutningen knyttet til selve linket, kunne en booking blive godkendt, uden at et menneske havde set den.

Tokenet i adressen er adgangen — 256 tilfældige bit, hvoraf kun hashen gemmes. Der er ingen login-kontrol på ruten, og det er meningen: den cafeteriaansvarlige skal kunne trykke fra sin telefon.

Et token kan kun føre til én beslutning. Det er betingelsen `status = 'afventer'` på opdateringen, der sikrer det — ikke et slettet token. Hashen bliver med vilje stående, så et gensyn med mailen kan vise "bookingen er allerede godkendt" frem for "ukendt link".

`slet_token_hash` bruges til afvisningslinket. Kolonnen var oprindeligt tænkt til bookerens eget slettelink, og de to kan ikke dele kolonne: afvisningslinket sendes til den cafeteriaansvarlige, slettelinket ville gå til bookeren. Skal bookeren en dag kunne slette selv, kræver det en ny kolonne.

### Bookerens egen annullering fra kalenderen

Den, der har booket, kan selv annullere en kommende booking ved at klikke på den i den offentlige kalender. Der er intet login, så beviset er den **e-mailadresse, bookingen blev lavet med** — den står ikke i kalenderen og forlader aldrig serveren. Booking-id'et står derimod i sidens data, og hvert forsøg tælles derfor pr. IP i samme spand som oprettelser, så adressen ikke kan gættes. En forkert mail, et forkert lokale og et ukendt id giver samme svar.

- **Mødelokalet** annulleres uden begrundelse.
- **Cafeteriet** kræver en begrundelse. Den gemmes i `aflysningsgrund` og sendes til `cafeteria@vejleboldklub.dk` med bookeren som Reply-To.
- **Bookeren** får i begge tilfælde en kvittering på mail. Teksten siger, at bookeren selv har annulleret — ikke klubben — og hvad man skal gøre, hvis det ikke passer.

Annulleringen skrives med service_role fra `features/lokalebooking/egen-aflysning.ts`. Status bliver `aflyst` som ved klubbens annullering, men med `besluttet_af = 'booker'`, så adminlisten kan vise forskellen og begrundelsen. Kun bookinger, der ikke er begyndt, kan annulleres.

Databasefunktionen `slet_egen_booking` bruges ikke. Fordi id'et nu står i kalenderen, ville anons ret til at kalde den være et orakel uden forsøgstælling, og retten er derfor taget fra anon. Ændringerne i databasen ligger i `supabase/lokalebooking-egen-aflysning.sql`.

Endnu ikke bygget: svarheaderne der tillader indlejring fra klubbens domæne.

## 7a. VEO-booking

Klubbens to VEO-kameraer bookes af trænerne. Modulet bygger på Jan Neergaards prototype og erstatter den.

Ruter, begge uden for adminlayoutet og kun indlejret bag Trænerlogin:

- `/veobooking` — trænernes side, vist i en iframe på klubbens hjemmeside bag Trænerlogin. Siden vises kun indlejret på vejleboldklub.dk (frame-ancestors + Sec-Fetch-Dest) eller for en VBAdmin-bruger med adgang til VEO-booking. Åbnes linket direkte, vises en henvisning til Trænerlogin. Det er en spærre mod at dele og åbne linket, ikke et login: se `features/veobooking/kun-traenerlogin.ts`. Booking, ret, slet og import af et helt kampprogram kopieret fra KampKlar på mit.dbu.
- `/veobooking/kalender` — kalender kun til at se, delt i trænernes lukkede Facebook-gruppe. Bag Trænerlogin på samme måde som bookingsiden.

Holdansvarlige (fra 30.12.2026, `supabase/veobooking-ansvarlige.sql`, `features/veobooking/traener.ts`):

- I Admin > VEO-booking > Hold sættes en eller flere ansvarlige pr. hold (navn, mail, mobil, flere hold pr. person, tabellen `veo_ansvarlige`). Kun holdets ansvarlige kan booke, rette, slette og vælge "Skal ikke bruge VEO" på trænersiden. Et hold uden ansvarlig kan kun bookes fra Admin. Admin med adgang til VEO-booking kan alt.
- Den ansvarlige logger ind på trænersiden med sin mail og en 6-cifret kode sendt på mail (`veo_koder`, kun hash, gælder 60 min, højst 5 forsøg pr. kode, 10 forkerte forsøg og 5 koder pr. mail i timen, plus IP-grænsen). Svaret er det samme, uanset om mailen står på listen. Bagefter husker cookien `veo_traener` (HttpOnly, Secure, SameSite=Lax, 180 dage, kun hash i `veo_sessioner`) browseren. Iframen hentes fra admin.vejleboldklub.dk, altså samme site som www.vejleboldklub.dk, så cookien virker også i Safari.
- Reglen håndhæves på serveren i hver handling (`hvem()` og `maaRette()`), ikke kun ved at skjule knapper.
- Mobilnumre på bookinger vises kun for indloggede ansvarlige og Admin.

Regler:

- Der bookes en tid, ikke et bestemt kamera. Er begge kameraer optaget, går holdene forrest i den rækkefølge, der er sat i Admin (fra 30.12.2026: C-Ligaen Kvinder, Serie 1 Kvinder, U17 Piger, U15 Piger og ned til U6 Piger), derefter den ældste booking. Fortrinsretten gælder kun for bookinger lavet mindst `frist_dage` (standard 4, rettes i Admin, tabellen `veo_indstillinger`) før kampdagen. Senere bookinger går ikke foran nogen og står i den rækkefølge, de blev lavet, efter dem med fortrinsret. Flyttes en booking til en anden dato, tæller den som ny (`oprettet` sættes til nu). Resten står på venteliste. Pladserne gemmes ikke, men regnes ud af listen hver gang, så den næste rykker op, når en booking slettes. Der er derfor ingen udelukkelsesregel i databasen.
- Ved en udekamp er kameraet væk i transporttiden. Bookingen gemmer både kameraets tid og kampens tid.
- Alle på trænersiden kan rette og slette alle bookinger. Sletning er blød (`slettet`), og kan fortrydes i et kvarter.
- Rykker en ændring (booking, rettelse, sletning, fortrydelse, import) en anden bestiller på eller af ventelisten, får vedkommende en mail (`features/veobooking/mail.ts`, sendt med `after()` efter svaret). Den, der laver ændringen, får ingen. Ændringer i Admin af holdlisten eller fristen sender ingen mails.
- Admin: `/admin/veobooking` er kalenderen med alle bookinger og bestillerens mail, hvor klubben kan oprette, rette og aflyse. `/admin/veobooking/hold` har listen "Prioritering", hvor hvert hold står to gange, hjemme og ude (`veo_hold.rang_hjemme`/`rang_ude`, i koden "<hold>" og "ude:<hold>", se `rangListe`/`holdRang` i `koe.ts`), og holdene med fluebenet "Vis kampe automatisk" (`veo_hold.vis_kampe`), oprettelse og sletning af hold. Alle hold på listen kan booke (`kan_booke` bruges ikke længere). `/admin/veobooking/indstillinger` har fristen, svaradressen til mails (`svar_til`), linket til kalenderen på hjemmesiden med "Kopiér link" (`kalender_link`) og "Hent kampe nu". Undermenu i `app/admin/veobooking/faner.tsx`. Modulnøgle `veobooking`. Ændringer gælder med det samme, også for eksisterende bookinger. Et slettet hold kan ikke vælges, og dets bookinger kommer bagerst i køen. Kan tabellen ikke læses, bruges standardlisten i `koe.ts`. Skemaet ligger i `supabase/veobooking-hold.sql`.

Persondata: trænersiden viser navn og mobil på den, der har booket, så holdene kan finde hinanden. Kalenderen henter dem slet ikke fra databasen. Bestillerens mail gemmes (`veo_bookinger.email`, krævet ved nye bookinger) og bruges kun til mails om ventelisten. Den sendes aldrig til trænersiden eller kalenderen, kun til Admin. Klubbens hjemmeside fortæller ikke iframen, hvem der er logget ind, så navn, mobil og mail huskes i stedet i brugerens egen browser.

Al læsning og skrivning sker med service_role fra `features/veobooking/`. Tabellen `veo_bookinger` har rækkesikkerhed uden policies, så anon-nøglen intet kan. Handlingerne kontrollerer selv alt input og tælles pr. IP i en spand for sig. Skemaet ligger i `supabase/veobooking.sql`, `supabase/veobooking-hold.sql` og `supabase/veobooking-udvidelse.sql` (mail, frist, kan_booke, nye holdnavne) og `supabase/veobooking-kampe.sql` (kampe fra DBU, svaradresse, link) , `supabase/veobooking-kameratid.sql` (kameraets tid før/efter kampen: hjemme 30/30 min, ude 180/180 min, sættes i Admin, gælder nye bookinger) og `supabase/veobooking-fravalg.sql` ("Skal ikke bruge VEO" på en kamp, kan fortrydes; skjuler kampen fra kalender og liste) og `supabase/veobooking-manuelle-kampe.sql` (kampe skrevet ind i Admin, `manuel`, `kl_slut`, `vis_altid`, `mulig_dublet`). Nattens hentning rører ikke manuelle kampe, men lægger dem sammen med en DBU-kamp med samme hold, dato, sted, modstander og højst 60 min forskel (booking og fravalg følger med); er den usikker, sættes `mulig_dublet`, og Admin afgør det nederst på Kalender. Bookinger uden kamp kobles på samme måde til en DBU-kamp.

Kampe fra DBU: `features/veobooking/dbu.ts` henter klubbens kampprogram fra dbujylland.dk (klub 681, offentlig side, tilladt efter robots.txt; DBU har intet åbent API) og knytter kampene til VBAdmins hold ud fra rækkens navn (`holdFor`). Indendørs/futsal og drengehold springes over. `features/veobooking/kampsync.ts` gemmer dem i `veo_kampe` med DBU's nøgle (kampnr_pulje). Vercel Cron kalder `/api/veo-kampe` hver nat (vercel.json, kl. 02 UTC); er `CRON_SECRET` sat, kræves den, og hentningen kører højst hver tiende minut. En booking lavet fra en kamp får `kamp_id`. Flytter DBU kampen, flyttes bookingen lige så meget (transporttid bevares), og bestilleren får mail. Forsvinder en kommende kamp fra kampprogrammet, markeres den `forsvundet`, og bestilleren får besked én gang; bookingen slettes ikke. Hold med "Vis kampe i kalender" får deres ubookede kampe vist i kalenderen som "+ Book", der fylder formularen ud. "Indsæt et helt kampprogram" fra KampKlar er fjernet.

Kampe fra banebookingen (KlubOffice): `features/veobooking/banebooking.ts` læser to offentlige sider på vejleboldklub.dk: `/det-sker-i-vb-parken/vb-parken-en-uge-frem/` og en skjult side, hvis adresse kun står i Admin > VEO-booking > Indstillinger (`veo_indstillinger.banebooking_side`), da koden er offentlig. Skriv aldrig adressen i koden, commits, PR'er eller dokumentation. Siden er en skjult kopi (uden menupunkt og login) af Trænerlogins "VB Parken de næste 4 måneder", lavet med Kims accept 30.12.2026, så natten ikke skal logge ind. Siden må ikke slettes eller lukkes. Kun rækker med `data-matchid` er kampe (træning, kurser osv. har intet). Holdet findes som ved DBU (`holdFor`); alle er hjemmekampe i VB Parken. Kampe for samme hold samme dag med højst en time imellem samles til ét "Stævne, n kampe". Gemmes i `veo_kampe` med `kilde = 'banebooking'` og id `bb-<matchid>` (`supabase/veobooking-banebooking.sql`). Dubletkontrol: samme hold og dag og højst en time fra en DBU-hjemmekamp = DBU's gælder (en gemt banebooking-kamp lægges sammen: booking og fravalg flyttes, rækken står som `mulig_dublet = 'samme:<dbu-id>'` og forsvundet, så den ikke kommer igen). Samme hold og dag ellers: `mulig_dublet`, og Admin afgør det under "Mulige dubletter". Flyttes en kamp i banebookingen, flyttes bookingen som ved DBU. Konflikter og fejl (en flyttet booking ryger på venteliste, en booking kan ikke flyttes, en kamp forsvinder, en kilde kan ikke hentes) mailes til svaradressen (veo.booking@) og holdets ansvarlige (`mailVeoAnsvarlige`).

Afsender for VEO-mails (koder, kvitteringer, konflikter): `veo.booking@vejleboldklub.dk`, når `VEO_SMTP_USER` og `VEO_SMTP_PASS` er sat i Vercel (samme SMTP_HOST/PORT som booking@). Mangler de, sendes fra booking@ som før (`konto: "veo"` i `sendMail`, `veoKonto()` i mail-smtp.ts). Lokalebooking bruger altid booking@. VEO-adressen (svaradressen) får cc på alle VEO-mails til bestillere, ikke på login-koden (Kim 31.12.2026). Variablerne er sat i Vercel 31.12.2026; en ændring i dem virker først efter et nyt deploy.

## 8. Airtable

Airtable kan senere anvendes som database til administrative moduler, blandt andet:

- brugere, roller og rettigheder
- cafeteria og kassesystem
- varer, kategorier og priser
- lager
- salg og betalingsformer
- dagsafslutninger og rapporter

Airtable-integrationer skal ligge bag serverkode. API-nøgler eller andre legitimationsoplysninger må aldrig sendes til browseren eller gemmes i repositoryet.

Airtable må **ikke** anvendes som datakilde til lokalebooking. Modulet bruger Supabase, ligesom baneplanen. Begrundelsen er, at bookinger skal håndhæve regler, som kun en database kan garantere — særligt at dobbeltbooking er umulig, hvilket kræver en udelukkelsesregel på tabellen, ikke en kontrol i applikationen. Dertil kommer, at endnu en datakilde ville betyde endnu et integrationslag og endnu en nøgle at beskytte.

## 9. Hosting, deployment og miljøer

- Vercel er projektets hosting- og deploymentplatform.
- Pull requests skal så vidt muligt have et Vercel Preview Deployment.
- `main` repræsenterer production-koden.
- Production-deployment skal ske fra en godkendt ændring på `main`.
- Miljøspecifik konfiguration og hemmeligheder gemmes som miljøvariabler i Vercel.
- Der må ikke hardcodes production-URL'er, tokens, adgangskoder eller andre miljøspecifikke værdier i koden.
- Miljøvariabler skal valideres server-side og dokumenteres med ufølsomme navne og beskrivelser, eksempelvis i `.env.example`, når de indføres.

## 10. Designprincipper

Brugerfladen skal være:

- moderne, enkel og professionel
- lys og overskuelig
- konsekvent på tværs af moduler
- responsiv og mobile first
- tilgængelig med tastatur og relevante hjælpetekster

Faste designvalg:

- skrifttype: **Roboto**
- primære farver: rød, hvid og mørkegrå
- meget lys grå kan bruges til flader og afgrænsning
- VB-rød anvendes som accentfarve, ikke som støjende heldækkende standard
- **Times New Roman og andre serif-skrifttyper må ikke anvendes**
- korrekt VB-logo skal anvendes som et eksisterende aktiv; der må ikke opfindes eller AI-genereres et nyt logo

Layoutet skal fungere på mobil, tablet og desktop uden utilsigtet vandret scrolling i adminfladen. Interaktive elementer skal have tydelige fokusmarkeringer og tilstrækkelige klikflader.

## 11. Kode- og mappestruktur

Projektet skal følge en tydelig, domæneorienteret struktur. Den konkrete struktur kan udvikle sig, men følgende ansvar skal holdes adskilt:

- `app/`: routes, layouts og route-specifik sammensætning
- `components/`: genbrugelige UI-komponenter
- `features/` eller tilsvarende: modulspecifik funktionalitet og domænelogik
- `lib/`: fælles serverfunktioner, klientuafhængige hjælpefunktioner og integrationer
- `types/`: delte TypeScript-typer, når de ikke naturligt hører til et enkelt modul
- `public/`: statiske, offentlige aktiver

Regler:

- Undgå store monolitiske komponenter.
- Del ikke kode op alene for opdelingens skyld; komponenter skal have et klart ansvar.
- Genbrug eksisterende komponenter og mønstre, før nye varianter oprettes.
- Fælles designværdier og UI-mønstre skal være konsistente.
- Domænelogik må ikke skjules i præsentationskomponenter.
- Offentlige sider — baneplaner og lokalebooking — må ikke være afhængige af adminlayoutet. De vises i en iframe, hvor klubbens CMS leverer logo og overskrift, og de må derfor heller ikke tegne klubbens header selv.

## 12. TypeScript-regler

- TypeScript skal køre i strict mode.
- Undgå `any`. Hvis det undtagelsesvist er nødvendigt, skal det begrundes lokalt og afgrænses.
- Ukendte eksterne data behandles som `unknown` og valideres ved systemgrænsen.
- Datatyper skal afspejle domænet og ikke blot UI'et.
- Der må ikke bruges type assertions til at skjule reelle typefejl.
- Delte typer placeres tæt på det domæne, der ejer dem.
- Server-only data og hemmeligheder må ikke importeres i Client Components.
- Nye ændringer må ikke efterlade TypeScript-fejl.

## 13. Sikkerhed og hemmeligheder

Følgende må aldrig committes:

- API-nøgler
- adgangskoder
- personlige access tokens
- sessionshemmeligheder
- private nøgler
- produktionsdata med personoplysninger

Hemmeligheder gemmes som miljøvariabler i Vercel og bruges kun server-side. Alt input, der kommer ind i systemet, skal valideres, før det anvendes eller gemmes.

Dependencies skal holdes opdaterede, især når der offentliggøres sikkerhedsrettelser til Next.js, React eller andre centrale pakker.

## 14. Branch- og pull request-arbejdsgang

- Der arbejdes aldrig direkte på `main`.
- Hver afgrænset ændring udføres på en ny, beskrivende branch.
- Branches bør følge mønstret `agent/<kort-beskrivende-navn>` for Codex-arbejde.
- Commits skal være små, logiske og have præcise beskeder.
- Én pull request skal have ét tydeligt formål.
- Pull request-beskrivelsen skal forklare ændringen, begrundelsen, bruger-/udviklerpåvirkningen og den udførte validering.
- Agenter må kun merge til `main` på de betingelser, der står under "Merge foretaget af en agent" nedenfor. Ellers foretages merge efter menneskelig gennemgang og godkendelse.
- Urelaterede ændringer må ikke blandes ind i samme pull request.

### Merge foretaget af en agent

Klubbens ansvarlige har givet en agent (Claude Code) lov til selv at merge sine pull requests. Det er en bevidst fravigelse af den tidligere regel om, at kun et menneske måtte merge. Betingelserne er:

1. Arbejdet sker stadig på en branch, og der oprettes en pull request med en beskrivelse som ovenfor.
2. Først når TypeScript-kontrol, lint og production build er bestået, **og** Vercel Preview Deployment er grøn, må agenten merge til `main`. Det sker som squash-merge.
3. **Undtagelse:** Indeholder pull requesten en SQL-migration, må den ikke merges, før migrationen er kørt i Supabase. Agenten giver da besked og stopper. Begrundelsen er, at koden kan afhænge af tabeller og kolonner, som først findes efter migrationen, og en deploy før den kan tage offentlige sider ned.
4. Efter merge venter agenten på production-deploymentet, kontrollerer at de berørte sider svarer, og skriver kort, hvad der er gået live.

Andre agenter, fx Codex, er ikke omfattet. For dem gælder fortsat, at merge kræver menneskelig gennemgang og godkendelse.

## 15. Kvalitetskontrol før merge

Før en pull request kan merges, skal relevante kontroller være bestået:

- installation af dependencies
- lint
- TypeScript-kontrol
- production build
- relevante automatiske tests, når de findes
- manuel kontrol af påvirkede brugerflows
- responsiv kontrol på relevante skærmstørrelser ved UI-ændringer
- Vercel Preview Deployment, når det er muligt

Kendte kritiske eller høje sikkerhedsproblemer i centrale dependencies skal afklares eller rettes før merge. Sikkerhedsopdateringer må ikke ignoreres alene, fordi applikationen stadig bygger.

Hvis en kontrol ikke kan køres, skal årsagen og risikoen dokumenteres tydeligt i pull requesten.

## 16. Beskyttelse af eksisterende produktion

Repositoryet `VejleBoldklub/Baneplan_VBParken` er den nuværende produktionsløsning og må ikke ændres, flyttes eller afhængiggøres af VBAdmin, før den nye løsning er færdig, testet og udtrykkeligt godkendt til overgang.

Udvikling i `VBAdmin` må ikke afbryde den nuværende offentlige baneplan. En senere migrering skal planlægges særskilt og have en dokumenteret tilbagefaldsplan.

## 17. Udviklingsprincip

Udviklingen foregår **ét modul og én afgrænset ændring ad gangen**.

- Fundamentet færdiggøres før avancerede moduler.
- Et modul skal være stabilt og godkendt, før næste større modul påbegyndes.
- Nye idéer udvider ikke automatisk en igangværende opgaves scope.
- Der bygges ikke spekulative funktioner “til senere”, medmindre deres struktur er nødvendig nu.
- Der må ikke opfindes datamodeller, integrationer eller brugerflows uden en konkret, godkendt opgave.

## 18. Definition of Done

En ændring er først færdig, når:

1. Det aftalte scope er implementeret uden urelaterede ændringer.
2. Koden følger dette dokument og projektets eksisterende mønstre.
3. UI'et er responsivt og tilgængeligt, hvis ændringen påvirker brugerfladen.
4. Fejltilstande og tomme tilstande er håndteret relevant.
5. Ingen hemmeligheder eller følsomme data er tilføjet repositoryet.
6. Lint, TypeScript-kontrol, build og relevante tests er bestået.
7. Kendte relevante sikkerhedsadvarsler er håndteret eller dokumenteret.
8. Dokumentation er opdateret, når adfærd, opsætning eller arkitektur ændres.
9. Pull requesten er gennemgået og godkendt af et menneske — eller, for en agent med lov til at merge, opfylder betingelserne under "Merge foretaget af en agent" i afsnit 14.
10. Ingen agent har merget ændringen til `main` uden for disse betingelser.

## 19. Roadmap

### Fase 1 — Fundament

- stabil Next.js-, TypeScript- og Tailwind-struktur
- fælles design og responsiv navigation
- dashboard med modulkort
- Vercel-deployment og sikker branch-/PR-proces
- projektregler og dokumentation

### Fase 2 — Baneplan

- integration af den eksisterende visuelle baneplan i VBAdmin
- permanente offentlige ruter for Efterår / Forår og Vinter
- redigerbare sæsontitler
- "kopiér live til kladde"-funktion, så redigering altid sker i en afgrænset sandkasse
- validering, preview og kontrolleret publicering af kladden til den offentlige, faste rute
- historik over tidligere live-versioner ved publicering

### Fase 3 — Lokalebooking

Modulet erstatter den nuværende SuperSaaS-baserede rumbooking. Der migreres ingen historik fra SuperSaaS.

- Supabase som datakilde, med dobbeltbooking forhindret af en udelukkelsesregel i databasen
- to bookbare ressourcer: mødelokale og cafeteria, med hver sine regler for godkendelse
- offentlig, indlejringsegnet rute til brug i en iframe på klubbens hjemmeside, adskilt fra adminfladen
- den offentlige rute skal kunne oprette bookinger, ikke kun læse. Det sker med en anon-nøgle bag rækkesikkerhed, adskilt fra adminfladens service_role-klient
- godkendelsesflow for cafeteria, både fra adminfladen og fra et link i en notifikationsmail
- e-mail som eneste identitetsmekanisme indtil videre. Sporing af hvem der booker via DBU-login er udskudt, indtil adgangen til DBU's API er afklaret

### Fase 4 — Historik

- registrering af publiceringer og ændringer
- tydelig revisionshistorik
- sikker mulighed for at gendanne tidligere versioner

### Fase 5 — Administration

- brugere, roller og rettigheder
- systemindstillinger
- senere Airtable-understøttelse til administrative data
- forberedelse til cafeteria og andre godkendte moduler
