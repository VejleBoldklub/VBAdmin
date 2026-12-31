"use client";

import { useState } from "react";
import { pladser, visKl, visTlf, type VeoBooking } from "@/features/veobooking/koe";

type Props = {
  bookinger: VeoBooking[];
  iDag: string;
  hold: readonly string[];
  // Fortrinslisten til køen (holdRang i koe.ts). Udeladt: holdene.
  rang?: readonly string[];
  fristDage: number;
  ret?: (b: VeoBooking) => void;
  slet?: (b: VeoBooking) => void;
  optaget?: boolean;
};

const LANG = new Intl.DateTimeFormat("da-DK", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function langDato(dato: string): string {
  const s = LANG.format(new Date(`${dato}T00:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function kontakter(l: VeoBooking[], medKontakt: boolean): string {
  const dele = l.map((x) => (medKontakt && x.navn ? `${x.hold} (${x.navn}${x.mobil ? `, ${visTlf(x.mobil)}` : ""})` : x.hold));
  return dele.length > 1 ? `${dele.slice(0, -1).join(", ")} og ${dele.at(-1)}` : (dele[0] ?? "");
}

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-50";

export default function BookingListe({ bookinger, iDag, hold: alleHold, rang, fristDage, ret, slet, optaget }: Props) {
  const [hold, setHold] = useState("");
  const [tidligere, setTidligere] = useState(false);

  const liste = bookinger
    .filter((b) => (!hold || b.hold === hold) && (tidligere || b.dato >= iDag))
    .sort((a, b) => (a.dato + a.start < b.dato + b.start ? -1 : 1));

  const datoer = [...new Set(liste.map((b) => b.dato))];
  const medKontakt = bookinger.some((b) => b.navn !== undefined);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight text-slate-950">Kommende bookinger</h2>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Vis hold"
            value={hold}
            onChange={(e) => setHold(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm! text-slate-900 focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700"
          >
            <option value="">Alle hold</option>
            {alleHold.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={tidligere}
              onChange={(e) => setTidligere(e.target.checked)}
              className="h-4 w-4 accent-red-700"
            />
            Vis tidligere
          </label>
        </div>
      </div>

      {liste.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          {hold ? `Ingen kommende bookinger for ${hold}.` : "Ingen kommende bookinger. Begge kameraer er ledige."}
        </p>
      ) : (
        datoer.map((dato) => {
          const dag = bookinger.filter((b) => b.dato === dato);
          const st = pladser(dag, rang ?? alleHold, fristDage);
          return (
            <div key={dato} className="mt-5">
              <h3 className="text-sm font-bold text-slate-950">{langDato(dato)}</h3>
              <ul className="mt-1.5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {liste
                  .filter((b) => b.dato === dato)
                  .map((b) => {
                    const p = st.get(b.id);
                    const bagved = dag.filter((x) => {
                      const px = st.get(x.id);
                      return px?.venteliste && px.foran.some((y) => y.id === b.id);
                    });
                    return (
                      <li
                        key={b.id}
                        className="grid gap-x-4 gap-y-1 px-3 py-2.5 sm:grid-cols-[96px_110px_minmax(0,1fr)_auto] sm:items-center"
                      >
                        <span className="text-sm font-semibold tabular-nums text-slate-950">
                          {visKl(b.start)}–{visKl(b.slut)}
                        </span>
                        <span className="text-sm font-bold text-red-700">{b.hold}</span>
                        <span className="text-sm text-slate-800">
                          mod {b.modstander} ({b.sted}
                          {b.kampStart && b.kampSlut
                            ? `, kamp kl. ${visKl(b.kampStart)}–${visKl(b.kampSlut)}`
                            : ""}
                          )
                          {b.navn !== undefined && (
                            <span className="block text-xs text-slate-500">
                              {b.navn}
                              {b.mobil && (
                                <>
                                  {", "}
                                  <a href={`tel:${b.mobil}`} className="underline-offset-2 hover:underline">
                                    {visTlf(b.mobil)}
                                  </a>
                                </>
                              )}
                              {b.email !== undefined && (
                                <>
                                  {", "}
                                  {b.email ? (
                                    <a href={`mailto:${b.email}`} className="underline-offset-2 hover:underline">
                                      {b.email}
                                    </a>
                                  ) : (
                                    "ingen mail"
                                  )}
                                </>
                              )}
                            </span>
                          )}
                          {p?.venteliste ? (
                            <span className="block text-xs font-semibold text-red-700">
                              Venteliste nr. {p.nr}. Foran: {kontakter(p.foran, medKontakt)}
                            </span>
                          ) : bagved.length ? (
                            <span className="block text-xs text-slate-500">
                              Venter på tiden: {kontakter(bagved, medKontakt)}
                            </span>
                          ) : null}
                        </span>
                        {ret && slet && (
                          <span className="flex gap-2">
                            <button type="button" className={KNAP} disabled={optaget} onClick={() => ret(b)}>
                              Ret
                            </button>
                            <button type="button" className={KNAP} disabled={optaget} onClick={() => slet(b)}>
                              Slet
                            </button>
                          </span>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}
