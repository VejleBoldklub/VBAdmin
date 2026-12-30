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

// Ugens syv dage hen ad og tiden ned ad, med kameraerne som spor. Fyldte
// bjælker har et kamera, stiplede står på venteliste, hvide er DBU-kampe, der
// ikke er booket. På en telefon kan kalenderen rulles sidelæns.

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
  const iUgen = bookinger.filter((b) => datoer.includes(b.dato));
  const kampeIUgen = vaelgKamp
    ? kampe.filter((k) => datoer.includes(k.dato))
    : [];
  const kampSlut = (k: KalenderKamp) =>
    Math.min(24 * 60, minutter(k.kl) + kampLaengde(k.hold));
  const lo = Math.min(
    8 * 60,
    ...iUgen.map((b) => Math.floor(minutter(b.start) / 60) * 60),
    ...kampeIUgen.map((k) => Math.floor(minutter(k.kl) / 60) * 60),
  );
  const hi = Math.max(
    22 * 60,
    ...iUgen.map((b) => Math.ceil(minutter(b.slut) / 60) * 60),
    ...kampeIUgen.map((k) => Math.ceil(kampSlut(k) / 60) * 60),
  );
  // Dage hen ad, tider ned ad. 40 px pr. time.
  const PX = 40 / 60;
  const top = (m: number) => (m - lo) * PX;
  const hoejde = (hi - lo) * PX;
  const timer: number[] = [];
  for (let m = lo; m < hi; m += 60) timer.push(m);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[40px_repeat(7,minmax(0,1fr))] border-b border-slate-200">
            <span />
            {datoer.map((dato) => {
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
                  className={`border-l border-slate-100 px-1 py-2 text-center hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700 ${erIDag ? "bg-red-50/60" : ""}`}
                  aria-label={`Ny booking ${dagNavn(dato)} ${dagTal(dato)}`}
                >
                  {etiket}
                </button>
              ) : (
                <div
                  key={dato}
                  className={`border-l border-slate-100 px-1 py-2 text-center ${erIDag ? "bg-red-50/60" : ""}`}
                >
                  {etiket}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-[40px_repeat(7,minmax(0,1fr))]">
            <div className="relative" style={{ height: hoejde }}>
              {timer.map((m) => (
                <span
                  key={m}
                  style={{ top: top(m) }}
                  className="absolute right-1.5 -translate-y-1/2 text-[10px] font-medium tabular-nums text-slate-500 first:translate-y-0"
                >
                  {String(m / 60).padStart(2, "0")}
                </span>
              ))}
            </div>

            {datoer.map((dato) => {
              const dag = iUgen
                .filter((b) => b.dato === dato)
                .sort((a, b) => (a.start < b.start ? -1 : 1));
              const st = pladser(dag, hold, fristDage);
              const spor: VeoBooking[][] = [[], []];
              const koe: VeoBooking[][] = [];
              for (const b of dag) {
                if (st.get(b.id)?.venteliste) {
                  const l = koe.find((x) => x[x.length - 1].slut <= b.start);
                  if (l) l.push(b);
                  else koe.push([b]);
                  continue;
                }
                const ledig = spor.find(
                  (l) => !l.length || l[l.length - 1].slut <= b.start,
                );
                if (ledig) ledig.push(b);
                else spor.push([b]);
              }
              const dagKampe = kampeIUgen.filter((k) => k.dato === dato);
              // En kamp uden bookinger ved siden af fylder hele dagens bredde. Ligger
              // den oven i en booking, får den sit eget spor ved siden af kameraerne.
              const overlapper = (k: KalenderKamp) =>
                dag.some(
                  (b) =>
                    minutter(b.start) < kampSlut(k) &&
                    minutter(b.slut) > minutter(k.kl),
                );
              const laeg = (liste: KalenderKamp[]) => {
                const ud: KalenderKamp[][] = [];
                for (const k of [...liste].sort((a, b) =>
                  a.kl < b.kl ? -1 : 1,
                )) {
                  const l = ud.find(
                    (x) => kampSlut(x[x.length - 1]) <= minutter(k.kl),
                  );
                  if (l) l.push(k);
                  else ud.push([k]);
                }
                return ud;
              };
              const kampSpor = laeg(dagKampe.filter(overlapper));
              const friSpor = laeg(dagKampe.filter((k) => !overlapper(k)));
              const spor2 = [...spor, ...koe];
              const antal = spor2.length + kampSpor.length;
              const bredde = 100 / antal;
              const friBredde = 100 / Math.max(1, friSpor.length);
              const kampe2 = [
                ...kampSpor.flatMap((l, j) =>
                  l.map((k) => ({
                    k,
                    venstre: (spor2.length + j) * bredde,
                    b: bredde,
                  })),
                ),
                ...friSpor.flatMap((l, j) =>
                  l.map((k) => ({ k, venstre: j * friBredde, b: friBredde })),
                ),
              ];
              const erIDag = dato === iDag;

              return (
                <div
                  key={dato}
                  className={`relative border-l border-slate-100 ${erIDag ? "bg-red-50/40" : ""}`}
                  style={{ height: hoejde }}
                >
                  {timer.map((m) => (
                    <div
                      key={m}
                      className="absolute inset-x-0 border-t border-slate-100"
                      style={{ top: top(m) }}
                    />
                  ))}
                  {/* De to kameraer som svage spor i baggrunden. */}
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="absolute inset-y-0 bg-slate-50"
                      style={{
                        left: `calc(${i * bredde}% + 1px)`,
                        width: `calc(${bredde}% - 2px)`,
                      }}
                    />
                  ))}

                  {spor2.map((l, i) =>
                    l.map((b) => {
                      const p = st.get(b.id);
                      const nr = p?.venteliste ? p.nr : null;
                      const tekst = beskrivelse(b, nr);
                      const farve = nr
                        ? "border-2 border-dashed border-red-700 bg-white text-slate-900"
                        : b.sted === "ude"
                          ? "bg-slate-700 text-white"
                          : "bg-red-700 text-white";
                      const stil = {
                        top: top(minutter(b.start)),
                        height: Math.max(
                          18,
                          (minutter(b.slut) - minutter(b.start)) * PX,
                        ),
                        left: `calc(${i * bredde}% + 1px)`,
                        width: `calc(${bredde}% - 2px)`,
                      };
                      const indhold = (
                        <span className="block overflow-hidden text-[10px] font-semibold leading-tight">
                          <span className="block truncate">{b.hold}</span>
                          <span className="block truncate font-normal opacity-90">
                            {visKl(b.start)}
                          </span>
                          {nr ? (
                            <span className="block truncate font-bold text-red-700">
                              Vente {nr}
                            </span>
                          ) : null}
                        </span>
                      );
                      const klasse = `absolute overflow-hidden rounded px-1 py-0.5 text-left ${farve}`;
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
                        <div
                          key={b.id}
                          title={tekst}
                          style={stil}
                          className={klasse}
                        >
                          {indhold}
                          <span className="sr-only">{tekst}</span>
                        </div>
                      );
                    }),
                  )}

                  {kampe2.map(({ k, venstre, b: kb }) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => vaelgKamp?.(k)}
                      title={`Ikke booket: ${k.hold} mod ${k.modstander} (${k.sted}) kl. ${visKl(k.kl)}. Tryk for at booke.`}
                      style={{
                        top: top(minutter(k.kl)),
                        height: Math.max(
                          48,
                          (kampSlut(k) - minutter(k.kl)) * PX,
                        ),
                        left: `calc(${venstre}% + 1px)`,
                        width: `calc(${kb}% - 2px)`,
                      }}
                      className="absolute flex flex-col overflow-hidden rounded border border-slate-300 bg-white px-1 py-0.5 text-left text-[10px] leading-tight text-slate-500 hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                    >
                      <span className="block truncate font-semibold">
                        Ikke booket
                      </span>
                      <span className="block truncate">
                        {visKl(k.kl)} {k.hold}
                      </span>
                      <span className="block truncate">{k.modstander}</span>
                      <span className="mt-auto self-start rounded bg-slate-700 px-1 py-px text-[9px] font-bold text-white">
                        Book
                      </span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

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
