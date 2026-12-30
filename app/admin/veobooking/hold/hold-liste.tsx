"use client";

import { useState, useTransition } from "react";
import type { HoldRaekke } from "@/features/veobooking/data";
import type { Ansvarlig } from "@/features/veobooking/traener";
import { gemVeoHold } from "../actions";
import { AnsvarligForm, AnsvarligeChips } from "./ansvarlige";

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-40";
const FELT =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

export default function HoldListe({ start, ansvarlige }: { start: HoldRaekke[]; ansvarlige: Ansvarlig[] }) {
  // Åben formular for en ansvarlig: under hvilket hold, og hvem (eller ny).
  const [aaben, setAaben] = useState<{ hold: string; a: Ansvarlig | null } | null>(null);
  const gemte = start.map((h) => h.navn);
  const [hold, setHold] = useState(start);
  const [nyt, setNyt] = useState("");
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [venter, gem] = useTransition();

  const aendret = JSON.stringify(hold) !== JSON.stringify(start);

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
    opdater([...hold, { navn, visKampe: false }]);
    setNyt("");
  };

  return (
    <div className="max-w-5xl">
      <ol className=" divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {hold.map((h, i) => (
          <li key={h.navn} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="w-6 text-right text-sm font-bold tabular-nums text-red-700">{i + 1}.</span>
            <span className="w-40 text-sm font-semibold text-slate-950">
              {h.navn}
            </span>
            {gemte.includes(h.navn) ? (
              <AnsvarligeChips
                ansvarlige={ansvarlige.filter((a) => a.hold.includes(h.navn))}
                vaelg={(a) => setAaben({ hold: h.navn, a })}
                ny={() => setAaben({ hold: h.navn, a: null })}
              />
            ) : (
              <span className="min-w-48 flex-1 text-xs text-slate-500">Gem holdet først</span>
            )}
            <label className="flex items-center gap-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={h.visKampe}
                disabled={venter}
                onChange={(e) => opdater(hold.map((x, j) => (j === i ? { ...x, visKampe: e.target.checked } : x)))}
                className="h-4 w-4 accent-red-700"
              />
              Hent kampe fra DBUs hjemmeside og Banebooking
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
            {aaben?.hold === h.navn && (
              <div className="basis-full">
                <AnsvarligForm
                  key={aaben.a?.id ?? "ny"}
                  start={aaben.a ?? { hold: [h.navn] }}
                  hold={gemte}
                  alle={ansvarlige}
                  luk={() => setAaben(null)}
                />
              </div>
            )}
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
              const s = await gemVeoHold(hold);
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
        også for bookinger, der allerede er lavet. Der sendes ingen mails, når listen ændres.
      </p>
    </div>
  );
}
