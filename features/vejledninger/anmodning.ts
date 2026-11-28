"use server";

import { ipHash, ManglerSalt } from "@/features/lokalebooking/ip";
import { appBaseUrl } from "@/lib/base-url";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabasePublic } from "@/lib/supabase-public";
import { sendNyAnmodning } from "./anmodning-mails";
import type { AnmodningData } from "./anmodning-typer";
import { hentPubliceretGuide } from "./data";
import { tjekVaerdi } from "./handlinger";
import type { Svar } from "./typer";

// En træner sender en anmodning fra et "send-anmodning"-trin.
//
// Handlingen kaldes fra den offentlige side og kræver ikke login. Den stoler
// derfor ikke på noget fra browseren ud over selve værdierne:
//
//   - vejledningen slås op igen og skal være publiceret
//   - trinet skal findes og være et send-anmodning-trin
//   - kun felter, vejledningen selv har, gemmes — og de kontrolleres efter type
//   - et skjult felt (honeypot) og en tælling pr. IP holder robotter ude, som
//     på lokalebookingen. Tællingen deler spand med bookingerne; begge er
//     sjældne handlinger fra de samme trænere.
//
// Tabellen guide_anmodninger har ingen policies for anon. Skrivningen sker med
// service_role herfra, efter kontrollerne.

const MAKS_FORSOEG_PR_TIME = 10;
const GENERISK = "Anmodningen kunne ikke sendes. Prøv igen, eller skriv til kampfordeleren.";
const MAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export async function sendAnmodning(
  slug: string,
  noegle: string,
  vaerdier: Record<string, string>,
  navn: string,
  mail: string,
  honeypot: string
): Promise<Svar> {
  // En robot får et ja og intet andet. Et nej ville lære den, hvilket felt der
  // afslørede den.
  if (typeof honeypot === "string" && honeypot.trim() !== "") return { ok: true };

  const rentNavn = typeof navn === "string" ? navn.trim() : "";
  const renMail = typeof mail === "string" ? mail.trim() : "";
  if (rentNavn.length < 2 || rentNavn.length > 120) return { ok: false, fejl: "Skriv dit navn." };
  if (!MAIL.test(renMail) || renMail.length > 200) return { ok: false, fejl: "Skriv en gyldig mailadresse." };
  if (typeof vaerdier !== "object" || vaerdier === null) return { ok: false, fejl: GENERISK };

  try {
    const { data: maaFortsaette, error } = await supabaseAdmin.rpc("registrer_bookingforsoeg", {
      p_ip_hash: await ipHash(),
      p_maks: MAKS_FORSOEG_PR_TIME,
    });
    if (error) {
      console.error("Kunne ikke registrere anmodningsforsøg:", error.message);
      return { ok: false, fejl: GENERISK };
    }
    if (maaFortsaette === false) {
      return { ok: false, fejl: "Der er sendt for mange anmodninger herfra. Prøv igen om en time." };
    }
  } catch (e) {
    if (e instanceof ManglerSalt) console.error(e.message);
    else console.error("Forsøgstælling fejlede:", e);
    return { ok: false, fejl: GENERISK };
  }

  const guide = await hentPubliceretGuide(supabasePublic(), String(slug));
  const trin = guide?.noder.find((n) => n.noegle === noegle);
  if (!guide || trin?.type !== "send-anmodning") return { ok: false, fejl: GENERISK };

  const data: AnmodningData = [];
  for (const f of guide.noder.flatMap((n) => (n.type === "input" ? n.felter : []))) {
    const vaerdi = typeof vaerdier[f.noegle] === "string" ? vaerdier[f.noegle].trim() : "";
    // Kun formen kontrolleres her, ikke om et påkrævet felt er udfyldt. Felter
    // på en gren, træneren ikke gik ad, er med vilje tomme; de påkrævede på
    // trænerens egen vej har browseren allerede krævet.
    const fejl = tjekVaerdi({ ...f, paakraevet: false }, vaerdi);
    if (fejl) return { ok: false, fejl };
    data.push({ noegle: f.noegle, label: f.label, type: f.type, vaerdi });
  }

  const { data: raekke, error } = await supabaseAdmin
    .from("guide_anmodninger")
    .insert({
      guide_id: guide.id,
      guide_titel: guide.titel,
      data,
      traener_navn: rentNavn,
      traener_mail: renMail,
    })
    .select("id")
    .single();

  if (error || !raekke) {
    console.error("Kunne ikke gemme anmodning:", error);
    return { ok: false, fejl: GENERISK };
  }

  await sendNyAnmodning({
    guideTitel: guide.titel,
    navn: rentNavn,
    mail: renMail,
    data,
    link: `${await appBaseUrl()}/admin/vejledninger/anmodninger#a-${raekke.id}`,
  });

  return { ok: true };
}
