import { sendViaResend } from "./mail-resend";
import { sendViaSmtp } from "./mail-smtp";
import type { Modul } from "@/lib/moduler";

// Afsendelse af mails.
//
// Modulet er transport og intet andet: hvad der står i mailene, ligger i
// mail-tekster.ts. Det er delt op, fordi teksterne ændres jævnligt, mens
// afsendelsen ikke gør.
//
// Selve forbindelsen ud af huset ligger i to filer, én pr. leverandør:
// mail-smtp.ts (One.com) og mail-resend.ts. Denne fil vælger mellem dem og er
// det eneste, resten af modulet kender. Opdelingen er der, fordi skiftet fra
// Resend til SMTP endnu ikke er afprøvet i produktion — se MAIL_TRANSPORT
// nedenfor.
//
// Ingen afsendelse må kunne vælte det, den handler om. Funktionerne her kaster
// derfor ikke — de returnerer et resultat og logger årsagen. En booking, der
// blev oprettet korrekt, skal stå, selv om kvitteringen ikke kunne sendes.

const STANDARD_AFSENDER = "Lokalebooking VB Parken <booking@vejleboldklub.dk>";

export type MailResultat = { ok: true; id: string | null } | { ok: false; grund: string };

export type Mail = {
  til: string;
  emne: string;
  html: string;
  tekst: string;
  // Sættes til den lokaleansvarlige, hvor der findes en. Uden den ville et svar
  // fra bookeren lande i afsenderpostkassen, som ingen læser.
  svarTil?: string | null;
  // Et andet visningsnavn end lokalebookingens, fx til invitationer fra
  // Administration. Adressen er den samme: hos One.com skal den høre til den
  // postkasse, der logges ind på.
  fraNavn?: string;
  // "veo": sendes fra VEO-bookingens egen konto (veo.booking@), når den er sat
  // op i Vercel (VEO_SMTP_USER og VEO_SMTP_PASS). Ellers fra booking@ som før.
  konto?: "veo";
  // Kopi (cc), fx veo.booking@ på VEO-mails.
  cc?: string | null;
  // Fejler afsendelsen, gemmes mailen i mail_fejl og vises i Admin (se
  // features/mailfejl). modul afgør, hvem der ser den; uden modul gælder
  // konto: "veo" som veobooking og alt andet som lokalebooking.
  modul?: MailModul;
  // false: mailen rummer en kode eller et engangslink. Den gemmes uden indhold
  // og kan ikke sendes igen.
  gensend?: boolean;
  // Bookingen, mailen handler om. Er den ændret eller slettet, efter mailen
  // fejlede, er mailen forældet og sendes ikke igen.
  ref?: { tabel: "lokale_bookinger" | "veo_bookinger"; id: string };
};

// "administration" er ikke et modul i allowed_modules; den følger rollen admin.
export type MailModul = Modul | "administration";

// Afsenderen er den samme, uanset hvem der transporterer mailen. MAIL_FROM er
// det leverandøruafhængige navn; RESEND_FROM_EMAIL læses fortsat, så en
// eksisterende opsætning ikke skifter afsender, blot fordi transporten skiftede.
function afsender(): string {
  return process.env.MAIL_FROM || process.env.RESEND_FROM_EMAIL || STANDARD_AFSENDER;
}

// Bytter visningsnavnet i "Navn <adresse>" ud og beholder adressen.
function medNavn(fra: string, navn: string): string {
  const adresse = fra.match(/<([^>]+)>/)?.[1] ?? fra.trim();
  return `${navn.replace(/[<>"]/g, "")} <${adresse}>`;
}

export async function sendMail(mail: Mail): Promise<MailResultat> {
  const r = await sendUdenLog(mail);
  if (!r.ok) await gemFejl(mail, r.grund);
  return r;
}

// Selve afsendelsen. Bruges direkte af "Send igen", som selv opdaterer rækken.
export async function sendUdenLog(mail: Mail): Promise<MailResultat> {
  const fra = mail.fraNavn ? medNavn(afsender(), mail.fraNavn) : afsender();

  // SMTP er standarden. "resend" er vejen tilbage, og den skal kunne tages uden
  // en kodeændring: virker One.com ikke som forventet i produktion, er det én
  // miljøvariabel i Vercel og et redeploy, ikke en pull request.
  if (process.env.MAIL_TRANSPORT?.trim().toLowerCase() === "resend") {
    return sendViaResend(mail, fra);
  }

  return sendViaSmtp(mail, fra);
}

// Gemmer en mislykket mail, så den kan ses i Admin. Må aldrig kaste: en fejl
// her må ikke vælte det, mailen handlede om. supabaseAdmin hentes først her,
// fordi modulet kaster ved indlæsning uden miljøvariabler (fx under build).
async function gemFejl(mail: Mail, grund: string): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/lib/supabase-admin");
    const gensend = mail.gensend !== false;
    const { error } = await supabaseAdmin.from("mail_fejl").insert({
      modul: mail.modul ?? (mail.konto === "veo" ? "veobooking" : "lokalebooking"),
      til: mail.til,
      // En kode i emnet skal ikke ligge i databasen.
      emne: gensend ? mail.emne : mail.emne.replace(/\d{4,}/g, "••••••"),
      html: gensend ? mail.html : null,
      tekst: gensend ? mail.tekst : null,
      svar_til: mail.svarTil ?? null,
      cc: mail.cc ?? null,
      fra_navn: mail.fraNavn ?? null,
      konto: mail.konto ?? null,
      gensend,
      ref_tabel: mail.ref?.tabel ?? null,
      ref_id: mail.ref?.id ?? null,
      grund: grund.slice(0, 500),
    });
    if (error) console.error(`Kunne ikke gemme mailfejl: ${error.message}`);
  } catch (e) {
    console.error(`Kunne ikke gemme mailfejl: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// Adressen til links i mails ligger nu i lib/base-url.ts. Den bruges også af
// invitationsmailen fra Administration og af kiosklinket på infoskærmen, og
// hørte derfor ikke længere hjemme i ét moduls mail-lag. Eksporten bliver
// stående her, så varsling.ts og eventuelle andre kald ikke skal ændres.
export { appBaseUrl } from "@/lib/base-url";
