"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { afgoerViaId, aflysSerieViaId, aflysViaId } from "./beslutning";
import { tjekFelter, tomTilNull } from "./felter";
import type { BeslutResultat } from "./types";

// Godkendelse og afvisning fra adminfladen.
//
// Filen er et lag omkring beslutning.ts og gør tre ting: kontrollerer adgangen,
// kontrollerer det indtastede, og beder siden om at blive gengivet igen. Selve
// opdateringen og mailen til bookeren ligger i beslutning.ts, fordi mail-linket
// skal gøre nøjagtig det samme — kun besluttet_af er forskelligt.
//
// Begge handlinger kontrollerer selv, at kaldet kommer fra en indlogget
// administrator. Begrundelsen står i admin-auth.ts — kort: en server action er et
// endepunkt, der kan rammes fra enhver rute, også de offentlige, så det er ikke
// nok at proxy.ts beskytter /admin.

const ADMIN_STI = "/admin/lokalebooking";

const AFVISNING_MAKS = 500;

// Id'et kommer fra klienten og bruges i en forespørgsel. PostgREST afviser en
// ugyldig uuid med en databasefejl, men så ville en tastefejl blive logget som om
// noget var i stykker. Formen tjekkes derfor først.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const IKKE_ADMIN =
  "Du er ikke logget ind som administrator længere. Genindlæs siden og prøv igen.";
const GENERISK = "Handlingen kunne ikke gennemføres. Prøv igen.";

export async function godkendBooking(id: string): Promise<BeslutResultat> {
  if (!(await kraevAdgang("lokalebooking"))) {
    console.error("Afvist forsøg på at godkende en booking uden gyldig admin-adgang.");
    return { ok: false, fejl: IKKE_ADMIN };
  }

  if (!UUID.test(id)) {
    return { ok: false, fejl: GENERISK };
  }

  const svar = await afgoerViaId(id, "godkend", null);

  // Siden gengives igen, uanset udfaldet. Er bookingen allerede behandlet, er det
  // netop listen, der er forældet, og den skal opdateres for at vise hvorfor.
  revalidatePath(ADMIN_STI);

  return svar;
}

// Annullering af en booking, klubben tager tilbage — uanset om den afventer eller
// allerede er bekræftet, og uanset lokale.
//
// Ingen begrundelse. Afvisning har et felt til en, fordi den er svaret på en
// forespørgsel, men heller ikke dér er det et krav. En annullering har slet ikke
// noget felt: den sker typisk, fordi klubben selv skal bruge lokalet, og
// afvisningsgrund hører til et afslag. Har bookeren brug for en forklaring, er
// Reply-To i mailen vejen — den peger på den lokaleansvarlige.
export async function annullerBooking(id: string): Promise<BeslutResultat> {
  if (!(await kraevAdgang("lokalebooking"))) {
    console.error("Afvist forsøg på at annullere en booking uden gyldig admin-adgang.");
    return { ok: false, fejl: IKKE_ADMIN };
  }

  if (!UUID.test(id)) {
    return { ok: false, fejl: GENERISK };
  }

  const svar = await aflysViaId(id);

  revalidatePath(ADMIN_STI);

  return svar;
}

// Grunden er VALGFRI. Er feltet tomt, gemmes null, og bookeren får den samme
// generiske afslagstekst som hidtil — mail-teksten har altid kunnet klare et
// afslag uden begrundelse, det var kun de to indgange, der krævede et udfyldt
// felt.
//
// Valget er klubbens: de fleste afslag har den samme banale årsag, og et påkrævet
// felt bliver i praksis udfyldt med et ord, der intet siger. Skal der forklares
// noget, skal det stå der, fordi den der afviser mener det — ikke fordi knappen
// ellers er grå.
//
// Tom streng normaliseres til null, ikke til "". "Ikke udfyldt" skal kun have én
// repræsentation i databasen, og resten af koden tjekker på null.
export async function afvisBooking(id: string, grund: string): Promise<BeslutResultat> {
  if (!(await kraevAdgang("lokalebooking"))) {
    console.error("Afvist forsøg på at afvise en booking uden gyldig admin-adgang.");
    return { ok: false, fejl: IKKE_ADMIN };
  }

  if (!UUID.test(id)) {
    return { ok: false, fejl: GENERISK };
  }

  const renGrund = grund.trim();

  if (renGrund.length > AFVISNING_MAKS) {
    return { ok: false, fejl: `Begrundelsen må højst være ${AFVISNING_MAKS} tegn.` };
  }

  const svar = await afgoerViaId(id, "afvis", renGrund === "" ? null : renGrund);

  // Bemærk hvad afvisningen også gør: udelukkelsesreglen dækker kun afventende og
  // bekræftede bookinger, så tidsrummet bliver ledigt i samme øjeblik. Den
  // offentlige side hentes altid på ny og viser det med det samme — derfor er der
  // ingen revalidering af den her.
  revalidatePath(ADMIN_STI);

  return svar;
}

// Aflysning af en hel serie på én gang.
//
// Egen handling frem for et flag på annullerBooking. De to gør forskellige ting i
// forskelligt omfang, og en knap, der kan aflyse tolv bookinger, skal ikke kunne
// forveksles med en, der aflyser én — hverken i brugerfladen eller her.
//
// Bookeren får én samlet mail om hele serien; det sker inde i aflysSerieViaId,
// sammen med opdateringen.
export async function annullerSerie(serieId: string): Promise<BeslutResultat> {
  if (!(await kraevAdgang("lokalebooking"))) {
    console.error("Afvist forsøg på at aflyse en serie uden gyldig admin-adgang.");
    return { ok: false, fejl: IKKE_ADMIN };
  }

  if (!UUID.test(serieId)) {
    return { ok: false, fejl: GENERISK };
  }

  const svar = await aflysSerieViaId(serieId);

  revalidatePath(ADMIN_STI);

  return svar;
}

// Ret bookerens kontaktoplysninger (navn, mail, mobil, hold).
//
// Bookingsiden husker oplysningerne i browseren, fordi klubbens Trænerlogin ikke
// fortæller, hvem man er. Har nogen skrevet forkert, eller skal en booking stå på
// en anden, rettes det her. Ingen mail: det er en rettelse, ikke en ny aftale.
//
// Hører bookingen til en serie, kan rettelsen gælde hele serien. Det er som regel
// det, man vil, da en serie har én booker.
export async function retKontakt(
  id: string,
  felter: { navn: string; email: string; mobil: string; hold: string },
  helSerie: boolean
): Promise<BeslutResultat> {
  if (!(await kraevAdgang("lokalebooking"))) {
    console.error("Afvist forsøg på at rette kontakt uden gyldig admin-adgang.");
    return { ok: false, fejl: IKKE_ADMIN };
  }

  if (!UUID.test(id)) {
    return { ok: false, fejl: GENERISK };
  }

  const v = {
    navn: felter.navn.trim(),
    email: felter.email.trim(),
    mobil: felter.mobil.trim(),
    hold: felter.hold.trim(),
  };
  // Formålet røres ikke, så det sendes som et gyldigt fyld til den fælles kontrol.
  const fejl = tjekFelter({ ...v, formaal: "x", besked: "" });
  if (fejl.length > 0) return { ok: false, fejl: fejl.join(" ") };

  const nye = { navn: v.navn, email: v.email, mobil: v.mobil, hold: tomTilNull(v.hold) };

  let serieId: string | null = null;
  if (helSerie) {
    const { data, error } = await supabaseAdmin
      .from("lokale_bookinger")
      .select("serie_id")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("Kunne ikke slå bookingen op ved rettelse af kontakt:", error);
      return { ok: false, fejl: GENERISK };
    }
    serieId = (data?.serie_id as string | null) ?? null;
  }

  const forespoergsel = supabaseAdmin.from("lokale_bookinger").update(nye);
  const { error } = serieId
    ? await forespoergsel.eq("serie_id", serieId)
    : await forespoergsel.eq("id", id);

  if (error) {
    console.error("Kunne ikke rette kontaktoplysninger:", error);
    return { ok: false, fejl: GENERISK };
  }

  revalidatePath(ADMIN_STI);
  return { ok: true };
}
