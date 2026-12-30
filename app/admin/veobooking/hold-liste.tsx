"use client";

import { useState, useTransition } from "react";
import { gemVeoHold } from "./actions";

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-40";

export default function HoldListe({ start }: { start: string[] }) {
  const [hold, setHold] = useState(start);
  const [nyt, setNyt] = useState("");
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [venter, gem] = useTransition();

  const aendret = hold.join("\n") !== start.join("\n");

  const flyt = (i: number, d: number) => {
    const n = [...hold];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    setHold(n);
    setBesked(null);
  };

  const tilfoej = (e: React.FormEvent) => {
    e.preventDefault();
    const navn = nyt.trim().replace(/\s+/g, " ");
    if (!navn) return;
    if (hold.some((h) => h.toLowerCase() === navn.toLowerCase()))
      return setBesked({ ok: false, tekst: `${navn} står allerede på listen.` });
    setHold([...hold, navn]);
    setNyt("");
    setBesked(null);
  };

  return (
    <div className="max-w-xl">
      <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {hold.map((h, i) => (
          <li key={h} className="flex items-center gap-3 px-3 py-2">
            <span className="w-6 text-right text-sm font-bold tabular-nums text-red-700">{i + 1}.</span>
            <span className="flex-1 text-sm font-semibold text-slate-950">{h}</span>
            <button type="button" className={KNAP} disabled={i === 0 || venter} onClick={() => flyt(i, -1)} aria-label={`Flyt ${h} op`}>
              ↑
            </button>
            <button
              type="button"
              className={KNAP}
              disabled={i === hold.length - 1 || venter}
              onClick={() => flyt(i, 1)}
              aria-label={`Flyt ${h} ned`}
            >
              ↓
            </button>
            <button
              type="button"
              className={KNAP}
              disabled={hold.length === 1 || venter}
              onClick={() => {
                setHold(hold.filter((x) => x !== h));
                setBesked(null);
              }}
            >
              Fjern
            </button>
          </li>
        ))}
      </ol>

      <form onSubmit={tilfoej} className="mt-4 flex gap-2">
        <label htmlFor="nythold" className="sr-only">
          Nyt hold
        </label>
        <input
          id="nythold"
          value={nyt}
          maxLength={40}
          onChange={(e) => setNyt(e.target.value)}
          placeholder="Nyt hold, fx U16"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700"
        />
        <button type="submit" className={KNAP} disabled={venter}>
          Tilføj nederst
        </button>
      </form>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!aendret || venter}
          onClick={() =>
            gem(async () => {
              const s = await gemVeoHold(hold);
              setBesked(s.ok ? { ok: true, tekst: "Gemt." } : { ok: false, tekst: s.fejl });
            })
          }
          className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {venter ? "Gemmer …" : "Gem rækkefølgen"}
        </button>
        {aendret && !venter && (
          <button
            type="button"
            className={KNAP}
            onClick={() => {
              setHold(start);
              setBesked(null);
            }}
          >
            Fortryd
          </button>
        )}
        {besked && (
          <p role="status" className={`text-sm font-semibold ${besked.ok ? "text-green-700" : "text-red-700"}`}>
            {besked.tekst}
          </p>
        )}
      </div>
      <p className="mt-4 text-xs leading-5 text-slate-500">
        Fjerner du et hold, bliver dets bookinger stående, men de kommer bagerst i køen, og holdet kan ikke vælges i nye
        bookinger.
      </p>
    </div>
  );
}
