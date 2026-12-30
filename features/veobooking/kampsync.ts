import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { danskTid } from "@/features/lokalebooking/regler";
import { hentDage, hentHold, hentIndstillinger } from "./data";
import { holdFor, hentDbuKampe, type VeoKamp } from "./dbu";
import { klampet, minutter, visKl, type VeoBooking } from "./koe";
import { langDatoKl, mailOmAendringer, sendVeoMail } from "./mail";

// Henter kampene fra DBU og holder veo_kampe og de bookinger, der hører til en
// kamp, i takt med DBU's kampprogram.
//
// Køres hver nat af Vercel Cron (/api/veo-kampe) og fra Admin ("Hent kampe nu").
//
// - Nye kampe gemmes. Kendte kampe opdateres.
// - Er en kamp flyttet (dato eller tid), flyttes en booking, der hører til
//   den, med, og bestilleren får en mail. Kameraets tid flyttes lige så meget
//   som kampen, så transporttiden ved en udekamp bevares.
// - Står en kommende kamp ikke længere i kampprogrammet, markeres den som
//   forsvundet, og bestilleren får besked én gang. Bookingen slettes ikke: det
//   kan være en fejl hos DBU, og træneren ved bedst.
// - Hentningen kan højst køre hver tiende minut, så adressen ikke kan bruges
//   til at sende mange forespørgsler til DBU.

const DAGE_FREM = 240;
const MIN_INTERVAL_MS = 10 * 60_000;

export type SyncResultat = { ok: true; tekst: string } | { ok: false; tekst: string };

function plusDage(dato: string, dage: number): string {
  const d = new Date(`${dato}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dage);
  return d.toISOString().slice(0, 10);
}

type Gemt = { id: string; dato: string; kl: string | null; forsvundet: string | null };

async function gemStatus(tekst: string) {
  await supabaseAdmin
    .from("veo_indstillinger")
    .upsert({ id: 1, kampe_hentet: new Date().toISOString(), kampe_status: tekst.slice(0, 300) });
}

export async function synkroniserKampe(tvungen = false): Promise<SyncResultat> {
  const ind = await hentIndstillinger();
  if (!tvungen && ind.kampeHentet && Date.now() - Date.parse(ind.kampeHentet) < MIN_INTERVAL_MS)
    return { ok: true, tekst: "Kampene er hentet for nylig." };

  const iDag = danskTid(new Date()).dato;
  const til = plusDage(iDag, DAGE_FREM);
  const { alle: hold } = await hentHold();

  let kampe: VeoKamp[];
  try {
    const raa = await hentDbuKampe(iDag, til);
    kampe = raa.map((k) => holdFor(k, hold)).filter((k): k is VeoKamp => k !== null);
    if (raa.length === 0) throw new Error("DBU's kampprogram var tomt.");
  } catch (e) {
    const tekst = `Kunne ikke hente kampe fra DBU: ${e instanceof Error ? e.message : String(e)}`;
    console.error(tekst);
    await gemStatus(tekst);
    return { ok: false, tekst };
  }

  const { data: gamleData, error: fejlLaes } = await supabaseAdmin
    .from("veo_kampe")
    .select("id,dato,kl,forsvundet")
    .gte("dato", iDag);
  if (fejlLaes) {
    const tekst = `Kunne ikke læse gemte kampe: ${fejlLaes.message}`;
    console.error(tekst);
    await gemStatus(tekst);
    return { ok: false, tekst };
  }
  const gamle = new Map(((gamleData ?? []) as Gemt[]).map((k) => [k.id, k]));
  const nye = new Map(kampe.map((k) => [k.id, k]));

  const flyttet = kampe.filter((k) => {
    const g = gamle.get(k.id);
    return g && (g.dato !== k.dato || (g.kl?.slice(0, 5) ?? null) !== k.kl);
  });
  const vaek = [...gamle.values()].filter((g) => !nye.has(g.id) && !g.forsvundet && g.dato <= til);

  const nu = new Date().toISOString();
  if (kampe.length) {
    const { error } = await supabaseAdmin.from("veo_kampe").upsert(
      kampe.map((k) => ({ ...k, forsvundet: null, hentet: nu })),
      { onConflict: "id" }
    );
    if (error) {
      const tekst = `Kunne ikke gemme kampe: ${error.message}`;
      console.error(tekst);
      await gemStatus(tekst);
      return { ok: false, tekst };
    }
  }
  if (vaek.length) {
    await supabaseAdmin.from("veo_kampe").update({ forsvundet: nu }).in("id", vaek.map((g) => g.id));
  }

  const flytninger = await flytBookinger(flyttet, gamle, hold, ind.fristDage, ind.svarTil);
  const aflyste = await meldForsvundne(vaek, ind.svarTil);

  const tekst = `${kampe.length} kampe hentet. ${flytninger} ${flytninger === 1 ? "booking" : "bookinger"} flyttet med kampen. ${aflyste} ${aflyste === 1 ? "booking" : "bookinger"} til en kamp, der ikke længere står hos DBU.`;
  await gemStatus(tekst);
  return { ok: true, tekst };
}

type Bundet = VeoBooking & { kampId: string };

async function bookingerTil(kampIder: string[]): Promise<Bundet[]> {
  if (!kampIder.length) return [];
  const { data, error } = await supabaseAdmin
    .from("veo_bookinger")
    .select("id,hold,dato,sted,modstander,start_kl,slut_kl,kamp_start,kamp_slut,oprettet,navn,mobil,email,kamp_id")
    .is("slettet", null)
    .in("kamp_id", kampIder);
  if (error) {
    console.error(`Kunne ikke hente bookinger til kampe: ${error.message}`);
    return [];
  }
  return (data ?? []).map((r) => ({
    id: r.id as string,
    hold: r.hold as string,
    dato: r.dato as string,
    sted: r.sted as "hjemme" | "ude",
    modstander: r.modstander as string,
    start: (r.start_kl as string).slice(0, 5),
    slut: (r.slut_kl as string).slice(0, 5),
    kampStart: r.kamp_start ? (r.kamp_start as string).slice(0, 5) : null,
    kampSlut: r.kamp_slut ? (r.kamp_slut as string).slice(0, 5) : null,
    oprettet: r.oprettet as string,
    navn: (r.navn as string) ?? "",
    mobil: (r.mobil as string) ?? "",
    email: (r.email as string | null) ?? "",
    kampId: r.kamp_id as string,
  }));
}

async function flytBookinger(
  flyttet: VeoKamp[],
  gamle: Map<string, Gemt>,
  hold: readonly string[],
  fristDage: number,
  svarTil: string | null
): Promise<number> {
  const bookinger = await bookingerTil(flyttet.map((k) => k.id));
  if (!bookinger.length) return 0;
  const kamp = new Map(flyttet.map((k) => [k.id, k]));
  const datoer = new Set<string>();
  for (const b of bookinger) {
    datoer.add(b.dato);
    datoer.add(kamp.get(b.kampId)!.dato);
  }
  const foer = await hentDage([...datoer]);

  let antal = 0;
  const flyttede: { b: Bundet; ny: VeoKamp; tid: string }[] = [];
  for (const b of bookinger) {
    const k = kamp.get(b.kampId)!;
    if (!k.kl) continue; // Tiden er fjernet hos DBU. Vent, til den er sat igen.
    const gammelKl = b.kampStart ?? gamle.get(k.id)?.kl?.slice(0, 5) ?? b.start;
    const skub = minutter(k.kl) - minutter(gammelKl);
    const ret = {
      dato: k.dato,
      start_kl: klampet(minutter(b.start) + skub),
      slut_kl: klampet(minutter(b.slut) + skub),
      kamp_start: b.kampStart ? klampet(minutter(b.kampStart) + skub) : null,
      kamp_slut: b.kampSlut ? klampet(minutter(b.kampSlut) + skub) : null,
      aendret: new Date().toISOString(),
    };
    const { error } = await supabaseAdmin.from("veo_bookinger").update(ret).eq("id", b.id);
    if (error) {
      console.error(`Kunne ikke flytte VEO-booking ${b.id}: ${error.message}`);
      continue;
    }
    antal++;
    flyttede.push({ b, ny: k, tid: `${visKl(ret.start_kl)}–${visKl(ret.slut_kl)}` });
  }

  const efter = await hentDage([...datoer]);
  for (const { b, ny, tid } of flyttede) {
    await sendVeoMail(
      b,
      {
        emne: `VEO: ${b.hold} mod ${b.modstander} er flyttet af DBU`,
        overskrift: "Kampen er flyttet",
        linjer: [
          `DBU har flyttet ${b.hold}s kamp mod ${b.modstander} til ${langDatoKl(ny.dato, ny.kl!)}.`,
          `Jeres VEO-booking er flyttet med og gælder nu kl. ${tid}. Tjek i kalenderen, om I stadig har et kamera.`,
        ],
      },
      svarTil
    );
  }
  if (foer && efter)
    await mailOmAendringer(foer, efter, new Set(flyttede.map((f) => f.b.id)), hold, fristDage, svarTil);
  return antal;
}

async function meldForsvundne(vaek: Gemt[], svarTil: string | null): Promise<number> {
  const bookinger = await bookingerTil(vaek.map((g) => g.id));
  for (const b of bookinger) {
    await sendVeoMail(
      b,
      {
        emne: `VEO: ${b.hold} mod ${b.modstander} står ikke længere hos DBU`,
        overskrift: "Kampen er væk fra DBU's kampprogram",
        linjer: [
          `${b.hold}s kamp mod ${b.modstander} står ikke længere i DBU's kampprogram. Den kan være aflyst eller flyttet til et nyt kampnummer.`,
          "Jeres VEO-booking står der stadig. Slet den i kalenderen, hvis kampen er aflyst, så kameraet bliver ledigt.",
        ],
      },
      svarTil
    );
  }
  return bookinger.length;
}
