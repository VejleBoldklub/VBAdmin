import type { GuideNode, NodeInput, NodeType } from "@/features/vejledninger/typer";

// Editorens udgave af et trin.
//
// Henvisningerne peger på et internt id (uid), ikke på nøglen. Så kan nøglen
// rettes, uden at de trin, der peger på den, mister forbindelsen — og et trin
// kan slettes, uden at en anden nøgle med samme navn overtager pilene.
// Nøglerne sættes først på igen, når der vises eller gemmes.
export type EditorNode = Omit<GuideNode, "naeste" | "ja" | "nej"> & {
  uid: string;
  naeste: string | null;
  ja: string | null;
  nej: string | null;
};

export function fraNoder(noder: GuideNode[]): EditorNode[] {
  // Forudsigelige id'er, ikke tilfældige. Editoren tegnes først på serveren og
  // derefter i browseren, og id'erne står i dropdownenes værdier: var de
  // tilfældige, ville de to gange ikke passe sammen, og dropdownene ville stå
  // tomme. Nye trin, som kun findes i browseren, får tilfældige id'er.
  const uidFor = new Map(noder.map((n, i) => [n.noegle, `gemt-${i}`]));
  const til = (noegle: string | null) => (noegle ? (uidFor.get(noegle) ?? null) : null);

  return noder.map((n) => ({
    ...n,
    uid: uidFor.get(n.noegle)!,
    naeste: til(n.naeste),
    ja: til(n.ja),
    nej: til(n.nej),
  }));
}

export function tilNoder(noder: EditorNode[]): GuideNode[] {
  const noegleFor = new Map(noder.map((n) => [n.uid, n.noegle]));
  const til = (uid: string | null) => (uid ? (noegleFor.get(uid) ?? null) : null);

  return noder.map((n) => ({
    noegle: n.noegle,
    type: n.type,
    farve: n.farve,
    ikon: n.ikon,
    overskrift: n.overskrift,
    broedtekst: n.broedtekst,
    billedeSti: n.billedeSti,
    billedeUrl: n.billedeUrl,
    naeste: n.type === "step" ? til(n.naeste) : null,
    ja: n.type === "question" ? til(n.ja) : null,
    nej: n.type === "question" ? til(n.nej) : null,
  }));
}

export function tilInput(noder: EditorNode[]): NodeInput[] {
  return tilNoder(noder).map((n) => ({
    noegle: n.noegle,
    type: n.type,
    farve: n.farve,
    ikon: n.ikon,
    overskrift: n.overskrift,
    broedtekst: n.broedtekst,
    billedeSti: n.billedeSti,
    naeste: n.naeste,
    ja: n.ja,
    nej: n.nej,
  }));
}

const PRAEFIKS: Record<NodeType, string> = { step: "s", question: "q", end: "e" };

// Den første ledige nøgle af formen s1, s2 … for et nyt trin.
export function naesteNoegle(noder: EditorNode[], type: NodeType): string {
  const brugt = new Set(noder.map((n) => n.noegle));
  for (let i = 1; ; i++) {
    const noegle = `${PRAEFIKS[type]}${i}`;
    if (!brugt.has(noegle)) return noegle;
  }
}

export function nytTrin(noder: EditorNode[], type: NodeType): EditorNode {
  return {
    uid: crypto.randomUUID(),
    noegle: naesteNoegle(noder, type),
    type,
    farve: type === "end" ? "green" : "neutral",
    ikon: null,
    overskrift: type === "question" ? "Nyt spørgsmål?" : type === "end" ? "Færdig" : "Nyt trin",
    broedtekst: "",
    billedeSti: null,
    billedeUrl: null,
    naeste: null,
    ja: null,
    nej: null,
  };
}
