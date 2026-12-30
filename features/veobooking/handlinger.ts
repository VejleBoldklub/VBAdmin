"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabasePublic } from "@/lib/supabase-public";
import { ipHash } from "@/features/lokalebooking/ip";
import { danskTid } from "@/features/lokalebooking/regler";
import { hentDag, hentHold } from "./data";
import { maaSeTraenerside } from "./kun-traenerlogin";
import {
  erHold,
  FOERSTE,
  KVARTER,
  minutter,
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

const MAKS_PR_TIME = 40;
const STI = "/veobooking";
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
};

// Kontrollerer en indtastning og laver den om til en databaserække, eller
// returnerer en fejl, brugeren kan forstå.
function kontroller(raa: unknown, nyBooking: boolean, alleHold: readonly string[]): Raekke | string {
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

  if (!erHold(hold, alleHold)) return "Vælg et hold.";
  if (!/^\d{4}-\d\d-\d\d$/.test(dato) || Number.isNaN(Date.parse(`${dato}T00:00:00Z`)))
    return "Vælg en dato.";
  const iDag = danskTid(new Date()).dato;
  if (nyBooking && dato < iDag) return "Datoen er passeret. Vælg en kommende dato.";
  if (dato > plusDage(iDag, 400)) return "Der kan højst bookes et år frem.";
  if (sted !== "hjemme" && sted !== "ude") return "Vælg hjemme eller ude.";
  if (!modstander) return "Skriv modstanderen.";
  if (!gyldigKl(start) || !gyldigKl(slut)) return "Vælg start og slut.";
  if (start >= slut) return "Sluttidspunktet skal ligge efter starttidspunktet.";
  if (sted === "ude") {
    if (!gyldigKl(kampStart) || !gyldigKl(kampSlut) || kampStart >= kampSlut)
      return "Vælg kampstart og kampslut.";
    if (start > kampStart) return "Kameraet skal være reserveret fra senest kampstart.";
    if (slut < kampSlut) return "Kameraet skal være reserveret til mindst kampslut.";
  }
  if (navn.length < 2) return "Skriv dit navn, så de andre hold kan kontakte dig.";
  if (!mobil) return "Skriv et mobilnummer med 8 cifre.";

  return {
    hold,
    dato,
    sted,
    modstander,
    start_kl: start,
    slut_kl: slut,
    kamp_start: sted === "ude" ? kampStart : null,
    kamp_slut: sted === "ude" ? kampSlut : null,
    navn,
    mobil,
  };
}

// Egen spand i forsøgstællingen, adskilt fra lokalebookingens, så trænere, der
// lægger et helt kampprogram ind, ikke spærrer for lokalebooking fra samme net.
async function maaFortsaette(): Promise<boolean | null> {
  try {
    const hash = createHash("sha256").update(`veo:${await ipHash()}`).digest("hex");
    const { data, error } = await supabasePublic().rpc("registrer_bookingforsoeg", {
      p_ip_hash: hash,
      p_maks: MAKS_PR_TIME,
    });
    if (error) {
      console.error(`Kunne ikke registrere VEO-forsøg: ${error.message}`);
      return null;
    }
    return data !== false;
  } catch (e) {
    console.error(`Kunne ikke registrere VEO-forsøg: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

const FOR_MANGE = "Der er gemt mange bookinger fra dette netværk den seneste time. Prøv igen senere.";

async function spaerret(): Promise<Svar | null> {
  // Samme spærre som siderne: kaldet skal komme fra VEO-siden bag Trænerlogin.
  if (!(await maaSeTraenerside()))
    return { ok: false, fejl: "VEO-booking kan kun bruges via Trænerlogin på vejleboldklub.dk." };
  const ok = await maaFortsaette();
  if (ok === null) return { ok: false, fejl: GENERISK };
  if (!ok) return { ok: false, fejl: FOR_MANGE };
  return null;
}

function kortDato(dato: string): string {
  return new Intl.DateTimeFormat("da-DK", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${dato}T00:00:00Z`)
  );
}

// Fortæller, hvad bookingen fik, set fra databasen efter at den er gemt.
async function resultatTekst(id: string, r: Raekke, rettet: boolean, alleHold: readonly string[]): Promise<string> {
  const hvad = `${r.hold} mod ${r.modstander}, ${kortDato(r.dato)} kl. ${visKl(r.start_kl)}–${visKl(r.slut_kl)}`;
  const dag = await hentDag(r.dato);
  const denne = dag?.find((b) => b.id === id);
  if (!dag || !denne) return `${rettet ? "Ændret" : "Booket"}: ${hvad}`;
  const { plads, mister } = virkning(denne, dag, alleHold);
  if (plads.venteliste) return `På venteliste som nr. ${plads.nr}: ${hvad}`;
  const ramt = mister.length
    ? ` ${mister.map((x) => `${x.hold} (${x.navn}, ${x.mobil})`).join(" og ")} er rykket på venteliste. Giv dem besked.`
    : "";
  return `${rettet ? "Ændret" : "Booket"}: ${hvad}.${ramt}`;
}

export async function gemVeoBooking(indtastning: unknown, id: unknown): Promise<Svar> {
  const rettelse = typeof id === "string" && id !== "";
  if (rettelse && !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, fejl: GENERISK };

  const alleHold = await hentHold();
  const r = kontroller(indtastning, !rettelse, alleHold);
  if (typeof r === "string") return { ok: false, fejl: r };

  const stop = await spaerret();
  if (stop) return stop;

  if (rettelse) {
    const { data, error } = await supabaseAdmin
      .from("veo_bookinger")
      .update({ ...r, aendret: new Date().toISOString() })
      .eq("id", id)
      .is("slettet", null)
      .select("id");
    if (error) {
      console.error(`Kunne ikke rette VEO-booking ${id}: ${error.message}`);
      return { ok: false, fejl: GENERISK };
    }
    if (!data?.length)
      return { ok: false, fejl: "Bookingen er blevet slettet af en anden. Tryk Annullér, og book igen." };
    revalidatePath(STI);
    return { ok: true, besked: await resultatTekst(id, r, true, alleHold) };
  }

  const { data, error } = await supabaseAdmin.from("veo_bookinger").insert(r).select("id").single();
  if (error || !data) {
    console.error(`Kunne ikke oprette VEO-booking: ${error?.message}`);
    return { ok: false, fejl: GENERISK };
  }
  revalidatePath(STI);
  return { ok: true, besked: await resultatTekst(data.id as string, r, false, alleHold) };
}

// Et helt kampprogram på én gang. Hver kamp kontrolleres for sig, og de gyldige
// gemmes i én forespørgsel.
export async function importerVeoKampe(kampe: unknown): Promise<Svar> {
  if (!Array.isArray(kampe) || kampe.length === 0) return { ok: false, fejl: "Vælg mindst én kamp." };
  if (kampe.length > 60) return { ok: false, fejl: "Højst 60 kampe ad gangen." };

  const alleHold = await hentHold();
  const raekker: Raekke[] = [];
  for (const k of kampe) {
    const r = kontroller(k, true, alleHold);
    if (typeof r === "string") {
      const navn = tekst((k as Record<string, unknown>)?.modstander, 60);
      return { ok: false, fejl: `${navn ? navn + ": " : ""}${r} Intet er booket.` };
    }
    raekker.push(r);
  }

  const stop = await spaerret();
  if (stop) return stop;

  const { error } = await supabaseAdmin.from("veo_bookinger").insert(raekker);
  if (error) {
    console.error(`Kunne ikke importere VEO-kampe: ${error.message}`);
    return { ok: false, fejl: GENERISK };
  }
  revalidatePath(STI);
  return {
    ok: true,
    besked: `${raekker.length} ${raekker.length === 1 ? "kamp" : "kampe"} booket for ${raekker[0].hold}.`,
  };
}

export async function sletVeoBooking(id: unknown): Promise<Svar> {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, fejl: GENERISK };
  const stop = await spaerret();
  if (stop) return stop;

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
  revalidatePath(STI);
  const b = data?.[0] as Pick<VeoBooking, "hold" | "modstander"> | undefined;
  return { ok: true, besked: b ? `Slettet: ${b.hold} mod ${b.modstander}` : "Bookingen er slettet." };
}

export async function fortrydVeoSletning(id: unknown): Promise<Svar> {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, fejl: GENERISK };
  const stop = await spaerret();
  if (stop) return stop;

  const graense = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("veo_bookinger")
    .update({ slettet: null })
    .eq("id", id)
    .gte("slettet", graense)
    .select("id");
  if (error || !data?.length) return { ok: false, fejl: "Bookingen kunne ikke hentes tilbage." };
  revalidatePath(STI);
  return { ok: true, besked: "Bookingen er tilbage." };
}
