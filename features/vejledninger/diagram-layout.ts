import { harNaeste, type GuideNode } from "./typer";

// Placering af diagrammets kort i et fast kolonnegitter.
//
// Hovedvejen — fra første trin og videre ad "næste" og Ja — står i én lige
// kolonne. Et Nej fører til højre, til et kort i samme række, og en gren
// fortsætter nedad i sin egen kolonne. Alle kort er lige store, så diagrammet
// kan læses som en tabel: én række pr. skridt.
//
// En pil, der ville gå tilbage op i diagrammet (en løkke) eller på tværs over
// andre kort, tegnes ikke. Kortet får i stedet en note: "↻ start derefter
// forfra" eller "↻ tilbage til trin 3". Lange pile på kryds og tværs gjorde
// diagrammet sværere at læse end selve vejledningen.

export type Placering = { kol: number; raekke: number };

export type Kant = {
  fra: string;
  til: string;
  etiket: "Ja" | "Nej" | null;
};

export type Gitter = {
  placering: Map<string, Placering>;
  kanter: Kant[];
  noter: Map<string, string>;
  // Trinnumre på hovedvejen. Sidegrene og spørgsmål/slut får intet nummer.
  numre: Map<string, number>;
  kolonner: number;
  raekker: number;
};

// Den vej, et trin fører videre ad i sin egen kolonne: næste eller Ja.
function primaer(node: GuideNode): { til: string; etiket: "Ja" | null } | null {
  if (harNaeste(node.type)) return node.naeste ? { til: node.naeste, etiket: null } : null;
  if (node.type === "question") return node.ja ? { til: node.ja, etiket: "Ja" } : null;
  return null;
}

export function placerKort(noder: GuideNode[]): Gitter {
  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const placering = new Map<string, Placering>();
  const optaget = new Set<string>();
  const kanter: Kant[] = [];
  const henvisninger: { fra: string; til: string; svar: "Ja" | "Nej" | null }[] = [];
  const hovedvej: string[] = [];
  const grene: { fra: string; til: string; kol: number; raekke: number }[] = [];

  const saet = (noegle: string, kol: number, raekke: number) => {
    let r = raekke;
    while (optaget.has(`${kol}:${r}`)) r++;
    placering.set(noegle, { kol, raekke: r });
    optaget.add(`${kol}:${r}`);
    return r;
  };

  // En kæde: fra et kort og nedad i samme kolonne, så længe der er en primær
  // vej til et kort, der ikke er placeret endnu.
  const kaede = (start: string, kol: number, raekke: number, erHovedvej: boolean) => {
    let noegle: string | null = start;
    let r = raekke;
    while (noegle) {
      const node = efterNoegle.get(noegle);
      if (!node) break;
      r = saet(noegle, kol, r);
      if (erHovedvej) hovedvej.push(noegle);

      if (node.type === "question" && node.nej && efterNoegle.has(node.nej)) {
        grene.push({ fra: noegle, til: node.nej, kol: kol + 1, raekke: r });
      }

      const videre = primaer(node);
      if (!videre || !efterNoegle.has(videre.til)) break;
      if (placering.has(videre.til)) {
        henvisninger.push({ fra: noegle, til: videre.til, svar: videre.etiket });
        break;
      }
      kanter.push({ fra: noegle, til: videre.til, etiket: videre.etiket });
      noegle = videre.til;
      r += 1;
    }
  };

  if (noder[0]) kaede(noder[0].noegle, 0, 0, true);

  // Nej-grenene først, når hovedvejen står, så et kort, der både kan nås ad
  // hovedvejen og en gren, havner på hovedvejen.
  for (let i = 0; i < grene.length; i++) {
    const g = grene[i];
    if (placering.has(g.til)) {
      henvisninger.push({ fra: g.fra, til: g.til, svar: "Nej" });
      continue;
    }
    kanter.push({ fra: g.fra, til: g.til, etiket: "Nej" });
    kaede(g.til, g.kol, g.raekke, false);
  }

  // Trin, der ikke kan nås fra start, står nederst i første kolonne. Editoren
  // advarer om dem; diagrammet skal bare ikke skjule dem.
  const sidsteRaekke = Math.max(-1, ...[...placering.values()].map((p) => p.raekke));
  let r = sidsteRaekke + 1;
  for (const n of noder) if (!placering.has(n.noegle)) r = saet(n.noegle, 0, r) + 1;

  const numre = new Map<string, number>();
  for (const k of hovedvej) {
    const t = efterNoegle.get(k)?.type;
    if (t === "step" || t === "input" || t === "send-anmodning") numre.set(k, numre.size + 1);
  }

  const noter = new Map<string, string>();
  for (const h of henvisninger) {
    const maal = efterNoegle.get(h.til)!;
    const fra = placering.get(h.fra)!;
    const til = placering.get(h.til)!;
    const nr = numre.get(h.til);
    const hvor =
      h.til === noder[0]?.noegle
        ? "start derefter forfra"
        : `${til.raekke <= fra.raekke ? "tilbage til" : "videre til"} ${
            nr ? `trin ${nr}` : `“${maal.overskrift.length > 32 ? `${maal.overskrift.slice(0, 30)}…` : maal.overskrift}”`
          }`;
    const tekst = `${h.svar ? `${h.svar}: ` : ""}↻ ${hvor}`;
    noter.set(h.fra, noter.has(h.fra) ? `${noter.get(h.fra)} · ${tekst}` : tekst);
  }

  const alle = [...placering.values()];
  return {
    placering,
    kanter,
    noter,
    numre,
    kolonner: Math.max(1, ...alle.map((p) => p.kol + 1)),
    raekker: Math.max(1, ...alle.map((p) => p.raekke + 1)),
  };
}
