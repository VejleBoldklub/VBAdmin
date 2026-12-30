"use client";

import { useState, useTransition } from "react";
import { gemVeoFrist } from "../actions";

const FELT =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

export default function FristFelt({ start }: { start: number }) {
  const [frist, setFrist] = useState(String(start));
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [venter, gem] = useTransition();
  const aendret = frist !== String(start);

  return (
    <form
      className="max-w-2xl rounded-xl border border-slate-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        gem(async () => {
          const s = await gemVeoFrist(frist);
          setBesked(s.ok ? { ok: true, tekst: "Gemt." } : { ok: false, tekst: s.fejl });
        });
      }}
    >
      <label htmlFor="frist" className="block text-sm font-semibold text-slate-950">
        Fortrinsret gælder ved booking mindst
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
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
        <button
          type="submit"
          disabled={!aendret || venter}
          className="ml-2 rounded-lg bg-red-700 px-4 py-2 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {venter ? "Gemmer …" : "Gem"}
        </button>
        {besked && (
          <p role="status" className={`text-sm font-semibold ${besked.ok ? "text-green-700" : "text-red-700"}`}>
            {besked.tekst}
          </p>
        )}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        En booking lavet senere går ikke foran nogen. Så kan et hold ikke booke tæt på kampen og tage kameraet fra et
        hold, der har planlagt efter det. Ændringen gælder med det samme, også for bookinger, der allerede er lavet, og
        der sendes ingen mails.
      </p>
    </form>
  );
}
