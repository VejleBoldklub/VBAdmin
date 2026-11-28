"use client";

import {
  FELT_TYPE_NAVNE,
  FELT_TYPER,
  HANDLING_TYPE_NAVNE,
  HANDLING_TYPER,
  type FeltType,
  type Handling,
  type HandlingType,
  type InputFelt,
} from "@/features/vejledninger/typer";

// Editorens dele til et trins knapper og et input-trins felter.

const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

const ETIKET = "block text-xs font-bold uppercase tracking-[0.12em] text-slate-500";

const LILLE_KNAP =
  "rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

const VAERDI_ETIKET: Record<HandlingType, string> = {
  ring: "Telefonnummer",
  sms: "Telefonnummer",
  mail: "Mailadresse",
  link: "Adresse (https://…)",
  kopier: "Tekst der kopieres",
};

function flyt<T>(liste: T[], i: number, retning: -1 | 1): T[] {
  const j = i + retning;
  if (j < 0 || j >= liste.length) return liste;
  const kopi = [...liste];
  [kopi[i], kopi[j]] = [kopi[j], kopi[i]];
  return kopi;
}

export function HandlingEditor({
  handlinger,
  onSkift,
}: {
  handlinger: Handling[];
  onSkift: (handlinger: Handling[]) => void;
}) {
  const saet = (i: number, aendring: Partial<Handling>) =>
    onSkift(handlinger.map((h, j) => (j === i ? { ...h, ...aendring } : h)));

  return (
    <div>
      <span className={ETIKET}>Knapper</span>
      {handlinger.length === 0 && (
        <p className="mt-1 text-xs text-slate-500">Ingen knapper. Fx “Ring til dommervagten” eller et link.</p>
      )}

      <div className="mt-2 space-y-3">
        {handlinger.map((h, i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Knaptype"
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                value={h.type}
                onChange={(e) => saet(i, { type: e.target.value as HandlingType })}
              >
                {HANDLING_TYPER.map((t) => (
                  <option key={t} value={t}>
                    {HANDLING_TYPE_NAVNE[t]}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={h.primaer}
                  onChange={(e) => saet(i, { primaer: e.target.checked })}
                  className="size-4 accent-red-700"
                />
                Primær (rød)
              </label>
              <div className="ml-auto flex items-center">
                <button type="button" aria-label="Flyt op" disabled={i === 0} onClick={() => onSkift(flyt(handlinger, i, -1))} className={LILLE_KNAP}>
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Flyt ned"
                  disabled={i === handlinger.length - 1}
                  onClick={() => onSkift(flyt(handlinger, i, 1))}
                  className={LILLE_KNAP}
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => onSkift(handlinger.filter((_, j) => j !== i))}
                  className="rounded-lg px-2 py-1 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                >
                  Fjern
                </button>
              </div>
            </div>

            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Tekst på knappen</span>
                <input className={`${FELT} mt-1`} value={h.label} onChange={(e) => saet(i, { label: e.target.value })} />
              </label>
              <label className={h.type === "kopier" ? "block sm:col-span-2" : "block"}>
                <span className="text-xs font-semibold text-slate-600">{VAERDI_ETIKET[h.type]}</span>
                {h.type === "kopier" ? (
                  <textarea rows={3} className={`${FELT} mt-1`} value={h.vaerdi} onChange={(e) => saet(i, { vaerdi: e.target.value })} />
                ) : (
                  <input
                    className={`${FELT} mt-1`}
                    inputMode={h.type === "ring" || h.type === "sms" ? "tel" : h.type === "mail" ? "email" : "url"}
                    value={h.vaerdi}
                    onChange={(e) => saet(i, { vaerdi: e.target.value })}
                  />
                )}
              </label>
              {h.type === "mail" && (
                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-600">Emne</span>
                  <input className={`${FELT} mt-1`} value={h.mailemne} onChange={(e) => saet(i, { mailemne: e.target.value })} />
                </label>
              )}
              {(h.type === "mail" || h.type === "sms") && (
                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-600">{h.type === "mail" ? "Forudfyldt tekst" : "Forudfyldt besked"}</span>
                  <textarea rows={4} className={`${FELT} mt-1`} value={h.mailtekst} onChange={(e) => saet(i, { mailtekst: e.target.value })} />
                </label>
              )}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          onSkift([...handlinger, { type: "ring", label: "", vaerdi: "", mailemne: "", mailtekst: "", primaer: handlinger.length === 0 }])
        }
        className="mt-2 rounded-lg border border-dashed border-slate-400 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
      >
        ＋ Knap
      </button>
      <p className="mt-1 text-xs text-slate-500">
        Felter fra tidligere trin kan indsættes med {"{{nøgle}}"}, fx {"{{kampnr}}"}. Er feltet ikke udfyldt, står der ___.
      </p>
    </div>
  );
}

export function FeltEditor({
  felter,
  nyNoegle,
  onSkift,
}: {
  felter: InputFelt[];
  nyNoegle: () => string;
  onSkift: (felter: InputFelt[]) => void;
}) {
  const saet = (i: number, aendring: Partial<InputFelt>) =>
    onSkift(felter.map((f, j) => (j === i ? { ...f, ...aendring } : f)));

  return (
    <div>
      <span className={ETIKET}>Felter træneren udfylder</span>
      <div className="mt-2 space-y-2">
        {felter.map((f, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1.4fr_1fr_auto_auto]">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600">Tekst</span>
              <input className={`${FELT} mt-1`} value={f.label} onChange={(e) => saet(i, { label: e.target.value })} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-600">Nøgle</span>
              <input
                className={`${FELT} mt-1 font-mono`}
                value={f.noegle}
                onChange={(e) => saet(i, { noegle: e.target.value.toLowerCase() })}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-600">Type</span>
              <select className={`${FELT} mt-1`} value={f.type} onChange={(e) => saet(i, { type: e.target.value as FeltType })}>
                {FELT_TYPER.map((t) => (
                  <option key={t} value={t}>
                    {FELT_TYPE_NAVNE[t]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-1">
              <label className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                <input type="checkbox" checked={f.paakraevet} onChange={(e) => saet(i, { paakraevet: e.target.checked })} className="size-4 accent-red-700" />
                Skal
              </label>
              <button
                type="button"
                onClick={() => onSkift(felter.filter((_, j) => j !== i))}
                className="mb-1 rounded-lg px-2 py-1 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
              >
                Fjern
              </button>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onSkift([...felter, { noegle: nyNoegle(), label: "", type: "tekst", paakraevet: false }])}
        className="mt-2 rounded-lg border border-dashed border-slate-400 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
      >
        ＋ Felt
      </button>
      <p className="mt-1 text-xs text-slate-500">
        Nøglen bruges i tekster som {"{{nøgle}}"}. Felter med typen Dato og Tidspunkt bruges til at vise ledigheden i
        baneplanen ved en anmodning.
      </p>
    </div>
  );
}
