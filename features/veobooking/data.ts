import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  STANDARD_FRIST_DAGE,
  STANDARD_HOLD,
  STANDARD_KAMERATID,
  rangListe,
  type KameraTid,
  type KalenderKamp,
  type Sted,
  type VeoBooking,
} from "./koe";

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

const UDEN_KONTAKT =
  "id,hold,dato,sted,modstander,start_kl,slut_kl,kamp_start,kamp_slut,oprettet,kamp_id";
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
  kamp_id: string | null;
  navn?: string;
  mobil?: string;
  email?: string | null;
};

const kort = (t: string | null) => (t ? t.slice(0, 5) : null);

function tilBooking(
  r: Raekke,
  medKontakt: boolean,
  medEmail = false,
): VeoBooking {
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
    kampId: r.kamp_id ?? null,
  };
  if (medKontakt) {
    b.navn = r.navn ?? "";
    b.mobil = r.mobil ?? "";
  }
  if (medEmail) b.email = r.email ?? "";
  return b;
}

export type HentResultat =
  { ok: true; bookinger: VeoBooking[] } | { ok: false };

// Alle bookinger, der ikke er slettet, fra `fra` og frem.
export async function hentVeoBookinger(
  fra: string,
  medKontakt: boolean,
  medEmail = false,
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
      bookinger: ((data ?? []) as unknown as Raekke[]).map((r) =>
        tilBooking(r, medKontakt || medEmail, medEmail),
      ),
    };
  } catch (e) {
    console.error(
      `Kunne ikke hente VEO-bookinger: ${e instanceof Error ? e.message : String(e)}`,
    );
    return { ok: false };
  }
}

// Bookingerne på én dato, med kontakt, til serverens egen kontrol af køen.
export async function hentDag(dato: string): Promise<VeoBooking[] | null> {
  return (await hentDage([dato]))?.get(dato) ?? null;
}

// Bookingerne på nogle datoer, med kontakt og mail, delt op pr. dato. Bruges
// til at se, hvem en ændring rykker på eller af ventelisten.
export async function hentDage(
  datoer: string[],
): Promise<Map<string, VeoBooking[]> | null> {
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
      console.error(
        `Kunne ikke hente VEO-bookinger for ${unikke.join(", ")}: ${error.message}`,
      );
      return null;
    }
    for (const r of (data ?? []) as unknown as Raekke[])
      m.get(r.dato)?.push(tilBooking(r, true, true));
    return m;
  } catch (e) {
    console.error(
      `Kunne ikke hente VEO-bookinger: ${e instanceof Error ? e.message : String(e)}`,
    );
    return null;
  }
}

export type Indstillinger = {
  fristDage: number;
  svarTil: string | null;
  kampeHentet: string | null;
  kampeStatus: string | null;
  kalenderLink: string | null;
  // Stien til den skjulte banebookingside. Kun her, aldrig i koden.
  banebookingSide: string | null;
  kameraTid: KameraTid;
  // Slået fra indtil VEO er officielt i gang (Kim 31.12.2026): så går mails
  // om bookinger og konflikter kun til VEO-mailen (svarTil), ikke til
  // bestillere og ansvarlige. Login-koden sendes altid.
  mailsTilAnsvarlige: boolean;
};

// VEO-bookingens indstillinger fra Admin. Kan de ikke læses, bruges standarden.
export async function hentIndstillinger(): Promise<Indstillinger> {
  const standard: Indstillinger = {
    fristDage: STANDARD_FRIST_DAGE,
    svarTil: null,
    kampeHentet: null,
    kampeStatus: null,
    kalenderLink: null,
    banebookingSide: null,
    kameraTid: STANDARD_KAMERATID,
    mailsTilAnsvarlige: false,
  };
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_indstillinger")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      console.error(`Kunne ikke hente VEO-indstillinger: ${error.message}`);
      return standard;
    }
    const d = data as {
      frist_dage: number;
      svar_til: string | null;
      kampe_hentet: string | null;
      kampe_status: string | null;
      kalender_link: string | null;
      banebooking_side?: string | null;
      hjemme_foer?: number;
      hjemme_efter?: number;
      ude_foer?: number;
      ude_efter?: number;
      mails_til_ansvarlige?: boolean | null;
    } | null;
    if (!d) return standard;
    return {
      fristDage:
        typeof d.frist_dage === "number" ? d.frist_dage : STANDARD_FRIST_DAGE,
      svarTil: d.svar_til || null,
      kampeHentet: d.kampe_hentet,
      kampeStatus: d.kampe_status,
      kalenderLink: d.kalender_link || null,
      banebookingSide: d.banebooking_side || null,
      kameraTid: {
        hjemmeFoer: d.hjemme_foer ?? STANDARD_KAMERATID.hjemmeFoer,
        hjemmeEfter: d.hjemme_efter ?? STANDARD_KAMERATID.hjemmeEfter,
        udeFoer: d.ude_foer ?? STANDARD_KAMERATID.udeFoer,
        udeEfter: d.ude_efter ?? STANDARD_KAMERATID.udeEfter,
      },
      mailsTilAnsvarlige: d.mails_til_ansvarlige === true,
    };
  } catch (e) {
    console.error(
      `Kunne ikke hente VEO-indstillinger: ${e instanceof Error ? e.message : String(e)}`,
    );
    return standard;
  }
}

// Antal dage før kampdagen, hvor fortrinsretten holder op. Sættes i Admin.
export async function hentFristDage(): Promise<number> {
  return (await hentIndstillinger()).fristDage;
}

// Kommende kampe, som ikke er booket endnu og har et klokkeslæt: fra DBU og
// dem, der er skrevet ind i Admin.
//
// - vis: dem, der står i kalenderen, så de kan bookes med ét klik. Det er
//   kampe for hold med "Vis kampe i kalender", alle kampe skrevet ind i Admin og
//   kampe, Admin har valgt at bruge ("Brug den").
// - alle: også de andre holds kampe fra DBU. Bruges kun til at advare, når
//   nogen opretter en kamp eller booking, holdet allerede har den dag.
export type Kampe = { vis: KalenderKamp[]; alle: KalenderKamp[] };

export async function hentKampe(
  fra: string,
  visHold: readonly string[],
): Promise<Kampe> {
  try {
    const [{ data: kampe, error }, { data: bookede, error: fejl2 }] =
      await Promise.all([
        supabaseAdmin
          .from("veo_kampe")
          .select(
            "id,kampnr,hold,dato,kl,kl_slut,sted,modstander,spillested,fravalgt,fravalgt_af,manuel,vis_altid",
          )
          .is("forsvundet", null)
          .not("kl", "is", null)
          .gte("dato", fra)
          .order("dato")
          .order("kl")
          .limit(1500),
        supabaseAdmin
          .from("veo_bookinger")
          .select("kamp_id")
          .is("slettet", null)
          .not("kamp_id", "is", null)
          .gte("dato", fra),
      ]);
    if (error || fejl2) {
      console.error(`Kunne ikke hente VEO-kampe: ${(error ?? fejl2)?.message}`);
      return { vis: [], alle: [] };
    }
    const taget = new Set(
      ((bookede ?? []) as { kamp_id: string }[]).map((b) => b.kamp_id),
    );
    type Raekke = Omit<KalenderKamp, "kl" | "fravalgtAf" | "slut"> & {
      kl: string;
      vis_altid: boolean | null;
      kl_slut: string | null;
      fravalgt_af: string | null;
    };
    const alle = ((kampe ?? []) as Raekke[])
      .filter((k) => !taget.has(k.id))
      .map(({ fravalgt_af, kl_slut, vis_altid, ...k }) => ({
        ...k,
        visAltid: !!vis_altid,
        kl: k.kl.slice(0, 5),
        slut: kl_slut ? kl_slut.slice(0, 5) : null,
        manuel: !!k.manuel,
        fravalgtAf: fravalgt_af,
      }));
    const vises = new Set(visHold);
    return {
      vis: alle.filter((k) => k.manuel || k.visAltid || vises.has(k.hold)),
      alle,
    };
  } catch (e) {
    console.error(
      `Kunne ikke hente VEO-kampe: ${e instanceof Error ? e.message : String(e)}`,
    );
    return { vis: [], alle: [] };
  }
}

// En kamp skrevet ind i Admin, også når den er booket. Til listen i Admin.
export type ManuelKamp = {
  id: string;
  hold: string;
  dato: string;
  kl: string;
  slut: string | null;
  sted: Sted;
  modstander: string;
  // En kamp fra DBU, som nattens hentning mener kan være den samme.
  muligDublet: KalenderKamp | null;
  // Fra klubbens banebooking, ikke skrevet ind i Admin. Vises kun, når den kan
  // være en dublet, og kan ikke rettes her.
  banebooking: boolean;
};

export async function hentManuelleKampe(fra: string): Promise<ManuelKamp[]> {
  const { data, error } = await supabaseAdmin
    .from("veo_kampe")
    .select("id,hold,dato,kl,kl_slut,sted,modstander,mulig_dublet,kilde")
    .or("manuel.eq.true,and(kilde.eq.banebooking,mulig_dublet.not.is.null)")
    .is("forsvundet", null)
    .gte("dato", fra)
    .order("dato")
    .order("kl")
    .limit(300);
  if (error) {
    console.error(`Kunne ikke hente manuelle VEO-kampe: ${error.message}`);
    return [];
  }
  type R = {
    id: string;
    hold: string;
    dato: string;
    kl: string | null;
    kl_slut: string | null;
    sted: Sted;
    modstander: string;
    mulig_dublet: string | null;
    kilde: string | null;
  };
  const aaben = (x: string | null) => (x && !x.startsWith("nej:") && !x.startsWith("samme:") ? x : null);
  const raekker = ((data ?? []) as R[]).filter((r) => r.kilde !== "banebooking" || aaben(r.mulig_dublet));
  const dubletIder = raekker.map((r) => aaben(r.mulig_dublet)).filter((x): x is string => !!x);
  const dubletter = new Map<string, KalenderKamp>();
  if (dubletIder.length) {
    const { data: d } = await supabaseAdmin
      .from("veo_kampe")
      .select("id,kampnr,hold,dato,kl,sted,modstander,spillested")
      .in("id", dubletIder);
    for (const k of (d ?? []) as (KalenderKamp & { kl: string | null })[])
      dubletter.set(k.id, { ...k, kl: (k.kl ?? "00:00").slice(0, 5) });
  }
  return raekker.map((r) => ({
    id: r.id,
    hold: r.hold,
    dato: r.dato,
    kl: (r.kl ?? "00:00").slice(0, 5),
    slut: r.kl_slut ? r.kl_slut.slice(0, 5) : null,
    sted: r.sted,
    modstander: r.modstander,
    muligDublet: aaben(r.mulig_dublet) ? (dubletter.get(r.mulig_dublet!) ?? null) : null,
    banebooking: r.kilde === "banebooking",
  }));
}

// rangHjemme/rangUde: pladsen på fortrinslisten for holdets hjemme- og
// udekampe (Admin > Hold > Prioritering). udeTaeller er den gamle regel og
// bruges kun, hvis pladserne ikke er sat.
export type HoldRaekke = {
  navn: string;
  visKampe: boolean;
  udeTaeller: boolean;
  rangHjemme: number | null;
  rangUde: number | null;
};

// Holdene i fortrinsrækkefølge, som de er sat i Admin, og om deres kampe fra
// DBU vises i kalenderen. Kan
// tabellen ikke læses, eller er den tom, bruges standardlisten, så
// bookingsiden stadig virker.
export async function hentHoldListe(): Promise<HoldRaekke[]> {
  const standard = () =>
    STANDARD_HOLD.map((navn) => ({ navn, visKampe: false, udeTaeller: true, rangHjemme: null, rangUde: null }));
  try {
    const { data, error } = await supabaseAdmin
      .from("veo_hold")
      .select("*")
      .order("raekkefoelge");
    if (error) {
      console.error(`Kunne ikke hente VEO-hold: ${error.message}`);
      return standard();
    }
    const l = (
      (data ?? []) as {
        navn: string;
        vis_kampe: boolean | null;
        ude_taeller: boolean | null;
        rang_hjemme?: number | null;
        rang_ude?: number | null;
      }[]
    ).map((r) => ({
      navn: r.navn,
      visKampe: r.vis_kampe === true,
      udeTaeller: r.ude_taeller !== false,
      rangHjemme: r.rang_hjemme ?? null,
      rangUde: r.rang_ude ?? null,
    }));
    return l.length ? l : standard();
  } catch (e) {
    console.error(
      `Kunne ikke hente VEO-hold: ${e instanceof Error ? e.message : String(e)}`,
    );
    return standard();
  }
}

// Alle hold i fortrinsrækkefølge, og dem, hvis kampe vises i kalenderen.
export async function hentHold(): Promise<{
  alle: string[];
  bookbare: string[];
  visKampe: string[];
  rang: string[];
}> {
  const l = await hentHoldListe();
  return {
    alle: l.map((h) => h.navn),
    // Fortrinslisten til køen: se holdRang i koe.ts.
    rang: rangListe(l),
    // Alle hold på listen kan booke. Feltet er bevaret, så siderne ikke skal ændres.
    bookbare: l.map((h) => h.navn),
    visKampe: l.filter((h) => h.visKampe).map((h) => h.navn),
  };
}

// VEO-vejledningen i modulet Vejledninger. Trænersiden linker til den, når den
// er publiceret.
export const VEO_VEJLEDNING = "veo-booking";

export async function veoVejledningPubliceret(): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("guides")
    .select("publiceret")
    .eq("slug", VEO_VEJLEDNING)
    .maybeSingle();
  return (data as { publiceret: boolean } | null)?.publiceret === true;
}

// Overblik til Admin > Indstillinger: hvor mange kommende kampe der er, hvor de
// kommer fra, og hvorfor nogle ikke står i kalenderen.
export type KampOverblik = {
  i_alt: number;
  dbu: number;
  banebooking: number;
  manuelle: number;
  vises: number;
  skjulteHold: { hold: string; antal: number }[];
};

export async function hentKampOverblik(fra: string): Promise<KampOverblik | null> {
  const [{ data: kampe, error }, { data: hold }] = await Promise.all([
    supabaseAdmin
      .from("veo_kampe")
      .select("hold,kilde,manuel,vis_altid")
      .is("forsvundet", null)
      .not("kl", "is", null)
      .gte("dato", fra)
      .limit(2000),
    supabaseAdmin.from("veo_hold").select("navn,vis_kampe"),
  ]);
  if (error) {
    console.error(`Kunne ikke lave overblik over VEO-kampe: ${error.message}`);
    return null;
  }
  const vis = new Set(((hold ?? []) as { navn: string; vis_kampe: boolean }[]).filter((h) => h.vis_kampe).map((h) => h.navn));
  type R = { hold: string; kilde: string | null; manuel: boolean | null; vis_altid: boolean | null };
  const rk = (kampe ?? []) as R[];
  const skjult = new Map<string, number>();
  let vises = 0;
  for (const k of rk) {
    if (k.manuel || k.vis_altid || vis.has(k.hold)) vises++;
    else skjult.set(k.hold, (skjult.get(k.hold) ?? 0) + 1);
  }
  return {
    i_alt: rk.length,
    dbu: rk.filter((k) => !k.manuel && k.kilde !== "banebooking").length,
    banebooking: rk.filter((k) => k.kilde === "banebooking").length,
    manuelle: rk.filter((k) => k.manuel).length,
    vises,
    skjulteHold: [...skjult].map(([h, antal]) => ({ hold: h, antal })).sort((a, b) => b.antal - a.antal),
  };
}
