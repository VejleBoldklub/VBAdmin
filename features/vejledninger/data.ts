import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { beskrivSupabaseFejl } from "@/lib/infoskaerm/data";
import { somFelter, somHandlinger } from "./handlinger";
import {
  erNodeFarve,
  erNodeType,
  type Guide,
  type GuideMeta,
  type GuideNode,
} from "./typer";

// Læsning af vejledningerne.
//
// Klienten sendes ind af kaldstedet, som i lib/infoskaerm: de offentlige sider
// læser med anon-nøglen bag rækkesikkerheden og ser derfor kun publicerede
// vejledninger, adminfladen læser med service_role og ser alle.
//
// Ingen "use server" her. Et sådant modul gør hver eksport til et endepunkt.

export const BUCKET = "vejledninger";

const GUIDE_KOLONNER =
  "id, slug, titel, kategori, ikon, beskrivelse, estimeret_minutter, sortering, publiceret, oprettet_at, opdateret_at";

const NODE_KOLONNER =
  "noegle, type, farve, ikon, overskrift, broedtekst, billede_sti, naeste, ja, nej, sortering, handlinger, felter";

function erObjekt(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

const tekstEllerNull = (v: unknown) => v === null || typeof v === "string";

function tilMeta(r: unknown): GuideMeta | null {
  if (!erObjekt(r)) return null;
  if (
    typeof r.id !== "string" ||
    typeof r.slug !== "string" ||
    typeof r.titel !== "string" ||
    typeof r.kategori !== "string" ||
    typeof r.ikon !== "string" ||
    typeof r.beskrivelse !== "string" ||
    !(r.estimeret_minutter === null || typeof r.estimeret_minutter === "number") ||
    typeof r.sortering !== "number" ||
    typeof r.publiceret !== "boolean" ||
    typeof r.oprettet_at !== "string" ||
    typeof r.opdateret_at !== "string"
  ) {
    return null;
  }

  return {
    id: r.id,
    slug: r.slug,
    titel: r.titel,
    kategori: r.kategori,
    ikon: r.ikon,
    beskrivelse: r.beskrivelse,
    estimeretMinutter: r.estimeret_minutter,
    sortering: r.sortering,
    publiceret: r.publiceret,
    oprettetAt: r.oprettet_at,
    opdateretAt: r.opdateret_at,
  };
}

function tilNode(client: SupabaseClient, r: unknown): GuideNode | null {
  if (!erObjekt(r)) return null;
  if (
    typeof r.noegle !== "string" ||
    !erNodeType(r.type) ||
    !erNodeFarve(r.farve) ||
    !tekstEllerNull(r.ikon) ||
    typeof r.overskrift !== "string" ||
    typeof r.broedtekst !== "string" ||
    !tekstEllerNull(r.billede_sti) ||
    !tekstEllerNull(r.naeste) ||
    !tekstEllerNull(r.ja) ||
    !tekstEllerNull(r.nej)
  ) {
    return null;
  }

  const sti = r.billede_sti as string | null;

  return {
    noegle: r.noegle,
    type: r.type,
    farve: r.farve,
    ikon: r.ikon as string | null,
    overskrift: r.overskrift,
    broedtekst: r.broedtekst,
    billedeSti: sti,
    billedeUrl: sti ? billedUrl(client, sti) : null,
    naeste: r.naeste as string | null,
    ja: r.ja as string | null,
    nej: r.nej as string | null,
    handlinger: somHandlinger(r.handlinger),
    felter: somFelter(r.felter),
  };
}

// getPublicUrl spørger ikke Supabase; den bygger blot adressen. Bucketen er
// offentlig, så adressen virker uden nøgle.
export function billedUrl(client: SupabaseClient, sti: string): string {
  return client.storage.from(BUCKET).getPublicUrl(sti).data.publicUrl;
}

async function hentNoder(
  client: SupabaseClient,
  guideId: string
): Promise<{ noder: GuideNode[]; fejl: PostgrestError | null }> {
  const { data, error } = await client
    .from("guide_nodes")
    .select(NODE_KOLONNER)
    .eq("guide_id", guideId)
    .order("sortering", { ascending: true });

  if (error) return { noder: [], fejl: error };

  const noder = (Array.isArray(data) ? data : [])
    .map((r) => tilNode(client, r))
    .filter((n): n is GuideNode => n !== null);

  return { noder, fejl: null };
}

// ---------------------------------------------------------------------------
// Offentligt
// ---------------------------------------------------------------------------

// En fejl giver en tom liste. Den offentlige side har ingen at fortælle den rå
// databasefejl til; den står i serverloggen.
export async function hentPubliceredeGuides(client: SupabaseClient): Promise<GuideMeta[]> {
  const { data, error } = await client
    .from("guides")
    .select(GUIDE_KOLONNER)
    .eq("publiceret", true)
    .order("sortering", { ascending: true })
    .order("titel", { ascending: true });

  if (error) {
    console.error("Kunne ikke hente vejledninger:", error);
    return [];
  }

  return (Array.isArray(data) ? data : [])
    .map(tilMeta)
    .filter((g): g is GuideMeta => g !== null);
}

export async function hentPubliceretGuide(
  client: SupabaseClient,
  slug: string
): Promise<Guide | null> {
  const { data, error } = await client
    .from("guides")
    .select(GUIDE_KOLONNER)
    .eq("slug", slug)
    .eq("publiceret", true)
    .maybeSingle();

  if (error) {
    console.error("Kunne ikke hente vejledning:", error);
    return null;
  }

  const meta = tilMeta(data);
  if (!meta) return null;

  const { noder, fejl } = await hentNoder(client, meta.id);
  if (fejl) {
    console.error("Kunne ikke hente vejledningens trin:", fejl);
    return null;
  }

  return { ...meta, noder };
}

// ---------------------------------------------------------------------------
// Adminfladen
// ---------------------------------------------------------------------------

// Adminfladen får fejlen at se frem for en tom liste. En manglende tabel ligner
// ellers bare et modul uden vejledninger.
export async function hentAlleGuides(
  client: SupabaseClient
): Promise<{ guides: (GuideMeta & { antalTrin: number })[]; fejl: string | null }> {
  const { data, error } = await client
    .from("guides")
    .select(`${GUIDE_KOLONNER}, guide_nodes(count)`)
    .order("kategori", { ascending: true })
    .order("sortering", { ascending: true })
    .order("titel", { ascending: true });

  if (error) {
    console.error("Kunne ikke hente vejledninger til adminfladen:", error);
    return { guides: [], fejl: beskrivSupabaseFejl(error) };
  }

  const guides = (Array.isArray(data) ? data : []).flatMap((r) => {
    const meta = tilMeta(r);
    if (!meta) return [];
    const taelling = erObjekt(r) && Array.isArray(r.guide_nodes) ? r.guide_nodes[0] : null;
    const antalTrin = erObjekt(taelling) && typeof taelling.count === "number" ? taelling.count : 0;
    return [{ ...meta, antalTrin }];
  });

  return { guides, fejl: null };
}

export async function hentGuideTilAdmin(
  client: SupabaseClient,
  id: string
): Promise<{ guide: Guide | null; fejl: string | null }> {
  const { data, error } = await client.from("guides").select(GUIDE_KOLONNER).eq("id", id).maybeSingle();

  if (error) {
    console.error("Kunne ikke hente vejledning til adminfladen:", error);
    return { guide: null, fejl: beskrivSupabaseFejl(error) };
  }

  const meta = tilMeta(data);
  if (!meta) return { guide: null, fejl: null };

  const { noder, fejl } = await hentNoder(client, meta.id);
  if (fejl) return { guide: null, fejl: beskrivSupabaseFejl(fejl) };

  return { guide: { ...meta, noder }, fejl: null };
}

// Begyndelsen af en offentlig adresse i bucketen. Editoren sætter adressen på
// et nyt billede sammen i browseren, hvor Supabase-adressen ikke findes.
export function billedBase(client: SupabaseClient): string {
  return client.storage.from(BUCKET).getPublicUrl("").data.publicUrl.replace(/\/?$/, "/");
}

// Alle publicerede vejledninger med deres trin, til søgningen. To
// forespørgsler i alt, ikke én pr. vejledning. Rækkesikkerheden sørger for, at
// anon kun får trin fra publicerede vejledninger.
export async function hentPubliceredeGuidesMedTrin(client: SupabaseClient): Promise<Guide[]> {
  const metaer = await hentPubliceredeGuides(client);
  if (metaer.length === 0) return [];

  const { data, error } = await client
    .from("guide_nodes")
    .select(`guide_id, ${NODE_KOLONNER}`)
    .in(
      "guide_id",
      metaer.map((m) => m.id)
    )
    .order("sortering", { ascending: true });

  if (error) {
    console.error("Kunne ikke hente trin til søgningen:", error);
    return metaer.map((m) => ({ ...m, noder: [] }));
  }

  const efterGuide = new Map<string, GuideNode[]>();
  for (const r of Array.isArray(data) ? data : []) {
    const node = tilNode(client, r);
    if (!node || !erObjekt(r) || typeof r.guide_id !== "string") continue;
    efterGuide.set(r.guide_id, [...(efterGuide.get(r.guide_id) ?? []), node]);
  }

  return metaer.map((m) => ({ ...m, noder: efterGuide.get(m.id) ?? [] }));
}

// "Nyt" på oversigten: oprettet eller ændret inden for de sidste 14 dage.
export const NYT_DAGE = 14;

export function erNy(g: Pick<GuideMeta, "oprettetAt" | "opdateretAt">, nu: number = Date.now()): boolean {
  const seneste = Math.max(Date.parse(g.oprettetAt), Date.parse(g.opdateretAt));
  return Number.isFinite(seneste) && nu - seneste < NYT_DAGE * 24 * 60 * 60 * 1000;
}
