import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { antalNyeAnmodninger } from "@/features/vejledninger/anmodninger-data";
import { hentAlleGuides } from "@/features/vejledninger/data";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { GuideListe } from "./guide-liste";

// Oversigt over vejledningerne, publicerede og kladder.
//
// Ruten ligger under /admin og er dermed dækket af proxy.ts. Handlingerne
// kontrollerer derudover hver deres adgang — se actions.ts.
export const dynamic = "force-dynamic";

export default async function VejledningerAdmin() {
  const [{ guides, fejl }, nye] = await Promise.all([
    hentAlleGuides(supabaseAdmin),
    antalNyeAnmodninger(supabaseAdmin),
  ]);

  return (
    <AdminPageShell eyebrow="Vejledninger" title="Vejledninger til trænerne">
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        Trin-for-trin vejledninger, som trænerne kan klikke sig igennem på telefonen eller se som
        diagram. Kun publicerede vejledninger kan ses på{" "}
        <a
          href="/guides"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-red-700 underline underline-offset-2"
        >
          /guides
        </a>
        , og en vejledning kan først publiceres, når alle veje ender i et slut-trin.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
      <Link
        href="/admin/vejledninger/anmodninger"
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
      >
        Anmodninger
        {nye > 0 && (
          <span className="rounded-full bg-red-700 px-2 py-0.5 text-xs font-bold text-white tabular-nums">{nye} nye</span>
        )}
      </Link>
      <Link
        href="/admin/vejledninger/soegelinks"
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
      >
        Søgelinks
      </Link>
      </div>

      {fejl && (
        <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-bold">Vejledningerne kunne ikke hentes.</p>
          <p className="mt-1 font-mono text-xs leading-5 break-words">{fejl}</p>
          <p className="mt-2">
            Findes tabellerne ikke, mangler migrationen{" "}
            <code className="font-mono">supabase/vejledninger.sql</code> at blive kørt i Supabase.
          </p>
        </div>
      )}

      <GuideListe guides={guides} />
    </AdminPageShell>
  );
}
