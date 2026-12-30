"use client";

import {
  kampLaengde,
  pladser,
  minutter,
  visKl,
  type KalenderKamp,
  type VeoBooking,
} from "@/features/veobooking/koe";
import { dagNavn, dagTal } from "@/features/lokalebooking/uge";

// Ugens syv dage hen ad, og hver dags kampe i tidsorden ned ad i dagens
// kolonne, så intet bliver klemt eller skåret af. Rød er booket med
// kamera, stiplet står på venteliste, hvid er en DBU-kamp, der ikke er booket.
// På en telefon vises ugen i stedet som en liste dag for dag.

type Props = {
  datoer: string[];
  bookinger: VeoBooking[];
  iDag: string;
  hold: readonly string[];
  fristDage: number;
  // Udeladt i den offentlige kalender: så er punkterne ikke til at trykke på.
  vaelgBooking?: (b: VeoBooking) => void;
  vaelgDag?: (dato: string) => void;
  // Kampe fra DBU, der ikke er booket. Et tryk fylder formularen ud.
  kampe?: KalenderKamp[];
  vaelgKamp?: (k: KalenderKamp) => void;
};

type Punkt = {
  noegle: string;
  fra: number;
  til: number;
  hold: string;
  modstander: string;
  sted: string;
  // Kampens egen tid, så kameraets tid ikke forveksles med kampstart.
  kampKl: string;
  // Kampstart i minutter: dagens punkter står i den rækkefølge.
  orden: number;
  kameraKl: string | null;
  status: "kamera" | "venteliste" | "ubooket";
  nr: number | null;
  ude: boolean;
  titel: string;
  tryk?: () => void;
};

function beskrivelse(b: VeoBooking, venteliste: number | null): string {
  const kamp =
    b.sted === "ude" && b.kampStart && b.kampSlut
      ? `, kamp kl. ${visKl(b.kampStart)}–${visKl(b.kampSlut)}`
      : "";
  const status = venteliste ? `venteliste nr. ${venteliste}` : "har et kamera";
  const kontakt = b.navn ? `. ${b.navn}, ${b.mobil}` : "";
  return `${b.hold} mod ${b.modstander} (${b.sted}), kamera kl. ${visKl(b.start)}–${visKl(b.slut)}${kamp}, ${status}${kontakt}`;
}

const FARVE: Record<Punkt["status"], string> = {
  kamera: "border-red-800 bg-red-700 text-white",
  venteliste: "border-2 border-dashed border-red-700 bg-white text-slate-950",
  ubooket: "border border-slate-300 bg-slate-50 text-slate-700",
};

function Maerke({ p }: { p: Punkt }) {
  if (p.status === "kamera")
    return <span className="rounded bg-white/20 px-1 py-px text-[10px] font-bold">VEO booket</span>;
  if (p.status === "venteliste")
    return <span className="rounded bg-red-50 px-1 py-px text-[10px] font-bold text-red-700">Venteliste {p.nr}</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className="text-[10px] font-semibold text-slate-500">Ikke booket</span>
      {p.tryk ? (
        <span className="rounded bg-slate-800 px-1.5 py-px text-[10px] font-bold text-white">Book</span>
      ) : null}
    </span>
  );
}

function Indhold({ p, lille }: { p: Punkt; lille?: boolean }) {
  return (
    <>
      <span className="block text-sm font-bold tabular-nums leading-tight">Kl. {p.kampKl}</span>
      <span className="block font-bold leading-tight">{p.hold}</span>
      <span className="block leading-tight opacity-90">mod {p.modstander}</span>
      {!lille && (
        <span className="block leading-tight opacity-90">
          {p.ude ? "Udekamp" : "Hjemmekamp"}
        </span>
      )}
      {!lille && p.kameraKl && <span className="block leading-tight opacity-75">Kamera {p.kameraKl}</span>}
      <span className="mt-0.5 block">
        <Maerke p={p} />
      </span>
    </>
  );
}

export default function UgePlan({
  datoer,
  bookinger,
  iDag,
  hold,
  fristDage,
  vaelgBooking,
  vaelgDag,
  kampe = [],
  vaelgKamp,
}: Props) {
  const kampSlut = (k: KalenderKamp) => Math.min(24 * 60, minutter(k.kl) + kampLaengde(k.hold));

  const dage = datoer.map((dato) => {
    const dag = bookinger.filter((b) => b.dato === dato);
    const st = pladser(dag, hold, fristDage);
    const punkter: Punkt[] = dag.map((b) => {
      const p = st.get(b.id);
      const nr = p?.venteliste ? p.nr : null;
      const ude = b.sted === "ude";
      const kampFra = ude && b.kampStart ? b.kampStart : b.start;
      return {
        noegle: b.id,
        fra: minutter(b.start),
        til: minutter(b.slut),
        hold: b.hold,
        modstander: b.modstander,
        sted: b.sted,
        kampKl: visKl(kampFra),
        orden: minutter(kampFra),
        kameraKl: `${visKl(b.start)}–${visKl(b.slut)}`,
        status: nr ? "venteliste" : "kamera",
        nr,
        ude,
        titel: beskrivelse(b, nr),
        tryk: vaelgBooking ? () => vaelgBooking(b) : undefined,
      };
    });
    if (vaelgKamp)
      for (const k of kampe.filter((k) => k.dato === dato))
        punkter.push({
          noegle: k.id,
          fra: minutter(k.kl),
          til: kampSlut(k),
          hold: k.hold,
          modstander: k.modstander,
          sted: k.sted,
          kampKl: visKl(k.kl),
          orden: minutter(k.kl),
          kameraKl: null,
          status: "ubooket",
          nr: null,
          ude: k.sted === "ude",
          titel: `Ikke booket: ${k.hold} mod ${k.modstander} (${k.sted}) kl. ${visKl(k.kl)}. Tryk for at booke.`,
          tryk: () => vaelgKamp(k),
        });
    return { dato, punkter };
  });

  const knap = (p: Punkt, klasse: string, stil: React.CSSProperties | undefined, lille?: boolean) =>
    p.tryk ? (
      <button
        key={p.noegle}
        type="button"
        title={p.titel}
        aria-label={p.titel}
        onClick={p.tryk}
        style={stil}
        className={`${klasse} cursor-pointer text-left hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-1`}
      >
        <Indhold p={p} lille={lille} />
      </button>
    ) : (
      <div key={p.noegle} title={p.titel} style={stil} className={klasse}>
        <Indhold p={p} lille={lille} />
        <span className="sr-only">{p.titel}</span>
      </div>
    );

  const dagHoved = (dato: string, klasse: string) => {
    const erIDag = dato === iDag;
    const etiket = (
      <>
        <span className={`block text-[11px] font-bold uppercase tracking-wide ${erIDag ? "text-red-700" : "text-slate-600"}`}>
          {dagNavn(dato)}
        </span>
        <span className="block text-xs font-semibold text-slate-950">{dagTal(dato)}</span>
      </>
    );
    return vaelgDag ? (
      <button
        key={dato}
        type="button"
        onClick={() => vaelgDag(dato)}
        className={`${klasse} hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700`}
        aria-label={`Ny booking ${dagNavn(dato)} ${dagTal(dato)}`}
      >
        {etiket}
      </button>
    ) : (
      <div key={dato} className={klasse}>
        {etiket}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      {/* Telefon: dag for dag. */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {dage.map(({ dato, punkter }) => (
          <li key={dato} className={`flex items-start gap-3 px-3 py-2.5 ${dato === iDag ? "bg-red-50/50" : ""}`}>
            {dagHoved(dato, "w-12 shrink-0 rounded py-1 text-left")}
            <div className="min-w-0 flex-1 space-y-1.5">
              {punkter.length === 0 ? (
                <p className="py-1 text-xs text-slate-400">Intet</p>
              ) : (
                [...punkter]
                  .sort((a, b) => a.orden - b.orden || a.fra - b.fra)
                  .map((p) => knap(p, `block w-full rounded-md px-2 py-1.5 text-xs ${FARVE[p.status]}`, undefined))
              )}
            </div>
          </li>
        ))}
      </ul>

      {/* Skærm: dage hen ad, og hver dags kampe i tidsorden ned ad. */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 divide-x divide-slate-100">
          {dage.map(({ dato, punkter }) => (
            <div key={dato} className={`flex min-h-56 flex-col ${dato === iDag ? "bg-red-50/40" : ""}`}>
              {dagHoved(dato, "w-full border-b border-slate-200 px-1 py-2 text-center")}
              <div className="flex-1 space-y-1.5 p-1.5">
                {[...punkter]
                  .sort((a, b) => a.orden - b.orden || a.fra - b.fra)
                  .map((p) => knap(p, `block w-full rounded-md px-2 py-1.5 text-xs ${FARVE[p.status]}`, undefined))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 px-3 py-2.5 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-red-700" />
          VEO booket
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border-2 border-dashed border-red-700 bg-white" />
          Venteliste, intet kamera endnu
        </span>
        {vaelgKamp && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-slate-300 bg-slate-50" />
            Kamp fra DBU, ikke booket
          </span>
        )}
      </div>
    </div>
  );
}
