// Henter og læser klubbens kampprogram fra dbujylland.dk.
//
// DBU har ikke et åbent API til kampprogrammer. Klubsiden
// /resultater/klub/681/kampprogram er derimod offentlig og må hentes efter
// sidens robots.txt. Den hentes én gang i døgnet (og når Admin trykker "Hent
// kampe nu"), så belastningen er den samme som en enkelt besøgende.
//
// Siden viser kampene for de rækker, der er valgt i "pools" (deres numre i
// listen over klubbens rækker, 0, 1, 2 ...). Derfor hentes listen først, så
// alle rækker kan vælges.
//
// Holdnavnene hos DBU passer ikke direkte på VBAdmins hold. Rækkens navn ("U14
// Piger Liga 2 ...", "C-Liga - Grundspil ...") afgør holdet, se holdFor().
// Indendørs og futsal tages ikke med.
//
// Ingen "server-only": funktionerne til at læse HTML testes uden Next.

export const DBU_KLUB = 681;
const BASE = "https://www.dbujylland.dk";
const AGENT = "Mozilla/5.0 (compatible; VBAdmin VEO-booking; Vejle Boldklub)";

export type DbuKamp = {
  id: string;
  kampnr: string;
  dato: string;
  kl: string | null;
  raekke: string;
  hjemme: string;
  ude: string;
  spillested: string;
};

export type VeoKamp = {
  id: string;
  kampnr: string;
  hold: string;
  raekke: string;
  dato: string;
  kl: string | null;
  sted: "hjemme" | "ude";
  modstander: string;
  spillested: string;
};

function tekst(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Antal rækker i klubbens liste, så de alle kan vælges.
export function antalRaekker(html: string): number {
  return (html.match(/class="SRPoolRowCB"/g) ?? []).length;
}

export function laesKampe(html: string): DbuKamp[] {
  const ud: DbuKamp[] = [];
  const raekke = /<tr class="[^"]*" data-match-program-url="\/resultater\/kamp\/([0-9]+_[0-9]+)\/kampinfo">([\s\S]*?)<\/tr>/g;
  for (const m of html.matchAll(raekke)) {
    const felter = [...m[2].matchAll(/<td class="hide-on-mobile">([\s\S]*?)<\/td>/g)].map((t) => tekst(t[1]));
    // ikon, kampnr, dato, tid, række, hjemme, ude, spillested, resultat
    if (felter.length < 8) continue;
    const [, kampnr, datoTekst, tid, raekkeNavn, hjemme, ude, spillested] = felter;
    const d = datoTekst.match(/(\d{2})-(\d{2}) (\d{4})/);
    if (!d) continue;
    const k = tid.match(/^(\d{1,2})[:.](\d{2})$/);
    ud.push({
      id: m[1],
      kampnr,
      dato: `${d[3]}-${d[2]}-${d[1]}`,
      kl: k ? `${k[1].padStart(2, "0")}:${k[2]}` : null,
      raekke: raekkeNavn,
      hjemme,
      ude,
      spillested,
    });
  }
  return ud;
}

const VEJLE = /^vejle\b/i;
const INDE = /futsal|indebold|\binde\b|indendørs|hallen/i;

// Hvilket af VBAdmins hold en kamp hører til, eller null.
export function holdFor(k: DbuKamp, hold: readonly string[]): VeoKamp | null {
  const hjemme = VEJLE.test(k.hjemme);
  const ude = VEJLE.test(k.ude);
  if (hjemme === ude) return null; // ingen Vejle, eller Vejle mod Vejle
  if (INDE.test(k.raekke) || INDE.test(k.spillested)) return null;
  const vores = hjemme ? k.hjemme : k.ude;
  const modstander = hjemme ? k.ude : k.hjemme;
  if (/^oversidder$/i.test(modstander)) return null;

  let navn: string | null = null;
  const iHoldnavn = vores.match(/\bU(\d{1,2}) ?Piger\b/i);
  const iRaekke = k.raekke.match(/\bU(\d{1,2}) Piger\b/i);
  if (iHoldnavn) navn = `U${iHoldnavn[1]} Piger`;
  else if (/drenge|herre|betinia|future cup|betano/i.test(k.raekke)) navn = null;
  else if (iRaekke) navn = `U${iRaekke[1]} Piger`;
  else if (/c-liga|kvindepokal/i.test(k.raekke)) navn = "C-Ligaen Kvinder";
  else if (/kvinde(r)? ?serie 1/i.test(k.raekke)) navn = "Serie 1 Kvinder";
  if (!navn || !hold.includes(navn)) return null;

  return {
    id: k.id,
    kampnr: k.kampnr,
    hold: navn,
    raekke: k.raekke.slice(0, 120),
    dato: k.dato,
    kl: k.kl,
    sted: hjemme ? "hjemme" : "ude",
    modstander: modstander.slice(0, 60),
    spillested: k.spillested.slice(0, 120),
  };
}

function dmy(iso: string): string {
  return `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
}

async function hent(sti: string): Promise<string> {
  const r = await fetch(`${BASE}${sti}`, {
    headers: { "User-Agent": AGENT, "Accept-Language": "da" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`DBU svarede ${r.status} på ${sti}`);
  return r.text();
}

// Alle klubbens kampe mellem to datoer (ÅÅÅÅ-MM-DD).
export async function hentDbuKampe(fra: string, til: string): Promise<DbuKamp[]> {
  const liste = await hent(`/resultater/klub/${DBU_KLUB}/kampprogram`);
  const n = antalRaekker(liste);
  if (n === 0) throw new Error("DBU's side viste ingen rækker for klubben.");
  const pools = Array.from({ length: n }, (_, i) => i).join("_");
  const html = await hent(
    `/resultater/klub/${DBU_KLUB}/kampprogram?pools=${pools}&fra=${dmy(fra)}&til=${dmy(til)}&hjemmekampe=true&udekampe=true`
  );
  return laesKampe(html);
}
