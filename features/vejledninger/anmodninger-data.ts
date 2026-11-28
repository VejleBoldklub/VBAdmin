import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beskrivSupabaseFejl } from "@/lib/infoskaerm/data";
import { erFeltType } from "./typer";
import {
  erAnmodningStatus,
  type Anmodning,
  type AnmodningData,
  type AnmodningStatus,
} from "./anmodning-typer";

// Læsning af anmodningerne til adminfladen. Kun med service_role: tabellen har
// ingen policies, fordi den indeholder trænernes navn og mail.

const KOLONNER =
  "id, guide_id, guide_titel, data, status, kommentar, traener_navn, traener_mail, oprettet, besluttet_at, besluttet_af";

function somData(v: unknown): AnmodningData {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (typeof x !== "object" || x === null) return [];
    const d = x as Record<string, unknown>;
    if (typeof d.noegle !== "string" || typeof d.label !== "string" || typeof d.vaerdi !== "string") return [];
    return [{ noegle: d.noegle, label: d.label, type: erFeltType(d.type) ? d.type : "tekst", vaerdi: d.vaerdi }];
  });
}

export function tilAnmodning(r: unknown): Anmodning | null {
  if (typeof r !== "object" || r === null) return null;
  const a = r as Record<string, unknown>;
  if (
    typeof a.id !== "string" ||
    typeof a.guide_titel !== "string" ||
    !erAnmodningStatus(a.status) ||
    typeof a.traener_navn !== "string" ||
    typeof a.traener_mail !== "string" ||
    typeof a.oprettet !== "string"
  ) {
    return null;
  }
  const tekstEllerNull = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    id: a.id,
    guideId: tekstEllerNull(a.guide_id),
    guideTitel: a.guide_titel,
    data: somData(a.data),
    status: a.status,
    kommentar: tekstEllerNull(a.kommentar),
    traenerNavn: a.traener_navn,
    traenerMail: a.traener_mail,
    oprettet: a.oprettet,
    besluttetAt: tekstEllerNull(a.besluttet_at),
    besluttetAf: tekstEllerNull(a.besluttet_af),
  };
}

export async function hentAnmodninger(
  client: SupabaseClient,
  status: AnmodningStatus | null
): Promise<{ anmodninger: Anmodning[]; antal: Record<AnmodningStatus, number>; fejl: string | null }> {
  const antal: Record<AnmodningStatus, number> = { ny: 0, godkendt: 0, afvist: 0 };

  let q = client.from("guide_anmodninger").select(KOLONNER).order("oprettet", { ascending: false }).limit(200);
  if (status) q = q.eq("status", status);
  const { data, error } = await q;

  if (error) {
    console.error("Kunne ikke hente anmodninger:", error);
    return { anmodninger: [], antal, fejl: beskrivSupabaseFejl(error) };
  }

  const { data: alle } = await client.from("guide_anmodninger").select("status");
  for (const r of Array.isArray(alle) ? alle : []) {
    if (erAnmodningStatus(r.status)) antal[r.status]++;
  }

  return {
    anmodninger: (Array.isArray(data) ? data : []).map(tilAnmodning).filter((a): a is Anmodning => a !== null),
    antal,
    fejl: null,
  };
}

// Til knappen på oversigten. 0, hvis tabellen ikke findes endnu.
export async function antalNyeAnmodninger(client: SupabaseClient): Promise<number> {
  const { count, error } = await client
    .from("guide_anmodninger")
    .select("id", { count: "exact", head: true })
    .eq("status", "ny");
  return error ? 0 : (count ?? 0);
}
