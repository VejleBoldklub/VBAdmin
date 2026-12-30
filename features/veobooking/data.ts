import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { STANDARD_HOLD, type Sted, type VeoBooking } from "./koe";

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
};

const kort = (t: string | null) => (t ? t.slice(0, 5) : null);

function tilBooking(r: Raekke, medKontakt: boolean): VeoBooking {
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
  return b;
}

export type HentResultat = { ok: true; bookinger: VeoBooking[] } | { ok: false };

// Alle bookinger, der ikke er slettet, fra `fra` og frem.
export async function hentVeoBookinger(fra: string, medKontakt: boolean): Promise<HentResultat> {
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_bookinger")
      .select(medKontakt ? MED_KONTAKT : UDEN_KONTAKT)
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
      bookinger: ((data ?? []) as unknown as Raekke[]).map((r) => tilBooking(r, medKontakt)),
    };
  } catch (e) {
    console.error(`Kunne ikke hente VEO-bookinger: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false };
  }
}

// Bookingerne på én dato, med kontakt, til serverens egen kontrol af køen.
export async function hentDag(dato: string): Promise<VeoBooking[] | null> {
  const { data, error } = await supabaseAdmin
    .from("veo_bookinger")
    .select(MED_KONTAKT)
    .is("slettet", null)
    .eq("dato", dato);
  if (error) {
    console.error(`Kunne ikke hente VEO-bookinger for ${dato}: ${error.message}`);
    return null;
  }
  return ((data ?? []) as unknown as Raekke[]).map((r) => tilBooking(r, true));
}

// Holdene i fortrinsrækkefølge, som de er sat i Admin. Kan tabellen ikke læses,
// eller er den tom, bruges standardlisten, så bookingsiden stadig virker.
export async function hentHold(): Promise<string[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_hold")
      .select("navn")
      .order("raekkefoelge");
    if (error) {
      console.error(`Kunne ikke hente VEO-hold: ${error.message}`);
      return [...STANDARD_HOLD];
    }
    const navne = ((data ?? []) as { navn: string }[]).map((r) => r.navn);
    return navne.length ? navne : [...STANDARD_HOLD];
  } catch (e) {
    console.error(`Kunne ikke hente VEO-hold: ${e instanceof Error ? e.message : String(e)}`);
    return [...STANDARD_HOLD];
  }
}
