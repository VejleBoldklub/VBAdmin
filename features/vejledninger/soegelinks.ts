import type { SupabaseClient } from "@supabase/supabase-js";
import { beskrivSupabaseFejl } from "@/lib/infoskaerm/data";

// Links til Træner login-siderne på vejleboldklub.dk, som søgningen også
// finder. Tabellen står i supabase/vejledninger-soegning.sql og rettes under
// Vejledninger → Søgelinks.

export type Soegelink = {
  id: string;
  titel: string;
  url: string;
  noegleord: string;
  sortering: number;
};

export const LINK_MAKS = { titel: 120, url: 500, noegleord: 500 } as const;

export function erLinkUrl(url: string): boolean {
  return /^https:\/\/[^\s]+$/i.test(url) && url.length <= LINK_MAKS.url;
}

function tilLink(r: unknown): Soegelink | null {
  if (typeof r !== "object" || r === null) return null;
  const l = r as Record<string, unknown>;
  if (
    typeof l.id !== "string" ||
    typeof l.titel !== "string" ||
    typeof l.url !== "string" ||
    typeof l.noegleord !== "string" ||
    typeof l.sortering !== "number"
  ) {
    return null;
  }
  return { id: l.id, titel: l.titel, url: l.url, noegleord: l.noegleord, sortering: l.sortering };
}

async function hent(client: SupabaseClient) {
  return client
    .from("traener_links")
    .select("id, titel, url, noegleord, sortering")
    .order("sortering", { ascending: true })
    .order("titel", { ascending: true });
}

// Den offentlige søgning: en fejl giver en tom liste, så vejledningerne stadig
// kan søges, selv om tabellen mangler.
export async function hentSoegelinks(client: SupabaseClient): Promise<Soegelink[]> {
  const { data, error } = await hent(client);
  if (error) {
    console.error("Kunne ikke hente søgelinks:", error);
    return [];
  }
  return (Array.isArray(data) ? data : []).map(tilLink).filter((l): l is Soegelink => l !== null);
}

export async function hentSoegelinksTilAdmin(
  client: SupabaseClient
): Promise<{ links: Soegelink[]; fejl: string | null }> {
  const { data, error } = await hent(client);
  if (error) return { links: [], fejl: beskrivSupabaseFejl(error) };
  return {
    links: (Array.isArray(data) ? data : []).map(tilLink).filter((l): l is Soegelink => l !== null),
    fejl: null,
  };
}
