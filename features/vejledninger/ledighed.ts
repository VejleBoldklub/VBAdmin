import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DAGE, minutesToLabel, type BaneplanData, type ScheduleEvent } from "@/features/baneplan/types";
import type { AnmodningData } from "./anmodning-typer";

// Ledigheden i baneplanen for det tidspunkt, en anmodning gælder.
//
// Baneplanen er en ugeplan: tildelingerne gælder en ugedag, ikke en dato. Datoen
// omsættes derfor til ugedag, og tidsrummet er fra det ønskede tidspunkt og
// VARIGHED minutter frem. Begge live-planer vises, mærket med sæsontitlen,
// fordi der i overgangsperioder er to i brug — kampfordeleren ved, hvilken der
// gælder på datoen.
//
// Det er et overblik, ikke en booking: baneplanen kender ikke kampe og
// reservationer, der kun står i KlubOffice.

export const VARIGHED = 120;

export type BaneStatus = "ledig" | "delvis" | "optaget";

export type BaneLedighed = {
  bane: string;
  status: BaneStatus;
  tildelinger: { hold: string; tid: string; halv: boolean }[];
};

export type PlanLedighed = {
  saeson: string;
  dag: string;
  tidsrum: string;
  baner: BaneLedighed[];
};

// Første dato- og tidsfelt i anmodningen.
export function tidspunktFra(data: AnmodningData): { dato: string; tid: string } | null {
  const dato = data.find((d) => d.type === "dato" && /^\d{4}-\d{2}-\d{2}$/.test(d.vaerdi))?.vaerdi;
  const tid = data.find((d) => d.type === "tid" && /^\d{2}:\d{2}$/.test(d.vaerdi))?.vaerdi;
  return dato && tid ? { dato, tid } : null;
}

function ugedag(dato: string): string {
  const [a, m, d] = dato.split("-").map(Number);
  return DAGE[(new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7];
}

function erPlanData(v: unknown): v is BaneplanData {
  if (typeof v !== "object" || v === null) return false;
  const d = v as Record<string, unknown>;
  return Array.isArray(d.fields) && Array.isArray(d.events);
}

function status(tildelinger: ScheduleEvent[]): BaneStatus {
  if (tildelinger.length === 0) return "ledig";
  if (tildelinger.some((e) => !e.halv)) return "optaget";
  const halvdele = new Set(tildelinger.map((e) => e.halv));
  return halvdele.size === 2 ? "optaget" : "delvis";
}

export async function hentLedighed(
  client: SupabaseClient,
  dato: string,
  tid: string
): Promise<{ planer: PlanLedighed[]; fejl: string | null }> {
  const { data, error } = await client
    .from("baneplan_versioner")
    .select("saesontitel, data")
    .eq("status", "live");

  if (error) {
    console.error("Kunne ikke hente baneplanerne til ledighed:", error);
    return { planer: [], fejl: "Baneplanerne kunne ikke hentes." };
  }

  const dag = ugedag(dato);
  const [t, m] = tid.split(":").map(Number);
  const fra = t * 60 + m;
  const til = Math.min(fra + VARIGHED, 24 * 60);

  const planer = (Array.isArray(data) ? data : []).flatMap((p) => {
    if (!erPlanData(p.data)) return [];
    const plan = p.data;
    const baner = plan.fields.map((felt) => {
      const tildelinger = plan.events.filter(
        (e) => e.field === felt.name && e.day === dag && e.start < til && e.end > fra
      );
      return {
        bane: felt.name,
        status: status(tildelinger),
        tildelinger: tildelinger
          .sort((a, b) => a.start - b.start)
          .map((e) => ({ hold: e.team, tid: `${minutesToLabel(e.start)}–${minutesToLabel(e.end)}`, halv: !!e.halv })),
      };
    });
    return [
      {
        saeson: typeof p.saesontitel === "string" ? p.saesontitel : "Baneplan",
        dag,
        tidsrum: `${minutesToLabel(fra)}–${minutesToLabel(til)}`,
        baner,
      },
    ];
  });

  return { planer, fejl: null };
}
