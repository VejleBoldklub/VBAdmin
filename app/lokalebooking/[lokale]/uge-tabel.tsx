"use client";

import {
  tilSegmenter,
  type DagBooking,
  type Slot,
  type SlotStatus,
} from "@/features/lokalebooking/gitter";
import { minutterTilKlokke, SNAP } from "@/features/lokalebooking/regler";
import { dagNavn, dagTal } from "@/features/lokalebooking/uge";

// Ugens syv søjler med kvarterer.
//
// Kvartererne kommer færdigudregnet fra serveren, se gitter.ts. Denne fil tegner
// dem og holder styr på, hvad brugeren har valgt — ingen tidsregning.

const SLOT_H = 12; // px pr. kvarter. 56 kvarterer (08.00–22.00) bliver 672 px.

type UgeTabelProps = {
  datoer: string[];
  slots: Slot[][];
  iDag: string;
  valgt: { dato: string; start: number; slut: number } | null;
  vaelg: (dato: string, start: number) => void;
  // Åbner annulleringen af en kommende booking. Den, der har booket, bekræfter
  // med sin mail i dialogen — se aflys-dialog.tsx.
  aabnBooking: (booking: DagBooking) => void;
};

const BLOK: Record<Exclude<SlotStatus, "ledig">, { klasse: string; tekst: string }> = {
  optaget: {
    klasse: "bg-slate-700 text-white",
    tekst: "Optaget",
  },
  // Rødtonet, ikke grå: en afventende booking holder tiden, men er ikke afgjort.
  // Den skal kunne skelnes fra både en bekræftet booking og fra lukket tid.
  afventer: {
    klasse: "bg-red-50 text-red-800 ring-1 ring-inset ring-red-200",
    tekst: "Afventer",
  },
  fortid: {
    klasse: "bg-slate-100 text-slate-400",
    tekst: "",
  },
  lukket: {
    klasse: "bg-slate-50 text-slate-400",
    tekst: "",
  },
};

export default function UgeTabel({
  datoer,
  slots,
  iDag,
  valgt,
  vaelg,
  aabnBooking,
}: UgeTabelProps) {
  // Klokkesøjlen følger lokalets gitter. Alle dage har samme kvarterer, så den
  // første dags er nok.
  const timer = (slots[0] ?? []).map((s) => s.fra);

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <div className="grid min-w-[640px] grid-cols-[52px_repeat(7,minmax(76px,1fr))]">
        {/* Overskriftsrække */}
        <div className="sticky left-0 z-20 border-b border-r border-slate-200 bg-white" />
        {datoer.map((dato) => {
          const erIDag = dato === iDag;
          return (
            <div
              key={dato}
              className={`border-b border-r border-slate-200 px-1 py-2 text-center last:border-r-0 ${
                erIDag ? "bg-red-50" : "bg-slate-50"
              }`}
            >
              <p
                className={`text-[11px] font-bold uppercase tracking-wide ${
                  erIDag ? "text-red-700" : "text-slate-600"
                }`}
              >
                {dagNavn(dato)}
              </p>
              <p className="text-xs font-semibold text-slate-950">{dagTal(dato)}</p>
            </div>
          );
        })}

        {/* Klokkesøjlen. Klæber til venstre, så tiderne kan læses, mens der
            scrolles vandret på en telefon. */}
        <div className="sticky left-0 z-10 border-r border-slate-200 bg-white">
          {timer.map((m, i) => (
            <div
              key={m}
              style={{ height: SLOT_H }}
              className={`relative ${m % 60 === 0 ? "border-t border-slate-200" : ""}`}
            >
              {/* Mærkerne er centreret på timestregen. Det første står i
                  stedet lige under stregen: centreret ville dets øverste halvdel
                  ligge under dags-overskriften og blive klippet væk. */}
              {m % 60 === 0 && (
                <span
                  className={`absolute ${
                    i === 0 ? "top-0" : "-top-[7px]"
                  } right-1 bg-white px-0.5 text-[10px] font-medium tabular-nums text-slate-500`}
                >
                  {minutterTilKlokke(m)}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Dagssøjlerne */}
        {datoer.map((dato, dagIndeks) => (
          <div key={dato} className="relative border-r border-slate-200 last:border-r-0">
            {tilSegmenter(slots[dagIndeks]).map((segment) => {
              if (segment.status !== "ledig") {
                const stil = BLOK[segment.status];
                const b = segment.booking;

                // Bookingens oplysninger vises i blokken. Se types.ts om hvorfor
                // de står på en side uden login — det er klubbens beslutning.
                //
                // En søjle er smal, og et kvarter er 12 px høj. Linjerne kommer
                // derfor på efterhånden som blokken har plads: først hvad og
                // hvem, så tidsrummet, så mobilnummeret. Uanset højden står det
                // i title, så det kan læses ved at holde musen stille, og i en
                // skjult linje, så skærmlæsere får det med.
                const tidsrum = `${minutterTilKlokke(segment.fra)}–${minutterTilKlokke(segment.til)}`;

                // E-mailadressen findes ikke her — heller ikke i title. Den
                // hentes slet ikke fra databasen til denne side, se
                // optagethed.ts. At skjule en adresse i en title-attribut ville
                // ikke have hjulpet: den ligger i sidens kildekode og kan læses
                // lige så let som alt andet.
                //
                // Adressen bruges uændret server-side til kvitteringer og til
                // godkendelsesmailen. Den forlader bare aldrig serveren mod
                // browseren.
                const linjer = b
                  ? [
                      b.hold ? `${b.formaal} · ${b.hold}` : b.formaal,
                      b.navn,
                      tidsrum,
                      b.mobil,
                    ]
                  : [];

                // Til skærmlæsere og til title — samme indhold, for der er ikke
                // længere noget, der kun hører det ene sted hjemme.
                const oplaest = b
                  ? [
                      `${stil.tekst}: ${b.formaal}`,
                      b.hold ? `Hold: ${b.hold}` : null,
                      `${b.navn}, ${b.mobil}`,
                      tidsrum,
                    ]
                      .filter(Boolean)
                      .join("\n")
                  : "";

                // Én linje fylder omkring 11 px. Et kvarter er 12, så antallet af
                // kvarterer er nogenlunde antallet af linjer, der er plads til.
                const plads = Math.max(0, segment.antal - 1);

                const indhold = b ? (
                      <>
                        {linjer.slice(0, plads).map((linje, i) => (
                          <span
                            key={linje + i}
                            className={`block truncate ${i === 0 ? "" : "font-normal opacity-90"}`}
                          >
                            {linje}
                          </span>
                        ))}
                        {/* Hele indholdet, også når blokken er for lav til at
                            vise det. Skærmlæsere læser det op; øjet ser det i
                            title. */}
                        <span className="sr-only">{oplaest}</span>
                      </>
                    ) : null;

                const blokKlasse = `overflow-hidden px-1 py-0.5 text-[10px] font-semibold leading-tight ${stil.klasse}`;

                // En kommende booking er en knap, så den, der har booket, kan
                // annullere den. Afholdte bookinger er almindelig tekst.
                if (b?.kanAflyses) {
                  return (
                    <button
                      key={segment.fra}
                      type="button"
                      onClick={() => aabnBooking(b)}
                      title={`${oplaest}\nKlik for at annullere`}
                      style={{ height: segment.antal * SLOT_H }}
                      className={`block w-full cursor-pointer border-0 text-left hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700 ${blokKlasse}`}
                    >
                      {/* Skriftstørrelsen sættes på et indre element. globals.css
                          giver button "font: inherit" uden for Tailwinds lag, og
                          den regel vinder over text-[10px] på selve knappen. */}
                      <span className="block text-[10px] font-semibold leading-tight">
                        {indhold}
                        <span className="sr-only">. Klik for at annullere bookingen.</span>
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={segment.fra}
                    title={oplaest || undefined}
                    style={{ height: segment.antal * SLOT_H }}
                    className={blokKlasse}
                  >
                    {indhold}
                  </div>
                );
              }

              // Ledige kvarterer er hver sin knap, så et tidsrum kan vælges med
              // både mus og tastatur. Derfor slås de ikke sammen som de øvrige.
              return Array.from({ length: segment.antal }, (_, i) => {
                const m = segment.fra + i * SNAP;
                const erValgt =
                  valgt !== null && valgt.dato === dato && m >= valgt.start && m < valgt.slut;

                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => vaelg(dato, m)}
                    aria-pressed={erValgt}
                    aria-label={`Vælg ${dagNavn(dato)} ${dagTal(dato)} kl. ${minutterTilKlokke(m)}`}
                    style={{ height: SLOT_H }}
                    className={`block w-full cursor-pointer border-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700 ${
                      erValgt ? "bg-red-700" : "bg-white hover:bg-red-100"
                    }`}
                  />
                );
              });
            })}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 px-3 py-2.5 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-slate-300 bg-white" />
          Ledig
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-slate-700" />
          Optaget
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-red-50 ring-1 ring-inset ring-red-200" />
          Afventer godkendelse
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-slate-100" />
          Lukket eller passeret
        </span>
      </div>
    </div>
  );
}
