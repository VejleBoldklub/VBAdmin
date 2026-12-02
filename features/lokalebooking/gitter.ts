// Ugegitteret regnet ud som data, adskilt fra det, der tegner det.
//
// Alle tidspunkter i denne fil er minutter siden midnat i dansk tid på en given
// dansk kalenderdag. Bookingernes tidsstempler oversættes én gang på vej ind, og
// derefter regnes der kun i minutter. Det er både billigere og til at
// gennemskue: sammenligner man tidsstempler for hvert kvarter i ugen, skal
// tidszonen med i hver enkelt sammenligning.

import type { LokaleSlug } from "./lokaler";
import { AABNINGSTIDER, SNAP, aabnerKl, danskTid } from "./regler";
import type { Optagethed } from "./types";

// Gitteret vises pr. lokale fra ugens tidligste åbningstid til lukketid, for
// alle syv dage: mødelokalet 08.00–22.00, cafeteriet 09.00–22.00. Dage, der
// åbner senere (cafeteriets hverdage), står som lukket frem for at mangle, så
// søjlerne kan stå side om side og et tidspunkt ligger i samme højde hele ugen.
export function gitterFor(lokale: LokaleSlug): { fra: number; til: number } {
  const t = AABNINGSTIDER[lokale];
  return { fra: Math.min(t.hverdag, t.weekend), til: t.lukker };
}

export type SlotStatus =
  | "lukket" // uden for dagens åbningstid
  | "fortid" // åbent, men passeret
  | "ledig"
  | "optaget" // bekræftet booking
  | "afventer"; // cafeteria-booking, der venter på godkendelse

// Et kvarter i gitteret: hvad det er, og hvilken booking der holder det.
//
// booking er null for alt andet end optaget og afventende. Den er med, fordi
// kalenderen skal vise bookingens oplysninger — se types.ts om hvorfor de er
// offentlige.
export type Slot = {
  // Kvarterets start, minutter siden midnat i dansk tid. Med i hvert kvarter, så
  // klientkoden kan tegne og regne uden selv at kende lokalets gitter.
  fra: number;
  status: SlotStatus;
  booking: DagBooking | null;
};

export type Segment = {
  status: SlotStatus;
  // Minutter siden midnat, dansk tid.
  fra: number;
  til: number;
  antal: number;
  booking: DagBooking | null;
};

export type DagBooking = {
  id: string;
  dato: string;
  fra: number;
  til: number;
  status: Optagethed["status"];
  formaal: string;
  hold: string | null;
  navn: string;
  mobil: string;
  // Om den, der har booket, stadig kan annullere den fra kalenderen. Kun
  // bookinger, der ikke er begyndt — en afholdt booking er der intet at aflyse på.
  kanAflyses: boolean;
};

// Oversætter tidsstemplerne til dansk kalenderdag og minutter.
//
// En booking kan ikke strække sig over midnat: policyen kræver, at den slutter
// senest kl. 22 på startdagen. Skulle en booking oprettet med service_role alligevel
// gøre det, klippes den ved gitterets slutning frem for at give et negativt
// interval, der ville tegne sig som ingenting.
export function tilDagBookinger(
  lokale: LokaleSlug,
  bookinger: Optagethed[],
  nu: Date
): DagBooking[] {
  const gitterTil = gitterFor(lokale).til;
  return bookinger.map((b) => {
    const start = danskTid(new Date(b.start_tid));
    const slut = danskTid(new Date(b.slut_tid));

    return {
      id: b.id,
      dato: start.dato,
      fra: start.minutter,
      til: slut.dato === start.dato ? slut.minutter : gitterTil,
      status: b.status,
      formaal: b.formaal,
      hold: b.hold,
      navn: b.navn,
      mobil: b.mobil,
      kanAflyses: new Date(b.start_tid).getTime() > nu.getTime(),
    };
  });
}

export function dagensSlots(
  lokale: LokaleSlug,
  dato: string,
  isoDag: number,
  bookinger: DagBooking[],
  nu: Date
): Slot[] {
  const gitter = gitterFor(lokale);
  const aabner = aabnerKl(lokale, isoDag);
  const idag = danskTid(nu);
  const paaDagen = bookinger.filter((b) => b.dato === dato);

  const slots: Slot[] = [];

  for (let fra = gitter.fra; fra < gitter.til; fra += SNAP) {
    const til = fra + SNAP;

    if (fra < aabner) {
      slots.push({ fra, status: "lukket", booking: null });
      continue;
    }

    // Overlap, ikke indeholdt-i: et kvarter er taget, så snart en booking rører
    // det. Optaget slår afventende, så et kvarter aldrig ser frit ud.
    const bookinger_her = paaDagen.filter((b) => b.fra < til && b.til > fra);
    const bekraeftet = bookinger_her.find((b) => b.status === "bekraeftet");
    if (bekraeftet) {
      slots.push({ fra, status: "optaget", booking: bekraeftet });
      continue;
    }
    if (bookinger_her.length > 0) {
      slots.push({ fra, status: "afventer", booking: bookinger_her[0] });
      continue;
    }

    // Kun startens position afgør fortid. Et kvarter, der er begyndt, kan ikke
    // bookes — databasen afviser det alligevel, fordi start_tid skal være i
    // fremtiden.
    const passeret = dato < idag.dato || (dato === idag.dato && fra <= idag.minutter);
    slots.push({ fra, status: passeret ? "fortid" : "ledig", booking: null });
  }

  return slots;
}

// Slår ens kvarterer efter hinanden sammen, så en booking tegnes som én blok med
// én tekst frem for som fire kasser i timen.
// To kvarterer slaas kun sammen, hvis de har samme status OG hoerer til samme
// booking. Uden det sidste ville to bookinger lige efter hinanden blive tegnet
// som én blok med den foerstes oplysninger.
export function tilSegmenter(slots: Slot[]): Segment[] {
  const ud: Segment[] = [];

  for (let i = 0; i < slots.length; i++) {
    const { fra, status, booking } = slots[i];
    const forrige = ud.at(-1);

    if (forrige && forrige.status === status && forrige.booking === booking) {
      forrige.til += SNAP;
      forrige.antal++;
      continue;
    }

    ud.push({ status, fra, til: fra + SNAP, antal: 1, booking });
  }

  return ud;
}

// Foreslået sluttidspunkt, når brugeren har valgt en start i gitteret.
//
// En time, hvis der er en time fri. Ellers frem til næste optagede kvarter, så
// forslaget aldrig er et tidsrum, databasen vil afvise.
export function foreslaaSlut(slots: Slot[], start: number): number {
  const foersteIndeks = slots.findIndex((s) => s.fra === start);
  const gitterTil = slots.length > 0 ? slots[slots.length - 1].fra + SNAP : start + SNAP;
  const oensket = Math.min(start + 60, gitterTil);
  if (foersteIndeks === -1) return oensket;

  let slut = start + SNAP;
  for (let i = foersteIndeks + 1; i < slots.length && slut < oensket; i++) {
    if (slots[i].status !== "ledig") break;
    slut += SNAP;
  }

  return slut;
}
