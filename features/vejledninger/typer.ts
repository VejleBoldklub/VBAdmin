// Vejledningernes domæne: en vejledning og dens trin.
//
// Filen har ingen importer, så både serverkoden, de offentlige sider og
// editoren i browseren kan bruge den uden at trække andet med sig.
//
// Tabellerne står i supabase/vejledninger.sql. Felterne her hedder som i
// databasen, men i camelCase; oversættelsen sker ét sted, i data.ts.

//   step            gør noget, og gå videre
//   question        ja/nej
//   input           træneren udfylder felter (kampnr, dato …), som senere trin
//                   kan bruge i mail- og sms-tekster med {{noegle}}
//   send-anmodning  felterne sendes til klubben som en anmodning
//   end             her slutter vejen
export const NODE_TYPER = ["step", "question", "input", "send-anmodning", "end"] as const;
export type NodeType = (typeof NODE_TYPER)[number];

export const NODE_FARVER = ["neutral", "red", "green", "warning"] as const;
export type NodeFarve = (typeof NODE_FARVER)[number];

export const NODE_TYPE_NAVNE: Record<NodeType, string> = {
  step: "Trin",
  question: "Spørgsmål (ja/nej)",
  input: "Udfyld felter",
  "send-anmodning": "Send anmodning",
  end: "Slut",
};

export const NODE_FARVE_NAVNE: Record<NodeFarve, string> = {
  neutral: "Neutral",
  red: "Rød (vigtigt)",
  green: "Grøn (løst)",
  warning: "Gul (bemærk)",
};

// En knap på et trin.
//   ring    tel:     vaerdi er telefonnummeret
//   sms     sms:     vaerdi er nummeret, mailtekst bruges som besked
//   mail    mailto:  vaerdi er adressen, med forudfyldt emne og tekst
//   link    https:   åbnes i en ny fane
//   kopier           vaerdi er teksten, der kopieres
// Tekster kan indeholde {{noegle}} fra tidligere udfyldte felter.
export const HANDLING_TYPER = ["ring", "mail", "sms", "link", "kopier"] as const;
export type HandlingType = (typeof HANDLING_TYPER)[number];

export const HANDLING_TYPE_NAVNE: Record<HandlingType, string> = {
  ring: "Ring op",
  mail: "Skriv mail",
  sms: "Send sms",
  link: "Åbn link",
  kopier: "Kopiér tekst",
};

export type Handling = {
  type: HandlingType;
  label: string;
  vaerdi: string;
  mailemne: string;
  mailtekst: string;
  // Primær er den store røde knap; sekundær en lys knap ved siden af.
  primaer: boolean;
};

export const FELT_TYPER = ["tekst", "tal", "dato", "tid"] as const;
export type FeltType = (typeof FELT_TYPER)[number];

export const FELT_TYPE_NAVNE: Record<FeltType, string> = {
  tekst: "Tekst",
  tal: "Tal",
  dato: "Dato",
  tid: "Tidspunkt",
};

// Et felt på et input-trin. Nøglen er det, der skrives i {{…}}.
export type InputFelt = {
  noegle: string;
  label: string;
  type: FeltType;
  paakraevet: boolean;
};

export type GuideNode = {
  noegle: string;
  type: NodeType;
  farve: NodeFarve;
  ikon: string | null;
  overskrift: string;
  broedtekst: string;
  // Stien i bucketen gemmes; adressen regnes ud, når trinet hentes.
  billedeSti: string | null;
  billedeUrl: string | null;
  // Nøglen på det næste trin. step bruger naeste, question bruger ja og nej,
  // end bruger ingen af dem.
  naeste: string | null;
  ja: string | null;
  nej: string | null;
  handlinger: Handling[];
  // Kun på input-trin.
  felter: InputFelt[];
};

export type GuideMeta = {
  id: string;
  slug: string;
  titel: string;
  kategori: string;
  ikon: string;
  beskrivelse: string;
  estimeretMinutter: number | null;
  sortering: number;
  publiceret: boolean;
  oprettetAt: string;
  opdateretAt: string;
};

// Trinene står i den rækkefølge, de skal vises i editoren. Det første er
// vejledningens start.
export type Guide = GuideMeta & { noder: GuideNode[] };

export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const NOEGLE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
export const FELT_NOEGLE = /^[a-z][a-z0-9_]{0,29}$/;

export const MAKS = {
  slug: 80,
  titel: 120,
  kategori: 60,
  beskrivelse: 300,
  overskrift: 160,
  broedtekst: 2000,
  noder: 80,
  minutter: 240,
  handlinger: 6,
  handlingLabel: 60,
  handlingVaerdi: 500,
  mailemne: 200,
  mailtekst: 2000,
  felter: 12,
  feltLabel: 80,
  feltVaerdi: 500,
} as const;

export function erNodeType(v: unknown): v is NodeType {
  return typeof v === "string" && NODE_TYPER.some((t) => t === v);
}

export function erNodeFarve(v: unknown): v is NodeFarve {
  return typeof v === "string" && NODE_FARVER.some((f) => f === v);
}

export function erHandlingType(v: unknown): v is HandlingType {
  return typeof v === "string" && HANDLING_TYPER.some((t) => t === v);
}

export function erFeltType(v: unknown): v is FeltType {
  return typeof v === "string" && FELT_TYPER.some((t) => t === v);
}

// Trin, der fører videre med én pil, som et almindeligt trin.
export function harNaeste(type: NodeType): boolean {
  return type === "step" || type === "input" || type === "send-anmodning";
}

// Slug ud fra en titel: "Oprette træningskamp" → "oprette-traeningskamp".
export function tilSlug(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "oe")
    .replace(/å/g, "aa")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAKS.slug)
    .replace(/-+$/g, "");
}

// Startpunktet er det første trin. Der er ikke et særskilt felt til det: så
// kunne det pege på et trin, der var slettet.
export function startNode(noder: GuideNode[]): GuideNode | null {
  return noder[0] ?? null;
}

// De trin, et trin peger videre til, med etiketten på pilen.
export function udgange(node: Pick<GuideNode, "type" | "naeste" | "ja" | "nej">): { til: string; etiket: "Ja" | "Nej" | null }[] {
  if (harNaeste(node.type)) return node.naeste ? [{ til: node.naeste, etiket: null }] : [];
  if (node.type === "question") {
    const ud: { til: string; etiket: "Ja" | "Nej" | null }[] = [];
    if (node.ja) ud.push({ til: node.ja, etiket: "Ja" });
    if (node.nej) ud.push({ til: node.nej, etiket: "Nej" });
    return ud;
  }
  return [];
}

// Det, editoren sender til handlingen, når der gemmes. Billedets adresse er
// ikke med: den regnes ud fra stien, og en adresse sendt fra browseren skal
// ikke kunne gemmes.
export type NodeInput = Omit<GuideNode, "billedeUrl">;

export type GuideInput = Omit<GuideMeta, "id" | "oprettetAt" | "opdateretAt"> & { noder: NodeInput[] };

// Svaret fra adminfladens handlinger. Ligger her og ikke i actions.ts, fordi
// et "use server"-modul kun må eksportere handlinger.
export type Svar<T extends object = object> = ({ ok: true } & T) | { ok: false; fejl: string };
