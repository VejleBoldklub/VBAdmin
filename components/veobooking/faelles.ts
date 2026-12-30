import { FOERSTE, klokke, KVARTER, SIDSTE } from "@/features/veobooking/koe";

// Delt mellem formularen og kampprogrammet.

export const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700 disabled:bg-slate-50 disabled:text-slate-400";
export const MAERKAT = "block text-sm font-semibold text-slate-800";

export const TIDER: string[] = [];
for (let m = FOERSTE; m <= SIDSTE; m += KVARTER) TIDER.push(klokke(m));


const HUSK = "veo-kontakt";

export function laesKontakt(): { navn: string; mobil: string; hold: string } {
  try {
    const v = JSON.parse(localStorage.getItem(HUSK) ?? "{}") as Record<string, unknown>;
    return {
      navn: typeof v.navn === "string" ? v.navn : "",
      mobil: typeof v.mobil === "string" ? v.mobil : "",
      hold: typeof v.hold === "string" ? v.hold : "",
    };
  } catch {
    return { navn: "", mobil: "", hold: "" };
  }
}

export function huskKontakt(navn: string, mobil: string, hold: string) {
  try {
    localStorage.setItem(HUSK, JSON.stringify({ navn, mobil, hold }));
  } catch {
    // Privat browsing kan afvise localStorage. Så må navnet skrives igen næste gang.
  }
}

