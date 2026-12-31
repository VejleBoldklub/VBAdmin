import { gemFaelles, laesFaelles } from "@/lib/husk-kontakt";
import { FOERSTE, GAMLE_NAVNE, klokke, KVARTER, SIDSTE } from "@/features/veobooking/koe";

// Delt af VEO-siderne.

export const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700 disabled:bg-slate-50 disabled:text-slate-400";
export const MAERKAT = "block text-sm font-semibold text-slate-800";

export const TIDER: string[] = [];
for (let m = FOERSTE; m <= SIDSTE; m += KVARTER) TIDER.push(klokke(m));


const HUSK = "veo-kontakt";

export type Kontakt = { navn: string; mobil: string; hold: string; email: string };

export function laesKontakt(): Kontakt {
  // Navn, mail og mobil deles med lokalebooking (lib/husk-kontakt.ts).
  const f = laesFaelles();
  let hold = "";
  try {
    const v = JSON.parse(localStorage.getItem(HUSK) ?? "{}") as Record<string, unknown>;
    if (typeof v.hold === "string") hold = GAMLE_NAVNE[v.hold] ?? v.hold;
  } catch {
    // Intet hold husket.
  }
  return { navn: f.navn ?? "", mobil: f.mobil ?? "", hold, email: f.email ?? "" };
}

export function huskKontakt(navn: string, mobil: string, hold: string, email: string) {
  gemFaelles({ navn, mobil, email });
  try {
    localStorage.setItem(HUSK, JSON.stringify({ navn, mobil, hold, email }));
  } catch {
    // Privat browsing kan afvise localStorage. Så må navnet skrives igen næste gang.
  }
}

