import type { FeltType } from "./typer";

// En anmodning sendt fra en vejledning, fx om en træningskamp.
//
// Værdierne gemmes sammen med feltets tekst og type, ikke kun nøglen. Rettes
// vejledningen senere, skal en gammel anmodning stadig kunne læses, som den så
// ud, da den blev sendt.

export const ANMODNING_STATUSSER = ["ny", "godkendt", "afvist"] as const;
export type AnmodningStatus = (typeof ANMODNING_STATUSSER)[number];

export const STATUS_NAVNE: Record<AnmodningStatus, string> = {
  ny: "Ny",
  godkendt: "Godkendt",
  afvist: "Afvist",
};

export type AnmodningData = { noegle: string; label: string; type: FeltType; vaerdi: string }[];

export type Anmodning = {
  id: string;
  guideId: string | null;
  guideTitel: string;
  data: AnmodningData;
  status: AnmodningStatus;
  kommentar: string | null;
  traenerNavn: string;
  traenerMail: string;
  oprettet: string;
  besluttetAt: string | null;
  besluttetAf: string | null;
};

export function erAnmodningStatus(v: unknown): v is AnmodningStatus {
  return typeof v === "string" && ANMODNING_STATUSSER.some((s) => s === v);
}
