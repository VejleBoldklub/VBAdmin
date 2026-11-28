"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { GuideIkon } from "@/features/vejledninger/ikoner";
import { sorterKategorier } from "@/features/vejledninger/kategorier";
import type { GuideMeta } from "@/features/vejledninger/typer";
import { duplikerGuide, opretGuide, saetPubliceret, sletGuide } from "./actions";

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

type Raekke = GuideMeta & { antalTrin: number };

export function GuideListe({ guides }: { guides: Raekke[] }) {
  const router = useRouter();
  const [fejl, setFejl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function koer(handling: () => Promise<{ ok: true } | { ok: false; fejl: string }>) {
    startTransition(async () => {
      try {
        const svar = await handling();
        setFejl(svar.ok ? null : svar.fejl);
      } catch (err) {
        console.error("Handling på vejledning fejlede:", err);
        setFejl(err instanceof Error ? err.message : "Serveren svarede ikke. Prøv igen.");
      }
    });
  }

  function opret() {
    koer(async () => {
      const svar = await opretGuide();
      if (svar.ok) router.push(`/admin/vejledninger/${svar.id}`);
      return svar;
    });
  }

  function dupliker(id: string) {
    koer(async () => {
      const svar = await duplikerGuide(id);
      if (svar.ok) router.push(`/admin/vejledninger/${svar.id}`);
      return svar;
    });
  }

  function slet(g: Raekke) {
    if (!window.confirm(`Slet "${g.titel}"? Trin og billeder slettes også, og det kan ikke fortrydes.`)) {
      return;
    }
    koer(() => sletGuide(g.id));
  }

  const kategorier = sorterKategorier(guides.map((g) => g.kategori));

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={opret}
          disabled={isPending}
          className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
        >
          Ny vejledning
        </button>
        <span aria-live="polite" className="text-sm text-slate-500">
          {isPending ? "Arbejder…" : ""}
        </span>
      </div>

      {fejl && (
        <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
          {fejl}
        </p>
      )}

      {guides.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
          Der er ingen vejledninger endnu. Opret den første — eller kør seed-delen af{" "}
          <code className="font-mono">supabase/vejledninger.sql</code>.
        </p>
      )}

      {kategorier.map((kategori) => (
        <section key={kategori} className="mt-8">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">{kategori}</h2>

          <ul className="mt-3 space-y-3">
            {guides
              .filter((g) => g.kategori === kategori)
              .map((g) => (
                <li
                  key={g.id}
                  className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700 ring-1 ring-red-100">
                      <GuideIkon navn={g.ikon} className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={`/admin/vejledninger/${g.id}`}
                        className="block truncate font-bold text-slate-950 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                      >
                        {g.titel}
                      </Link>
                      <p className="truncate text-xs text-slate-500">
                        /guides/{g.slug} · {g.antalTrin} trin · rettet{" "}
                        {new Date(g.opdateretAt).toLocaleDateString("da-DK", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="mr-1 inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={g.publiceret}
                        disabled={isPending}
                        onChange={(e) => koer(() => saetPubliceret(g.id, e.target.checked))}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className="relative h-6 w-10 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-green-700 peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-red-700 peer-focus-visible:ring-offset-2"
                      />
                      {g.publiceret ? "Publiceret" : "Kladde"}
                    </label>

                    <Link href={`/admin/vejledninger/${g.id}`} className={KNAP}>
                      Rediger
                    </Link>
                    {g.publiceret && (
                      <a href={`/guides/${g.slug}`} target="_blank" rel="noopener noreferrer" className={KNAP}>
                        Vis
                      </a>
                    )}
                    <button type="button" onClick={() => dupliker(g.id)} disabled={isPending} className={KNAP}>
                      Dupliker
                    </button>
                    <button
                      type="button"
                      onClick={() => slet(g)}
                      disabled={isPending}
                      className="rounded-lg px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                    >
                      Slet
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
