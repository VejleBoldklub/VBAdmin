// Husker bookerens kontaktoplysninger i browseren, så de er udfyldt næste gang.
//
// Klubbens hjemmeside fortæller ikke iframen, hvem der er logget ind på
// Trænerlogin, så det er det nærmeste, vi kommer. Oplysningerne bliver på
// brugerens egen enhed og sendes ikke nogen steder hen, før de bruges i en
// booking. Gemmes først, når en booking er lykkedes, så en tastefejl i en
// afvist formular ikke bliver husket.

export type HuskedeKontakt = { navn: string; email: string; mobil: string; hold: string };

const NOEGLE = "vb-booking-kontakt";

export function laesKontakt(): Partial<HuskedeKontakt> {
  try {
    const v = JSON.parse(localStorage.getItem(NOEGLE) ?? "{}") as Record<string, unknown>;
    const ud: Partial<HuskedeKontakt> = {};
    for (const k of ["navn", "email", "mobil", "hold"] as const) {
      if (typeof v[k] === "string") ud[k] = (v[k] as string).slice(0, 200);
    }
    return ud;
  } catch {
    return {};
  }
}

export function gemKontakt(k: HuskedeKontakt) {
  try {
    localStorage.setItem(NOEGLE, JSON.stringify(k));
  } catch {
    // Privat browsing kan afvise localStorage. Så må det skrives igen næste gang.
  }
}
