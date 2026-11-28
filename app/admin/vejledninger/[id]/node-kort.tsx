"use client";

import { useRef, useState } from "react";
import { GuideIkon, IKON_NAVNE, standardIkon } from "@/features/vejledninger/ikoner";
import {
  harNaeste,
  NODE_FARVE_NAVNE,
  NODE_FARVER,
  NODE_TYPE_NAVNE,
  NODE_TYPER,
  type NodeFarve,
  type NodeType,
} from "@/features/vejledninger/typer";
import type { Problem } from "@/features/vejledninger/validering";
import { skalerNed } from "@/lib/infoskaerm/skaler-billede";
import { lagBilledeOp } from "../actions";
import type { EditorNode } from "./editor-tilstand";
import { FeltEditor, HandlingEditor } from "./node-dele";

const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

const ETIKET = "block text-xs font-bold uppercase tracking-[0.12em] text-slate-500";

// Værdien i en henvisnings-dropdown, der opretter et nyt trin og peger på det.
export const NYT_TRIN = "__nyt__";

type Props = {
  guideId: string;
  node: EditorNode;
  nr: number;
  alle: EditorNode[];
  problemer: Problem[];
  erFoerste: boolean;
  erSidste: boolean;
  fremhaevet: boolean;
  onSkift: (aendring: Partial<EditorNode>) => void;
  onHenvis: (felt: "naeste" | "ja" | "nej", vaerdi: string) => void;
  onFlyt: (retning: -1 | 1) => void;
  onSlet: () => void;
  // Til nye feltnøgler, så de er unikke i hele vejledningen.
  nyFeltNoegle: () => string;
};

export function NodeKort({
  guideId,
  node,
  nr,
  alle,
  problemer,
  erFoerste,
  erSidste,
  fremhaevet,
  onSkift,
  onHenvis,
  onFlyt,
  onSlet,
  nyFeltNoegle,
}: Props) {
  const filRef = useRef<HTMLInputElement>(null);
  const [uploader, setUploader] = useState(false);
  const [billedFejl, setBilledFejl] = useState<string | null>(null);

  const andre = alle.filter((n) => n.uid !== node.uid);
  const harFejl = problemer.some((p) => p.niveau !== "advarsel");

  async function lagOp(fil: File) {
    setUploader(true);
    setBilledFejl(null);
    try {
      const blob = await skalerNed(fil);
      const formular = new FormData();
      formular.set("fil", new File([blob], "billede.jpg", { type: "image/jpeg" }));
      const svar = await lagBilledeOp(guideId, formular);
      if (svar.ok) onSkift({ billedeSti: svar.sti, billedeUrl: svar.url });
      else setBilledFejl(svar.fejl);
    } catch (err) {
      console.error("Upload af billede fejlede:", err);
      setBilledFejl(err instanceof Error ? err.message : "Billedet kunne ikke lægges op.");
    } finally {
      setUploader(false);
      if (filRef.current) filRef.current.value = "";
    }
  }

  function henvisning(felt: "naeste" | "ja" | "nej", etiket: string) {
    return (
      <label className="block">
        <span className={ETIKET}>{etiket}</span>
        <select
          className={`${FELT} mt-1.5 ${node[felt] ? "" : "border-amber-400 bg-amber-50"}`}
          value={node[felt] ?? ""}
          onChange={(e) => onHenvis(felt, e.target.value)}
        >
          <option value="">— Vælg trin —</option>
          {andre.map((n) => (
            <option key={n.uid} value={n.uid}>
              {n.noegle} · {n.overskrift.slice(0, 50)}
            </option>
          ))}
          <option value={NYT_TRIN}>＋ Opret nyt trin</option>
        </select>
      </label>
    );
  }

  return (
    <article
      id={`trin-${node.uid}`}
      className={`scroll-mt-6 rounded-2xl border bg-white p-4 shadow-sm transition-shadow sm:p-5 ${
        harFejl ? "border-red-300" : "border-slate-200"
      } ${fremhaevet ? "ring-4 ring-red-700/20" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-7 min-w-7 place-items-center rounded-lg bg-slate-100 px-1.5 text-xs font-black text-slate-600">
          {nr}
        </span>
        {erFoerste && (
          <span className="rounded-full bg-red-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
            Start
          </span>
        )}
        <input
          aria-label="Nøgle"
          title="Nøglen bruges til at pege på trinet. Små bogstaver, tal, - og _."
          className="w-28 rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          value={node.noegle}
          onChange={(e) => onSkift({ noegle: e.target.value.toLowerCase() })}
        />
        <select
          aria-label="Type"
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          value={node.type}
          onChange={(e) => onSkift({ type: e.target.value as NodeType })}
        >
          {NODE_TYPER.map((t) => (
            <option key={t} value={t}>
              {NODE_TYPE_NAVNE[t]}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => onFlyt(-1)}
            disabled={erFoerste}
            aria-label="Flyt op"
            className="rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onFlyt(1)}
            disabled={erSidste}
            aria-label="Flyt ned"
            className="rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={onSlet}
            className="rounded-lg px-2.5 py-1 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            Slet
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        <label className="block">
          <span className={ETIKET}>{node.type === "question" ? "Spørgsmål" : "Overskrift"}</span>
          <input
            className={`${FELT} mt-1.5 font-semibold`}
            value={node.overskrift}
            onChange={(e) => onSkift({ overskrift: e.target.value })}
          />
        </label>

        <label className="block">
          <span className={ETIKET}>Tekst</span>
          <textarea
            rows={3}
            className={`${FELT} mt-1.5`}
            value={node.broedtekst}
            onChange={(e) => onSkift({ broedtekst: e.target.value })}
          />
          <span className="mt-1 block text-xs text-slate-500">
            Links: [tekst](https://…) eller [tekst](mailto:…). **fed**. Tom linje = nyt afsnit, «- » =
            punktliste.
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={ETIKET}>Farve</span>
            <select
              className={`${FELT} mt-1.5`}
              value={node.farve}
              onChange={(e) => onSkift({ farve: e.target.value as NodeFarve })}
            >
              {NODE_FARVER.map((f) => (
                <option key={f} value={f}>
                  {NODE_FARVE_NAVNE[f]}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={ETIKET}>Ikon</span>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700 ring-1 ring-red-100">
                <GuideIkon
                  navn={node.ikon}
                  reserve={standardIkon(node.type, node.farve)}
                  className="size-5"
                />
              </span>
              <select
                className={FELT}
                value={node.ikon ?? ""}
                onChange={(e) => onSkift({ ikon: e.target.value || null })}
              >
                <option value="">Standard</option>
                {IKON_NAVNE.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </div>
          </label>
        </div>

        {node.type === "input" && (
          <FeltEditor felter={node.felter} nyNoegle={nyFeltNoegle} onSkift={(felter) => onSkift({ felter })} />
        )}

        {node.type === "send-anmodning" && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600 ring-1 ring-slate-200">
            Træneren ser de felter, der er udfyldt undervejs, skriver navn og mail og sender. Anmodningen
            lander under Vejledninger → Anmodninger, og kampfordeleren får en mail. Næste trin vises,
            når den er sendt — typisk et slut-trin som “Anmodningen er sendt”.
          </p>
        )}

        {harNaeste(node.type) && henvisning("naeste", "Næste trin →")}
        {node.type === "question" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {henvisning("ja", "Ja →")}
            {henvisning("nej", "Nej →")}
          </div>
        )}

        <HandlingEditor handlinger={node.handlinger} onSkift={(handlinger) => onSkift({ handlinger })} />

        <div>
          <span className={ETIKET}>Skærmbillede (valgfrit)</span>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            {node.billedeUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={node.billedeUrl}
                alt=""
                className="h-16 w-24 rounded-lg border border-slate-200 bg-slate-50 object-cover"
              />
            )}
            <input
              ref={filRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const fil = e.target.files?.[0];
                if (fil) void lagOp(fil);
              }}
            />
            <button
              type="button"
              disabled={uploader}
              onClick={() => filRef.current?.click()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
            >
              {uploader ? "Lægger op…" : node.billedeUrl ? "Skift billede" : "Læg billede op"}
            </button>
            {node.billedeUrl && (
              <button
                type="button"
                onClick={() => onSkift({ billedeSti: null, billedeUrl: null })}
                className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
              >
                Fjern
              </button>
            )}
          </div>
          {billedFejl && (
            <p role="alert" className="mt-1.5 text-sm font-semibold text-red-700">
              {billedFejl}
            </p>
          )}
        </div>
      </div>

      {problemer.length > 0 && (
        <ul className="mt-4 space-y-1">
          {problemer.map((p, i) => (
            <li
              key={i}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                p.niveau === "advarsel" ? "bg-amber-50 text-amber-900" : "bg-red-50 text-red-800"
              }`}
            >
              {p.tekst}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
