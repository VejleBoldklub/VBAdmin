// Fælles hukommelse for bookerens navn, mail og mobil i browseren.
//
// Klubbens Trænerlogin fortæller ikke VBAdmin, hvem man er. Derfor huskes
// kontaktoplysningerne i browseren, så de kun skal skrives én gang (Kim,
// 2026-12-31). Lokalebooking og VEO-booking deler dem: har man booket det ene,
// er det andet udfyldt. Holdet huskes for sig, fordi de to bruger forskellige
// holdnavne. Oplysningerne kan altid overskrives i formularen og rettes på
// bookingen i Admin.

export type FaellesKontakt = { navn: string; email: string; mobil: string };

const FAELLES = "vb-kontakt";
// Ældre nøgler fra før fællesskabet. Læses som reserve, så ingen skal skrive igen.
const AELDRE = ["vb-booking-kontakt", "veo-kontakt"];

function laes(noegle: string): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(noegle) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function laesFaelles(): Partial<FaellesKontakt> {
  const kilder = [laes(FAELLES), ...AELDRE.map(laes)];
  const ud: Partial<FaellesKontakt> = {};
  for (const k of ["navn", "email", "mobil"] as const) {
    for (const kilde of kilder) {
      const v = kilde[k];
      if (typeof v === "string" && v.trim() !== "") {
        ud[k] = v.slice(0, 200);
        break;
      }
    }
  }
  return ud;
}

export function gemFaelles(k: Partial<FaellesKontakt>) {
  try {
    const nu = laes(FAELLES);
    for (const f of ["navn", "email", "mobil"] as const) {
      const v = k[f]?.trim();
      if (v) nu[f] = v;
    }
    localStorage.setItem(FAELLES, JSON.stringify(nu));
  } catch {
    // Privat browsing kan afvise localStorage. Så må det skrives igen næste gang.
  }
}
