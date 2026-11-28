"use client";

import { useState, useTransition } from "react";
import type { Soegelink } from "@/features/vejledninger/soegelinks";
import { gemSoegelink, sletSoegelink } from "./actions";

const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";
const ETIKET = "block text-xs font-bold uppercase tracking-[0.12em] text-slate-500";

// Ét link, redigerbart på stedet. Uden link (link = null) er det formularen til
// et nyt.
export function LinkRaekke({ link }: { link: Soegelink | null }) {
  const tom = { titel: "", url: "https://www.vejleboldklub.dk/traener-login/", noegleord: "", sortering: "0" };
  const [v, setV] = useState(
    link ? { titel: link.titel, url: link.url, noegleord: link.noegleord, sortering: String(link.sortering) } : tom
  );
  const [fejl, setFejl] = useState<string | null>(null);
  const [gemt, setGemt] = useState(false);
  const [isPending, startTransition] = useTransition();

  const saet = (felt: keyof typeof v, vaerdi: string) => {
    setV((x) => ({ ...x, [felt]: vaerdi }));
    setGemt(false);
  };

  function gem() {
    startTransition(async () => {
      const svar = await gemSoegelink(link?.id ?? null, {
        titel: v.titel,
        url: v.url,
        noegleord: v.noegleord,
        sortering: Number(v.sortering || "0"),
      });
      if (svar.ok) {
        setFejl(null);
        setGemt(true);
        if (!link) setV(tom);
      } else setFejl(svar.fejl);
    });
  }

  function slet() {
    if (!link || !window.confirm(`Slet "${link.titel}" fra søgningen?`)) return;
    startTransition(async () => {
      const svar = await sletSoegelink(link.id);
      if (!svar.ok) setFejl(svar.fejl);
    });
  }

  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${link ? "border-slate-200 bg-white" : "border-dashed border-slate-400 bg-slate-50"}`}>
      {!link && <p className="mb-3 text-sm font-bold text-slate-950">Nyt link</p>}
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
        <label className="block">
          <span className={ETIKET}>Titel</span>
          <input className={`${FELT} mt-1.5 font-semibold`} value={v.titel} onChange={(e) => saet("titel", e.target.value)} />
        </label>
        <label className="block">
          <span className={ETIKET}>Sortering</span>
          <input
            type="number"
            className={`${FELT} mt-1.5`}
            value={v.sortering}
            onChange={(e) => saet("sortering", e.target.value)}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className={ETIKET}>Adresse</span>
          <input className={`${FELT} mt-1.5 font-mono text-xs`} value={v.url} onChange={(e) => saet("url", e.target.value)} />
        </label>
        <label className="block sm:col-span-2">
          <span className={ETIKET}>Nøgleord (adskilt af komma)</span>
          <input
            className={`${FELT} mt-1.5`}
            value={v.noegleord}
            placeholder="fx kørsel, godtgørelse, penge"
            onChange={(e) => saet("noegleord", e.target.value)}
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={gem}
          disabled={isPending}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
        >
          {isPending ? "Gemmer…" : link ? "Gem" : "Tilføj"}
        </button>
        {link && (
          <>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400"
            >
              Åbn
            </a>
            <button
              type="button"
              onClick={slet}
              disabled={isPending}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              Slet
            </button>
          </>
        )}
        <span aria-live="polite" className="text-sm text-slate-600">
          {gemt ? "Gemt ✓" : ""}
        </span>
      </div>
      {fejl && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-700">
          {fejl}
        </p>
      )}
    </div>
  );
}
