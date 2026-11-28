import { henvisninger, tjekFelt, tjekHandling } from "./handlinger";
import { harNaeste, NOEGLE, MAKS, startNode, udgange, type GuideNode } from "./typer";

// Kontrol af en vejledning som graf.
//
// Køres både i editoren, mens der skrives, og i handlingen, før der gemmes og
// publiceres. Databasen sikrer selv, at ingen henvisning peger på et trin, der
// ikke findes. At alle veje ender i et slut-trin, er derimod en egenskab ved
// hele grafen, og den kan kun kontrolleres her.
//
//   blokerer  vejledningen kan slet ikke gemmes — fx en død henvisning eller
//             en nøgle, der er brugt to gange. Databasen ville afvise den.
//   fejl      vejledningen kan gemmes som kladde, men ikke publiceres — fx et
//             spørgsmål, hvor Nej ikke fører nogen steder hen endnu.
//   advarsel  den kan publiceres, men der er sandsynligvis noget glemt.

export type Problem = {
  niveau: "blokerer" | "fejl" | "advarsel";
  // Det trin, problemet handler om, så editoren kan vise det ved trinet.
  noegle: string | null;
  tekst: string;
};

export function validerNoder(noder: GuideNode[]): Problem[] {
  const problemer: Problem[] = [];
  const blokerer = (noegle: string | null, tekst: string) =>
    problemer.push({ niveau: "blokerer", noegle, tekst });
  const fejl = (noegle: string | null, tekst: string) =>
    problemer.push({ niveau: "fejl", noegle, tekst });
  const advarsel = (noegle: string | null, tekst: string) =>
    problemer.push({ niveau: "advarsel", noegle, tekst });

  if (noder.length === 0) {
    fejl(null, "Vejledningen har ingen trin.");
    return problemer;
  }

  if (noder.length > MAKS.noder) blokerer(null, `En vejledning kan højst have ${MAKS.noder} trin.`);

  const noegler = new Set<string>();
  const feltNoegler = new Set<string>();

  for (const node of noder) {
    if (!NOEGLE.test(node.noegle)) {
      blokerer(
        node.noegle || null,
        `Nøglen "${node.noegle}" er ugyldig. Brug små bogstaver, tal, - og _ (højst 40 tegn).`
      );
    } else if (noegler.has(node.noegle)) {
      blokerer(node.noegle, `Nøglen "${node.noegle}" er brugt mere end én gang.`);
    }
    noegler.add(node.noegle);

    if (node.overskrift.trim() === "") blokerer(node.noegle, "Trinet mangler en overskrift.");
    if (node.overskrift.length > MAKS.overskrift) {
      blokerer(node.noegle, `Overskriften må højst være ${MAKS.overskrift} tegn.`);
    }
    if (node.broedtekst.length > MAKS.broedtekst) {
      blokerer(node.noegle, `Teksten må højst være ${MAKS.broedtekst} tegn.`);
    }

    if (harNaeste(node.type) && !node.naeste) fejl(node.noegle, "Vælg hvilket trin der kommer bagefter.");

    if (node.handlinger.length > MAKS.handlinger) {
      blokerer(node.noegle, `Et trin kan højst have ${MAKS.handlinger} knapper.`);
    }
    for (const h of node.handlinger) {
      const t = tjekHandling(h);
      if (t) blokerer(node.noegle, t);
    }

    if (node.type === "input") {
      if (node.felter.length === 0) fejl(node.noegle, "Tilføj mindst ét felt, træneren skal udfylde.");
      if (node.felter.length > MAKS.felter) blokerer(node.noegle, `Højst ${MAKS.felter} felter pr. trin.`);
      for (const f of node.felter) {
        const t = tjekFelt(f);
        if (t) blokerer(node.noegle, t);
        else if (feltNoegler.has(f.noegle)) blokerer(node.noegle, `Feltnøglen "${f.noegle}" er brugt mere end én gang i vejledningen.`);
        feltNoegler.add(f.noegle);
      }
    }
    if (node.type === "question") {
      if (!node.ja) fejl(node.noegle, "Vælg hvor Ja fører hen.");
      if (!node.nej) fejl(node.noegle, "Vælg hvor Nej fører hen.");
    }
  }

  for (const node of noder) {
    for (const ud of udgange(node)) {
      if (!noegler.has(ud.til)) {
        blokerer(node.noegle, `Peger på trinet "${ud.til}", som ikke findes.`);
      } else if (ud.til === node.noegle) {
        blokerer(node.noegle, "Trinet peger på sig selv.");
      }
    }
  }

  // {{felt}} i en tekst, som intet input-trin udfylder. Ikke en fejl — teksten
  // viser blot ___ — men næsten altid en stavefejl.
  for (const node of noder) {
    const tekster = [node.broedtekst, ...node.handlinger.flatMap((h) => [h.label, h.vaerdi, h.mailemne, h.mailtekst])];
    const ukendte = [...new Set(tekster.flatMap(henvisninger))].filter((k) => !feltNoegler.has(k));
    if (ukendte.length > 0) {
      advarsel(node.noegle, `Ukendt felt i teksten: ${ukendte.map((k) => `{{${k}}}`).join(", ")}.`);
    }
  }

  if (noder.some((n) => n.type === "send-anmodning") && !noder.some((n) => n.type === "input")) {
    advarsel(null, "Vejledningen sender en anmodning, men har intet trin, hvor træneren udfylder felter.");
  }

  if (!noder.some((n) => n.type === "end")) {
    fejl(null, "Vejledningen har intet slut-trin. Alle veje skal ende i et.");
  }

  // Hvilke trin kan nås fra start, og hvilke kan nå et slut-trin?
  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const start = startNode(noder)!;

  const naaet = new Set<string>([start.noegle]);
  const koe = [start.noegle];
  while (koe.length > 0) {
    const node = efterNoegle.get(koe.shift()!);
    if (!node) continue;
    for (const ud of udgange(node)) {
      if (efterNoegle.has(ud.til) && !naaet.has(ud.til)) {
        naaet.add(ud.til);
        koe.push(ud.til);
      }
    }
  }

  const afstand = afstandTilSlut(noder);

  for (const node of noder) {
    if (!naaet.has(node.noegle)) {
      advarsel(node.noegle, "Trinet kan ikke nås fra start.");
    } else if (!afstand.has(node.noegle)) {
      // Fx et trin, der peger tilbage i en løkke uden udgang.
      fejl(node.noegle, "Vejen herfra ender aldrig i et slut-trin.");
    }
  }

  return problemer;
}

// Kan ikke gemmes.
export function blokererGem(problemer: Problem[]): boolean {
  return problemer.some((p) => p.niveau === "blokerer");
}

// Kan ikke publiceres.
export function blokererPublicering(problemer: Problem[]): boolean {
  return problemer.some((p) => p.niveau === "blokerer" || p.niveau === "fejl");
}

// Det mindste antal skridt fra hvert trin til nærmeste slut-trin. Et trin, der
// ikke kan nå et slut-trin, er ikke med.
//
// Bruges også af den interaktive visning til fremdriftslinjen: hvor langt man
// er nået i forhold til, hvor langt der mindst er tilbage.
export function afstandTilSlut(noder: GuideNode[]): Map<string, number> {
  const ind = new Map<string, string[]>();
  for (const node of noder) {
    for (const ud of udgange(node)) {
      ind.set(ud.til, [...(ind.get(ud.til) ?? []), node.noegle]);
    }
  }

  const afstand = new Map<string, number>();
  const koe: string[] = [];
  for (const node of noder) {
    if (node.type === "end") {
      afstand.set(node.noegle, 0);
      koe.push(node.noegle);
    }
  }

  while (koe.length > 0) {
    const noegle = koe.shift()!;
    const d = afstand.get(noegle)!;
    for (const fra of ind.get(noegle) ?? []) {
      if (!afstand.has(fra)) {
        afstand.set(fra, d + 1);
        koe.push(fra);
      }
    }
  }

  return afstand;
}

export type Valg = { noegle: string; svar: "Ja" | "Nej" | null };

// Den korteste vej fra start til et bestemt trin, som en historik af valg.
// Bruges, når man klikker på et felt i diagrammet: den interaktive visning
// starter dér, men med brødkrummer og en Tilbage-knap, der giver mening.
export function vejTil(noder: GuideNode[], maal: string): Valg[] {
  const start = startNode(noder);
  if (!start) return [];

  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const forrige = new Map<string, Valg | null>([[start.noegle, null]]);
  const koe = [start.noegle];

  while (koe.length > 0) {
    const noegle = koe.shift()!;
    if (noegle === maal) break;
    const node = efterNoegle.get(noegle);
    if (!node) continue;
    for (const ud of udgange(node)) {
      if (!forrige.has(ud.til) && efterNoegle.has(ud.til)) {
        forrige.set(ud.til, { noegle, svar: ud.etiket });
        koe.push(ud.til);
      }
    }
  }

  if (!forrige.has(maal)) return [{ noegle: maal, svar: null }];

  // Baglæns fra målet. Svaret hører til det trin, det blev givet på — det
  // står på den pil, der førte videre — og det sidste trin har intet endnu.
  const vej: Valg[] = [{ noegle: maal, svar: null }];
  let f = forrige.get(maal);

  while (f) {
    vej.unshift(f);
    f = forrige.get(f.noegle);
  }

  return vej;
}
