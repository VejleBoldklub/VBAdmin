import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentSoegelinksTilAdmin } from "@/features/vejledninger/soegelinks";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { LinkRaekke } from "./link-raekke";

// Søgelinkene: siderne under Træner login, som søgefeltet "Hvad skal du?"
// finder ved siden af vejledningerne.
export const dynamic = "force-dynamic";

export default async function SoegelinksSide() {
  const { links, fejl } = await hentSoegelinksTilAdmin(supabaseAdmin);

  return (
    <AdminPageShell eyebrow="Vejledninger" title="Søgelinks">
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        Sider på vejleboldklub.dk, som søgefeltet “Hvad skal du?” finder ved siden af vejledningerne. Søgningen
        kigger i titlen og nøgleordene og tåler små stavefejl. Vejledninger vises altid før links.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/admin/vejledninger"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
        >
          ← Vejledninger
        </Link>
        <a
          href="/guides/sog"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
        >
          Prøv søgefeltet
        </a>
      </div>

      {fejl && (
        <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-bold">Søgelinkene kunne ikke hentes.</p>
          <p className="mt-1 font-mono text-xs leading-5 break-words">{fejl}</p>
          <p className="mt-2">
            Findes tabellen ikke, mangler <code className="font-mono">supabase/vejledninger-soegning.sql</code> at blive
            kørt i Supabase.
          </p>
        </div>
      )}

      <div className="mt-6 space-y-3">
        <LinkRaekke link={null} />
        {links.map((l) => (
          <LinkRaekke key={`${l.id}-${l.titel}-${l.url}-${l.noegleord}-${l.sortering}`} link={l} />
        ))}
      </div>
    </AdminPageShell>
  );
}
