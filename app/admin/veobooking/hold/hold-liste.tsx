"use client";

import { useState, useTransition } from "react";
import type { HoldRaekke } from "@/features/veobooking/data";
import { gemVeoIndstillinger } from "./actions";

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-40";
const FELT =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

export default function HoldListe({ start, startFrist }: { start: HoldRaekke[]; startFrist: number }) {
  const [hold, setHold] = useState(start);
  const [frist, setFrist] = useState(String(startFrist));
  const [nyt, setNyt] = useState("");
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [venter, gem] = useTransition();

  const aendret = JSON.stringify(hold) !== JSON.stringify(start) || frist !== String(startFrist);

  const opdater = (n: HoldRaekke[]) => {
    setHold(n);
    setBesked(null);
  };

  const flyt = (i: number, d: number) => {
    const n = [...hold];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    opdater(n);
  };

  const tilfoej = (e: React.FormEvent) => {
    e.preventDefault();
    const navn = nyt.trim().replace(/\s+/g, " ");
    if (!navn) return;
    if (hold.some((h) => h.navn.toLowerCase() === navn.toLowerCase()))
      return setBesked({ ok: false, tekst: `${navn} står allerede på listen.` });
    opdater([...hold, { navn, kanBooke: true }]);
    setNyt("");
  };

  return (
    <div className="max-w-2xl">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <label htmlFor="frist" className="block text-sm font-semibold text-slate-950">
          Fortrinsret gælder ved booking mindst
        </label>
        <div className="mt-2 flex items-center gap-2">
          <input
            id="frist"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            value={frist}
            onChange={(e) => {
              setFrist(e.target.value);
              setBesked(null);
            }}
            className={`${FELT} w-20`}
          />
          <span className="text-sm text-slate-700">dage før kampdagen</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          En booking lavet senere går ikke foran nogen. Så kan et hold ikke booke tæt på kampen og tage kameraet fra
          et hold, der har planlagt efter det.
        </p>
      </div>

      <h2 className="mt-6 text-base font-bold text-slate-950">Hold og fortrinsret</h2>
      <p className="mt-1 text-sm text-slate-600">
        Øverst går forrest. Fjern fluebenet ved &quot;Kan booke&quot;, så kan holdet ikke vælges, når der bookes.
      </p>
      <ol className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {hold.map((h, i) => (
          <li key={h.navn} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="w-6 text-right text-sm font-bold tabular-nums text-red-700">{i + 1}.</span>
            <span className={`min-w-32 flex-1 text-sm font-semibold ${h.kanBooke ? "text-slate-950" : "text-slate-400"}`}>
              {h.navn}
            </span>
            <label className="flex items-center gap-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={h.kanBooke}
                disabled={venter}
                onChange={(e) => opdater(hold.map((x, j) => (j === i ? { ...x, kanBooke: e.target.checked } : x)))}
                className="h-4 w-4 accent-red-700"
              />
              Kan booke
            </label>
            <button type="button" className={KNAP} disabled={i === 0 || venter} onClick={() => flyt(i, -1)} aria-label={`Flyt ${h.navn} op`}>
              ↑
            </button>
            <button
              type="button"
              className={KNAP}
              disabled={i === hold.length - 1 || venter}
              onClick={() => flyt(i, 1)}
              aria-label={`Flyt ${h.navn} ned`}
            >
              ↓
            </button>
            <button
              type="button"
              className={KNAP}
              disabled={hold.length === 1 || venter}
              onClick={() => opdater(hold.filter((_, j) => j !== i))}
            >
              Slet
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
          placeholder="Nyt hold, fx U19 Piger"
          className={`${FELT} flex-1`}
        />
        <button type="submit" className={KNAP} disabled={venter}>
          Opret hold nederst
        </button>
      </form>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!aendret || venter}
          onClick={() =>
            gem(async () => {
              const s = await gemVeoIndstillinger(hold, frist);
              setBesked(s.ok ? { ok: true, tekst: "Gemt." } : { ok: false, tekst: s.fejl });
            })
          }
          className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {venter ? "Gemmer …" : "Gem"}
        </button>
        {aendret && !venter && (
          <button
            type="button"
            className={KNAP}
            onClick={() => {
              setHold(start);
              setFrist(String(startFrist));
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
        Sletter du et hold, bliver dets bookinger stående, men de kommer bagerst i køen. Ændringer gælder med det samme,
        også for bookinger, der allerede er lavet. Der sendes ingen mails, når listen eller antal dage ændres.
      </p>
    </div>
  );
}
