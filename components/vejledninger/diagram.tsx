"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { IconArrowsMinimize, IconCheck, IconFlag, IconMinus, IconPlus, IconX } from "@tabler/icons-react";
import { placerKort, type Gitter } from "@/features/vejledninger/diagram-layout";
import { GuideIkon, standardIkon } from "@/features/vejledninger/ikoner";
import { renTekst } from "@/features/vejledninger/markdown";
import type { GuideNode, Handling } from "@/features/vejledninger/typer";
import { HandlingKnap } from "./handling-knapper";

// Hele vejledningen som rutediagram.
//
// Stramt og ens: alle kort har samme størrelse, hovedvejen står i én lige
// kolonne, og Nej-grene står til højre i samme række som spørgsmålet. Hvordan
// kortene placeres, står i features/vejledninger/diagram-layout.ts.
//
// Kortene er almindelige HTML-elementer oven på en SVG med pilene, ikke et
// lærred. Teksten kan dermed markeres og læses op, kortene er knapper, man kan
// tabbe til, og udskriften bliver skarp. Kortenes højde afhænger af teksten;
// de tegnes derfor først usynligt for at blive målt, og det højeste bestemmer
// højden for alle.

type Props = {
  noder: GuideNode[];
  aktiv?: string | null;
  onVaelg?: (noegle: string) => void;
  // Hvad et klik på et kort gør. Står ved forklaringen over diagrammet.
  klikTekst?: string;
};

const MAAL = {
  bredde: 240,
  mellemrumX: 64,
  mellemrumY: 36,
  kant: 20,
  start: { bredde: 64, hoejde: 24, luft: 24 },
} as const;

// Bredden, diagrammet skaleres ned til ved udskrift: A4 minus margener.
const UDSKRIFT_BREDDE = 690;
const MIN_ZOOM = 0.3;

const FARVE = { naeste: "#94a3b8", Ja: "#2f7d4a", Nej: "#e8191f" } as const;

export function Diagram({
  noder,
  aktiv = null,
  onVaelg,
  klikTekst = "Klik på et kort for at starte dér",
}: Props) {
  const maaleRefs = useRef(new Map<string, HTMLDivElement>());
  const rammeRef = useRef<HTMLDivElement>(null);

  const [hoejder, setHoejder] = useState<Record<string, number>>({});
  const [rammeBredde, setRammeBredde] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const [udskriver, setUdskriver] = useState(false);

  const gitter = useMemo(() => placerKort(noder), [noder]);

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
    // Skrifttypen kan blive færdig med at hente efter første måling.
    const ro = new ResizeObserver(maal);
    for (const el of maaleRefs.current.values()) ro.observe(el);
    return () => ro.disconnect();
  }, [noder, gitter]);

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

  // Kortene viser hele teksten og er derfor ikke lige høje. Hver række er så
  // høj som sit højeste kort, og alle kort i rækken strækkes til den højde, så
  // rækkerne stadig flugter på tværs af hovedvej og sidespor.
  const klar = noder.length > 0 && noder.every((n) => hoejder[n.noegle] !== undefined);
  const raekkeHoejde = Array.from({ length: gitter.raekker }, () => 0);
  for (const [noegle, p] of gitter.placering) {
    raekkeHoejde[p.raekke] = Math.max(raekkeHoejde[p.raekke], hoejder[noegle] ?? 120);
  }
  const top = MAAL.kant + MAAL.start.hoejde + MAAL.start.luft;
  const x = (kol: number) => MAAL.kant + kol * (MAAL.bredde + MAAL.mellemrumX);
  const raekkeTop = raekkeHoejde.reduce<number[]>(
    (acc, h, i) => [...acc, i === 0 ? top : acc[i - 1] + raekkeHoejde[i - 1] + MAAL.mellemrumY],
    []
  );
  const y = (raekke: number) => raekkeTop[raekke] ?? top;
  const hoejdeAf = (raekke: number) => raekkeHoejde[raekke] ?? 120;
  const bredde = 2 * MAAL.kant + gitter.kolonner * MAAL.bredde + (gitter.kolonner - 1) * MAAL.mellemrumX;
  const hoejdeIalt =
    top + raekkeHoejde.reduce((a, h) => a + h, 0) + (gitter.raekker - 1) * MAAL.mellemrumY + MAAL.kant;

  // Fra start passer hele flowet i bredden, også i en smal iframe på klubbens
  // side. Den, der vil læse tættere på, zoomer ind.
  const tilpas = rammeBredde > 0 ? Math.min(1, (rammeBredde - 2) / bredde) : 1;
  const skala = udskriver ? Math.min(1, UDSKRIFT_BREDDE / bredde) : (zoom ?? tilpas);

  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const startX = x(0) + MAAL.bredde / 2;

  const pile = gitter.kanter.flatMap((k) => {
    const a = gitter.placering.get(k.fra);
    const b = gitter.placering.get(k.til);
    if (!a || !b) return [];
    const ax = x(a.kol);
    const ay = y(a.raekke);
    const bx = x(b.kol);
    const by = y(b.raekke);
    if (a.kol === b.kol) {
      const cx = ax + MAAL.bredde / 2;
      const bund = ay + hoejdeAf(a.raekke);
      return [{ ...k, d: `M ${cx} ${bund} L ${cx} ${by - 2}`, etiketVed: { x: cx, y: (bund + by) / 2 } }];
    }
    // Til højre: vandret i spørgsmålets højde, og — hvis grenens kort er
    // rykket ned, fordi rækken var optaget — et knæk ned til det.
    const my = ay + Math.min(hoejdeAf(a.raekke) / 2, 44);
    const etiketVed = { x: (ax + MAAL.bredde + bx) / 2, y: my };
    if (a.raekke === b.raekke) {
      return [{ ...k, d: `M ${ax + MAAL.bredde} ${my} L ${bx - 2} ${my}`, etiketVed }];
    }
    const cx = bx + MAAL.bredde / 2;
    return [{ ...k, d: `M ${ax + MAAL.bredde} ${my} L ${cx} ${my} L ${cx} ${by - 2}`, etiketVed }];
  });

  return (
    <div>
      <div className="vb-print-skjul mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded-full bg-[#2f7d4a]" /> Ja
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded-full bg-[#e8191f]" /> Nej
          </span>
          <span>↻ fortsætter et andet sted</span>
          {onVaelg && <span className="hidden sm:inline">· {klikTekst}</span>}
        </div>

        <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
          <ZoomKnap etiket="Zoom ud" onClick={() => setZoom(Math.max(MIN_ZOOM, +(skala - 0.15).toFixed(2)))}>
            <IconMinus className="size-4" stroke={2.2} />
          </ZoomKnap>
          <ZoomKnap etiket="Tilpas til bredden" onClick={() => setZoom(null)}>
            <IconArrowsMinimize className="size-4" stroke={2} />
          </ZoomKnap>
          <ZoomKnap etiket="Zoom ind" onClick={() => setZoom(Math.min(1.6, +(skala + 0.15).toFixed(2)))}>
            <IconPlus className="size-4" stroke={2.2} />
          </ZoomKnap>
        </div>
      </div>

      <div
        ref={rammeRef}
        className="vb-diagram-ramme relative overflow-auto rounded-2xl border border-slate-200 bg-slate-50 bg-[radial-gradient(circle_at_1px_1px,#e2e8f0_1px,transparent_0)] bg-[length:20px_20px] print:border-0 print:bg-white print:bg-none"
      >
        {/* Målingen. Usynlig og uden for layoutet, men i samme bredde og med
            samme indhold som kortene. */}
        <div aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0">
          {noder.map((node) => (
            <div
              key={node.noegle}
              ref={(el) => {
                if (el) maaleRefs.current.set(node.noegle, el);
                else maaleRefs.current.delete(node.noegle);
              }}
              style={{ width: MAAL.bredde }}
            >
              <Kort node={node} gitter={gitter} />
            </div>
          ))}
        </div>

        <div className="relative mx-auto" style={{ width: bredde * skala, height: hoejdeIalt * skala }}>
          <div
            className={`absolute left-0 top-0 origin-top-left transition-opacity duration-200 ${
              klar ? "opacity-100" : "opacity-0"
            }`}
            style={{ width: bredde, height: hoejdeIalt, transform: `scale(${skala})` }}
          >
            <svg className="absolute inset-0 overflow-visible" width={bredde} height={hoejdeIalt} aria-hidden="true">
              <defs>
                {(Object.keys(FARVE) as (keyof typeof FARVE)[]).map((k) => (
                  <marker
                    key={k}
                    id={`vb-pil-${k}`}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 1 1 L 9 5 L 1 9 Z" fill={FARVE[k]} />
                  </marker>
                ))}
              </defs>
              {noder[0] && (
                <path
                  d={`M ${startX} ${MAAL.kant + MAAL.start.hoejde} L ${startX} ${top - 2}`}
                  stroke={FARVE.naeste}
                  strokeWidth={2}
                  markerEnd="url(#vb-pil-naeste)"
                />
              )}
              {pile.map((p) => (
                <path
                  key={`${p.fra}-${p.til}`}
                  d={p.d}
                  fill="none"
                  stroke={FARVE[p.etiket ?? "naeste"]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  markerEnd={`url(#vb-pil-${p.etiket ?? "naeste"})`}
                />
              ))}
            </svg>

            {pile.map(
              (p) =>
                p.etiket && (
                  <span
                    key={`${p.fra}-${p.til}-etiket`}
                    className={`absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-0.5 rounded-md px-1.5 py-px text-[11px] font-bold text-white ring-2 ring-slate-50 print:bg-white print:ring-1 ${
                      p.etiket === "Ja"
                        ? "bg-[#2f7d4a] print:text-[#2f7d4a] print:ring-[#2f7d4a]"
                        : "bg-[#e8191f] print:text-[#e8191f] print:ring-[#e8191f]"
                    }`}
                    style={{ left: p.etiketVed.x, top: p.etiketVed.y }}
                  >
                    {p.etiket === "Ja" ? (
                      <IconCheck aria-hidden="true" className="size-3" stroke={3} />
                    ) : (
                      <IconX aria-hidden="true" className="size-3" stroke={3} />
                    )}
                    {p.etiket}
                  </span>
                )
            )}

            {noder[0] && (
              <Klikbar
                etiket="Start forfra"
                onClick={onVaelg ? () => onVaelg(noder[0].noegle) : undefined}
                aktiv={false}
                stil={{
                  left: startX - MAAL.start.bredde / 2,
                  top: MAAL.kant,
                  width: MAAL.start.bredde,
                  height: MAAL.start.hoejde,
                }}
              >
                <span className="flex h-full items-center justify-center rounded-full bg-[#e8191f] text-[11px] font-bold uppercase tracking-[0.08em] text-white print:border print:border-[#e8191f] print:bg-white print:text-[#e8191f]">
                  Start
                </span>
              </Klikbar>
            )}

            {[...gitter.placering.entries()].map(([noegle, p]) => {
              const node = efterNoegle.get(noegle);
              if (!node) return null;
              return (
                <Klikbar
                  key={noegle}
                  etiket={`Start ved: ${node.overskrift}`}
                  onClick={onVaelg ? () => onVaelg(noegle) : undefined}
                  aktiv={noegle === aktiv}
                  stil={{ left: x(p.kol), top: y(p.raekke), width: MAAL.bredde, height: hoejdeAf(p.raekke) }}
                >
                  <Kort node={node} gitter={gitter} />
                </Klikbar>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function ZoomKnap({ etiket, onClick, children }: { etiket: string; onClick: () => void; children: ReactNode }) {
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

function Klikbar({
  etiket,
  onClick,
  aktiv,
  stil,
  children,
}: {
  etiket: string;
  onClick?: () => void;
  aktiv: boolean;
  stil: CSSProperties;
  children: ReactNode;
}) {
  // Kortet kan ikke selv være en knap: knapmærkerne på det er rigtige knapper
  // og links, og en knap inde i en knap er ugyldig HTML. Kortets klikflade er
  // derfor en usynlig knap, der fylder kortet, med indholdet ovenpå. Indholdet
  // lader klik gå igennem til den, undtagen på mærkerne, som fanger deres egne
  // klik — så et klik på et mærke ikke også åbner trinet.
  return (
    <div
      className={`vb-diagram-felt group absolute rounded-[10px] text-left ${
        aktiv ? "ring-2 ring-[#e8191f] ring-offset-2 ring-offset-slate-50" : ""
      }`}
      style={stil}
    >
      {onClick && (
        <button
          type="button"
          onClick={onClick}
          aria-label={etiket}
          className="absolute inset-0 z-0 rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] focus-visible:ring-offset-2"
        />
      )}
      <div
        className={`pointer-events-none relative h-full ${
          onClick ? "[&>*]:transition-colors group-hover:[&>*]:border-slate-400" : ""
        }`}
      >
        {children}
      </div>
    </div>
  );
}

// Én svag skygge, ens på alle kort.
const KORT = "flex h-full flex-col rounded-[10px] border p-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)] print:shadow-none";

const SLUT = {
  faerdig: {
    kant: "border-l-[#2f7d4a]",
    ikon: "bg-[#ecf6ef] text-[#2f7d4a]",
    maerke: "text-[#2f7d4a]",
    tekst: "Færdig",
  },
  afvent: {
    kant: "border-l-[#c98a00]",
    ikon: "bg-[#fdf3dc] text-[#9a6a00]",
    maerke: "text-[#9a6a00]",
    tekst: "Afvent / kontakt",
  },
} as const;

function Kort({ node, gitter }: { node: GuideNode; gitter: Gitter }) {
  const nr = gitter.numre.get(node.noegle);
  const note = gitter.noter.get(node.noegle);
  const uddrag = renTekst(node.broedtekst);
  const erSpoergsmaal = node.type === "question";
  // Grøn (og neutral) slut er "færdig"; alt andet — gul og rød — betyder, at
  // træneren skal afvente nogen eller selv kontakte nogen.
  const slut =
    node.type === "end" ? SLUT[node.farve === "green" || node.farve === "neutral" ? "faerdig" : "afvent"] : null;

  const flade = erSpoergsmaal
    ? "border-[#111827] bg-[#111827] text-white print:bg-white print:text-[#111827]"
    : slut
      ? `border-slate-200 border-l-4 bg-white text-slate-950 ${slut.kant}`
      : "border-slate-200 bg-white text-slate-950";

  const ikonFelt = erSpoergsmaal
    ? "bg-white/10 text-white print:bg-slate-100 print:text-[#111827]"
    : slut
      ? slut.ikon
      : "bg-[#fdeced] text-[#a50d12]";

  const eyebrow = slut
    ? slut.tekst
    : node.type === "input"
      ? "Udfyld"
      : node.type === "send-anmodning"
        ? "Send anmodning"
        : null;

  return (
    <div className={`${KORT} ${flade}`}>
      <div className="flex items-start gap-2.5">
        <span className={`grid size-7 shrink-0 place-items-center rounded-md ${ikonFelt}`}>
          {slut?.tekst === "Færdig" && !node.ikon ? (
            <IconFlag aria-hidden="true" className="size-4" stroke={2} />
          ) : (
            <GuideIkon navn={node.ikon} reserve={standardIkon(node.type, node.farve)} className="size-4" stroke={2} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          {erSpoergsmaal && (
            <span className="mb-1 inline-block rounded bg-[#e8191f] px-1.5 py-px text-[9.5px] font-bold uppercase tracking-[0.12em] text-white">
              Spørgsmål
            </span>
          )}
          {eyebrow && (
            <p className={`text-[9.5px] font-bold uppercase tracking-[0.12em] ${slut ? slut.maerke : "text-[#a50d12]"}`}>
              {eyebrow}
            </p>
          )}
          <p className="text-[13.5px] font-bold leading-snug">
            {nr && (
              <span className="mr-1.5 inline-grid size-6 -translate-y-px place-items-center rounded-full bg-[#e8191f] align-middle text-[12px] font-bold tabular-nums text-white print:border print:border-[#e8191f] print:bg-white print:text-[#e8191f]">
                {nr}
              </span>
            )}
            {node.overskrift}
          </p>
          {uddrag && !erSpoergsmaal && (
            <p className="mt-1 text-[12px] leading-[1.45] text-slate-500">{uddrag}</p>
          )}
        </div>
      </div>
      <Knapmaerker handlinger={node.handlinger} moerk={erSpoergsmaal} />
      {note && (
        <p
          className={`mt-auto pt-2 text-[11px] font-medium ${
            erSpoergsmaal ? "text-slate-300 print:text-slate-600" : "text-slate-500"
          }`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

// Knapperne på et trin, som de rigtige knapper i mærke-størrelse: ring, mail
// med menu, link i ny fane og kopiér. I diagrammet er der ingen udfyldte
// felter, så {{…}} står som ___.
function Knapmaerker({ handlinger, moerk }: { handlinger: Handling[]; moerk: boolean }) {
  if (handlinger.length === 0) return null;
  return (
    <div className="pointer-events-auto relative z-10 mt-2 flex flex-wrap gap-1 pl-[38px]">
      {handlinger.map((h, i) => (
        <HandlingKnap key={i} handling={h} vaerdier={INGEN_VAERDIER} stoerrelse="maerke" moerk={moerk} />
      ))}
    </div>
  );
}

const INGEN_VAERDIER: Record<string, string> = {};
