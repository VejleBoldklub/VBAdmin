import { renTekst } from "./markdown";
import type { Soegelink } from "./soegelinks";
import type { Guide } from "./typer";

// Søgningen bag "Hvad skal du?".
//
// Lille og lokal: der er tale om nogle få vejledninger og en håndfuld links,
// så alt hentes og gennemsøges på serveren pr. forespørgsel. Ingen søgemaskine
// og ingen databaseindeks.
//
// Tolerant over for det, man skriver på en telefon på sidelinjen:
//   - store/små bogstaver og accenter er ligegyldige
//   - æ/ø/å matcher både "ae/oe/aa" og "a/o" ("korsel" finder "kørsel")
//   - begyndelsen af et ord er nok ("aflys" finder "aflyse")
//   - et eller to forkerte bogstaver tilgives, afhængigt af ordets længde
//   - fyldord som "jeg", "skal", "en" ignoreres

const FYLDORD = new Set([
  "en", "et", "at", "og", "i", "pa", "paa", "til", "af", "for", "med", "om", "den", "det", "de",
  "jeg", "vi", "du", "min", "mit", "mine", "skal", "kan", "vil", "hvordan", "hvad", "hvor", "man",
  "er", "som", "fra", "sig", "der", "ma", "maa",
]);

// To skrivemåder pr. ord: æ→ae og æ→a. Den ene fanger "koersel", den anden
// "korsel", og begge finder "kørsel".
function varianter(tekst: string): string[] {
  const s = tekst.toLowerCase();
  const fold = (t: string) =>
    t
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const lang = fold(s.replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa"));
  const kort = fold(s.replace(/æ/g, "a").replace(/ø/g, "o").replace(/å/g, "a"));
  return lang === kort ? [lang] : [lang, kort];
}

function ord(tekst: string): string[] {
  return [...new Set(varianter(tekst).flatMap((v) => v.split(" ")).filter(Boolean))];
}

// Damerau-Levenshtein med en øvre grænse; returnerer grænse+1, hvis den
// overskrides, så sammenligningen kan stoppe tidligt.
function afstand(a: string, b: string, graense: number): number {
  if (Math.abs(a.length - b.length) > graense) return graense + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let raekkeMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const pris = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + pris);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
      raekkeMin = Math.min(raekkeMin, d[i][j]);
    }
    if (raekkeMin > graense) return graense + 1;
  }
  return d[a.length][b.length];
}

// Hvor godt et søgeord passer på et ord i teksten: 1 = præcis, 0,9 =
// begyndelsen, 0,7 = én stavefejl, 0,5 = to. 0 = intet.
function passer(soeg: string, tekstOrd: string): number {
  if (soeg === tekstOrd) return 1;
  if (soeg.length >= 3 && tekstOrd.startsWith(soeg)) return 0.9;
  // Søgeordet er en længere form af ordet: "indmelding" finder "indmeld",
  // "aflyser" finder "aflys".
  if (tekstOrd.length >= 4 && soeg.startsWith(tekstOrd)) return 0.5;
  // Sammensatte ord: "godtgoerelse" inde i "koerselsgodtgoerelse".
  if (soeg.length >= 5 && tekstOrd.includes(soeg)) return 0.8;
  if (soeg.length < 4) return 0;
  const graense = soeg.length >= 8 ? 2 : 1;
  // Både hele ordet og dets begyndelse, så "aflyz" finder "aflyse".
  const hel = afstand(soeg, tekstOrd, graense);
  const start = afstand(soeg, tekstOrd.slice(0, soeg.length), graense);
  const bedst = Math.min(hel, start);
  // afstand giver grænse+1, når grænsen er overskredet — det er intet match,
  // ikke "to fejl".
  if (bedst > graense) return 0;
  return bedst === 1 ? 0.7 : bedst === 2 ? 0.5 : 0;
}

type Felt = { ord: string[]; vaegt: number };

function felt(tekst: string, vaegt: number): Felt {
  return { ord: ord(tekst), vaegt };
}

export function soegeord(q: string): string[] {
  const alle = ord(q);
  const uden = alle.filter((o) => !FYLDORD.has(o));
  return uden.length > 0 ? uden : alle;
}

// Point for et dokument. Hvert søgeord giver sit bedste match vægtet med
// feltets vægt. Med ét eller to søgeord skal alle rammes — ellers finder
// "aflys kamp" alt, der handler om kampe. Med flere er halvdelen nok, så en
// hel sætning ikke falder på ét ord.
function point(soeg: string[], felter: Felt[]): number {
  let sum = 0;
  let ramt = 0;
  for (const s of soeg) {
    let bedst = 0;
    for (const f of felter) {
      for (const o of f.ord) {
        const p = passer(s, o) * f.vaegt;
        if (p > bedst) bedst = p;
      }
    }
    if (bedst > 0) ramt++;
    sum += bedst;
  }
  const kraevet = soeg.length <= 2 ? soeg.length : Math.ceil(soeg.length / 2);
  if (ramt === 0 || ramt < kraevet) return 0;
  // Dokumenter, der rammer alle ord, kommer først.
  return sum + (ramt === soeg.length ? 10 : 0);
}

export type GuideHit = { guide: Guide; point: number };
export type LinkHit = { link: Soegelink; point: number };

export function soeg(
  q: string,
  guides: Guide[],
  links: Soegelink[]
): { guides: GuideHit[]; links: LinkHit[]; ord: string[] } {
  const s = soegeord(q);
  if (s.length === 0) return { guides: [], links: [], ord: [] };

  const guideHits = guides
    .map((g) => ({
      guide: g,
      point: point(s, [
        felt(g.titel, 3),
        felt(g.kategori, 1.5),
        felt(g.beskrivelse, 1.5),
        felt(
          g.noder
            .map((n) => `${n.overskrift} ${renTekst(n.broedtekst)} ${n.handlinger.map((h) => h.label).join(" ")}`)
            .join(" "),
          1
        ),
      ]),
    }))
    .filter((h) => h.point > 0)
    .sort((a, b) => b.point - a.point);

  const linkHits = links
    .map((l) => ({ link: l, point: point(s, [felt(l.titel, 3), felt(l.noegleord, 2.5)]) }))
    .filter((h) => h.point > 0)
    .sort((a, b) => b.point - a.point);

  return { guides: guideHits, links: linkHits, ord: s };
}
