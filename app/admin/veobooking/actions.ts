"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { synkroniserKampe } from "@/features/veobooking/kampsync";
import { after } from "next/server";
import { normalEmail, rangListe, rensPrioritet, udeNoegle, type VeoBooking } from "@/features/veobooking/koe";
import { hentHoldListe, hentIndstillinger, hentVeoBookinger } from "@/features/veobooking/data";
import { mailOmAendringer } from "@/features/veobooking/mail";
import { banebookingSti } from "@/features/veobooking/banebooking";
import { danskTid } from "@/features/lokalebooking/regler";

// Gemmer holdene, deres fortrinsret, og om deres kampe vises i kalenderen.
//
// Kontrollerer selv adgangen: en server action kan kaldes fra enhver rute i
// appen, også VEO-siderne til trænerne.

export type GemSvar = { ok: true } | { ok: false; fejl: string };

const MAKS_HOLD = 40;

type HoldInd = { navn: string; visKampe: boolean };

// Holdene (navn, Vis kampe automatisk) og fortrinslisten, hvor hvert hold står
// to gange: hjemme ("<hold>") og ude ("ude:<hold>").
export async function gemVeoHold(raa: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };

  const x0 = (raa ?? {}) as { hold?: unknown; prioritet?: unknown };
  const raaHold = x0.hold;
  if (!Array.isArray(raaHold)) return { ok: false, fejl: "Listen kunne ikke læses." };
  const hold: HoldInd[] = raaHold.map((h) => {
    const x = (h ?? {}) as Record<string, unknown>;
    return {
      navn: typeof x.navn === "string" ? x.navn.trim().replace(/\s+/g, " ") : "",
      visKampe: x.visKampe === true,
    };
  });
  if (hold.length === 0) return { ok: false, fejl: "Der skal være mindst ét hold." };
  if (hold.length > MAKS_HOLD) return { ok: false, fejl: `Højst ${MAKS_HOLD} hold.` };
  if (hold.some((h) => h.navn.length < 1 || h.navn.length > 40))
    return { ok: false, fejl: "Et holdnavn skal være 1–40 tegn." };
  const smaa = hold.map((h) => h.navn.toLowerCase());
  if (new Set(smaa).size !== smaa.length) return { ok: false, fejl: "Det samme hold står to gange." };
  const navne = hold.map((h) => h.navn);
  const prioritet = rensPrioritet(
    Array.isArray(x0.prioritet) ? x0.prioritet.filter((k): k is string => typeof k === "string") : [],
    navne,
  );
  // Den gamle fortrinsliste, så dem, der mister eller får et kamera, kan få mail.
  const rangFoer = rangListe(await hentHoldListe());

  // Først de nye og flyttede, så de fjernede. Går det galt midtvejs, står der
  // højst et hold for meget, aldrig for lidt.
  const { error: fejlGem } = await supabaseAdmin
    .from("veo_hold")
    .upsert(
      hold.map((h, i) => ({
        navn: h.navn,
        raekkefoelge: i + 1,
        vis_kampe: h.visKampe,
        rang_hjemme: prioritet.indexOf(h.navn) + 1,
        rang_ude: prioritet.indexOf(udeNoegle(h.navn)) + 1,
      })),
      { onConflict: "navn" }
    );
  if (fejlGem) {
    console.error(`Kunne ikke gemme VEO-hold: ${fejlGem.message}`);
    return { ok: false, fejl: "Holdene kunne ikke gemmes. Prøv igen." };
  }

  const { data: alle, error: fejlLaes } = await supabaseAdmin.from("veo_hold").select("navn");
  if (fejlLaes) {
    console.error(`Kunne ikke læse VEO-hold: ${fejlLaes.message}`);
    return { ok: false, fejl: "Holdene blev gemt, men gamle hold kunne ikke fjernes. Prøv igen." };
  }
  const fjern = ((alle ?? []) as { navn: string }[]).map((r) => r.navn).filter((n) => !navne.includes(n));
  if (fjern.length) {
    const { error } = await supabaseAdmin.from("veo_hold").delete().in("navn", fjern);
    if (error) {
      console.error(`Kunne ikke fjerne VEO-hold: ${error.message}`);
      return { ok: false, fejl: "Holdene blev gemt, men gamle hold kunne ikke fjernes. Prøv igen." };
    }
  }

  opdater();
  mailEfterNyListe(rangFoer, prioritet);
  return { ok: true };
}

// Kim 31.12.2026: ændrer en ny rækkefølge eller et flueben, hvem der har et
// kamera, får bestillerne samme mail som ved andre ændringer (cc veo.booking@).
function mailEfterNyListe(foer: string[], efter: string[]) {
  if (JSON.stringify(foer) === JSON.stringify(efter)) return;
  after(async () => {
    try {
      const ind = await hentIndstillinger();
      const r = await hentVeoBookinger(danskTid(new Date()).dato, true, true);
      if (!r.ok) return;
      const dage = new Map<string, VeoBooking[]>();
      for (const b of r.bookinger) dage.set(b.dato, [...(dage.get(b.dato) ?? []), b]);
      await mailOmAendringer(dage, dage, new Set(), efter, ind.fristDage, ind.svarTil, foer);
    } catch (e) {
      console.error(`VEO-mails efter ny holdliste kunne ikke sendes: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
}

function opdater() {
  for (const sti of ["/admin/veobooking", "/admin/veobooking/hold", "/admin/veobooking/indstillinger", "/veobooking", "/veobooking/kalender"])
    revalidatePath(sti);
}

export async function gemVeoIndstillinger(raa: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };

  const x = (raa ?? {}) as Record<string, unknown>;
  const fristTekst = typeof x.frist === "string" ? x.frist.trim() : "";
  const frist = Number(fristTekst);
  if (!fristTekst || !Number.isInteger(frist) || frist < 0 || frist > 60)
    return { ok: false, fejl: "Antal dage skal være et helt tal fra 0 til 60." };

  const svarTilRaa = typeof x.svarTil === "string" ? x.svarTil.trim() : "";
  const svarTil = normalEmail(svarTilRaa);
  if (svarTilRaa && !svarTil) return { ok: false, fejl: "Svaradressen ser ikke rigtig ud." };

  const link = typeof x.kalenderLink === "string" ? x.kalenderLink.trim() : "";
  if (link && !/^https:\/\/([a-z0-9-]+\.)*vejleboldklub\.dk\//i.test(link))
    return { ok: false, fejl: "Linket skal være en adresse på vejleboldklub.dk, der starter med https://." };

  const sideRaa = typeof x.banebookingSide === "string" ? x.banebookingSide.trim() : "";
  const side = banebookingSti(sideRaa);
  if (sideRaa && !side)
    return { ok: false, fejl: "Banebookingsiden skal være en adresse på vejleboldklub.dk." };

  const min: Record<string, number> = {};
  for (const n of ["hjemmeFoer", "hjemmeEfter", "udeFoer", "udeEfter"]) {
    const t = typeof x[n] === "string" ? (x[n] as string).trim() : "";
    const v = Number(t);
    if (!t || !Number.isInteger(v) || v < 0 || v > 360)
      return { ok: false, fejl: "Kameraets tid før og efter kampen skal være hele minutter fra 0 til 360." };
    min[n] = v;
  }

  const { error } = await supabaseAdmin.from("veo_indstillinger").upsert({
    id: 1,
    frist_dage: frist,
    hjemme_foer: min.hjemmeFoer,
    hjemme_efter: min.hjemmeEfter,
    ude_foer: min.udeFoer,
    ude_efter: min.udeEfter,
    svar_til: svarTil || null,
    kalender_link: link || null,
    banebooking_side: side,
    mails_til_ansvarlige: x.mailsTilAnsvarlige === true,
    aendret: new Date().toISOString(),
  });
  if (error) {
    console.error(`Kunne ikke gemme VEO-indstillinger: ${error.message}`);
    return { ok: false, fejl: "Indstillingerne kunne ikke gemmes. Prøv igen." };
  }
  opdater();
  return { ok: true };
}

export async function hentVeoKampeNu(): Promise<GemSvar & { tekst?: string }> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  const r = await synkroniserKampe(true);
  opdater();
  return r.ok ? { ok: true, tekst: r.tekst } : { ok: false, fejl: r.tekst };
}

// Kampe skrevet ind i Admin: kampe, DBU ikke har (fx træningskampe og
// turneringer). De opfører sig som DBU's kampe i kalenderen og vises altid.
// Nattens hentning fra DBU retter dem aldrig, men lægger dem sammen med en
// DBU-kamp, der tydeligt er den samme (se kampsync.ts).

const KL = /^([01]\d|2[0-3]):[0-5]\d$/;
const MANUEL_ID = /^m-[0-9a-f-]{36}$/;
const BANE_ID = /^bb-\d+$/;

function plusDage(dato: string, dage: number): string {
  const d = new Date(`${dato}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dage);
  return d.toISOString().slice(0, 10);
}

export async function gemManuelKamp(raa: unknown, id: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  const rettelse = typeof id === "string" && id !== "";
  if (rettelse && !MANUEL_ID.test(id)) return { ok: false, fejl: "Kampen kunne ikke findes. Genindlæs siden." };

  const x = (raa ?? {}) as Record<string, unknown>;
  const t = (n: string, maks: number) => (typeof x[n] === "string" ? (x[n] as string).trim().slice(0, maks) : "");
  const hold = t("hold", 40);
  const dato = t("dato", 10);
  const kl = t("kl", 5);
  const slut = t("slut", 5);
  const modstander = t("modstander", 60).replace(/\s+/g, " ");
  const sted = t("sted", 6);

  const { data: h } = await supabaseAdmin.from("veo_hold").select("navn").eq("navn", hold).maybeSingle();
  if (!h) return { ok: false, fejl: "Vælg et hold." };
  if (!/^\d{4}-\d\d-\d\d$/.test(dato) || Number.isNaN(Date.parse(`${dato}T00:00:00Z`)))
    return { ok: false, fejl: "Vælg en dato." };
  const iDag = danskTid(new Date()).dato;
  if (!rettelse && dato < iDag) return { ok: false, fejl: "Datoen er passeret." };
  if (dato > plusDage(iDag, 400)) return { ok: false, fejl: "Højst et år frem." };
  if (!KL.test(kl)) return { ok: false, fejl: "Skriv kampstart." };
  if (slut && (!KL.test(slut) || slut <= kl)) return { ok: false, fejl: "Kampslut skal ligge efter kampstart." };
  if (modstander.length < 2) return { ok: false, fejl: "Skriv modstanderen." };
  if (sted !== "hjemme" && sted !== "ude") return { ok: false, fejl: "Vælg hjemme eller ude." };

  const raekke = { hold, dato, kl, kl_slut: slut || null, modstander, sted, mulig_dublet: null };
  if (rettelse) {
    const { data, error } = await supabaseAdmin
      .from("veo_kampe")
      .update(raekke)
      .eq("id", id)
      .eq("manuel", true)
      .select("id");
    if (error || !data?.length) {
      if (error) console.error(`Kunne ikke rette manuel VEO-kamp: ${error.message}`);
      return { ok: false, fejl: "Kampen kunne ikke gemmes. Prøv igen." };
    }
    // En booking til kampen følger med til den nye dato og det nye hold.
    await supabaseAdmin
      .from("veo_bookinger")
      .update({ hold, dato, sted, modstander, aendret: new Date().toISOString() })
      .eq("kamp_id", id)
      .is("slettet", null);
  } else {
    const { error } = await supabaseAdmin.from("veo_kampe").insert({
      ...raekke,
      id: `m-${crypto.randomUUID()}`,
      kampnr: "",
      raekke: "",
      spillested: "",
      manuel: true,
    });
    if (error) {
      console.error(`Kunne ikke oprette manuel VEO-kamp: ${error.message}`);
      return { ok: false, fejl: "Kampen kunne ikke gemmes. Prøv igen." };
    }
  }
  opdater();
  return { ok: true };
}

// Sletter en kamp skrevet ind i Admin. En booking til den bliver stående som
// en almindelig booking, så ingen mister kameraet uden at vide det.
export async function sletManuelKamp(id: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  if (typeof id !== "string" || !MANUEL_ID.test(id)) return { ok: false, fejl: "Kampen kunne ikke findes." };
  await supabaseAdmin.from("veo_bookinger").update({ kamp_id: null }).eq("kamp_id", id).is("slettet", null);
  const { error } = await supabaseAdmin.from("veo_kampe").delete().eq("id", id).eq("manuel", true);
  if (error) {
    console.error(`Kunne ikke slette manuel VEO-kamp: ${error.message}`);
    return { ok: false, fejl: "Kampen kunne ikke slettes. Prøv igen." };
  }
  opdater();
  return { ok: true };
}

// Afgør en mulig dublet, som nattens hentning ikke var sikker på.
// "saml": kampen fra Admin lægges sammen med DBU's (booking og fravalg følger
// med). "behold": det er to forskellige kampe, og mærket fjernes.
export async function afgoerVeoDublet(id: unknown, valg: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  if (typeof id !== "string" || !(MANUEL_ID.test(id) || BANE_ID.test(id)) || (valg !== "saml" && valg !== "behold"))
    return { ok: false, fejl: "Kampen kunne ikke findes." };
  const { data: m } = await supabaseAdmin
    .from("veo_kampe")
    .select("id,mulig_dublet,fravalgt,fravalgt_af")
    .eq("id", id)
    .eq(BANE_ID.test(id) ? "kilde" : "manuel", BANE_ID.test(id) ? "banebooking" : true)
    .maybeSingle();
  const mk = m as { id: string; mulig_dublet: string | null; fravalgt: string | null; fravalgt_af: string | null } | null;
  if (!mk?.mulig_dublet || mk.mulig_dublet.startsWith("nej:") || mk.mulig_dublet.startsWith("samme:"))
    return { ok: false, fejl: "Kampen er allerede afgjort. Genindlæs siden." };

  if (valg === "behold") {
    // Mærket fjernes. Hentningen sætter det ikke igen for samme DBU-kamp.
    await supabaseAdmin.from("veo_kampe").update({ mulig_dublet: `nej:${mk.mulig_dublet}` }).eq("id", id);
    opdater();
    return { ok: true };
  }

  const dbu = mk.mulig_dublet;
  const [{ data: egen }, { data: deres }] = await Promise.all([
    supabaseAdmin.from("veo_bookinger").select("id").eq("kamp_id", id).is("slettet", null),
    supabaseAdmin.from("veo_bookinger").select("id").eq("kamp_id", dbu).is("slettet", null),
  ]);
  if (egen?.length && deres?.length)
    return { ok: false, fejl: "Begge kampe er booket. Slet den ene booking i kalenderen først." };
  if (egen?.length) {
    const { error } = await supabaseAdmin
      .from("veo_bookinger")
      .update({ kamp_id: dbu, aendret: new Date().toISOString() })
      .eq("kamp_id", id)
      .is("slettet", null);
    if (error) return { ok: false, fejl: "Kampene kunne ikke lægges sammen. Prøv igen." };
  }
  if (mk.fravalgt)
    await supabaseAdmin
      .from("veo_kampe")
      .update({ fravalgt: mk.fravalgt, fravalgt_af: mk.fravalgt_af })
      .eq("id", dbu)
      .is("fravalgt", null);
  // En kamp fra banebookingen bliver stående som lagt sammen, så nattens
  // hentning ikke opretter den igen.
  if (BANE_ID.test(id))
    await supabaseAdmin
      .from("veo_kampe")
      .update({ mulig_dublet: `samme:${dbu}`, forsvundet: new Date().toISOString() })
      .eq("id", id);
  else await supabaseAdmin.from("veo_kampe").delete().eq("id", id);
  opdater();
  return { ok: true };
}

// "Brug den": en kamp, der allerede findes, vises altid i kalenderen, også når
// holdets kampe ellers ikke vises.
export async function visVeoKamp(id: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  if (typeof id !== "string" || !/^(\d+_\d+|m-[0-9a-f-]{36}|bb-\d+)$/.test(id)) return { ok: false, fejl: "Kampen kunne ikke findes." };
  const { data, error } = await supabaseAdmin.from("veo_kampe").update({ vis_altid: true }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, fejl: "Kampen kunne ikke vises. Prøv igen." };
  opdater();
  return { ok: true };
}

// Holdansvarlige: kun de kan booke og rette for deres hold på trænersiden.
export type AnsvarligInd = { navn: string; email: string; mobil: string; hold: string[] };

export async function gemVeoAnsvarlig(raa: unknown, id: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  const x = (raa ?? {}) as Record<string, unknown>;
  const navn = typeof x.navn === "string" ? x.navn.trim().replace(/\s+/g, " ") : "";
  const email = normalEmail(typeof x.email === "string" ? x.email.trim().slice(0, 120) : "");
  const mobil = typeof x.mobil === "string" ? x.mobil.replace(/[^\d+]/g, "").slice(0, 20) : "";
  const hold = Array.isArray(x.hold) ? x.hold.filter((h): h is string => typeof h === "string") : [];
  if (navn.length < 2 || navn.length > 60) return { ok: false, fejl: "Skriv et navn." };
  if (!email) return { ok: false, fejl: "Skriv en gyldig mail." };
  // Navn, mail og mobil kræves: de bruges i bookingerne uden at skrives igen.
  if (mobil.replace(/\D/g, "").length < 8) return { ok: false, fejl: "Skriv et mobilnummer med 8 cifre." };
  const { data: kendte } = await supabaseAdmin.from("veo_hold").select("navn");
  const gyldige = new Set(((kendte ?? []) as { navn: string }[]).map((h) => h.navn));
  const valgte = [...new Set(hold)].filter((h) => gyldige.has(h));

  const alleHold = x.alleHold === true;
  const raekke = { navn, email, mobil, hold: alleHold ? [] : valgte, alle_hold: alleHold };
  const { error } =
    typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)
      ? await supabaseAdmin.from("veo_ansvarlige").update(raekke).eq("id", id)
      : await supabaseAdmin.from("veo_ansvarlige").insert(raekke);
  if (error) {
    if (error.code === "23505") return { ok: false, fejl: `${email} står allerede som ansvarlig.` };
    console.error(`Kunne ikke gemme VEO-ansvarlig: ${error.message}`);
    return { ok: false, fejl: "Den ansvarlige kunne ikke gemmes. Prøv igen." };
  }
  revalidatePath("/admin/veobooking/hold");
  revalidatePath("/veobooking");
  return { ok: true };
}

export async function sletVeoAnsvarlig(id: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, fejl: "Ukendt ansvarlig." };
  // Sessionerne slettes med (on delete cascade), så browseren er logget ud.
  const { error } = await supabaseAdmin.from("veo_ansvarlige").delete().eq("id", id);
  if (error) {
    console.error(`Kunne ikke slette VEO-ansvarlig: ${error.message}`);
    return { ok: false, fejl: "Den ansvarlige kunne ikke slettes. Prøv igen." };
  }
  revalidatePath("/admin/veobooking/hold");
  revalidatePath("/veobooking");
  return { ok: true };
}
