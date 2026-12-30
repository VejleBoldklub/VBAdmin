"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { synkroniserKampe } from "@/features/veobooking/kampsync";
import { normalEmail } from "@/features/veobooking/koe";

// Gemmer holdene, deres fortrinsret, og om deres kampe vises i kalenderen.
//
// Kontrollerer selv adgangen: en server action kan kaldes fra enhver rute i
// appen, også VEO-siderne til trænerne.

export type GemSvar = { ok: true } | { ok: false; fejl: string };

const MAKS_HOLD = 40;

type HoldInd = { navn: string; visKampe: boolean };

export async function gemVeoHold(raaHold: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };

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

  // Først de nye og flyttede, så de fjernede. Går det galt midtvejs, står der
  // højst et hold for meget, aldrig for lidt.
  const { error: fejlGem } = await supabaseAdmin
    .from("veo_hold")
    .upsert(
      hold.map((h, i) => ({ navn: h.navn, raekkefoelge: i + 1, vis_kampe: h.visKampe })),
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
  return { ok: true };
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
