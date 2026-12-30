"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Gemmer holdene og deres fortrinsret til Veo-kameraerne.
//
// Kontrollerer selv adgangen: en server action kan kaldes fra enhver rute i
// appen, også de offentlige Veo-sider.

export type GemSvar = { ok: true } | { ok: false; fejl: string };

const MAKS_HOLD = 30;

export async function gemVeoHold(raa: unknown): Promise<GemSvar> {
  if (!(await kraevAdgang("veobooking")))
    return { ok: false, fejl: "Du er ikke logget ind med adgang til VEO-booking længere. Genindlæs siden." };

  if (!Array.isArray(raa)) return { ok: false, fejl: "Listen kunne ikke læses." };
  const navne = raa.map((n) => (typeof n === "string" ? n.trim().replace(/\s+/g, " ") : ""));
  if (navne.length === 0) return { ok: false, fejl: "Der skal være mindst ét hold." };
  if (navne.length > MAKS_HOLD) return { ok: false, fejl: `Højst ${MAKS_HOLD} hold.` };
  if (navne.some((n) => n.length < 1 || n.length > 40))
    return { ok: false, fejl: "Et holdnavn skal være 1–40 tegn." };
  const smaa = navne.map((n) => n.toLowerCase());
  if (new Set(smaa).size !== smaa.length) return { ok: false, fejl: "Det samme hold står to gange." };

  // Først de nye og flyttede, så de fjernede. Går det galt midtvejs, står der
  // højst et hold for meget, aldrig for lidt.
  const { error: fejlGem } = await supabaseAdmin
    .from("veo_hold")
    .upsert(navne.map((navn, i) => ({ navn, raekkefoelge: i + 1 })), { onConflict: "navn" });
  if (fejlGem) {
    console.error(`Kunne ikke gemme Veo-hold: ${fejlGem.message}`);
    return { ok: false, fejl: "Holdene kunne ikke gemmes. Prøv igen." };
  }

  const { data: alle, error: fejlLaes } = await supabaseAdmin.from("veo_hold").select("navn");
  if (fejlLaes) {
    console.error(`Kunne ikke læse Veo-hold: ${fejlLaes.message}`);
    return { ok: false, fejl: "Holdene blev gemt, men gamle hold kunne ikke fjernes. Prøv igen." };
  }
  const fjern = ((alle ?? []) as { navn: string }[]).map((r) => r.navn).filter((n) => !navne.includes(n));
  if (fjern.length) {
    const { error } = await supabaseAdmin.from("veo_hold").delete().in("navn", fjern);
    if (error) {
      console.error(`Kunne ikke fjerne Veo-hold: ${error.message}`);
      return { ok: false, fejl: "Holdene blev gemt, men gamle hold kunne ikke fjernes. Prøv igen." };
    }
  }

  revalidatePath("/admin/veobooking");
  revalidatePath("/veobooking");
  revalidatePath("/veobooking/kalender");
  return { ok: true };
}
