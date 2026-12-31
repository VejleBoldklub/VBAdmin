"use client";

import {
  holdRang,
  kameraTid as beregnKameraTid,
  kampSlutMin,
  klampet,
  pladser,
  STANDARD_KAMERATID,
  type KameraTid,
  minutter,
  visKl,
  type KalenderKamp,
  type VeoBooking,
} from "@/features/veobooking/koe";
import { dagNavn, dagTal } from "@/features/lokalebooking/uge";
import { useState } from "react";

// Ugens syv dage hen ad, og hver dags kampe i tidsorden ned ad i dagens
// kolonne, så intet bliver klemt eller skåret af. Grøn er booket med
// kamera, blå stiplet står på venteliste, gul mangler svar, grå bruger ikke VEO.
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
  // Tiden omkring kampen fra Admin > Indstillinger. En kamp uden svar fylder
  // den tid, kameraet vil blive reserveret, hvis kampen bookes.
  kameraTid?: KameraTid;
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
  status: "kamera" | "venteliste" | "ubooket" | "fravalgt";
  nr: number | null;
  ude: boolean;
  titel: string;
  tryk?: () => void;
  // En kamp uden svar, der ikke er plads til, hvis alle hold booker.
  udenPlads?: boolean;
};

function beskrivelse(b: VeoBooking, venteliste: number | null): string {
  const kamp =
    b.kampStart && b.kampSlut
      ? `, kamp kl. ${visKl(b.kampStart)}–${visKl(b.kampSlut)}`
      : "";
  const status = venteliste ? `venteliste nr. ${venteliste}` : "har et kamera";
  const kontakt = b.navn ? `. ${b.navn}${b.mobil ? `, ${b.mobil}` : ""}` : "";
  return `${b.hold} mod ${b.modstander} (${b.sted}), kamera kl. ${visKl(b.start)}–${visKl(b.slut)}${kamp}, ${status}${kontakt}`;
}

const overlap = (a: Punkt, b: Punkt) => a.fra < b.til && b.fra < a.til;

// Kameraerne hedder VEO 1 og VEO 2 (Kim, 30.12.2026), vist med VEO-logoet.
function VeoNr({ nr }: { nr: number }) {
  return (
    <span className="inline-flex items-center justify-center gap-0.5 whitespace-nowrap">
      {/* eslint-disable-next-line @next/next/no-img-element -- lille logo i kolonnehovedet */}
      <img src="/veo-logo.png" alt="VEO" width={800} height={260} className="h-2 w-auto" />
      <span className="text-[13px] leading-none font-bold text-slate-800">{nr}</span>
    </span>
  );
}

// Bookinger med kamera står i kamera 1 eller 2. En kamp uden svar eller uden
// VEO står i det første kamera, der er ledigt på tidspunktet, dvs. hvor den
// ville lande, hvis den blev booket. Kampe uden svar placeres efter klubbens
// prioritering (holdenes rækkefølge i Admin), så de to højest prioriterede står
// under VEO 1 og 2 (Kim 31.12.2026). Venteliste og kampe uden plads står ikke i
// en kolonne, men samles i feltet "+N uden kamera" øverst på dagen (Kim
// 31.12.2026: må ikke fylde, når der er mange).
function bedsteFordeling(l: Punkt[]): number[] | null {
  if (l.length === 0 || l.length > 12) return null;
  let bedst: number[] | null = null;
  let score: [number, number] = [Infinity, -Infinity];
  // Kun fordelinger med dagens første booking på VEO 1: resten er spejlbilleder.
  for (let m = 0; m < 1 << l.length; m += 2) {
    const f = l.map((_, i) => (m >> i) & 1);
    let ok = true;
    let pause = Infinity;
    for (let i = 0; i < l.length && ok; i++)
      for (let j = i + 1; j < l.length; j++) {
        if (f[i] !== f[j]) continue;
        if (overlap(l[i], l[j])) {
          ok = false;
          break;
        }
        pause = Math.min(pause, Math.max(l[j].fra - l[i].til, l[i].fra - l[j].til));
      }
    if (!ok) continue;
    const en = f.reduce((s, x) => s + x, 0);
    const skaev = Math.abs(l.length - 2 * en);
    if (skaev < score[0] || (skaev === score[0] && pause > score[1])) {
      bedst = f;
      score = [skaev, pause];
    }
  }
  return bedst;
}

function placer(punkter: Punkt[], hold: readonly string[] = []) {
  const spor: Punkt[][] = [[], []];
  const ekstra: Punkt[] = [];
  const ud: {
    p: Punkt;
    venstre: number;
    bredde: number;
    s: number | "hel" | "x";
  }[] = [];
  const efterTid = [...punkter].sort((a, b) => a.fra - b.fra);
  // Hvilket kamera: et ledigt, helst det med færrest kampe den dag, så to kampe
  // samme dag får hver sit kamera og ingen skal aflevere til hinanden. Står
  // der allerede lige mange på begge, det med længst pause til de andre.
  const vaelg = (p: Punkt) => {
    let bedst = -1;
    let bedstPause = -1;
    for (let i = 0; i < spor.length; i++) {
      if (spor[i].some((x) => overlap(x, p))) continue;
      const pause = Math.min(Infinity, ...spor[i].map((x) => Math.max(x.fra - p.til, p.fra - x.til)));
      if (bedst === -1 || spor[i].length < spor[bedst].length || (spor[i].length === spor[bedst].length && pause > bedstPause)) {
        bedst = i;
        bedstPause = pause;
      }
    }
    return bedst;
  };
  // Bookinger med kamera: den fordeling, hvor alle får et kamera, kampene er
  // spredt mest muligt på de to, og pauserne mellem dem er længst. Dagen har
  // sjældent mere end en håndfuld, så alle muligheder prøves.
  const medKamera = efterTid.filter((p) => p.status === "kamera");
  const fordeling = bedsteFordeling(medKamera);
  for (const [n, p] of medKamera.entries()) {
    const i = fordeling ? fordeling[n] : vaelg(p);
    if (i >= 0) {
      spor[i].push(p);
      ud.push({ p, venstre: 0, bredde: 0, s: i });
    } else ekstra.push(p);
  }
  const rang = (p: Punkt) => holdRang(p.hold, hold, p.ude);
  const ikkeBooket = efterTid
    .filter((p) => p.status === "ubooket" || p.status === "fravalgt")
    // "Bruger ikke VEO" bagest: den skal ikke tage et kamera fra en kamp uden svar.
    .sort((a, b) => Number(a.status === "fravalgt") - Number(b.status === "fravalgt") || rang(a) - rang(b) || a.fra - b.fra);
  for (const p of ikkeBooket) {
    const i = vaelg(p);
    if (i >= 0) {
      spor[i].push(p);
      ud.push({ p, venstre: 0, bredde: 0, s: i });
    } else ekstra.push(p);
  }
  ekstra.push(...efterTid.filter((p) => p.status === "venteliste"));
  for (const x of ud) {
    if (typeof x.s === "number") {
      x.venstre = x.s * 50;
      x.bredde = 50;
    }
  }
  const udenKamera = ekstra
    .sort((a, b) => a.orden - b.orden || a.fra - b.fra)
    .map((p) => (p.status === "ubooket" ? { ...p, udenPlads: true } : p));
  for (const p of udenKamera) ud.push({ p, venstre: 0, bredde: 0, s: "x" });
  return { ud, udenKamera };
}

const FARVE: Record<Punkt["status"], string> = {
  // Kim 31.12.2026: en farve pr. status. Grøn = booket, gul = mangler svar,
  // grå = bruger ikke VEO. Venteliste (booket, men intet kamera) er blå
  // stiplet. Status står altid også med ord.
  kamera: "border border-green-600 border-l-4 bg-green-100 text-green-950",
  venteliste: "border-2 border-dashed border-blue-500 bg-blue-50 text-blue-950",
  ubooket: "border border-amber-400 border-l-4 bg-amber-50 text-amber-950",
  fravalgt: "border border-slate-300 border-l-4 bg-slate-100 text-slate-500",
};

export function MaglerSvar() {
  return (
    <span className="inline-block rounded border border-amber-400 bg-amber-50 px-1.5 py-px text-[11px] font-bold text-amber-800">
      Mangler svar
    </span>
  );
}

function Maerke({ p }: { p: Punkt }) {
  if (p.status === "kamera")
    return (
      <span className="rounded bg-green-700 px-1 py-px text-[10px] font-bold text-white">
        VEO booket
      </span>
    );
  if (p.status === "venteliste")
    return (
      <span className="rounded bg-blue-100 px-1 py-px text-[10px] font-bold text-blue-800">
        Venteliste {p.nr}
      </span>
    );
  if (p.status === "fravalgt")
    return <span className="text-[10px] font-semibold text-slate-500">Bruger ikke VEO</span>;
  return <MaglerSvar />;
}

// H for hjemme, U for ude (Kim 31.12.2026).
function HU({ ude }: { ude: boolean }) {
  return (
    <span
      title={ude ? "Udekamp" : "Hjemmekamp"}
      className={`ml-0.5 inline-block rounded px-1 text-[10px] font-bold leading-[14px] ${ude ? "bg-slate-700 text-white" : "bg-white text-slate-800 ring-1 ring-slate-400"}`}
    >
      {ude ? "U" : "H"}
    </span>
  );
}

function Indhold({ p, lille }: { p: Punkt; lille?: boolean }) {
  // Lille: kalenderens blokke. Hold og tid på én linje hver, modstander og status
  // brydes over flere linjer, så de kan læses. Resten står i blokkens titel.
  if (lille)
    return (
      <>
        <span className="block font-bold leading-tight">
          {p.hold} <HU ude={p.ude} />
        </span>
        <span className="block break-words leading-tight">{p.modstander}</span>
        <span className="block whitespace-nowrap tabular-nums opacity-80">{p.kampKl}</span>
        <span
          className={`block leading-tight font-semibold ${p.status === "kamera" ? "text-green-800" : p.status === "ubooket" ? "text-amber-700" : p.status === "venteliste" ? "text-blue-700" : ""}`}
        >
          {p.status === "kamera"
            ? "Booket"
            : p.status === "ubooket"
              ? p.udenPlads
                ? "Mangler svar · intet kamera ledigt"
                : "Mangler svar"
              : p.status === "fravalgt"
                ? "Bruger ikke VEO"
                : `Venteliste ${p.nr}`}
        </span>
      </>
    );
  return (
    <>
      <span className="block font-bold">
        Kl. {p.kampKl} · {p.hold} <HU ude={p.ude} />
      </span>
      <span className="block">
        mod {p.modstander} · {p.ude ? "ude" : "hjemme"}
      </span>
      {p.kameraKl && (
        <span className="block opacity-80">Kamera {p.kameraKl}</span>
      )}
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
  kameraTid: kt = STANDARD_KAMERATID,
}: Props) {
  const kampSlut = (k: KalenderKamp) => kampSlutMin(k);
  // Den dag, hvis liste "uden kamera" er foldet ud.
  const [aaben, setAaben] = useState<string | null>(null);

  const dage = datoer.map((dato) => {
    const dag = bookinger.filter((b) => b.dato === dato);
    const st = pladser(dag, hold, fristDage);
    const punkter: Punkt[] = dag.map((b) => {
      const p = st.get(b.id);
      const nr = p?.venteliste ? p.nr : null;
      const ude = b.sted === "ude";
      const kampFra = b.kampStart ? b.kampStart : b.start;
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
      for (const k of kampe.filter((k) => k.dato === dato)) {
        // "Bruger ikke VEO" fylder kun kampen. Mangler svar fylder kameraets tid.
        const res = k.fravalgt ? null : beregnKameraTid(k.sted, k.kl, klampet(kampSlut(k)), kt);
        punkter.push({
          noegle: k.id,
          fra: res ? minutter(res.start) : minutter(k.kl),
          til: res ? minutter(res.slut) : kampSlut(k),
          hold: k.hold,
          modstander: k.modstander,
          sted: k.sted,
          kampKl: visKl(k.kl),
          orden: minutter(k.kl),
          kameraKl: res && (res.start !== k.kl || res.slut !== klampet(kampSlut(k))) ? `${visKl(res.start)}–${visKl(res.slut)}` : null,
          status: k.fravalgt ? "fravalgt" : "ubooket",
          nr: null,
          ude: k.sted === "ude",
          titel: k.fravalgt
            ? `Bruger ikke VEO: ${k.hold} mod ${k.modstander} (${k.sted}) kl. ${visKl(k.kl)}${k.fravalgtAf ? `, valgt af ${k.fravalgtAf}` : ""}. Tryk for at ændre.`
            : `Mangler svar: ${k.hold} mod ${k.modstander} (${k.sted}) kl. ${visKl(k.kl)}. Tryk for at booke eller vælge VEO fra.`,
          tryk: () => vaelgKamp(k),
        });
      }
    return { dato, punkter };
  });

  const alle = dage.flatMap((d) => d.punkter);
  const lo = Math.min(8 * 60, ...alle.map((p) => Math.floor(p.fra / 60) * 60));
  const hi = Math.max(22 * 60, ...alle.map((p) => Math.ceil(p.til / 60) * 60));
  // 48 px pr. time: en time har plads til hold, modstander og tid.
  const PX = 48 / 60;
  const top = (m: number) => (m - lo) * PX;
  const hoejde = (hi - lo) * PX;
  const timer: number[] = [];
  for (let m = lo; m < hi; m += 60) timer.push(m);

  const knap = (
    p: Punkt,
    klasse: string,
    stil: React.CSSProperties | undefined,
    lille?: boolean,
  ) =>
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
        <span className="block text-[11px]! leading-[14px]!">
          <Indhold p={p} lille={lille} />
        </span>
      </button>
    ) : (
      <div key={p.noegle} title={p.titel} style={stil} className={klasse}>
        <span className="block text-[11px] leading-[14px]">
          <Indhold p={p} lille={lille} />
        </span>
        <span className="sr-only">{p.titel}</span>
      </div>
    );

  const dagHoved = (dato: string, klasse: string) => {
    const erIDag = dato === iDag;
    const etiket = (
      <>
        <span
          className={`block text-[11px] font-bold uppercase tracking-wide ${erIDag ? "text-red-700" : "text-slate-600"}`}
        >
          {dagNavn(dato)}
        </span>
        <span className="block text-xs font-semibold text-slate-950">
          {dagTal(dato)}
        </span>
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
      {/* Forklaring af farverne øverst, for alle (Kim 31.12.2026). */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-slate-200 px-3 py-2.5 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-l-4 border-green-600 bg-green-100" />
          Grøn: VEO booket
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border-2 border-dashed border-blue-500 bg-blue-50" />
          Blå stiplet: venteliste, intet kamera endnu
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-l-4 border-amber-400 bg-amber-50" />
          Gul: mangler svar
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-l-4 border-slate-300 bg-slate-100" />
          Grå: bruger ikke VEO
        </span>
        <span className="flex items-center gap-1.5">
          <HU ude={false} /> hjemme
          <HU ude /> ude
        </span>
      </div>
      {/* Telefon: dag for dag. Dage uden noget samles i én smal linje, og
          hver booking viser, om den har VEO 1 eller VEO 2. */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {(() => {
          const rk: ({ tom: string[] } | { dato: string; punkter: Punkt[] })[] = [];
          for (const d of dage) {
            const sidste = rk[rk.length - 1];
            if (d.punkter.length === 0) {
              if (sidste && "tom" in sidste) sidste.tom.push(d.dato);
              else rk.push({ tom: [d.dato] });
            } else rk.push(d);
          }
          return rk.map((r) => {
            if ("tom" in r)
              return (
                <li key={r.tom[0]} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5">
                  {r.tom.map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={!vaelgDag}
                      onClick={() => vaelgDag?.(d)}
                      className={`rounded px-1 text-[11px]! font-semibold! ${d === iDag ? "text-red-700" : "text-slate-500"} enabled:hover:bg-slate-100`}
                    >
                      {dagNavn(d)} {dagTal(d)}
                    </button>
                  ))}
                  <span className="text-[11px] text-slate-400">ingen kampe</span>
                </li>
              );
            const spor = new Map(placer(r.punkter, hold).ud.map((x) => [x.p.noegle, x.s]));
            return (
              <li
                key={r.dato}
                className={`flex items-start gap-3 px-3 py-2 ${r.dato === iDag ? "bg-red-50/50" : ""}`}
              >
                {dagHoved(r.dato, "w-12 shrink-0 rounded py-1 text-left")}
                <div className="min-w-0 flex-1 space-y-1.5">
                  {[...r.punkter]
                    .sort((a, b) => a.orden - b.orden || a.fra - b.fra)
                    .map((p) => {
                      const s = spor.get(p.noegle);
                      return (
                        <div key={p.noegle} className="flex items-stretch gap-1.5">
                          {knap(p, `block min-w-0 flex-1 rounded-md px-2 py-1.5 text-xs ${FARVE[p.status]}`, undefined)}
                          {p.status === "kamera" && typeof s === "number" && (
                            <span className="flex w-11 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white">
                              <VeoNr nr={s + 1} />
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </li>
            );
          });
        })()}
      </ul>

      {/* Skærm: dage hen ad, tider ned ad, og hver dag delt i kamera 1 og 2. */}
      <div className="hidden md:block">
        <div className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))] border-b-2 border-slate-400">
          <span />
          {dage.map(({ dato, punkter }, i) => {
            const pl = placer(punkter, hold);
            const uk = pl.udenKamera;
            const vente = uk.some((p) => p.status === "venteliste");
            return (
              <div
                key={dato}
                className={`relative flex flex-col border-l-2 border-slate-400 ${dato === iDag ? "bg-red-50" : i % 2 ? "bg-slate-100" : "bg-white"}`}
              >
                {dagHoved(dato, "w-full px-1 pt-2 pb-1 text-center")}
                {/* Altid kun VEO 1 og 2. Det, der ikke har et kamera, ligger i
                    et lille felt, der foldes ud. Blåt, hvis nogen står på venteliste. */}
                <div className="flex-1 px-1">
                  {uk.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAaben(aaben === dato ? null : dato)}
                      aria-expanded={aaben === dato}
                      className={`mb-1 w-full rounded px-1 py-0.5 text-[10px]! font-bold! leading-tight ${vente ? "border border-dashed border-blue-500 bg-blue-50 text-blue-800" : "border border-amber-400 bg-amber-50 text-amber-800"}`}
                    >
                      +{uk.length} uden kamera
                    </button>
                  )}
                </div>
                {aaben === dato && uk.length > 0 && (
                  <>
                    <button
                      type="button"
                      aria-label="Luk"
                      className="fixed inset-0 z-20 cursor-default"
                      onClick={() => setAaben(null)}
                    />
                    <div
                      className={`absolute top-full z-30 mt-1 w-64 space-y-1.5 rounded-lg border border-slate-200 bg-white p-2 text-left shadow-lg ${i >= 4 ? "right-0" : "left-0"}`}
                    >
                      <p className="text-[11px] font-bold text-slate-700">
                        Uden kamera {dagNavn(dato).toLowerCase()} {dagTal(dato)}
                      </p>
                      {uk.map((p) =>
                        knap(
                          p.tryk ? { ...p, tryk: () => { setAaben(null); p.tryk!(); } } : p,
                          `block w-full rounded-md px-2 py-1.5 text-xs ${FARVE[p.status]}`,
                          undefined,
                        ),
                      )}
                    </div>
                  </>
                )}
                <div className="flex text-center text-[10px] font-semibold text-slate-500">
                  <span className="w-1/2 py-0.5">
                    <VeoNr nr={1} />
                  </span>
                  <span className="w-1/2 border-l border-dashed border-slate-300 py-0.5">
                    <VeoNr nr={2} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))]">
          <div className="relative" style={{ height: hoejde }}>
            {timer.map((m) => (
              <span
                key={m}
                style={{ top: top(m) }}
                className="absolute right-1.5 mt-0.5 text-[10px] font-medium tabular-nums text-slate-400"
              >
                {String(m / 60).padStart(2, "0")}
              </span>
            ))}
          </div>
          {dage.map(({ dato, punkter }, i) => (
            <div
              key={dato}
              className={`relative border-l-2 border-slate-400 ${dato === iDag ? "bg-red-50/60" : i % 2 ? "bg-slate-100/70" : "bg-white"}`}
              style={{ height: hoejde }}
            >
              {timer.map((m) => (
                <div
                  key={m}
                  className="absolute inset-x-0 border-t border-slate-100"
                  style={{ top: top(m) }}
                />
              ))}
              <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-slate-300" />
              {placer(punkter, hold).ud.filter((x) => typeof x.s === "number").map(({ p, venstre, bredde }) =>
                knap(
                  p,
                  `absolute overflow-hidden rounded px-1 py-0.5 ${FARVE[p.status]}`,
                  {
                    top: top(p.fra) + 1,
                    height: Math.max(30, (p.til - p.fra) * PX - 2),
                    left: `calc(${venstre}% + 2px)`,
                    width: `calc(${bredde}% - 4px)`,
                  },
                  true,
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
