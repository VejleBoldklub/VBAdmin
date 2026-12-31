// Husker bookerens kontaktoplysninger i browseren, så de er udfyldt næste gang.
//
// Navn, mail og mobil deles med VEO-booking (se lib/husk-kontakt.ts). Holdet
// huskes kun her. Gemmes, når bookingen sendes, så de er der næste gang, også
// hvis bookingen blev afvist af en anden grund end kontaktfelterne.

import { gemFaelles, laesFaelles } from "@/lib/husk-kontakt";

export type HuskedeKontakt = {
  navn: string;
  email: string;
  mobil: string;
  hold: string;
};

const NOEGLE = "vb-booking-kontakt";

export function laesKontakt(): Partial<HuskedeKontakt> {
  const ud: Partial<HuskedeKontakt> = { ...laesFaelles() };
  try {
    const v = JSON.parse(localStorage.getItem(NOEGLE) ?? "{}") as Record<
      string,
      unknown
    >;
    if (typeof v.hold === "string") ud.hold = v.hold.slice(0, 200);
  } catch {
    // Ingen hold husket.
  }
  return ud;
}

export function gemKontakt(k: HuskedeKontakt) {
  gemFaelles(k);
  try {
    localStorage.setItem(NOEGLE, JSON.stringify(k));
  } catch {
    // Privat browsing kan afvise localStorage. Så må det skrives igen næste gang.
  }
}
