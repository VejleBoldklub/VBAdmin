// Henter og læser kampene fra klubbens banebooking (DBU KlubOffice), som de
// vises på vejleboldklub.dk.
//
// Banebookingen har kampe, DBU's kampprogram ikke har: træningskampe og
// stævner i VB Parken. Udekampe står der ikke, så DBU's kampprogram hentes
// stadig. Står en kamp begge steder, gælder DBU's (se kampsync.ts).
//
// Kilden er to offentlige sider på klubbens hjemmeside:
// - En skjult kopi af "VB Parken de næste 4 måneder" fra Trænerlogin. Den har
//   ikke menupunkt og kræver ikke login (Kim, 30.12.2026), så natten kan hente
//   den uden et kodeord. Adressen står kun i Admin > VEO-booking >
//   Indstillinger (veo_indstillinger.banebooking_side), ikke i koden, da koden
//   er offentlig på GitHub. Skriv den aldrig i koden, commits eller PR'er.
// - /det-sker-i-vb-parken/vb-parken-en-uge-frem/: de næste 7 dage, da listen
//   med 4 måneder først begynder om en uge.
//
// Kun rækker med et kampnummer (data-matchid) er kampe. Træning, kurser og
// andre bookinger har intet, og de tages ikke med.
//
// Ingen "server-only": funktionerne til at læse HTML testes uden Next.

import { holdFor, type DbuKamp, type VeoKamp } from "./dbu";

const BASE = "https://www.vejleboldklub.dk";
const UGE_SIDE = "/det-sker-i-vb-parken/vb-parken-en-uge-frem/";

// Gør en adresse fra Admin til en sti på vejleboldklub.dk, fx "/a/b/".
// Tager både en hel adresse og en sti. Andet end vejleboldklub.dk giver null.
export function banebookingSti(raa: string | null | undefined): string | null {
  const v = (raa ?? "").trim();
  if (!v) return null;
  let sti = v;
  const m = v.match(/^https:\/\/(?:www\.)?vejleboldklub\.dk(\/.*)$/i);
  if (m) sti = m[1];
  else if (/^[a-z]+:/i.test(v) || v.startsWith("//")) return null;
  sti = sti.split(/[?#]/)[0];
  if (!sti.startsWith("/")) sti = `/${sti}`;
  if (!sti.endsWith("/")) sti = `${sti}/`;
  if (!/^\/[a-z0-9\-_/]+\/$/i.test(sti) || sti.includes("//")) return null;
  return sti;
}
const AGENT = "Mozilla/5.0 (compatible; VBAdmin VEO-booking; Vejle Boldklub)";

export type BaneKamp = {
  matchid: string;
  dato: string;
  kl: string;
  slut: string | null;
  hjemme: string;
  ude: string;
  raekke: string;
  bane: string;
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

function felt(html: string, klasse: string): string {
  const m = html.match(new RegExp(`<div class="${klasse}[^"]*"[^>]*>([\\s\\S]*?)</div>`));
  return m ? tekst(m[1]) : "";
}

// "1/16/2027 2:00:00 PM" -> ["2027-01-16", "14:00"]
function start(v: string): [string, string] | null {
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::\d{2})? ?(AM|PM)?$/i);
  if (!m) return null;
  let t = Number(m[4]);
  const ap = m[6]?.toUpperCase();
  if (ap === "PM" && t < 12) t += 12;
  if (ap === "AM" && t === 12) t = 0;
  return [`${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`, `${String(t).padStart(2, "0")}:${m[5]}`];
}

export function laesBanebooking(html: string): BaneKamp[] {
  const ud: BaneKamp[] = [];
  // Hver række begynder med data-start og slutter, hvor den næste begynder.
  const dele = html.split(/(?=<div class="activities-list-item[^"]*"\s+data-start=)/);
  for (const del of dele) {
    const a = del.match(/^<div class="activities-list-item[^"]*"\s+data-start="([^"]+)"[^>]*data-matchid="(\d*)"/);
    if (!a || !a[2]) continue;
    const s = start(a[1]);
    if (!s) continue;
    const beskrivelse = felt(del, "description-text");
    const raekke = tekst(del.match(/<span class="additional-full">([\s\S]*?)<\/span>/)?.[1] ?? "");
    const slutTekst = felt(del, "end").match(/^(\d{1,2})[.:](\d{2})$/);
    const bane = felt(del, "field").replace(/^Spillested\s*/i, "");
    // "Vejle B Rød (1) - Dalum IF (1)". Holdnavne kan selv have " - " i sig,
    // så delingen, hvor Vejle står alene på den ene side, foretrækkes.
    const stykker = beskrivelse.split(" - ");
    if (stykker.length < 2) continue;
    let i = stykker.findIndex((_, n) => n > 0 && /^vejle\b/i.test(stykker[n]));
    if (i < 0) i = 1;
    ud.push({
      matchid: a[2],
      dato: s[0],
      kl: s[1],
      slut: slutTekst ? `${slutTekst[1].padStart(2, "0")}:${slutTekst[2]}` : null,
      hjemme: stykker.slice(0, i).join(" - ").trim(),
      ude: stykker.slice(i).join(" - ").trim(),
      raekke,
      bane,
    });
  }
  return ud;
}

const NR = / \(\d+\)$/;

// Banebookingens kampe som VEO-kampe for VBAdmins hold. Alle spilles i VB
// Parken, så de er hjemmekampe, også når Vejle står som udehold.
//
// Et stævne er mange korte kampe samme dag. De samles til én kamp fra første
// start til sidste slut ("Stævne, 6 kampe"), så holdet kan booke et kamera til
// det hele. Kampe for samme hold med højst en time imellem hører til samme stævne.
export function banekampe(raa: BaneKamp[], hold: readonly string[]): (VeoKamp & { slut: string | null })[] {
  const enkelte: (VeoKamp & { slut: string | null; nr: number })[] = [];
  const set = new Set<string>();
  for (const b of raa) {
    if (set.has(b.matchid)) continue;
    set.add(b.matchid);
    const k: DbuKamp = {
      id: `bb-${b.matchid}`,
      kampnr: b.matchid,
      dato: b.dato,
      kl: b.kl,
      raekke: b.raekke,
      hjemme: b.hjemme,
      ude: b.ude,
      spillested: `VB Parken${b.bane ? `, ${b.bane}` : ""}`,
    };
    const v = holdFor(k, hold);
    if (!v) continue;
    enkelte.push({ ...v, sted: "hjemme", modstander: v.modstander.replace(NR, ""), slut: b.slut, nr: Number(b.matchid) });
  }
  enkelte.sort((a, b) => a.hold.localeCompare(b.hold) || a.dato.localeCompare(b.dato) || a.kl!.localeCompare(b.kl!));

  const min = (kl: string) => Number(kl.slice(0, 2)) * 60 + Number(kl.slice(3, 5));
  const ud: (VeoKamp & { slut: string | null })[] = [];
  let gruppe: typeof enkelte = [];
  const luk = () => {
    if (!gruppe.length) return;
    const f = gruppe[0];
    if (gruppe.length === 1) {
      const { nr, ...k } = f;
      void nr;
      ud.push(k);
    } else {
      const slut = gruppe.map((k) => k.slut ?? k.kl!).sort().at(-1)!;
      const laveste = gruppe.reduce((a, b) => (b.nr < a.nr ? b : a));
      ud.push({
        id: `bb-${laveste.kampnr}`,
        kampnr: laveste.kampnr,
        hold: f.hold,
        raekke: f.raekke,
        dato: f.dato,
        kl: f.kl,
        slut,
        sted: "hjemme",
        modstander: `Stævne, ${gruppe.length} kampe`,
        spillested: "VB Parken",
      });
    }
    gruppe = [];
  };
  for (const k of enkelte) {
    const sidste = gruppe.at(-1);
    if (
      sidste &&
      (sidste.hold !== k.hold ||
        sidste.dato !== k.dato ||
        min(k.kl!) - min(gruppe.map((g) => g.slut ?? g.kl!).sort().at(-1)!) > 60)
    )
      luk();
    gruppe.push(k);
  }
  luk();
  return ud;
}

async function hent([sti, navn]: [string, string]): Promise<string> {
  const r = await fetch(`${BASE}${sti}`, {
    headers: { "User-Agent": AGENT, "Accept-Language": "da" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`Hjemmesiden svarede ${r.status} på ${navn}`);
  const html = await r.text();
  if (!/activities-list-item/.test(html)) throw new Error(`Ingen banebookinger på ${navn}. Er siden flyttet eller lukket?`);
  return html;
}

// Kampene fra begge sider. Fejler én side, fejler det hele, så kampe ikke
// fejlagtigt meldes forsvundet.
export async function hentBanebooking(skjultSide: string | null): Promise<BaneKamp[]> {
  const skjult = banebookingSti(skjultSide);
  if (!skjult)
    throw new Error(
      "Adressen på den skjulte banebookingside mangler i Admin > VEO-booking > Indstillinger.",
    );
  const sider = await Promise.all(
    (
      [
        [UGE_SIDE, UGE_SIDE],
        [skjult, "den skjulte banebookingside"],
      ] as [string, string][]
    ).map(hent),
  );
  return sider.flatMap(laesBanebooking);
}
