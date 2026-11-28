"use client";

import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  IconAlertOctagon,
  IconAlertTriangle,
  IconArrowsMinimize,
  IconBallFootball,
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconFlag,
  IconMail,
  IconMessage,
  IconMinus,
  IconPhone,
  IconPlus,
  IconX,
  type Icon,
} from "@tabler/icons-react";
import {
  bloedSti,
  FELT_BREDDE,
  laegUd,
  START,
  trinNumre,
  type Layout,
} from "@/features/vejledninger/diagram-layout";
import { GuideIkon, standardIkon } from "@/features/vejledninger/ikoner";
import { renTekst } from "@/features/vejledninger/markdown";
import type {
  GuideNode,
  Handling,
  HandlingType,
} from "@/features/vejledninger/typer";
import { vejTil } from "@/features/vejledninger/validering";
import { PIL_FARVE } from "./udseende";

// Hele vejledningen som rutediagram, tegnet som en fodboldbane.
//
// Felterne er almindelige HTML-elementer oven på en SVG med pilene og banens
// kridtstreger, ikke et lærred. Teksten kan dermed markeres og læses op,
// felterne er knapper, man kan tabbe til, og udskriften bliver skarp.
//
// Hver trintype har sin egen form, så man kan læse flowet uden at læse teksten:
//
//   Start      rød kick-off-pille med en bold
//   trin       hvidt kort med et rødt trinnummer
//   spørgsmål  mørk sekskant med et stort ?
//   slut       fyldt kort: grønt "I mål", orange "Bemærk", rødt "Gør det selv nu"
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
  const [hover, setHover] = useState<string | null>(null);

  const numre = useMemo(() => trinNumre(noder), [noder]);

  useLayoutEffect(() => {
    const maal = () => {
      const nye: Record<string, number> = {};
      for (const [noegle, el] of maaleRefs.current)
        nye[noegle] = Math.ceil(el.offsetHeight);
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
  const klar =
    noder.length > 0 && noder.every((n) => hoejder[n.noegle] !== undefined);

  // Fra start passer hele flowet i bredden, også i en smal iframe på klubbens
  // side. Den, der vil læse tættere på, zoomer ind.
  const tilpas =
    rammeBredde > 0 ? Math.min(1, (rammeBredde - 2) / layout.bredde) : 1;
  const skala = udskriver
    ? Math.min(1, UDSKRIFT_BREDDE / layout.bredde)
    : (zoom ?? tilpas);

  // Stien fra Start til det felt, musen står på. Resten dæmpes, så vejen dertil
  // kan følges med øjnene.
  const sti = useMemo(() => {
    if (!hover || udskriver) return null;
    const vej =
      hover === START.noegle ? [] : vejTil(noder, hover).map((v) => v.noegle);
    const felter = new Set([START.noegle, ...vej]);
    const pile = new Set<string>();
    if (vej[0]) pile.add(`${START.noegle}>${vej[0]}`);
    for (let i = 0; i < vej.length - 1; i++)
      pile.add(`${vej[i]}>${vej[i + 1]}`);
    return { felter, pile };
  }, [hover, noder, udskriver]);

  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));

  return (
    <div>
      <div className="vb-print-skjul mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-5 rounded-full bg-[#2f7d4a]" /> Ja
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-5 rounded-full bg-[#e8191f]" /> Nej
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 border-t-[3px] border-dotted border-slate-400" />{" "}
            Tilbage
          </span>
          {onVaelg && <span className="hidden sm:inline">· {klikTekst}</span>}
        </div>

        <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
          <ZoomKnap
            etiket="Zoom ud"
            onClick={() =>
              setZoom(Math.max(MIN_ZOOM, +(skala - 0.15).toFixed(2)))
            }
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

      {/* Den ydre ramme bærer banens farve og vandmærket; den indre scroller
          og er gennemsigtig, så vandmærket står fast i hjørnet under felterne,
          også når der zoomes. */}
      <div className="vb-diagram-ramme relative overflow-hidden rounded-[1.75rem] border border-[#dbe9df] bg-[#f3f8f4] shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] print:border-0 print:bg-white">
        <Image
          src="/vb-logo.png"
          alt=""
          aria-hidden="true"
          width={500}
          height={500}
          className="pointer-events-none absolute bottom-4 right-4 h-24 w-auto opacity-[0.08] grayscale print:hidden"
        />
        <div
          ref={rammeRef}
          className="vb-diagram-scroll relative overflow-auto"
        >
          {/* Målingen. Usynlig og uden for layoutet, men i samme bredde og med
            samme indhold som felterne. */}
          <div
            aria-hidden="true"
            className="pointer-events-none invisible absolute left-0 top-0"
          >
            {noder.map((node) => (
              <div
                key={node.noegle}
                ref={(el) => {
                  if (el) maaleRefs.current.set(node.noegle, el);
                  else maaleRefs.current.delete(node.noegle);
                }}
                style={{ width: FELT_BREDDE }}
              >
                <Felt node={node} nr={numre.get(node.noegle)} />
              </div>
            ))}
          </div>

          <div
            className="relative mx-auto"
            style={{
              width: layout.bredde * skala,
              height: layout.hoejde * skala,
            }}
          >
            <div
              className={`absolute left-0 top-0 origin-top-left transition-opacity duration-300 ${
                klar ? "opacity-100" : "opacity-0"
              }`}
              style={{
                width: layout.bredde,
                height: layout.hoejde,
                transform: `scale(${skala})`,
              }}
            >
              <Bane layout={layout} />

              <svg
                className="absolute inset-0 overflow-visible"
                width={layout.bredde}
                height={layout.hoejde}
                aria-hidden="true"
              >
                <defs>
                  {(Object.keys(PIL_FARVE) as (keyof typeof PIL_FARVE)[]).map(
                    (k) => (
                      <marker
                        key={k}
                        id={`vb-pil-${k}`}
                        viewBox="0 0 12 12"
                        refX="9.5"
                        refY="6"
                        markerWidth="7.5"
                        markerHeight="7.5"
                        orient="auto-start-reverse"
                      >
                        <path
                          d="M 1.5 1.5 L 10.5 6 L 1.5 10.5 Z"
                          fill={PIL_FARVE[k]}
                          stroke={PIL_FARVE[k]}
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                        />
                      </marker>
                    ),
                  )}
                </defs>
                {layout.pile.map((pil) => {
                  const farve = PIL_FARVE[pil.etiket ?? "naeste"];
                  const d = bloedSti(pil.punkter);
                  const paaSti = !sti || sti.pile.has(`${pil.fra}>${pil.til}`);
                  return (
                    <g
                      key={pil.id}
                      className="transition-opacity duration-200"
                      opacity={paaSti ? 1 : 0.18}
                    >
                      <path
                        d={d}
                        fill="none"
                        stroke={farve}
                        strokeWidth={sti && paaSti ? 3.5 : 2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={pil.tilbage ? "0.1 7" : undefined}
                        markerEnd={`url(#vb-pil-${pil.etiket ?? "naeste"})`}
                      />
                      {/* Det svage, glidende lys langs pilen viser retningen. Slået
                        fra ved reduceret bevægelse og ved udskrift — se CSS. */}
                      {!pil.tilbage && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#fff"
                          strokeOpacity={0.75}
                          strokeWidth={1.6}
                          strokeLinecap="round"
                          strokeDasharray="1.5 22"
                          className="vb-flow"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {layout.pile.map(
                (pil) =>
                  pil.etiket &&
                  pil.etiketPunkt && (
                    <span
                      key={`${pil.id}-etiket`}
                      className={`absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-lg px-2 py-[3px] text-[12px] font-black uppercase tracking-[0.06em] text-white shadow-[0_2px_6px_-1px_rgba(15,23,42,0.35)] ring-2 ring-white transition-opacity duration-200 print:bg-white print:shadow-none ${
                        pil.etiket === "Ja"
                          ? "bg-[#2f7d4a] print:text-[#2f7d4a] print:ring-[#2f7d4a]"
                          : "bg-[#e8191f] print:text-[#e8191f] print:ring-[#e8191f]"
                      } ${sti && !sti.pile.has(`${pil.fra}>${pil.til}`) ? "opacity-20" : ""}`}
                      style={{
                        left: pil.etiketPunkt.x,
                        top: pil.etiketPunkt.y,
                      }}
                    >
                      {pil.etiket === "Ja" ? (
                        <IconCheck
                          aria-hidden="true"
                          className="size-3.5"
                          stroke={3}
                        />
                      ) : (
                        <IconX
                          aria-hidden="true"
                          className="size-3.5"
                          stroke={3}
                        />
                      )}
                      {pil.etiket}
                    </span>
                  ),
              )}

              {layout.felter.map((felt) => {
                const erStart = felt.noegle === START.noegle;
                const node = efterNoegle.get(felt.noegle);
                if (!erStart && !node) return null;
                const daempet = !!sti && !sti.felter.has(felt.noegle);
                const maal = erStart ? noder[0]?.noegle : felt.noegle;

                return (
                  <div
                    key={felt.noegle}
                    className={`absolute transition-[opacity,filter] duration-200 ${daempet ? "opacity-35 saturate-50" : ""}`}
                    style={{
                      left: felt.x,
                      top: felt.y,
                      width: felt.bredde,
                      height: felt.hoejde,
                    }}
                    onMouseEnter={() => setHover(felt.noegle)}
                    onMouseLeave={() =>
                      setHover((h) => (h === felt.noegle ? null : h))
                    }
                    onFocus={() => setHover(felt.noegle)}
                    onBlur={() =>
                      setHover((h) => (h === felt.noegle ? null : h))
                    }
                  >
                    <Klikbar
                      etiket={
                        erStart
                          ? "Start forfra"
                          : `Start ved: ${node!.overskrift}`
                      }
                      onClick={
                        onVaelg && maal ? () => onVaelg(maal) : undefined
                      }
                      aktiv={!erStart && felt.noegle === aktiv}
                      sekskant={node?.type === "question"}
                    >
                      {erStart ? (
                        <StartPille />
                      ) : (
                        <Felt node={node!} nr={numre.get(felt.noegle)} />
                      )}
                    </Klikbar>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Banen bag diagrammet: sidelinjer, midterlinje, midtercirkel og de to
// felter ved målene, i tynde hvide kridtstreger. Skjult ved udskrift.
function Bane({ layout }: { layout: Layout }) {
  const { bredde: b, hoejde: h } = layout;
  const m = 14;
  const felt = { b: Math.min(b * 0.46, 300), h: Math.min(h * 0.08, 70) };
  const r = Math.min(70, b / 6, h / 6);
  return (
    <svg
      className="absolute inset-0 print:hidden"
      width={b}
      height={h}
      aria-hidden="true"
    >
      <g fill="none" stroke="#fff" strokeWidth={2.5} strokeOpacity={0.95}>
        <rect x={m} y={m} width={b - 2 * m} height={h - 2 * m} rx={10} />
        <line x1={m} y1={h / 2} x2={b - m} y2={h / 2} />
        <circle cx={b / 2} cy={h / 2} r={r} />
        <rect x={(b - felt.b) / 2} y={m} width={felt.b} height={felt.h} />
        <rect
          x={(b - felt.b) / 2}
          y={h - m - felt.h}
          width={felt.b}
          height={felt.h}
        />
      </g>
      <circle cx={b / 2} cy={h / 2} r={3.5} fill="#fff" fillOpacity={0.95} />
    </svg>
  );
}

function ZoomKnap({
  etiket,
  onClick,
  children,
}: {
  etiket: string;
  onClick: () => void;
  children: ReactNode;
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

// Feltet som knap, når diagrammet er klikbart. Løftes lidt ved hover.
function Klikbar({
  etiket,
  onClick,
  aktiv,
  sekskant,
  children,
}: {
  etiket: string;
  onClick?: () => void;
  aktiv: boolean;
  sekskant: boolean;
  children: ReactNode;
}) {
  // En sekskant klippes, så en ring om den ville blive skåret af. Den markeres
  // i stedet med en skygge, der følger formen.
  const markering = aktiv
    ? sekskant
      ? "[filter:drop-shadow(0_0_0_#e8191f)_drop-shadow(0_0_6px_rgba(232,25,31,0.7))]"
      : "rounded-2xl ring-4 ring-[#e8191f]/35"
    : "";

  const klasser = `vb-diagram-felt group block h-full w-full text-left ${markering}`;

  if (!onClick) return <div className={klasser}>{children}</div>;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiket}
      className={`${klasser} transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:[&>*]:ring-4 focus-visible:[&>*]:ring-[#e8191f]/40`}
    >
      {children}
    </button>
  );
}

function StartPille() {
  return (
    <span className="flex h-full w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#e8191f] to-[#a50d12] px-4 text-[15px] font-black uppercase tracking-[0.12em] text-white shadow-[0_8px_18px_-8px_rgba(165,13,18,0.8)] transition-shadow group-hover:shadow-[0_14px_26px_-10px_rgba(165,13,18,0.9)] print:border-2 print:border-[#e8191f] print:bg-none print:text-[#e8191f] print:shadow-none">
      <IconBallFootball aria-hidden="true" className="size-6" stroke={1.8} />
      Kick-off
    </span>
  );
}

const SKYGGE =
  "shadow-[0_1px_2px_rgba(15,23,42,0.06),0_10px_22px_-14px_rgba(15,23,42,0.45)] transition-shadow group-hover:shadow-[0_2px_4px_rgba(15,23,42,0.08),0_18px_32px_-14px_rgba(15,23,42,0.5)] print:shadow-none";

const SLUT = {
  green: {
    flade: "bg-[#2f7d4a] print:border-[#2f7d4a] print:text-[#1f5733]",
    eyebrow: "I mål",
    ikon: IconFlag,
  },
  warning: {
    flade: "bg-[#c98a00] print:border-[#c98a00] print:text-[#7a5400]",
    eyebrow: "Bemærk",
    ikon: IconAlertTriangle,
  },
  red: {
    flade: "bg-[#e8191f] print:border-[#e8191f] print:text-[#a50d12]",
    eyebrow: "Gør det selv nu",
    ikon: IconAlertOctagon,
  },
} as const;

function Felt({ node, nr }: { node: GuideNode; nr: number | undefined }) {
  const uddrag = renTekst(node.broedtekst);

  if (node.type === "question") {
    // To lag med samme sekskant: det yderste er kanten, det inderste fladen.
    // Ved udskrift bliver fladen hvid, og kanten står tilbage som omrids.
    return (
      <div className="vb-sekskant h-full bg-[#111827] p-[2px] [filter:drop-shadow(0_10px_14px_rgba(15,23,42,0.28))] print:[filter:none]">
        <div className="vb-sekskant flex h-full items-center gap-3 bg-[#111827] px-8 py-3.5 text-white print:bg-white print:text-[#111827]">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/12 text-[26px] font-black leading-none text-white ring-1 ring-white/20 print:bg-[#111827] print:text-white">
            ?
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ff8a8e] print:text-[#a50d12]">
              Spørgsmål
            </p>
            <p className="text-[14px] font-bold leading-snug">
              {node.overskrift}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (node.type === "end") {
    const s = SLUT[node.farve === "neutral" ? "green" : node.farve];
    const Ikon = s.ikon;
    return (
      <div
        className={`h-full rounded-2xl px-3.5 py-3 text-white print:border-2 print:bg-white ${s.flade} ${SKYGGE}`}
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/18 ring-1 ring-white/30 print:bg-transparent print:ring-current">
            <Ikon aria-hidden="true" className="size-5" stroke={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] opacity-90">
              {s.eyebrow}
            </p>
            <p className="text-[14px] font-bold leading-snug">
              {node.overskrift}
            </p>
            {uddrag && (
              <p className="mt-1 line-clamp-3 text-[12.5px] leading-[1.45] opacity-90">
                {uddrag}
              </p>
            )}
            <Knapmaerker handlinger={node.handlinger} paaFarve />
          </div>
        </div>
      </div>
    );
  }

  const eyebrow =
    node.type === "input"
      ? "Udfyld"
      : node.type === "send-anmodning"
        ? "Send anmodning"
        : null;

  return (
    <div
      className={`h-full rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 text-slate-950 print:border-slate-400 ${SKYGGE}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e8191f] text-[17px] font-black tabular-nums text-white shadow-[0_4px_10px_-4px_rgba(232,25,31,0.8)] print:border-2 print:border-[#e8191f] print:bg-white print:text-[#e8191f] print:shadow-none">
          {nr ?? (
            <GuideIkon
              navn={node.ikon}
              reserve={standardIkon(node.type, node.farve)}
              className="size-5"
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a50d12]">
              {eyebrow}
            </p>
          )}
          <p className="text-[14px] font-bold leading-snug">
            {node.overskrift}
          </p>
          {uddrag && (
            <p className="mt-1 line-clamp-3 text-[12.5px] leading-[1.45] text-slate-500">
              {uddrag}
            </p>
          )}
          {node.felter.length > 0 && (
            <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
              {node.felter.map((f) => f.label).join(" · ")}
            </p>
          )}
          <Knapmaerker handlinger={node.handlinger} />
        </div>
      </div>
    </div>
  );
}

const MAERKE_IKON: Record<HandlingType, Icon> = {
  ring: IconPhone,
  mail: IconMail,
  sms: IconMessage,
  link: IconExternalLink,
  kopier: IconCopy,
};

const MAERKE_FARVE: Record<HandlingType, string> = {
  ring: "text-[#2f7d4a]",
  sms: "text-[#2f7d4a]",
  mail: "text-[#a50d12]",
  link: "text-[#1d4ed8]",
  kopier: "text-slate-600",
};

// Knapperne på et trin, med deres rigtige tekst og typens ikon.
function Knapmaerker({
  handlinger,
  paaFarve = false,
}: {
  handlinger: Handling[];
  paaFarve?: boolean;
}) {
  if (handlinger.length === 0) return null;
  return (
    <p className="mt-2 flex flex-wrap gap-1">
      {handlinger.map((h, i) => {
        const Ikon = MAERKE_IKON[h.type];
        // På et farvet slut-kort ville en rød knap forsvinde i et rødt kort.
        // Der er den primære derfor hvid med rød tekst.
        const udseende = h.primaer
          ? paaFarve
            ? "bg-white text-[#a50d12] ring-white shadow-sm print:ring-[#a50d12]"
            : "bg-[#e8191f] text-white ring-[#e8191f] print:bg-white print:text-[#a50d12]"
          : paaFarve
            ? "bg-white text-slate-900 ring-white/60"
            : "bg-white text-slate-800 ring-slate-200";
        return (
          <span
            key={i}
            className={`inline-flex max-w-full items-center gap-1 rounded-full py-0.5 pl-1.5 pr-2 text-[10.5px] font-bold ring-1 ${udseende}`}
          >
            <Ikon
              aria-hidden="true"
              className={`size-3 shrink-0 ${
                h.primaer ? (paaFarve ? "text-[#a50d12]" : "text-white print:text-[#a50d12]") : MAERKE_FARVE[h.type]
              }`}
              stroke={2.4}
            />
            <span className="truncate">{h.label}</span>
          </span>
        );
      })}
    </p>
  );
}
