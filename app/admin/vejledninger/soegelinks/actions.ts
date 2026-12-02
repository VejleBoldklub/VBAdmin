"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { erLinkUrl, LINK_MAKS } from "@/features/vejledninger/soegelinks";
import type { Svar } from "@/features/vejledninger/typer";

// Redigering af søgelinkene. Hver handling kontrollerer selv sin adgang, som
// resten af modulet. Skrivning med service_role; anon kan kun læse.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IKKE_ADGANG = "Du er ikke logget ind med adgang til Vejledninger længere. Genindlæs siden.";

type LinkInput = { titel: string; url: string; noegleord: string; sortering: number };

function rens(l: LinkInput): LinkInput | string {
  if (typeof l !== "object" || l === null) return "Ugyldige data.";
  const titel = typeof l.titel === "string" ? l.titel.trim() : "";
  const url = typeof l.url === "string" ? l.url.trim() : "";
  const noegleord = typeof l.noegleord === "string" ? l.noegleord.trim() : "";
  if (!titel || titel.length > LINK_MAKS.titel) return `Titlen skal udfyldes og må højst være ${LINK_MAKS.titel} tegn.`;
  if (!erLinkUrl(url)) return "Adressen skal være en fuld adresse, der starter med https://";
  if (noegleord.length > LINK_MAKS.noegleord) return `Nøgleordene må højst være ${LINK_MAKS.noegleord} tegn.`;
  if (!Number.isInteger(l.sortering) || Math.abs(l.sortering) > 100000) return "Sorteringen skal være et helt tal.";
  return { titel, url, noegleord, sortering: l.sortering };
}

function fejltekst(error: { code?: string; message: string }): string {
  if (error.code === "23505") return "Der findes allerede et link med den adresse.";
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "Tabellen findes ikke endnu. Kør supabase/vejledninger-soegning.sql i Supabase.";
  }
  return error.message;
}

function opdater() {
  revalidatePath("/admin/vejledninger/soegelinks");
  revalidatePath("/guides");
}

export async function gemSoegelink(id: string | null, input: LinkInput): Promise<Svar> {
  if (!(await kraevAdgang("vejledninger"))) return { ok: false, fejl: IKKE_ADGANG };
  if (id !== null && !UUID.test(id)) return { ok: false, fejl: "Ukendt link." };

  const ren = rens(input);
  if (typeof ren === "string") return { ok: false, fejl: ren };

  const { error } = id
    ? await supabaseAdmin.from("traener_links").update(ren).eq("id", id)
    : await supabaseAdmin.from("traener_links").insert(ren);

  if (error) {
    console.error("Kunne ikke gemme søgelink:", error);
    return { ok: false, fejl: `Kunne ikke gemme: ${fejltekst(error)}` };
  }

  opdater();
  return { ok: true };
}

export async function sletSoegelink(id: string): Promise<Svar> {
  if (!(await kraevAdgang("vejledninger"))) return { ok: false, fejl: IKKE_ADGANG };
  if (!UUID.test(id)) return { ok: false, fejl: "Ukendt link." };

  const { error } = await supabaseAdmin.from("traener_links").delete().eq("id", id);
  if (error) {
    console.error("Kunne ikke slette søgelink:", error);
    return { ok: false, fejl: `Kunne ikke slette: ${fejltekst(error)}` };
  }

  opdater();
  return { ok: true };
}
