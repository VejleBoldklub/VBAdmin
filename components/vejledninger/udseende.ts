import type { NodeFarve } from "@/features/vejledninger/typer";

// Et trins farve, oversat til klasser. Klasserne står fuldt udskrevet, så
// Tailwind kan finde dem i kildekoden.
//
//   accent   streg og ikonets farve
//   boble    baggrunden bag ikonet
//   flade    baggrunden på et slut-kort og et slut-felt i diagrammet
//   kant     kanten på samme
export const FARVE: Record<
  NodeFarve,
  { accent: string; streg: string; boble: string; flade: string; kant: string; tekst: string }
> = {
  neutral: {
    accent: "text-[#a50d12]",
    streg: "bg-[#e8191f]",
    boble: "bg-[#fdeced] text-[#a50d12]",
    flade: "bg-white",
    kant: "border-slate-200",
    tekst: "text-slate-950",
  },
  red: {
    accent: "text-[#a50d12]",
    streg: "bg-[#a50d12]",
    boble: "bg-[#a50d12] text-white",
    flade: "bg-[#fdeced]",
    kant: "border-[#f5b8bb]",
    tekst: "text-[#5c0609]",
  },
  green: {
    accent: "text-[#2f7d4a]",
    streg: "bg-[#2f7d4a]",
    boble: "bg-[#2f7d4a] text-white",
    flade: "bg-[#ecf6ef]",
    kant: "border-[#b7dcc3]",
    tekst: "text-[#173d24]",
  },
  warning: {
    accent: "text-[#b45309]",
    streg: "bg-[#d97706]",
    boble: "bg-[#fde9c4] text-[#92400e]",
    flade: "bg-[#fff7e8]",
    kant: "border-[#f6d79b]",
    tekst: "text-[#5b2a06]",
  },
};

export const PIL_FARVE = {
  naeste: "#94a3b8",
  Ja: "#2f7d4a",
  Nej: "#e8191f",
} as const;
