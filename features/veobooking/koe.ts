// Holdene, kameraerne og køen til Veo-kameraerne.
//
// Filen har med vilje ingen importer: den bruges både af serverhandlingerne og
// af kalenderen i browseren, og de to skal regne nøjagtig ens. Ellers kunne
// formularen love et kamera, som listen bagefter viser på venteliste.

// Rækkefølgen er fortrinsretten: ældste hold først. Står et hold ikke her,
// kan det ikke bookes. Kvindeserien er klubbens seniorhold og står derfor lige
// efter C-Liga.
export const HOLD = ["C-Liga", "Kvindeserien", "U17", "U15", "U14", "U13", "U12"] as const;
export type Hold = (typeof HOLD)[number];

export function erHold(v: unknown): v is Hold {
  return typeof v === "string" && HOLD.some((h) => h === v);
}

export const KAMERAER = 2;

// Tidsrum, der kan vælges: kl. 05.00–23.45 i kvarterer.
export const FOERSTE = 5 * 60;
export const SIDSTE = 23 * 60 + 45;
export const KVARTER = 15;

// Ved en udekamp er kameraet væk i transporttiden. Foreslået halvanden time før
// og efter kampen; træneren kan rette det.
export const TRANSPORT = 90;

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
  // Kun på trænersiden. Den offentlige kalender henter dem slet ikke.
  navn?: string;
  mobil?: string;
};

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

export function visTlf(v: string | undefined): string {
  const d = normalTlf(v ?? "");
  return d.length === 8 ? d.replace(/(..)(?=.)/g, "$1 ") : d || (v ?? "");
}

type Tid = Pick<VeoBooking, "id" | "dato" | "start" | "slut">;

function overlap<T extends Tid>(b: Tid, liste: T[]): T[] {
  return liste.filter(
    (x) => x.id !== b.id && x.dato === b.dato && x.start < b.slut && x.slut > b.start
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
  const tider = [b.start, ...o.map((x) => x.start).filter((s) => s > b.start)].sort();
  for (const t of tider) {
    const samtidig = o.filter((x) => x.start <= t && x.slut > t);
    if (samtidig.length >= KAMERAER) samtidig.forEach((x) => fuld.add(x));
  }
  return fuld.size ? [...fuld] : null;
}

function holdRang(h: string): number {
  const i = HOLD.findIndex((x) => x === h);
  return i === -1 ? HOLD.length : i;
}

// Fortrinsret: ældste hold først, derefter den ældste booking.
function foerst(a: VeoBooking, b: VeoBooking): number {
  return (
    holdRang(a.hold) - holdRang(b.hold) ||
    (a.oprettet < b.oprettet ? -1 : a.oprettet > b.oprettet ? 1 : a.id < b.id ? -1 : 1)
  );
}

export type Plads =
  | { venteliste: false }
  | { venteliste: true; nr: number; foran: VeoBooking[] };

// Hvem har et kamera, og hvem står på venteliste. Regnes altid ud af hele
// listen, så den næste i køen rykker op, når en booking slettes.
export function pladser(liste: VeoBooking[]): Map<string, Plads> {
  const m = new Map<string, Plads>();
  const har: VeoBooking[] = [];
  const venter: VeoBooking[] = [];
  for (const b of [...liste].sort(foerst)) {
    const foran = optagetAf(b, har);
    if (foran) {
      m.set(b.id, { venteliste: true, foran, nr: overlap(b, venter).length + 1 });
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
  liste: VeoBooking[]
): { plads: Plads; mister: VeoBooking[] } {
  const rest = liste.filter((x) => x.id !== b.id && x.dato === b.dato);
  const foer = pladser(rest);
  const efter = pladser([...rest, b]);
  return {
    plads: efter.get(b.id)!,
    mister: rest.filter((x) => !foer.get(x.id)!.venteliste && efter.get(x.id)!.venteliste),
  };
}
