"use server";

import { revalidatePath } from "next/cache";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { sendBeslutning } from "@/features/vejledninger/anmodning-mails";
import { tilAnmodning } from "@/features/vejledninger/anmodninger-data";
import type { Svar } from "@/features/vejledninger/typer";

// Kampfordelerens beslutning om en anmodning.
//
// Kontrollerer selv sin adgang, som alle handlinger i modulet. Opdateringen er
// betinget af, at anmodningen stadig er ny, så to personer ikke kan overskrive
// hinandens beslutning — samme greb som cafeteria-godkendelsen i lokalebookingen.
// Mailen til træneren sendes, når beslutningen står i databasen, og en mail, der
// ikke kom ud, gør ikke beslutningen om.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function besluttAnmodning(
  id: string,
  status: "godkendt" | "afvist",
  kommentar: string
): Promise<Svar<{ mailSendt: boolean }>> {
  const bruger = await kraevAdgang("vejledninger");
  if (!bruger) {
    return { ok: false, fejl: "Du er ikke logget ind med adgang til Vejledninger længere. Genindlæs siden." };
  }
  if (!UUID.test(id) || (status !== "godkendt" && status !== "afvist")) {
    return { ok: false, fejl: "Ukendt anmodning." };
  }

  const ren = typeof kommentar === "string" ? kommentar.trim() : "";
  if (ren.length > 2000) return { ok: false, fejl: "Kommentaren må højst være 2000 tegn." };

  const { data, error } = await supabaseAdmin
    .from("guide_anmodninger")
    .update({
      status,
      kommentar: ren || null,
      besluttet_at: new Date().toISOString(),
      besluttet_af: bruger.email,
    })
    .eq("id", id)
    .eq("status", "ny")
    .select("*")
    .maybeSingle();

  if (error) {
    console.error("Kunne ikke gemme beslutning om anmodning:", error);
    return { ok: false, fejl: "Beslutningen kunne ikke gemmes. Prøv igen." };
  }

  const anmodning = tilAnmodning(data);
  if (!anmodning) {
    return { ok: false, fejl: "Anmodningen er allerede behandlet. Genindlæs siden." };
  }

  const mailSendt = await sendBeslutning({
    guideTitel: anmodning.guideTitel,
    navn: anmodning.traenerNavn,
    mail: anmodning.traenerMail,
    status,
    kommentar: anmodning.kommentar,
    data: anmodning.data,
  });

  revalidatePath("/admin/vejledninger", "layout");
  return { ok: true, mailSendt };
}
