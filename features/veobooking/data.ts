import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { STANDARD_FRIST_DAGE, STANDARD_HOLD, type Sted, type VeoBooking } from "./koe";

// Læsning af VEO-bookinger til de to sider.
//
// Modulet har med vilje ikke "use server": det returnerer navn og mobil, og et
// "use server"-modul ville gøre hver eksport til et endepunkt, der kunne kaldes
// udefra. Det kaldes kun fra sidegengivelsen.
//
// Trænersiden (/veobooking) får navn og mobil med, så holdene kan finde
// hinanden, når to vil have kameraet samtidig. Den offentlige kalender
// (/veobooking/kalender), der deles på Facebook, får dem ikke: kolonnerne hentes
// slet ikke fra databasen, så de kan heller ikke slippe ud i sidens data.

const UDEN_KONTAKT = "id,hold,dato,sted,modstander,start_kl,slut_kl,kamp_start,kamp_slut,oprettet";
const MED_KONTAKT = `${UDEN_KONTAKT},navn,mobil`;
// Mailen bruges kun af serveren og vises kun i Admin, aldrig på trænersiden.
const MED_EMAIL = `${MED_KONTAKT},email`;

type Raekke = {
  id: string;
  hold: string;
  dato: string;
  sted: Sted;
  modstander: string;
  start_kl: string;
  slut_kl: string;
  kamp_start: string | null;
  kamp_slut: string | null;
  oprettet: string;
  navn?: string;
  mobil?: string;
  email?: string | null;
};

const kort = (t: string | null) => (t ? t.slice(0, 5) : null);

function tilBooking(r: Raekke, medKontakt: boolean, medEmail = false): VeoBooking {
  const b: VeoBooking = {
    id: r.id,
    hold: r.hold,
    dato: r.dato,
    sted: r.sted,
    modstander: r.modstander,
    start: r.start_kl.slice(0, 5),
    slut: r.slut_kl.slice(0, 5),
    kampStart: kort(r.kamp_start),
    kampSlut: kort(r.kamp_slut),
    oprettet: r.oprettet,
  };
  if (medKontakt) {
    b.navn = r.navn ?? "";
    b.mobil = r.mobil ?? "";
  }
  if (medEmail) b.email = r.email ?? "";
  return b;
}

export type HentResultat = { ok: true; bookinger: VeoBooking[] } | { ok: false };

// Alle bookinger, der ikke er slettet, fra `fra` og frem.
export async function hentVeoBookinger(
  fra: string,
  medKontakt: boolean,
  medEmail = false
): Promise<HentResultat> {
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_bookinger")
      .select(medEmail ? MED_EMAIL : medKontakt ? MED_KONTAKT : UDEN_KONTAKT)
      .is("slettet", null)
      .gte("dato", fra)
      .order("dato")
      .order("start_kl")
      .limit(2000);

    if (error) {
      console.error(`Kunne ikke hente VEO-bookinger: ${error.message}`);
      return { ok: false };
    }
    return {
      ok: true,
      bookinger: ((data ?? []) as unknown as Raekke[]).map((r) => tilBooking(r, medKontakt || medEmail, medEmail)),
    };
  } catch (e) {
    console.error(`Kunne ikke hente VEO-bookinger: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false };
  }
}

// Bookingerne på én dato, med kontakt, til serverens egen kontrol af køen.
export async function hentDag(dato: string): Promise<VeoBooking[] | null> {
  return (await hentDage([dato]))?.get(dato) ?? null;
}

// Bookingerne på nogle datoer, med kontakt og mail, delt op pr. dato. Bruges
// til at se, hvem en ændring rykker på eller af ventelisten.
export async function hentDage(datoer: string[]): Promise<Map<string, VeoBooking[]> | null> {
  const unikke = [...new Set(datoer)];
  const m = new Map<string, VeoBooking[]>(unikke.map((d) => [d, []]));
  if (!unikke.length) return m;
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_bookinger")
      .select(MED_EMAIL)
      .is("slettet", null)
      .in("dato", unikke);
    if (error) {
      console.error(`Kunne ikke hente VEO-bookinger for ${unikke.join(", ")}: ${error.message}`);
      return null;
    }
    for (const r of (data ?? []) as unknown as Raekke[]) m.get(r.dato)?.push(tilBooking(r, true, true));
    return m;
  } catch (e) {
    console.error(`Kunne ikke hente VEO-bookinger: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

// Antal dage før kampdagen, hvor fortrinsretten holder op. Sættes i Admin.
export async function hentFristDage(): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_indstillinger")
      .select("frist_dage")
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      console.error(`Kunne ikke hente VEO-frist: ${error.message}`);
      return STANDARD_FRIST_DAGE;
    }
    const n = (data as { frist_dage: number } | null)?.frist_dage;
    return typeof n === "number" ? n : STANDARD_FRIST_DAGE;
  } catch (e) {
    console.error(`Kunne ikke hente VEO-frist: ${e instanceof Error ? e.message : String(e)}`);
    return STANDARD_FRIST_DAGE;
  }
}

export type HoldRaekke = { navn: string; kanBooke: boolean };

// Holdene i fortrinsrækkefølge, som de er sat i Admin, og om de kan booke. Kan
// tabellen ikke læses, eller er den tom, bruges standardlisten, så
// bookingsiden stadig virker.
export async function hentHoldListe(): Promise<HoldRaekke[]> {
  const standard = () => STANDARD_HOLD.map((navn) => ({ navn, kanBooke: true }));
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_hold")
      .select("navn,kan_booke")
      .order("raekkefoelge");
    if (error) {
      console.error(`Kunne ikke hente VEO-hold: ${error.message}`);
      return standard();
    }
    const l = ((data ?? []) as { navn: string; kan_booke: boolean | null }[]).map((r) => ({
      navn: r.navn,
      kanBooke: r.kan_booke !== false,
    }));
    return l.length ? l : standard();
  } catch (e) {
    console.error(`Kunne ikke hente VEO-hold: ${e instanceof Error ? e.message : String(e)}`);
    return standard();
  }
}

// Alle hold i fortrinsrækkefølge, og dem, der kan vælges, når der bookes.
export async function hentHold(): Promise<{ alle: string[]; bookbare: string[] }> {
  const l = await hentHoldListe();
  return { alle: l.map((h) => h.navn), bookbare: l.filter((h) => h.kanBooke).map((h) => h.navn) };
}
