import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import {
  ANMODNING_STATUSSER,
  erAnmodningStatus,
  STATUS_NAVNE,
  type AnmodningStatus,
} from "@/features/vejledninger/anmodning-typer";
import { hentAnmodninger } from "@/features/vejledninger/anmodninger-data";
import { hentLedighed, tidspunktFra, type PlanLedighed } from "@/features/vejledninger/ledighed";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { AnmodningKort } from "./anmodning-kort";

// Anmodninger sendt fra vejledningerne, fx om en træningskamp. Kampfordeleren
// ser ledigheden i baneplanen ved siden af og godkender eller afviser.
//
// Ruten ligger under /admin/vejledninger og kræver dermed modulet Vejledninger
// (proxy.ts). Handlingen kontrollerer derudover sin egen adgang.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ status?: string }> };

export default async function AnmodningerSide({ searchParams }: Props) {
  const sp = (await searchParams).status;
  // Standard er de nye — det er dem, der venter på nogen. "alle" viser alt.
  const status: AnmodningStatus | null = sp === "alle" ? null : erAnmodningStatus(sp) ? sp : "ny";

  const { anmodninger, antal, fejl } = await hentAnmodninger(supabaseAdmin, status);

  // Ledigheden hentes kun for de nye; for en behandlet anmodning er den historie.
  const ledighed = new Map<string, { planer: PlanLedighed[]; fejl: string | null }>();
  await Promise.all(
    anmodninger
      .filter((a) => a.status === "ny")
      .map(async (a) => {
        const t = tidspunktFra(a.data);
        if (t) ledighed.set(a.id, await hentLedighed(supabaseAdmin, t.dato, t.tid));
      })
  );

  const faner: { vaerdi: string; navn: string; antal: number | null }[] = [
    ...ANMODNING_STATUSSER.map((s) => ({ vaerdi: s, navn: STATUS_NAVNE[s], antal: antal[s] })),
    { vaerdi: "alle", navn: "Alle", antal: null },
  ];
  const aktiv = status ?? "alle";

  return (
    <AdminPageShell eyebrow="Vejledninger" title="Anmodninger">
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        Anmodninger, trænerne har sendt fra vejledningerne. Træneren får en mail, når du godkender eller
        afviser — med din kommentar, hvis du skriver en.
      </p>

      <Link
        href="/admin/vejledninger"
        className="mt-4 inline-block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
      >
        ← Vejledninger
      </Link>

      <nav aria-label="Filtrér på status" className="mt-6 flex flex-wrap gap-2">
        {faner.map((f) => (
          <Link
            key={f.vaerdi}
            href={`/admin/vejledninger/anmodninger?status=${f.vaerdi}`}
            aria-current={aktiv === f.vaerdi ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 ${
              aktiv === f.vaerdi
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-300 hover:ring-slate-400"
            }`}
          >
            {f.navn}
            {f.antal !== null && <span className="ml-1.5 tabular-nums opacity-70">{f.antal}</span>}
          </Link>
        ))}
      </nav>

      {fejl && (
        <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-bold">Anmodningerne kunne ikke hentes.</p>
          <p className="mt-1 font-mono text-xs leading-5 break-words">{fejl}</p>
          <p className="mt-2">
            Findes tabellen ikke, mangler <code className="font-mono">supabase/vejledninger-interaktive.sql</code> at
            blive kørt i Supabase.
          </p>
        </div>
      )}

      {!fejl && anmodninger.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
          {status === "ny" ? "Ingen nye anmodninger." : "Ingen anmodninger her."}
        </p>
      )}

      <div className="mt-6 space-y-4">
        {anmodninger.map((a) => (
          <AnmodningKort key={a.id} anmodning={a} ledighed={ledighed.get(a.id) ?? null} />
        ))}
      </div>
    </AdminPageShell>
  );
}
