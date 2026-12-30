"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Gemmer holdene, deres fortrinsret, om de kan booke, og fristen for
// fortrinsretten.
//
// Kontrollerer selv adgangen: en server action kan kaldes fra enhver rute i
// appen, også VEO-siderne til trænerne.

export type GemSvar = { ok: true } | { ok: false; fejl: string };

const MAKS_HOLD = 40;

type HoldInd = { navn: string; kanBooke: boolean };

export async function gemVeoIndstillinger(raaHold: unknown, raaFrist: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };

  const frist = Number(raaFrist);
  if (!Number.isInteger(frist) || frist < 0 || frist > 60)
    return { ok: false, fejl: "Antal dage skal være et helt tal fra 0 til 60." };

  if (!Array.isArray(raaHold)) return { ok: false, fejl: "Listen kunne ikke læses." };
  const hold: HoldInd[] = raaHold.map((h) => {
    const x = (h ?? {}) as Record<string, unknown>;
    return {
      navn: typeof x.navn === "string" ? x.navn.trim().replace(/\s+/g, " ") : "",
      kanBooke: x.kanBooke !== false,
    };
  });
  if (hold.length === 0) return { ok: false, fejl: "Der skal være mindst ét hold." };
  if (hold.length > MAKS_HOLD) return { ok: false, fejl: `Højst ${MAKS_HOLD} hold.` };
  if (hold.some((h) => h.navn.length < 1 || h.navn.length > 40))
    return { ok: false, fejl: "Et holdnavn skal være 1–40 tegn." };
  const smaa = hold.map((h) => h.navn.toLowerCase());
  if (new Set(smaa).size !== smaa.length) return { ok: false, fejl: "Det samme hold står to gange." };
  const navne = hold.map((h) => h.navn);

  const { error: fejlFrist } = await supabaseAdmin
    .from("veo_indstillinger")
    .upsert({ id: 1, frist_dage: frist, aendret: new Date().toISOString() });
  if (fejlFrist) {
    console.error(`Kunne ikke gemme VEO-frist: ${fejlFrist.message}`);
    return { ok: false, fejl: "Antal dage kunne ikke gemmes. Prøv igen." };
  }

  // Først de nye og flyttede, så de fjernede. Går det galt midtvejs, står der
  // højst et hold for meget, aldrig for lidt.
  const { error: fejlGem } = await supabaseAdmin
    .from("veo_hold")
    .upsert(
      hold.map((h, i) => ({ navn: h.navn, raekkefoelge: i + 1, kan_booke: h.kanBooke })),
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

  for (const sti of ["/admin/veobooking", "/admin/veobooking/hold", "/veobooking", "/veobooking/kalender"])
    revalidatePath(sti);
  return { ok: true };
}
