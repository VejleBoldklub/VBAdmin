// Vejledningernes domæne: en vejledning og dens trin.
//
// Filen har ingen importer, så både serverkoden, de offentlige sider og
// editoren i browseren kan bruge den uden at trække andet med sig.
//
// Tabellerne står i supabase/vejledninger.sql. Felterne her hedder som i
// databasen, men i camelCase; oversættelsen sker ét sted, i data.ts.

export const NODE_TYPER = ["step", "question", "end"] as const;
export type NodeType = (typeof NODE_TYPER)[number];

export const NODE_FARVER = ["neutral", "red", "green", "warning"] as const;
export type NodeFarve = (typeof NODE_FARVER)[number];

export const NODE_TYPE_NAVNE: Record<NodeType, string> = {
  step: "Trin",
  question: "Spørgsmål (ja/nej)",
  end: "Slut",
};

export const NODE_FARVE_NAVNE: Record<NodeFarve, string> = {
  neutral: "Neutral",
  red: "Rød (vigtigt)",
  green: "Grøn (løst)",
  warning: "Gul (bemærk)",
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
  opdateretAt: string;
};

// Trinene står i den rækkefølge, de skal vises i editoren. Det første er
// vejledningens start.
export type Guide = GuideMeta & { noder: GuideNode[] };

export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const NOEGLE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export const MAKS = {
  slug: 80,
  titel: 120,
  kategori: 60,
  beskrivelse: 300,
  overskrift: 160,
  broedtekst: 2000,
  noder: 80,
  minutter: 240,
} as const;

export function erNodeType(v: unknown): v is NodeType {
  return typeof v === "string" && NODE_TYPER.some((t) => t === v);
}

export function erNodeFarve(v: unknown): v is NodeFarve {
  return typeof v === "string" && NODE_FARVER.some((f) => f === v);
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
export function udgange(node: GuideNode): { til: string; etiket: "Ja" | "Nej" | null }[] {
  if (node.type === "step") return node.naeste ? [{ til: node.naeste, etiket: null }] : [];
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

export type GuideInput = Omit<GuideMeta, "id" | "opdateretAt"> & { noder: NodeInput[] };

// Svaret fra adminfladens handlinger. Ligger her og ikke i actions.ts, fordi
// et "use server"-modul kun må eksportere handlinger.
export type Svar<T extends object = object> = ({ ok: true } & T) | { ok: false; fejl: string };
