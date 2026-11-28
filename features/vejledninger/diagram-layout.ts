import dagre from "@dagrejs/dagre";
import { udgange, type GuideNode } from "./typer";

// Placering af diagrammets felter og pile, beregnet med dagre.
//
// Felternes højde afhænger af teksten og måles i browseren, før layoutet
// beregnes; bredden er fast. dagre lægger felterne i lag oppefra og ned og
// trækker pilene uden om hinanden, også når en vej går tilbage i en løkke.

export const FELT_BREDDE = 260;

// Kick-off-pillen over første trin. Den er ikke et trin i vejledningen, men et
// fast startpunkt i diagrammet, så første trin kan beholde sit eget indhold.
export const START = { noegle: "__start", bredde: 176, hoejde: 50 } as const;

const ETIKET = { bredde: 46, hoejde: 26 };

export type Punkt = { x: number; y: number };

export type LagtFelt = {
  noegle: string;
  // Øverste venstre hjørne.
  x: number;
  y: number;
  bredde: number;
  hoejde: number;
};

export type LagtPil = {
  id: string;
  fra: string;
  til: string;
  etiket: "Ja" | "Nej" | null;
  punkter: Punkt[];
  etiketPunkt: Punkt | null;
  // Peger opad: en vej, der går tilbage til et tidligere trin.
  tilbage: boolean;
};

export type Layout = { felter: LagtFelt[]; pile: LagtPil[]; bredde: number; hoejde: number };

export function laegUd(noder: GuideNode[], hoejder: Record<string, number>): Layout {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: "TB", nodesep: 56, ranksep: 72, edgesep: 28, marginx: 28, marginy: 28 });
  g.setDefaultEdgeLabel(() => ({}));

  const findes = new Set(noder.map((n) => n.noegle));

  for (const node of noder) {
    g.setNode(node.noegle, { width: FELT_BREDDE, height: hoejder[node.noegle] ?? 96 });
  }

  if (noder[0]) {
    g.setNode(START.noegle, { width: START.bredde, height: START.hoejde });
    g.setEdge(START.noegle, noder[0].noegle, { width: 0, height: 0, minlen: 1 }, "naeste");
  }

  for (const node of noder) {
    for (const ud of udgange(node)) {
      if (!findes.has(ud.til) || ud.til === node.noegle) continue;
      g.setEdge(
        node.noegle,
        ud.til,
        ud.etiket
          ? { width: ETIKET.bredde, height: ETIKET.hoejde, labelpos: "c" }
          : { width: 0, height: 0 },
        ud.etiket ?? "naeste"
      );
    }
  }

  dagre.layout(g);

  const felter: LagtFelt[] = [...(noder[0] ? [START.noegle] : []), ...noder.map((n) => n.noegle)].map((noegle) => {
    const n = g.node(noegle);
    const bredde = n.width;
    const hoejde = n.height;
    return { noegle, x: (n.x ?? 0) - bredde / 2, y: (n.y ?? 0) - hoejde / 2, bredde, hoejde };
  });

  const yFor = new Map(felter.map((f) => [f.noegle, f.y]));

  const pile: LagtPil[] = g.edges().map((e) => {
    const kant = g.edge(e);
    const etiket = e.name === "Ja" || e.name === "Nej" ? e.name : null;
    return {
      id: `${e.v}-${e.name}-${e.w}`,
      fra: e.v,
      til: e.w,
      etiket,
      punkter: kant.points ?? [],
      etiketPunkt:
        etiket && typeof kant.x === "number" && typeof kant.y === "number"
          ? { x: kant.x, y: kant.y }
          : null,
      tilbage: (yFor.get(e.w) ?? 0) < (yFor.get(e.v) ?? 0),
    };
  });

  const graf = g.graph();

  return { felter, pile, bredde: graf.width ?? FELT_BREDDE, hoejde: graf.height ?? 100 };
}

// En SVG-sti gennem punkterne med runde knæk, så pilene ikke ligner et
// regneark med streger.
export function bloedSti(punkter: Punkt[], radius = 14): string {
  if (punkter.length === 0) return "";
  if (punkter.length < 3) {
    return punkter.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  }

  let d = `M ${punkter[0].x} ${punkter[0].y}`;

  for (let i = 1; i < punkter.length - 1; i++) {
    const forrige = punkter[i - 1];
    const p = punkter[i];
    const naeste = punkter[i + 1];

    const ind = Math.hypot(p.x - forrige.x, p.y - forrige.y);
    const ud = Math.hypot(naeste.x - p.x, naeste.y - p.y);
    const r = Math.min(radius, ind / 2, ud / 2);

    const a = { x: p.x - ((p.x - forrige.x) / (ind || 1)) * r, y: p.y - ((p.y - forrige.y) / (ind || 1)) * r };
    const b = { x: p.x + ((naeste.x - p.x) / (ud || 1)) * r, y: p.y + ((naeste.y - p.y) / (ud || 1)) * r };

    d += ` L ${a.x} ${a.y} Q ${p.x} ${p.y} ${b.x} ${b.y}`;
  }

  const sidste = punkter[punkter.length - 1];
  return `${d} L ${sidste.x} ${sidste.y}`;
}

// Trinnumre til diagrammet: 1, 2, 3 … i den rækkefølge, man møder trinene, når
// man følger Ja-vejen først og derefter Nej. Kun de trin, træneren selv gør
// noget ved (trin, felter og anmodning) får et nummer; spørgsmål og slut-trin
// har deres egen form.
export function trinNumre(noder: GuideNode[]): Map<string, number> {
  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const set = new Set<string>();
  const numre = new Map<string, number>();

  const besoeg = (noegle: string) => {
    const stak = [noegle];
    while (stak.length > 0) {
      const k = stak.pop()!;
      if (set.has(k)) continue;
      const node = efterNoegle.get(k);
      if (!node) continue;
      set.add(k);
      if (node.type === "step" || node.type === "input" || node.type === "send-anmodning") {
        numre.set(k, numre.size + 1);
      }
      // Lagt på stakken baglæns, så Ja/næste besøges først.
      const ud = udgange(node).map((u) => u.til);
      for (let i = ud.length - 1; i >= 0; i--) stak.push(ud[i]);
    }
  };

  if (noder[0]) besoeg(noder[0].noegle);
  for (const n of noder) besoeg(n.noegle);
  return numre;
}
