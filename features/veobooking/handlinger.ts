"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabasePublic } from "@/lib/supabase-public";
import { ipHash } from "@/features/lokalebooking/ip";
import { danskTid } from "@/features/lokalebooking/regler";
import {
  hentDag,
  hentDage,
  hentFristDage,
  hentHold,
  hentIndstillinger,
} from "./data";
import { mailOmAendringer } from "./mail";
import { maaSeTraenerside } from "./kun-traenerlogin";
import { bekraeftKode, hvem, ikkeDitHold, logUd, maaRette, nyKode } from "./traener";
import { sendMail } from "@/features/lokalebooking/mail";
import {
  erHold,
  FOERSTE,
  KVARTER,
  minutter,
  normalEmail,
  normalTlf,
  SIDSTE,
  virkning,
  visKl,
  type VeoBooking,
} from "./koe";

// Oprettelse, rettelse og sletning af VEO-bookinger fra trænersiden.
//
// Siden ligger i en iframe bag klubbens Trænerlogin, men adressen er ikke
// hemmelig, og hver funktion her er et endepunkt, der kan kaldes direkte. Derfor
// kontrolleres alt input her, og hver handling tælles pr. IP-adresse.
//
// Der skrives med service_role. Tabellen har rækkesikkerhed uden policies, så
// anon-nøglen kan intet i den. Det er denne fil, der er spærren.
//
// Enhver på trænersiden kan rette og slette alle bookinger. Det er sådan Jan
// Neergaard byggede den, og trænerne skal kunne rydde op for hinanden. Sletning
// er derfor blød, så en fejl kan rettes, og den kan fortrydes i et kvarter.
//
// Rykker en ændring et andet hold på eller af ventelisten, får dets bestiller
// en mail (se mail.ts). Mailen sendes efter svaret, så bookingen ikke venter
// på den.

const MAKS_PR_TIME = 40;
const GENERISK = "Det lykkedes ikke at gemme. Prøv igen om lidt.";

export type Indtastning = {
  hold: string;
  dato: string;
  sted: string;
  modstander: string;
  start: string;
  slut: string;
  kampStart: string;
  kampSlut: string;
  navn: string;
  mobil: string;
  email: string;
  // DBU's kamp, når bookingen er lavet fra en kamp i kalenderen.
  kampId?: string;
};

export type Svar = { ok: true; besked: string } | { ok: false; fejl: string };

function tekst(v: unknown, maks: number): string {
  return typeof v === "string" ? v.trim().slice(0, maks) : "";
}

const KL = /^([01]\d|2[0-3]):[0-5]\d$/;
function gyldigKl(v: string): boolean {
  if (!KL.test(v)) return false;
  const m = minutter(v);
  return m >= FOERSTE && m <= SIDSTE && m % KVARTER === 0;
}

function plusDage(dato: string, dage: number): string {
  const d = new Date(`${dato}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dage);
  return d.toISOString().slice(0, 10);
}

type Raekke = {
  hold: string;
  dato: string;
  sted: "hjemme" | "ude";
  modstander: string;
  start_kl: string;
  slut_kl: string;
  kamp_start: string | null;
  kamp_slut: string | null;
  navn: string;
  mobil: string;
  // Udeladt ved en rettelse uden ny mail: så beholdes den gamle.
  email?: string;
  kamp_id?: string;
};

// Kontrollerer en indtastning og laver den om til en databaserække, eller
// returnerer en fejl, brugeren kan forstå.
function kontroller(
  raa: unknown,
  nyBooking: boolean,
  bookbare: readonly string[],
): Raekke | string {
  const i = (raa ?? {}) as Record<string, unknown>;
  const hold = tekst(i.hold, 40);
  const dato = tekst(i.dato, 10);
  const sted = tekst(i.sted, 6);
  const modstander = tekst(i.modstander, 60);
  const start = tekst(i.start, 5);
  const slut = tekst(i.slut, 5);
  const kampStart = tekst(i.kampStart, 5);
  const kampSlut = tekst(i.kampSlut, 5);
  const navn = tekst(i.navn, 60);
  const mobil = normalTlf(tekst(i.mobil, 30));
  const emailRaa = tekst(i.email, 120);
  const email = normalEmail(emailRaa);
  const kampId = tekst(i.kampId, 40);
  if (kampId && !/^(\d+_\d+|m-[0-9a-f-]{36}|bb-\d+)$/.test(kampId))
    return "Kampen kunne ikke findes. Genindlæs siden.";

  if (!erHold(hold, bookbare)) return "Vælg et hold.";
  if (
    !/^\d{4}-\d\d-\d\d$/.test(dato) ||
    Number.isNaN(Date.parse(`${dato}T00:00:00Z`))
  )
    return "Vælg en dato.";
  const iDag = danskTid(new Date()).dato;
  if (nyBooking && dato < iDag)
    return "Datoen er passeret. Vælg en kommende dato.";
  if (dato > plusDage(iDag, 400)) return "Der kan højst bookes et år frem.";
  if (sted !== "hjemme" && sted !== "ude") return "Vælg hjemme eller ude.";
  if (!modstander) return "Skriv modstanderen.";
  if (!gyldigKl(start) || !gyldigKl(slut)) return "Vælg start og slut.";
  if (start >= slut)
    return "Sluttidspunktet skal ligge efter starttidspunktet.";
  // Kamptiden følger med alle nye bookinger. Ældre hjemmebookinger har ingen.
  const harKamp = sted === "ude" || nyBooking || !!kampStart || !!kampSlut;
  if (harKamp) {
    if (!gyldigKl(kampStart) || !gyldigKl(kampSlut) || kampStart >= kampSlut)
      return "Vælg kampstart og kampslut.";
    if (start > kampStart)
      return "Kameraet skal være reserveret fra senest kampstart.";
    if (slut < kampSlut)
      return "Kameraet skal være reserveret til mindst kampslut.";
  }
  if (navn.length < 2)
    return "Skriv dit navn, så de andre hold kan kontakte dig.";
  if (!mobil) return "Skriv et mobilnummer med 8 cifre.";
  if (nyBooking && !email)
    return "Skriv din mail, så du får besked, hvis I rykkes på venteliste.";
  if (emailRaa && !email) return "Mailadressen ser ikke rigtig ud.";

  return {
    hold,
    dato,
    sted,
    modstander,
    start_kl: start,
    slut_kl: slut,
    kamp_start: harKamp ? kampStart : null,
    kamp_slut: harKamp ? kampSlut : null,
    navn,
    mobil,
    ...(email ? { email } : {}),
    ...(kampId ? { kamp_id: kampId } : {}),
  };
}

// En booking fra en kamp (fra DBU eller skrevet ind i Admin) skal passe til
// kampen: samme hold og dato.
async function tjekKamp(r: Raekke): Promise<string | null> {
  if (!r.kamp_id) return null;
  const { data } = await supabaseAdmin
    .from("veo_kampe")
    .select("hold,dato")
    .eq("id", r.kamp_id)
    .maybeSingle();
  const k = data as { hold: string; dato: string } | null;
  if (!k) return "Kampen kunne ikke findes. Genindlæs siden.";
  if (k.hold !== r.hold || k.dato !== r.dato)
    return "Hold eller dato passer ikke med kampen. Tryk Annullér, og vælg kampen igen.";
  return null;
}

const ALLEREDE = "Kampen er allerede booket. Genindlæs siden.";

// Egen spand i forsøgstællingen, adskilt fra lokalebookingens, så trænere, der
// booker mange kampe, ikke spærrer for lokalebooking fra samme net.
async function maaFortsaette(): Promise<boolean | null> {
  try {
    const hash = createHash("sha256")
      .update(`veo:${await ipHash()}`)
      .digest("hex");
    const { data, error } = await supabasePublic().rpc(
      "registrer_bookingforsoeg",
      {
        p_ip_hash: hash,
        p_maks: MAKS_PR_TIME,
      },
    );
    if (error) {
      console.error(`Kunne ikke registrere VEO-forsøg: ${error.message}`);
      return null;
    }
    return data !== false;
  } catch (e) {
    console.error(
      `Kunne ikke registrere VEO-forsøg: ${e instanceof Error ? e.message : String(e)}`,
    );
    return null;
  }
}

const FOR_MANGE =
  "Der er gemt mange bookinger fra dette netværk den seneste time. Prøv igen senere.";

async function spaerret(): Promise<Svar | null> {
  // Samme spærre som siderne: kaldet skal komme fra VEO-siden bag Trænerlogin.
  if (!(await maaSeTraenerside()))
    return {
      ok: false,
      fejl: "VEO-booking kan kun bruges via Trænerlogin på vejleboldklub.dk.",
    };
  const ok = await maaFortsaette();
  if (ok === null) return { ok: false, fejl: GENERISK };
  if (!ok) return { ok: false, fejl: FOR_MANGE };
  return null;
}

function kortDato(dato: string): string {
  return new Intl.DateTimeFormat("da-DK", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${dato}T00:00:00Z`));
}

// Fortæller, hvad bookingen fik, set fra databasen efter at den er gemt.
async function resultatTekst(
  id: string,
  r: Raekke,
  rettet: boolean,
  alleHold: readonly string[],
  fristDage: number,
  visMobil: boolean,
): Promise<string> {
  const hvad = `${r.hold} mod ${r.modstander}, ${kortDato(r.dato)} kl. ${visKl(r.start_kl)}–${visKl(r.slut_kl)}`;
  const dag = await hentDag(r.dato);
  const denne = dag?.find((b) => b.id === id);
  if (!dag || !denne) return `${rettet ? "Ændret" : "Booket"}: ${hvad}`;
  const { plads, mister } = virkning(denne, dag, alleHold, fristDage);
  if (plads.venteliste) return `På venteliste som nr. ${plads.nr}: ${hvad}`;
  const udenMail = mister.filter((x) => !x.email);
  const ramt = mister.length
    ? ` ${mister.map((x) => (visMobil ? `${x.hold} (${x.navn}, ${x.mobil})` : `${x.hold} (${x.navn})`)).join(" og ")} er rykket på venteliste${
        udenMail.length
          ? ". Giv dem besked, de har ikke skrevet en mail."
          : " og har fået en mail."
      }`
    : "";
  return `${rettet ? "Ændret" : "Booket"}: ${hvad}.${ramt}`;
}

const STIER = ["/veobooking", "/veobooking/kalender", "/admin/veobooking"];
function opdaterSider() {
  for (const sti of STIER) revalidatePath(sti);
}

// Køen på datoerne, før en ændring. Bruges bagefter til at se, hvem ændringen
// rykkede på eller af ventelisten. Passerede datoer er uden interesse.
async function foerAendring(
  datoer: string[],
): Promise<Map<string, VeoBooking[]> | null> {
  const iDag = danskTid(new Date()).dato;
  return hentDage(datoer.filter((d) => d >= iDag));
}

// Sender mails, når svaret er sendt til browseren.
function mailBagefter(
  foer: Map<string, VeoBooking[]> | null,
  egne: Set<string>,
  alleHold: readonly string[],
  fristDage: number,
) {
  if (!foer || !foer.size) return;
  after(async () => {
    try {
      const efter = await hentDage([...foer.keys()]);
      const { svarTil } = await hentIndstillinger();
      if (efter)
        await mailOmAendringer(foer, efter, egne, alleHold, fristDage, svarTil);
    } catch (e) {
      console.error(
        `VEO-mails kunne ikke sendes: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  });
}

type Gammel = { dato: string; hold: string };

async function hentGammel(id: string): Promise<Gammel | null> {
  const { data } = await supabaseAdmin
    .from("veo_bookinger")
    .select("dato,hold")
    .eq("id", id)
    .maybeSingle();
  return (data as Gammel | null) ?? null;
}

export async function gemVeoBooking(
  indtastning: unknown,
  id: unknown,
): Promise<Svar> {
  const rettelse = typeof id === "string" && id !== "";
  if (rettelse && !/^[0-9a-f-]{36}$/i.test(id))
    return { ok: false, fejl: GENERISK };

  const [{ alle, rang: alleHold, bookbare }, fristDage] = await Promise.all([
    hentHold(),
    hentFristDage(),
  ]);
  // En rettelse må beholde et hold, som ikke længere kan booke.
  const r = kontroller(indtastning, !rettelse, rettelse ? alle : bookbare);
  if (typeof r === "string") return { ok: false, fejl: r };

  const stop = await spaerret();
  if (stop) return stop;

  const h = await hvem();
  if (!maaRette(h, r.hold)) return { ok: false, fejl: ikkeDitHold(r.hold) };
  if (rettelse) {
    const g = await hentGammel(id);
    if (g && !maaRette(h, g.hold)) return { ok: false, fejl: ikkeDitHold(g.hold) };
  }

  const kampFejl = await tjekKamp(r);
  if (kampFejl) return { ok: false, fejl: kampFejl };

  if (rettelse) {
    const gammel = await hentGammel(id);
    const foer = await foerAendring(gammel ? [gammel.dato, r.dato] : [r.dato]);
    // Flyttes en booking til en anden dag, tæller den som ny. Ellers kunne en
    // gammel booking flyttes til i morgen og tage fortrinsretten med sig.
    const flyttet =
      gammel && gammel.dato !== r.dato
        ? { oprettet: new Date().toISOString() }
        : {};
    const { data, error } = await supabaseAdmin
      .from("veo_bookinger")
      .update({ ...r, ...flyttet, aendret: new Date().toISOString() })
      .eq("id", id)
      .is("slettet", null)
      .select("id");
    if (error) {
      if (error.code === "23505") return { ok: false, fejl: ALLEREDE };
      console.error(`Kunne ikke rette VEO-booking ${id}: ${error.message}`);
      return { ok: false, fejl: GENERISK };
    }
    if (!data?.length)
      return {
        ok: false,
        fejl: "Bookingen er blevet slettet af en anden. Tryk Annullér, og book igen.",
      };
    opdaterSider();
    mailBagefter(foer, new Set([id]), alleHold, fristDage);
    return {
      ok: true,
      besked: await resultatTekst(id, r, true, alleHold, fristDage, !!(h.admin || h.traener)),
    };
  }

  const foer = await foerAendring([r.dato]);
  const { data, error } = await supabaseAdmin
    .from("veo_bookinger")
    .insert(r)
    .select("id")
    .single();
  if (error?.code === "23505") return { ok: false, fejl: ALLEREDE };
  if (error || !data) {
    console.error(`Kunne ikke oprette VEO-booking: ${error?.message}`);
    return { ok: false, fejl: GENERISK };
  }
  opdaterSider();
  mailBagefter(foer, new Set([data.id as string]), alleHold, fristDage);
  return {
    ok: true,
    besked: await resultatTekst(
      data.id as string,
      r,
      false,
      alleHold,
      fristDage,
      !!(h.admin || h.traener),
    ),
  };
}

export async function sletVeoBooking(id: unknown): Promise<Svar> {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
    return { ok: false, fejl: GENERISK };
  const stop = await spaerret();
  if (stop) return stop;

  const [{ rang: alleHold }, fristDage, gammel] = await Promise.all([
    hentHold(),
    hentFristDage(),
    hentGammel(id),
  ]);
  const h = await hvem();
  if (gammel && !maaRette(h, gammel.hold)) return { ok: false, fejl: ikkeDitHold(gammel.hold) };
  const foer = gammel ? await foerAendring([gammel.dato]) : null;
  const { data, error } = await supabaseAdmin
    .from("veo_bookinger")
    .update({ slettet: new Date().toISOString() })
    .eq("id", id)
    .is("slettet", null)
    .select("hold,modstander");
  if (error) {
    console.error(`Kunne ikke slette VEO-booking ${id}: ${error.message}`);
    return { ok: false, fejl: "Bookingen kunne ikke slettes. Prøv igen." };
  }
  opdaterSider();
  mailBagefter(foer, new Set([id]), alleHold, fristDage);
  const b = data?.[0] as Pick<VeoBooking, "hold" | "modstander"> | undefined;
  return {
    ok: true,
    besked: b
      ? `Slettet: ${b.hold} mod ${b.modstander}`
      : "Bookingen er slettet.",
  };
}

export async function fortrydVeoSletning(id: unknown): Promise<Svar> {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
    return { ok: false, fejl: GENERISK };
  const stop = await spaerret();
  if (stop) return stop;

  const [{ rang: alleHold }, fristDage, gammel] = await Promise.all([
    hentHold(),
    hentFristDage(),
    hentGammel(id),
  ]);
  const h = await hvem();
  if (gammel && !maaRette(h, gammel.hold)) return { ok: false, fejl: ikkeDitHold(gammel.hold) };
  const foer = gammel ? await foerAendring([gammel.dato]) : null;
  const graense = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("veo_bookinger")
    .update({ slettet: null })
    .eq("id", id)
    .gte("slettet", graense)
    .select("id");
  if (error || !data?.length)
    return { ok: false, fejl: "Bookingen kunne ikke hentes tilbage." };
  opdaterSider();
  mailBagefter(foer, new Set([id]), alleHold, fristDage);
  return { ok: true, besked: "Bookingen er tilbage." };
}

// En træner kan markere en DBU-kamp som "Skal ikke bruge VEO", så alle kan se,
// at der er taget stilling. Valget kan fortrydes, og kampen kan altid bookes.
export async function fravaelgVeoKamp(
  id: unknown,
  navn: unknown,
): Promise<Svar> {
  if (typeof id !== "string" || !/^[\w-]{1,40}$/.test(id))
    return { ok: false, fejl: GENERISK };
  const stop = await spaerret();
  if (stop) return stop;
  const { data: kamp } = await supabaseAdmin.from("veo_kampe").select("hold").eq("id", id).maybeSingle();
  const kampHold = (kamp as { hold: string } | null)?.hold;
  if (kampHold && !maaRette(await hvem(), kampHold)) return { ok: false, fejl: ikkeDitHold(kampHold) };
  const af = typeof navn === "string" ? navn.trim().slice(0, 80) : "";
  const { data, error } = await supabaseAdmin
    .from("veo_kampe")
    .update({ fravalgt: new Date().toISOString(), fravalgt_af: af || null })
    .eq("id", id)
    .select("hold,modstander");
  if (error || !data?.length) return { ok: false, fejl: GENERISK };
  opdaterSider();
  const k = data[0] as { hold: string; modstander: string };
  return {
    ok: true,
    besked: `${k.hold} mod ${k.modstander}: bruger ikke VEO.`,
  };
}

export async function fortrydVeoFravalg(id: unknown): Promise<Svar> {
  if (typeof id !== "string" || !/^[\w-]{1,40}$/.test(id))
    return { ok: false, fejl: GENERISK };
  const stop = await spaerret();
  if (stop) return stop;
  const { data: kamp } = await supabaseAdmin.from("veo_kampe").select("hold").eq("id", id).maybeSingle();
  const kampHold = (kamp as { hold: string } | null)?.hold;
  if (kampHold && !maaRette(await hvem(), kampHold)) return { ok: false, fejl: ikkeDitHold(kampHold) };
  const { data, error } = await supabaseAdmin
    .from("veo_kampe")
    .update({ fravalgt: null, fravalgt_af: null })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, fejl: GENERISK };
  opdaterSider();
  return { ok: true, besked: "Kampen kan bookes igen." };
}

// Login for holdansvarlige: en engangskode på mail. Svaret er det samme, uanset
// om mailen står på listen, så listen ikke kan afprøves udefra.
const KODE_SENDT =
  "Står mailen på listen over holdansvarlige, får du en kode om lidt. Tjek også spam.";

export async function sendVeoKode(raaEmail: unknown): Promise<Svar> {
  const email = normalEmail(typeof raaEmail === "string" ? raaEmail.trim().slice(0, 120) : "");
  if (!email) return { ok: false, fejl: "Skriv din mail." };
  const stop = await spaerret();
  if (stop) return stop;
  // Mailen sendes efter svaret, så svartiden ikke afslører, om mailen står på listen.
  after(async () => {
    const k = await nyKode(email);
    if (!k) return;
    const { svarTil } = await hentIndstillinger();
    const tekst = `Hej ${k.navn}\n\nDin kode til VEO-booking er ${k.kode}. Den gælder i en time.\n\nHar du ikke bedt om den, kan du se bort fra mailen.`;
    const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px"><p style="margin:0;font-size:12px;font-weight:bold;letter-spacing:.15em;text-transform:uppercase;color:#b91c1c">VEO-booking · Vejle Boldklub</p><p style="margin:16px 0 8px;font-size:15px">Din kode er</p><p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:.2em">${k.kode}</p><p style="margin:0;font-size:13px;color:#475569">Den gælder i en time. Har du ikke bedt om den, kan du se bort fra mailen.</p></div></body></html>`;
    const r = await sendMail({ til: email, emne: `Din VEO-kode: ${k.kode}`, html, tekst, fraNavn: "VEO-booking Vejle Boldklub", svarTil, konto: "veo", gensend: false });
    if (!r.ok) console.error(`VEO-kode kunne ikke sendes: ${r.grund}`);
  });
  return { ok: true, besked: KODE_SENDT };
}

export async function bekraeftVeoKode(raaEmail: unknown, raaKode: unknown): Promise<Svar> {
  const email = normalEmail(typeof raaEmail === "string" ? raaEmail.trim().slice(0, 120) : "");
  const kode = typeof raaKode === "string" ? raaKode.replace(/\s/g, "") : "";
  if (!email || !/^\d{6}$/.test(kode)) return { ok: false, fejl: "Skriv de 6 cifre fra mailen." };
  const stop = await spaerret();
  if (stop) return stop;
  if (!(await bekraeftKode(email, kode)))
    return { ok: false, fejl: "Koden passer ikke eller er udløbet. Bed om en ny." };
  opdaterSider();
  return { ok: true, besked: "Du er logget ind. Siden husker dig på denne enhed." };
}

export async function logUdVeo(): Promise<Svar> {
  await logUd();
  opdaterSider();
  return { ok: true, besked: "Du er logget ud." };
}
