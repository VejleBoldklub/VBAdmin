"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconMinus, IconPlus, IconArrowsMinimize } from "@tabler/icons-react";
import { bloedSti, FELT_BREDDE, laegUd } from "@/features/vejledninger/diagram-layout";
import { GuideIkon, standardIkon } from "@/features/vejledninger/ikoner";
import { HANDLING_TYPE_NAVNE } from "@/features/vejledninger/typer";
import { renTekst } from "@/features/vejledninger/markdown";
import type { GuideNode } from "@/features/vejledninger/typer";
import { FARVE, PIL_FARVE } from "./udseende";

// Hele vejledningen som rutediagram.
//
// Tegnes som almindelige HTML-felter oven på en SVG med pilene, ikke på et
// lærred. Teksten kan dermed markeres og læses op, felterne er knapper, man
// kan tabbe til, og udskriften bliver skarp.
//
// Felternes højde afhænger af teksten. De tegnes derfor først usynligt for at
// blive målt, og layoutet beregnes ud fra målene.

type Props = {
  noder: GuideNode[];
  aktiv?: string | null;
  onVaelg?: (noegle: string) => void;
  // Hvad et klik på et felt gør. Står ved forklaringen over diagrammet.
  klikTekst?: string;
};

// Bredden, diagrammet skaleres ned til ved udskrift: A4 minus margener.
const UDSKRIFT_BREDDE = 690;
// Så langt ud kan der zoomes med knappen.
const MIN_ZOOM = 0.3;

export function Diagram({
  noder,
  aktiv = null,
  onVaelg,
  klikTekst = "Klik på et felt for at starte dér",
}: Props) {
  const maaleRefs = useRef(new Map<string, HTMLDivElement>());
  const rammeRef = useRef<HTMLDivElement>(null);

  const [hoejder, setHoejder] = useState<Record<string, number>>({});
  const [rammeBredde, setRammeBredde] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const [udskriver, setUdskriver] = useState(false);

  useLayoutEffect(() => {
    const maal = () => {
      const nye: Record<string, number> = {};
      for (const [noegle, el] of maaleRefs.current) nye[noegle] = Math.ceil(el.offsetHeight);
      setHoejder((gamle) => {
        const ens =
          Object.keys(nye).length === Object.keys(gamle).length &&
          Object.entries(nye).every(([k, v]) => gamle[k] === v);
        return ens ? gamle : nye;
      });
    };

    maal();

    // Skrifttypen kan blive færdig med at hente efter første måling, og så
    // ændrer højderne sig.
    const ro = new ResizeObserver(maal);
    for (const el of maaleRefs.current.values()) ro.observe(el);
    return () => ro.disconnect();
  }, [noder]);

  useLayoutEffect(() => {
    const el = rammeRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRammeBredde(el.clientWidth));
    ro.observe(el);
    setRammeBredde(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const foer = () => setUdskriver(true);
    const efter = () => setUdskriver(false);
    window.addEventListener("beforeprint", foer);
    window.addEventListener("afterprint", efter);
    return () => {
      window.removeEventListener("beforeprint", foer);
      window.removeEventListener("afterprint", efter);
    };
  }, []);

  const layout = useMemo(() => laegUd(noder, hoejder), [noder, hoejder]);
  const klar = noder.length > 0 && noder.every((n) => hoejder[n.noegle] !== undefined);

  // Fra start passer hele flowet i bredden, også i en smal iframe på klubbens
  // side. Der var tidligere et gulv under skaleringen, så teksten ikke blev for
  // lille; det skar højre side af diagrammet, og en vej, man ikke kan se, er
  // værre end en lille skrift. Den, der vil læse tættere på, zoomer ind.
  const tilpas = rammeBredde > 0 ? Math.min(1, (rammeBredde - 2) / layout.bredde) : 1;
  const skala = udskriver ? Math.min(1, UDSKRIFT_BREDDE / layout.bredde) : (zoom ?? tilpas);

  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const startNoegle = noder[0]?.noegle;

  return (
    <div>
      <div className="vb-print-skjul mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded bg-[#2f7d4a]" /> Ja
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded bg-[#e8191f]" /> Nej
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded border-t-2 border-dashed border-slate-400" /> Tilbage
          </span>
          {onVaelg && <span className="hidden sm:inline">· {klikTekst}</span>}
        </div>

        <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
          <ZoomKnap
            etiket="Zoom ud"
            onClick={() => setZoom(Math.max(MIN_ZOOM, +(skala - 0.15).toFixed(2)))}
          >
            <IconMinus className="size-4" stroke={2.2} />
          </ZoomKnap>
          <ZoomKnap etiket="Tilpas til bredden" onClick={() => setZoom(null)}>
            <IconArrowsMinimize className="size-4" stroke={2} />
          </ZoomKnap>
          <ZoomKnap
            etiket="Zoom ind"
            onClick={() => setZoom(Math.min(1.6, +(skala + 0.15).toFixed(2)))}
          >
            <IconPlus className="size-4" stroke={2.2} />
          </ZoomKnap>
        </div>
      </div>

      <div
        ref={rammeRef}
        className="vb-diagram-ramme relative overflow-auto rounded-[1.75rem] border border-slate-200 bg-[radial-gradient(circle_at_1px_1px,#e2e8f0_1px,transparent_0)] bg-[length:22px_22px] bg-slate-50/60 shadow-inner"
      >
        {/* Målingen. Usynlig og uden for layoutet, men i samme bredde og med
            samme indhold som felterne. */}
        <div aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0">
          {noder.map((node) => (
            <div
              key={node.noegle}
              ref={(el) => {
                if (el) maaleRefs.current.set(node.noegle, el);
                else maaleRefs.current.delete(node.noegle);
              }}
              style={{ width: FELT_BREDDE }}
            >
              <Felt node={node} erStart={false} erAktiv={false} />
            </div>
          ))}
        </div>

        <div
          className="relative mx-auto"
          style={{ width: layout.bredde * skala, height: layout.hoejde * skala }}
        >
          <div
            className={`absolute left-0 top-0 origin-top-left transition-opacity duration-300 ${
              klar ? "opacity-100" : "opacity-0"
            }`}
            style={{ width: layout.bredde, height: layout.hoejde, transform: `scale(${skala})` }}
          >
            <svg
              className="absolute inset-0 overflow-visible"
              width={layout.bredde}
              height={layout.hoejde}
              aria-hidden="true"
            >
              <defs>
                {(Object.keys(PIL_FARVE) as (keyof typeof PIL_FARVE)[]).map((k) => (
                  <marker
                    key={k}
                    id={`vb-pil-${k}`}
                    viewBox="0 0 12 12"
                    refX="10"
                    refY="6"
                    markerWidth="9"
                    markerHeight="9"
                    orient="auto-start-reverse"
                  >
                    <path d="M 1 1.5 L 10.5 6 L 1 10.5 Q 3 6 1 1.5 Z" fill={PIL_FARVE[k]} />
                  </marker>
                ))}
              </defs>
              {layout.pile.map((pil) => {
                const farve = PIL_FARVE[pil.etiket ?? "naeste"];
                return (
                  <path
                    key={pil.id}
                    d={bloedSti(pil.punkter)}
                    fill="none"
                    stroke={farve}
                    strokeWidth={2.25}
                    strokeLinecap="round"
                    strokeDasharray={pil.tilbage ? "6 6" : undefined}
                    markerEnd={`url(#vb-pil-${pil.etiket ?? "naeste"})`}
                  />
                );
              })}
            </svg>

            {layout.pile.map(
              (pil) =>
                pil.etiket &&
                pil.etiketPunkt && (
                  <span
                    key={`${pil.id}-etiket`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2.5 py-0.5 text-xs font-bold text-white shadow-sm ring-2 ring-white ${
                      pil.etiket === "Ja" ? "bg-[#2f7d4a]" : "bg-[#e8191f]"
                    }`}
                    style={{ left: pil.etiketPunkt.x, top: pil.etiketPunkt.y }}
                  >
                    {pil.etiket}
                  </span>
                )
            )}

            {layout.felter.map((felt) => {
              const node = efterNoegle.get(felt.noegle);
              if (!node) return null;
              return (
                <div
                  key={felt.noegle}
                  className="absolute"
                  style={{ left: felt.x, top: felt.y, width: FELT_BREDDE, height: felt.hoejde }}
                >
                  <Felt
                    node={node}
                    erStart={felt.noegle === startNoegle}
                    erAktiv={felt.noegle === aktiv}
                    onClick={onVaelg ? () => onVaelg(felt.noegle) : undefined}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function ZoomKnap({
  etiket,
  onClick,
  children,
}: {
  etiket: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiket}
      title={etiket}
      className="grid size-9 place-items-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f]"
    >
      {children}
    </button>
  );
}

function Felt({
  node,
  erStart,
  erAktiv,
  onClick,
}: {
  node: GuideNode;
  erStart: boolean;
  erAktiv: boolean;
  onClick?: () => void;
}) {
  const f = FARVE[node.farve];
  const uddrag = renTekst(node.broedtekst);

  const udseende =
    node.type === "question"
      ? "border-slate-900 bg-slate-900 text-white"
      : node.type === "end"
        ? `${f.flade} ${f.kant} ${f.tekst}`
        : "border-slate-200 bg-white text-slate-950";

  const eyebrow =
    node.type === "question"
      ? "Spørgsmål"
      : node.type === "end"
        ? "Slut"
        : node.type === "input"
          ? "Udfyld"
          : node.type === "send-anmodning"
            ? "Send anmodning"
            : null;

  const indhold = (
    <>
      {node.type === "step" && <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${f.streg}`} />}
      <div className="flex items-start gap-3">
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-xl ${
            node.type === "question" ? "bg-white/10 text-white" : f.boble
          }`}
        >
          <GuideIkon
            navn={node.ikon}
            reserve={standardIkon(node.type, node.farve)}
            className="size-[18px]"
            stroke={2}
          />
        </span>
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <p
              className={`text-[10px] font-bold uppercase tracking-[0.16em] ${
                node.type === "question" ? "text-[#ff8a8e]" : f.accent
              }`}
            >
              {eyebrow}
            </p>
          )}
          <p className="text-[14px] font-bold leading-snug">{node.overskrift}</p>
          {uddrag && (
            <p
              className={`mt-1 line-clamp-3 text-[12.5px] leading-[1.45] ${
                node.type === "question" ? "text-slate-300" : "opacity-75"
              }`}
            >
              {uddrag}
            </p>
          )}
          {(node.handlinger.length > 0 || node.felter.length > 0) && (
            <p className="mt-1.5 flex flex-wrap gap-1">
              {node.felter.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600">
                  {node.felter.length} {node.felter.length === 1 ? "felt" : "felter"}
                </span>
              )}
              {node.handlinger.map((h, i) => (
                <span
                  key={i}
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    h.primaer ? "bg-[#e8191f] text-white" : "bg-white/70 text-slate-700 ring-1 ring-slate-200"
                  }`}
                >
                  {HANDLING_TYPE_NAVNE[h.type]}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
    </>
  );

  const klasser = `vb-diagram-felt relative block h-full w-full overflow-hidden rounded-2xl border px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05),0_8px_20px_-12px_rgba(15,23,42,0.25)] ${udseende} ${
    erAktiv ? "ring-4 ring-[#e8191f]/35" : ""
  }`;

  return (
    <>
      {erStart && (
        <span className="absolute -top-2.5 left-4 z-10 rounded-full bg-[#e8191f] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-sm">
          Start
        </span>
      )}
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-label={`Start ved: ${node.overskrift}`}
          className={`${klasser} transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgba(15,23,42,0.06),0_14px_28px_-12px_rgba(15,23,42,0.35)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e8191f]/40`}
        >
          {indhold}
        </button>
      ) : (
        <div className={klasser}>{indhold}</div>
      )}
    </>
  );
}
