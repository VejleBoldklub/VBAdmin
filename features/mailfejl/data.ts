import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { harAdgangTil, type AdminBruger } from "@/lib/adgang";
import { erModul } from "@/lib/moduler";

// Mails, der ikke kunne sendes (tabellen mail_fejl, se supabase/mail-fejl.sql).
// Rækkerne skrives af sendMail i features/lokalebooking/mail.ts.

export type MailFejl = {
  id: string;
  oprettet: string;
  modul: string;
  til: string;
  emne: string;
  html: string | null;
  tekst: string | null;
  svar_til: string | null;
  cc: string | null;
  fra_navn: string | null;
  konto: string | null;
  gensend: boolean;
  ref_tabel: "lokale_bookinger" | "veo_bookinger" | null;
  ref_id: string | null;
  grund: string;
  forsoeg: number;
  sidst_forsoegt: string;
};

// Må brugeren se og håndtere en mail fra dette modul? "administration" og
// ukendte moduler kun for administratorer.
export function maaSe(bruger: AdminBruger, modul: string): boolean {
  if (bruger.rolle === "admin") return true;
  return erModul(modul) && harAdgangTil(bruger, modul);
}

// De åbne fejl, brugeren må se. Højst 50; boksen viser antallet.
export async function hentMailFejl(bruger: AdminBruger): Promise<MailFejl[]> {
  const { data, error } = await supabaseAdmin
    .from("mail_fejl")
    .select("*")
    .is("sendt_igen", null)
    .is("skjult", null)
    .order("oprettet", { ascending: false })
    .limit(200);
  if (error) {
    // Fx før tabellen er oprettet. Forsiden skal stadig virke.
    console.error(`Kunne ikke hente mailfejl: ${error.message}`);
    return [];
  }
  return ((data ?? []) as MailFejl[]).filter((f) => maaSe(bruger, f.modul)).slice(0, 50);
}

// Er bookingen ændret eller slettet, efter mailen fejlede, sendes den ikke igen:
// indholdet kan være forkert nu (fx en bekræftelse på en booking, der siden er
// aflyst). Returnerer en forklaring, eller null når mailen stadig passer.
export async function foraeldet(f: MailFejl): Promise<string | null> {
  if (!f.ref_tabel || !f.ref_id) return null;
  const fejlet = new Date(f.oprettet).getTime();
  if (f.ref_tabel === "lokale_bookinger") {
    const { data } = await supabaseAdmin
      .from("lokale_bookinger")
      .select("updated_at")
      .eq("id", f.ref_id)
      .maybeSingle();
    if (!data) return "Bookingen findes ikke længere.";
    // Lidt luft: rækken opdateres i samme øjeblik, mailen sendes.
    if (new Date((data as { updated_at: string }).updated_at).getTime() > fejlet + 5_000)
      return "Bookingen er ændret, efter mailen fejlede.";
    return null;
  }
  const { data } = await supabaseAdmin
    .from("veo_bookinger")
    .select("aendret, slettet")
    .eq("id", f.ref_id)
    .maybeSingle();
  if (!data) return "Bookingen findes ikke længere.";
  const r = data as { aendret: string | null; slettet: string | null };
  if (r.slettet) return "Bookingen er slettet.";
  if (r.aendret && new Date(r.aendret).getTime() > fejlet + 5_000)
    return "Bookingen er ændret, efter mailen fejlede.";
  return null;
}
