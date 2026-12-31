"use server";

import { revalidatePath } from "next/cache";
import { hentBruger } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { sendUdenLog } from "@/features/lokalebooking/mail";
import { foraeldet, maaSe, type MailFejl } from "./data";

export type Svar = { ok: true; besked: string } | { ok: false; fejl: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Server actions kan kaldes fra enhver rute, så adgangen tjekkes her og ikke
// kun på forsiden.
async function hent(id: unknown): Promise<MailFejl | Svar> {
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, fejl: "Ukendt mail." };
  const bruger = await hentBruger();
  if (!bruger) return { ok: false, fejl: "Du er ikke logget ind." };
  const { data } = await supabaseAdmin.from("mail_fejl").select("*").eq("id", id).maybeSingle();
  const f = data as MailFejl | null;
  if (!f || !maaSe(bruger, f.modul)) return { ok: false, fejl: "Ukendt mail." };
  return f;
}

export async function sendMailIgen(id: unknown): Promise<Svar> {
  const f = await hent(id);
  if ("ok" in f) return f;
  if (!f.gensend || !f.html || !f.tekst)
    return { ok: false, fejl: "Mailen rummer en kode eller et engangslink og kan ikke sendes igen. Bed modtageren om en ny." };
  const gammel = await foraeldet(f);
  if (gammel) return { ok: false, fejl: `${gammel} Mailen sendes ikke igen. Skjul den.` };

  const r = await sendUdenLog({
    til: f.til,
    emne: f.emne,
    html: f.html,
    tekst: f.tekst,
    svarTil: f.svar_til,
    cc: f.cc,
    fraNavn: f.fra_navn ?? undefined,
    konto: f.konto === "veo" ? "veo" : undefined,
  });
  const nu = new Date().toISOString();
  if (!r.ok) {
    await supabaseAdmin
      .from("mail_fejl")
      .update({ forsoeg: f.forsoeg + 1, sidst_forsoegt: nu, grund: r.grund.slice(0, 500) })
      .eq("id", f.id);
    revalidatePath("/");
    return { ok: false, fejl: `Fejlede igen: ${r.grund}` };
  }
  await supabaseAdmin.from("mail_fejl").update({ sendt_igen: nu, sidst_forsoegt: nu }).eq("id", f.id);
  revalidatePath("/");
  return { ok: true, besked: `Sendt til ${f.til}.` };
}

export async function skjulMailFejl(id: unknown): Promise<Svar> {
  const f = await hent(id);
  if ("ok" in f) return f;
  await supabaseAdmin.from("mail_fejl").update({ skjult: new Date().toISOString() }).eq("id", f.id);
  revalidatePath("/");
  return { ok: true, besked: "Skjult." };
}
