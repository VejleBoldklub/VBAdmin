// Holdene, kameraerne og køen til VEO-kameraerne.
//
// Filen har med vilje ingen importer: den bruges både af serverhandlingerne og
// af kalenderen i browseren, og de to skal regne nøjagtig ens. Ellers kunne
// formularen love et kamera, som listen bagefter viser på venteliste.

// Holdene og deres fortrinsret ligger i tabellen veo_hold og rettes i Admin
// (/admin/veobooking). Rækkefølgen er fortrinsretten: første hold går forrest.
// Står et hold ikke på listen, kan det ikke bookes, og dets gamle bookinger
// kommer bagerst i køen.
//
// Listen her bruges kun, hvis tabellen ikke kan læses, så siden stadig virker.
export const STANDARD_HOLD: readonly string[] = [
  "C-Ligaen Kvinder",
  "Serie 1 Kvinder",
  "U17 Piger",
  "U15 Piger",
  "U14 Piger",
  "U13 Piger",
  "U12 Piger",
  "U11 Piger",
  "U10 Piger",
  "U9 Piger",
  "U8 Piger",
  "U7 Piger",
  "U6 Piger",
];

// Holdenes gamle navne (før 30. december 2026). Bruges til et hold, som en
// browser har husket fra før omdøbningen.
export const GAMLE_NAVNE: Record<string, string> = {
  "C-Liga": "C-Ligaen Kvinder",
  Kvindeserien: "Serie 1 Kvinder",
  U17: "U17 Piger",
  U15: "U15 Piger",
  U14: "U14 Piger",
  U13: "U13 Piger",
  U12: "U12 Piger",
};

export function erHold(v: unknown, hold: readonly string[]): v is string {
  return typeof v === "string" && hold.includes(v);
}

export const KAMERAER = 2;

// Tidsrum, der kan vælges: kl. 05.00–23.45 i kvarterer.
export const FOERSTE = 5 * 60;
export const SIDSTE = 23 * 60 + 45;
export const KVARTER = 15;

// Ved en udekamp er kameraet væk i transporttiden. Foreslået halvanden time før
// og efter kampen; træneren kan rette det.
export const TRANSPORT = 90;

// Kameraets reserverede tid omkring kampen, i minutter. Sættes i Admin.
export type KameraTid = { hjemmeFoer: number; hjemmeEfter: number; udeFoer: number; udeEfter: number };
export const STANDARD_KAMERATID: KameraTid = { hjemmeFoer: 30, hjemmeEfter: 30, udeFoer: 180, udeEfter: 180 };

// Kameraets tid for en kamp: før-tiden rundes ned og efter-tiden op til et
// kvarter og holdes inden for dagen (kl. 05.00-23.45), da en booking ligger på
// én dato.
export function kameraTid(sted: Sted, kampStart: string, kampSlut: string, t: KameraTid) {
  const foer = sted === "ude" ? t.udeFoer : t.hjemmeFoer;
  const efter = sted === "ude" ? t.udeEfter : t.hjemmeEfter;
  return {
    start: klampet(Math.floor((minutter(kampStart) - foer) / KVARTER) * KVARTER),
    slut: klampet(Math.ceil((minutter(kampSlut) + efter) / KVARTER) * KVARTER),
  };
}

export type Sted = "hjemme" | "ude";

// Klokkeslæt er "TT:MM" hele vejen igennem, så de kan sammenlignes som tekst.
export type VeoBooking = {
  id: string;
  hold: string;
  dato: string;
  sted: Sted;
  modstander: string;
  start: string;
  slut: string;
  kampStart: string | null;
  kampSlut: string | null;
  oprettet: string;
  // DBU's kamp, bookingen hører til. Flytter DBU kampen, flytter bookingen med.
  kampId?: string | null;
  // Kun på trænersiden. Den offentlige kalender henter dem slet ikke.
  navn?: string;
  mobil?: string;
  // Kun på serveren, til mails. Sendes aldrig til browseren.
  email?: string;
};

// En kamp fra DBU, der kan bookes med ét klik i kalenderen.
export type KalenderKamp = {
  id: string;
  kampnr: string;
  hold: string;
  dato: string;
  kl: string;
  sted: Sted;
  modstander: string;
  spillested: string;
  // Sat, når en træner har valgt, at kampen ikke skal have VEO.
  fravalgt?: string | null;
  fravalgtAf?: string | null;
  // Kampslut, når den er skrevet ind i Admin. Ellers regnes den ud fra holdet.
  slut?: string | null;
  // Oprettet i Admin, ikke hentet fra DBU. Vises altid i kalenderen.
  manuel?: boolean;
  // En DBU-kamp, Admin har valgt at vise, selv om holdets kampe ikke vises.
  visAltid?: boolean;
};

// Kampens slut i minutter: den indtastede, ellers start plus holdets kamplængde.
export function kampSlutMin(k: Pick<KalenderKamp, "kl" | "slut" | "hold">): number {
  return Math.min(24 * 60, k.slut ? minutter(k.slut) : minutter(k.kl) + kampLaengde(k.hold));
}

// Er to modstandernavne den samme klub? DBU skriver fx "Hedensted IF (2)",
// mens en træner skriver "Hedensted". Små ord og tegn tæller ikke.
const FYLD = new Set(["if", "bk", "fc", "b", "boldklub", "boldklubben", "ik", "gf", "sk", "af", "og", "the", "kvinder", "piger", "drenge"]);
function ord(navn: string): string[] {
  return navn
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9æøå]+/g, " ")
    .split(" ")
    .filter((o) => o.length >= 3 && !FYLD.has(o) && !/^\d+$/.test(o));
}
export function sammeModstander(a: string, b: string): boolean {
  const x = ord(a);
  const y = new Set(ord(b));
  if (!x.length || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  return x.some((o) => y.has(o) || [...y].some((p) => (o.length >= 4 && p.startsWith(o)) || (p.length >= 4 && o.startsWith(p))));
}

// Kampens længde, når den bookes fra DBU's kampprogram. Træneren kan rette den.
export function kampLaengde(hold: string): number {
  const u = hold.match(/^U(\d+)/);
  if (!u) return 105;
  const n = Number(u[1]);
  return n >= 15 ? 90 : n >= 13 ? 80 : 60;
}

export function minutter(kl: string): number {
  return Number(kl.slice(0, 2)) * 60 + Number(kl.slice(3, 5));
}

export function klokke(m: number): string {
  const t = Math.floor(m / 60);
  return `${String(t).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// "16:30" vises som "16.30", som i resten af VBAdmin.
export function visKl(kl: string): string {
  return kl.replace(":", ".");
}

export function klampet(m: number): string {
  return klokke(Math.max(FOERSTE, Math.min(SIDSTE, m)));
}

// Danske numre gemmes som 8 cifre, udenlandske med +. Alt andet er ugyldigt.
export function normalTlf(v: string): string {
  const d = v.replace(/[^\d+]/g, "").replace(/^(\+|00)45(?=\d{8}$)/, "");
  return /^\d{8}$|^\+\d{8,15}$/.test(d) ? d : "";
}

// En mailadresse, som den gemmes, eller "" hvis den ikke er gyldig.
export function normalEmail(v: string): string {
  const e = v.trim().toLowerCase();
  return e.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : "";
}

export function visTlf(v: string | undefined): string {
  const d = normalTlf(v ?? "");
  return d.length === 8 ? d.replace(/(..)(?=.)/g, "$1 ") : d || (v ?? "");
}

type Tid = Pick<VeoBooking, "id" | "dato" | "start" | "slut">;

function overlap<T extends Tid>(b: Tid, liste: T[]): T[] {
  return liste.filter(
    (x) =>
      x.id !== b.id &&
      x.dato === b.dato &&
      x.start < b.slut &&
      x.slut > b.start,
  );
}

// De bookinger i `liste`, der tilsammen optager alle kameraer på et tidspunkt,
// hvor b også skal bruge et. Null, hvis der er et kamera ledigt hele vejen.
//
// Det er ikke nok at tælle overlap: to bookinger, der hver især overlapper b,
// men ikke hinanden, efterlader et kamera ledigt. Derfor tjekkes hvert tidspunkt,
// hvor en overlappende booking begynder.
function optagetAf<T extends Tid>(b: Tid, liste: T[]): T[] | null {
  const o = overlap(b, liste);
  const fuld = new Set<T>();
  const tider = [
    b.start,
    ...o.map((x) => x.start).filter((s) => s > b.start),
  ].sort();
  for (const t of tider) {
    const samtidig = o.filter((x) => x.start <= t && x.slut > t);
    if (samtidig.length >= KAMERAER) samtidig.forEach((x) => fuld.add(x));
  }
  return fuld.size ? [...fuld] : null;
}

// Fortrinslisten (Kim 31.12.2026): hvert hold står to gange, hjemme som
// "<hold>" og ude som "ude:<hold>", og de to kan flyttes hver for sig i
// Admin > Hold. Et hold, der ikke står på listen, kommer bagerst.
export function holdRang(h: string, hold: readonly string[], ude = false): number {
  const iUde = ude ? hold.indexOf(`ude:${h}`) : -1;
  if (iUde !== -1) return iUde;
  const i = hold.indexOf(h);
  return i === -1 ? hold.length : i;
}

export const udeNoegle = (h: string) => `ude:${h}`;

// Listen ud fra holdenes gemte pladser. Et hold uden gemt plads (fx før
// rækkefølgen er sat første gang) får hjemme i holdenes rækkefølge og ude lige
// efter, eller bagerst, hvis udekampene ikke tæller med (den gamle regel).
export function rangListe(
  hold: readonly {
    navn: string;
    udeTaeller?: boolean;
    rangHjemme?: number | null;
    rangUde?: number | null;
  }[],
): string[] {
  const l: { k: string; r: number }[] = [];
  hold.forEach((h, i) => {
    l.push({ k: h.navn, r: h.rangHjemme ?? 1000 + i * 2 });
    l.push({
      k: udeNoegle(h.navn),
      r: h.rangUde ?? (h.udeTaeller === false ? 5000 + i : 1000 + i * 2 + 1),
    });
  });
  return l.sort((a, b) => a.r - b.r).map((x) => x.k);
}

// Gør en liste fra browseren gyldig: kun kendte hold, hver højst én gang, og
// manglende hjemme/ude bagerst i holdenes rækkefølge.
export function rensPrioritet(raa: readonly string[], hold: readonly string[]): string[] {
  const gyldig = new Set(hold.flatMap((h) => [h, udeNoegle(h)]));
  const ud: string[] = [];
  for (const k of raa) if (gyldig.has(k) && !ud.includes(k)) ud.push(k);
  for (const h of hold) if (!ud.includes(h)) ud.push(h);
  for (const h of hold) if (!ud.includes(udeNoegle(h))) ud.push(udeNoegle(h));
  return ud;
}

// Standard for fristen, hvis den ikke kan læses fra databasen.
export const STANDARD_FRIST_DAGE = 4;

// Fortrinsretten gælder kun for bookinger, der er lavet mindst `fristDage` før
// kampdagen. En booking lavet senere går ikke foran nogen: så kan et hold ikke
// booke samme dag og tage kameraet fra et hold, der har planlagt efter det.
export function harFortrinsret(
  b: Pick<VeoBooking, "dato" | "oprettet">,
  fristDage: number,
): boolean {
  const oprettet = Date.parse(b.oprettet);
  if (Number.isNaN(oprettet)) return true;
  return (
    (Date.parse(`${b.dato}T00:00:00Z`) - oprettet) / 86_400_000 >= fristDage
  );
}

function tidsorden(a: VeoBooking, b: VeoBooking): number {
  return a.oprettet < b.oprettet
    ? -1
    : a.oprettet > b.oprettet
      ? 1
      : a.id < b.id
        ? -1
        : 1;
}

// Rækkefølgen i køen: først bookinger med fortrinsret, efter holdets plads på
// listen og derefter den ældste. Så bookinger lavet inden for fristen, i den
// rækkefølge de blev lavet.
function foerst(
  a: VeoBooking,
  b: VeoBooking,
  hold: readonly string[],
  fristDage: number,
): number {
  const fa = harFortrinsret(a, fristDage);
  const fb = harFortrinsret(b, fristDage);
  if (fa !== fb) return fa ? -1 : 1;
  if (!fa) return tidsorden(a, b);
  return (
    holdRang(a.hold, hold, a.sted === "ude") - holdRang(b.hold, hold, b.sted === "ude") ||
    tidsorden(a, b)
  );
}

export type Plads =
  { venteliste: false } | { venteliste: true; nr: number; foran: VeoBooking[] };

// Hvem har et kamera, og hvem står på venteliste. Regnes altid ud af hele
// listen, så den næste i køen rykker op, når en booking slettes.
export function pladser(
  liste: VeoBooking[],
  hold: readonly string[],
  fristDage: number,
): Map<string, Plads> {
  const m = new Map<string, Plads>();
  const har: VeoBooking[] = [];
  const venter: VeoBooking[] = [];
  for (const b of [...liste].sort((a, b) => foerst(a, b, hold, fristDage))) {
    const foran = optagetAf(b, har);
    if (foran) {
      m.set(b.id, {
        venteliste: true,
        foran,
        nr: overlap(b, venter).length + 1,
      });
      venter.push(b);
    } else {
      m.set(b.id, { venteliste: false });
      har.push(b);
    }
  }
  return m;
}

// Hvad der sker, hvis b bliver gemt: egen plads, og hvem der mister kameraet.
export function virkning(
  b: VeoBooking,
  liste: VeoBooking[],
  hold: readonly string[],
  fristDage: number,
): { plads: Plads; mister: VeoBooking[] } {
  const rest = liste.filter((x) => x.id !== b.id && x.dato === b.dato);
  const foer = pladser(rest, hold, fristDage);
  const efter = pladser([...rest, b], hold, fristDage);
  return {
    plads: efter.get(b.id)!,
    mister: rest.filter(
      (x) => !foer.get(x.id)!.venteliste && efter.get(x.id)!.venteliste,
    ),
  };
}
