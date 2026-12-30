"use client";

import { kampLaengde, pladser, minutter, visKl, type KalenderKamp, type VeoBooking } from "@/features/veobooking/koe";
import { dagNavn, dagTal } from "@/features/lokalebooking/uge";

// Ugens syv dage med kameraerne som spor. Fyldte bjælker har et kamera, stiplede
// står på venteliste.

type Props = {
  datoer: string[];
  bookinger: VeoBooking[];
  iDag: string;
  hold: readonly string[];
  fristDage: number;
  // Udeladt i den offentlige kalender: så er bjælkerne ikke til at trykke på.
  vaelgBooking?: (b: VeoBooking) => void;
  vaelgDag?: (dato: string) => void;
  // Kampe fra DBU, der ikke er booket. Et tryk fylder formularen ud.
  kampe?: KalenderKamp[];
  vaelgKamp?: (k: KalenderKamp) => void;
};

function beskrivelse(b: VeoBooking, venteliste: number | null): string {
  const kamp =
    b.sted === "ude" && b.kampStart && b.kampSlut
      ? `, kamp kl. ${visKl(b.kampStart)}–${visKl(b.kampSlut)}`
      : "";
  const kamera = b.sted === "ude" ? "kamera " : "";
  const status = venteliste ? `venteliste nr. ${venteliste}` : "har et kamera";
  const kontakt = b.navn ? `. ${b.navn}, ${b.mobil}` : "";
  return `${b.hold} mod ${b.modstander} (${b.sted}), ${kamera}kl. ${visKl(b.start)}–${visKl(b.slut)}${kamp}, ${status}${kontakt}`;
}

export default function UgePlan({ datoer, bookinger, iDag, hold, fristDage, vaelgBooking, vaelgDag, kampe = [], vaelgKamp }: Props) {
  const iUgen = bookinger.filter((b) => datoer.includes(b.dato));
  const kampeIUgen = vaelgKamp ? kampe.filter((k) => datoer.includes(k.dato)) : [];
  const kampSlut = (k: KalenderKamp) => Math.min(24 * 60, minutter(k.kl) + kampLaengde(k.hold));
  const lo = Math.min(
    8 * 60,
    ...iUgen.map((b) => Math.floor(minutter(b.start) / 60) * 60),
    ...kampeIUgen.map((k) => Math.floor(minutter(k.kl) / 60) * 60)
  );
  const hi = Math.max(
    22 * 60,
    ...iUgen.map((b) => Math.ceil(minutter(b.slut) / 60) * 60),
    ...kampeIUgen.map((k) => Math.ceil(kampSlut(k) / 60) * 60)
  );
  const pc = (m: number) => ((m - lo) / (hi - lo)) * 100;

  const timer: number[] = [];
  for (let m = Math.ceil(lo / 120) * 120; m <= hi; m += 120) timer.push(m);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="grid grid-cols-[56px_minmax(0,1fr)] gap-2 border-b border-slate-200 px-3 pb-1 pt-3 sm:grid-cols-[72px_minmax(0,1fr)]">
        <span />
        <div className="relative h-4">
          {timer.map((m) => (
            <span
              key={m}
              style={{ left: `${Math.min(97, Math.max(3, pc(m)))}%` }}
              className="absolute -translate-x-1/2 text-[10px] font-medium tabular-nums text-slate-500"
            >
              {m / 60}
            </span>
          ))}
        </div>
      </div>

      {datoer.map((dato) => {
        const dag = iUgen.filter((b) => b.dato === dato).sort((a, b) => (a.start < b.start ? -1 : 1));
        const st = pladser(dag, hold, fristDage);
        const spor: VeoBooking[][] = [[], []];
        const koe: VeoBooking[][] = [];
        for (const b of dag) {
          if (st.get(b.id)?.venteliste) {
            koe.push([b]);
            continue;
          }
          const ledig = spor.find((l) => !l.length || l[l.length - 1].slut <= b.start);
          if (ledig) ledig.push(b);
          else spor.push([b]);
        }
        const alle = [...spor, ...koe];
        const erIDag = dato === iDag;

        const dagEtiket = (
          <>
            <span
              className={`block text-[11px] font-bold uppercase tracking-wide ${
                erIDag ? "text-red-700" : "text-slate-600"
              }`}
            >
              {dagNavn(dato)}
            </span>
            <span className="block text-xs font-semibold text-slate-950">{dagTal(dato)}</span>
          </>
        );

        return (
          <div
            key={dato}
            className={`grid grid-cols-[56px_minmax(0,1fr)] items-center gap-2 border-b border-slate-100 px-3 py-1.5 last:border-b-0 sm:grid-cols-[72px_minmax(0,1fr)] ${
              erIDag ? "bg-red-50/60" : ""
            }`}
          >
            {vaelgDag ? (
              <button
                type="button"
                onClick={() => vaelgDag(dato)}
                className="rounded-md px-1 py-1 text-left hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                aria-label={`Vælg ${dagNavn(dato)} ${dagTal(dato)} i formularen`}
              >
                {dagEtiket}
              </button>
            ) : (
              <div className="px-1 py-1">{dagEtiket}</div>
            )}

            <div className="grid gap-1">
              {alle.map((l, i) => {
                const erKoe = i >= spor.length;
                return (
                  <div
                    key={i}
                    className={`relative h-7 overflow-hidden rounded ${
                      erKoe ? "border border-dashed border-slate-200" : "bg-slate-100"
                    }`}
                  >
                    {l.map((b) => {
                      const p = st.get(b.id);
                      const nr = p?.venteliste ? p.nr : null;
                      const tekst = beskrivelse(b, nr);
                      const venstre = pc(minutter(b.start));
                      const bredde = pc(minutter(b.slut)) - venstre;
                      const farve = nr
                        ? "border-2 border-dashed border-red-700 bg-white text-slate-900"
                        : b.sted === "ude"
                          ? "bg-slate-700 text-white"
                          : "bg-red-700 text-white";
                      const indhold = (
                        <span className="block truncate text-[11px] font-semibold leading-7">
                          {b.hold}
                          <span className="hidden font-normal sm:inline"> – {b.modstander}</span>
                          {nr ? <span className="font-bold text-red-700"> · Venteliste {nr}</span> : null}
                        </span>
                      );
                      const klasse = `absolute top-0 h-full rounded px-1.5 text-left ${farve}`;
                      const stil = { left: `${venstre}%`, width: `${bredde}%` };
                      return vaelgBooking ? (
                        <button
                          key={b.id}
                          type="button"
                          title={tekst}
                          aria-label={`${tekst}. Tryk for at rette.`}
                          onClick={() => vaelgBooking(b)}
                          style={stil}
                          className={`${klasse} cursor-pointer hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-1`}
                        >
                          {indhold}
                        </button>
                      ) : (
                        <div key={b.id} title={tekst} style={stil} className={klasse}>
                          {indhold}
                          <span className="sr-only">{tekst}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
              {kampeIUgen
                .filter((k) => k.dato === dato)
                .map((k) => {
                  const venstre = pc(minutter(k.kl));
                  const bredde = Math.max(pc(kampSlut(k)) - venstre, 14);
                  return (
                    <div key={k.id} className="relative h-7">
                      <button
                        type="button"
                        onClick={() => vaelgKamp?.(k)}
                        title={`Ikke booket: ${k.hold} mod ${k.modstander} (${k.sted}) kl. ${visKl(k.kl)}. Tryk for at booke.`}
                        style={{ left: `${Math.min(venstre, 100 - bredde)}%`, width: `${bredde}%` }}
                        className="absolute top-0 flex h-full items-center gap-1.5 overflow-hidden rounded border border-slate-300 bg-slate-50 px-1.5 text-left text-[11px] text-slate-500 hover:border-slate-500 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                      >
                        <span className="truncate">
                          <span className="font-semibold">Ikke booket</span> · {visKl(k.kl)} {k.hold}
                          <span className="hidden sm:inline"> – {k.modstander}</span>
                        </span>
                        <span className="ml-auto shrink-0 rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Book
                        </span>
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 px-3 py-2.5 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-red-700" />
          Hjemmekamp
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-slate-700" />
          Udekamp inkl. transport
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border-2 border-dashed border-red-700 bg-white" />
          Venteliste, intet kamera endnu
        </span>
        {kampeIUgen.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-slate-300 bg-slate-50" />
            Kamp fra DBU, ikke booket
          </span>
        )}
      </div>
    </div>
  );
}
