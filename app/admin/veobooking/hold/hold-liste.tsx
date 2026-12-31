"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  pladser,
  rangListe,
  udeNoegle,
  visKl,
  type VeoBooking,
} from "@/features/veobooking/koe";
import type { HoldRaekke } from "@/features/veobooking/data";
import type { Ansvarlig } from "@/features/veobooking/traener";
import { gemVeoHold } from "../actions";
import { AnsvarligForm, AnsvarligeChips } from "./ansvarlige";

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-40";
const FELT =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

// Hvem der får eller mister et kamera, hvis listen gemmes: kommende bookinger
// regnet ud med den gemte og den nye fortrinsliste.
function skift(
  bookinger: VeoBooking[],
  r0: string[],
  r1: string[],
  fristDage: number,
) {
  const mister: VeoBooking[] = [];
  const faar: VeoBooking[] = [];
  const dage = new Map<string, VeoBooking[]>();
  for (const b of bookinger) dage.set(b.dato, [...(dage.get(b.dato) ?? []), b]);
  for (const dag of dage.values()) {
    const p0 = pladser(dag, r0, fristDage);
    const p1 = pladser(dag, r1, fristDage);
    for (const b of dag) {
      const v0 = p0.get(b.id)!.venteliste;
      const v1 = p1.get(b.id)!.venteliste;
      if (!v0 && v1) mister.push(b);
      if (v0 && !v1) faar.push(b);
    }
  }
  return { mister, faar };
}

// Listen med linjen på plads fra flyttet til plads til.
function flyttet(l: string[], fra: number, til: number): string[] {
  const n = [...l];
  const [k] = n.splice(fra, 1);
  n.splice(til, 0, k);
  return n;
}

// Nøgle for formularen til en ansvarlig for alle hold.
const ALLE = "*alle*";

const KORT = new Intl.DateTimeFormat("da-DK", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const hvad = (b: VeoBooking) =>
  `${b.hold} (${b.sted === "ude" ? "U" : "H"}) ${KORT.format(new Date(`${b.dato}T00:00:00Z`))} kl. ${visKl(b.start)}`;

export default function HoldListe({
  start,
  ansvarlige,
  bookinger = [],
  fristDage = 4,
}: {
  start: HoldRaekke[];
  ansvarlige: Ansvarlig[];
  bookinger?: VeoBooking[];
  fristDage?: number;
}) {
  // Åben formular for en ansvarlig: under hvilket hold, og hvem (eller ny).
  const [aaben, setAaben] = useState<{
    hold: string;
    a: Ansvarlig | null;
  } | null>(null);
  const gemte = start.map((h) => h.navn);
  const startPrio = useMemo(() => rangListe(start), [start]);
  const [hold, setHold] = useState(start);
  const [prio, setPrio] = useState(startPrio);
  // Træk: fra hvilken plads, og hvor linjen lander, hvis den slippes nu.
  const [traek, setTraek] = useState<{ fra: number; til: number } | null>(null);
  const raekker = useRef<(HTMLLIElement | null)[]>([]);
  const [nyt, setNyt] = useState("");
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(
    null,
  );
  const [venter, gem] = useTransition();

  const aendret =
    JSON.stringify(hold) !== JSON.stringify(start) ||
    JSON.stringify(prio) !== JSON.stringify(startPrio);
  const virkning = useMemo(
    () =>
      JSON.stringify(prio) !== JSON.stringify(startPrio)
        ? skift(bookinger, startPrio, prio, fristDage)
        : { mister: [], faar: [] },
    [bookinger, startPrio, prio, fristDage],
  );

  const opdater = (n: HoldRaekke[], p = prio) => {
    setHold(n);
    setPrio(p);
    setBesked(null);
  };

  // Flyt en linje i prioriteringen fra plads i til plads j.
  const flyt = (i: number, j: number) => {
    if (j < 0 || j >= prio.length || i === j) return;
    const n = [...prio];
    const [k] = n.splice(i, 1);
    n.splice(j, 0, k);
    setPrio(n);
    setBesked(null);
  };

  const tilfoej = (e: React.FormEvent) => {
    e.preventDefault();
    const navn = nyt.trim().replace(/\s+/g, " ");
    if (!navn) return;
    if (hold.some((h) => h.navn.toLowerCase() === navn.toLowerCase()))
      return setBesked({
        ok: false,
        tekst: `${navn} står allerede på listen.`,
      });
    // Et nyt hold kommer bagerst, både hjemme og ude.
    opdater(
      [
        ...hold,
        {
          navn,
          visKampe: false,
          udeTaeller: true,
          rangHjemme: null,
          rangUde: null,
        },
      ],
      [...prio, navn, udeNoegle(navn)],
    );
    setNyt("");
  };

  return (
    <div>
      {/* Ansvarlige for alle hold står ét sted, ikke på hver linje. De kan
          booke for alle hold, men et hold uden egen ansvarlig vises stadig sådan,
          og mails om holdets konflikter går kun til holdets egne. */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <span className="text-sm font-semibold text-slate-950">
          Ansvarlige for alle hold:
        </span>
        {ansvarlige
          .filter((a) => a.alleHold)
          .map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAaben({ hold: ALLE, a })}
              title={`${a.email}${a.mobil ? ` · ${a.mobil}` : ""}`}
              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs! font-semibold! text-slate-800 hover:bg-slate-200"
            >
              {a.navn}
            </button>
          ))}
        <button
          type="button"
          onClick={() => setAaben({ hold: ALLE, a: null })}
          className="rounded-full px-2 py-0.5 text-xs! font-semibold! text-red-700 hover:bg-red-50"
        >
          + Ansvarlig for alle hold
        </button>
        {aaben?.hold === ALLE && (
          <div className="basis-full">
            <AnsvarligForm
              key={aaben.a?.id ?? "ny-alle"}
              start={aaben.a ?? { hold: [], alleHold: true }}
              hold={gemte}
              alle={ansvarlige}
              luk={() => setAaben(null)}
            />
          </div>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        {/* Prioriteringen: hvert hold hjemme og ude hver for sig (Kim
            31.12.2026). Kun træk og slip (Kim); på touch i håndtaget. */}
        <section aria-labelledby="prio-overskrift">
          <h2
            id="prio-overskrift"
            className="px-3 pb-1 text-xs font-semibold text-slate-500"
          >
            Prioritering
          </h2>
          <p className="px-3 pb-2 text-xs text-slate-500">
            Træk i en linje for at ændre rækkefølgen. På mobil trækker du i prikkerne.
          </p>
          <ol className="select-none divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {(traek ? flyttet(prio, traek.fra, traek.til) : prio).map(
              (k, i) => {
                const ude = k.startsWith("ude:");
                const navn = ude ? k.slice(4) : k;
                const plads = prio.indexOf(k);
                const greb = traek !== null && plads === traek.fra;
                return (
                  <li
                    key={k}
                    ref={(el) => {
                      raekker.current[i] = el;
                    }}
                    onPointerDown={(e) => {
                      // Mus: hele linjen. Touch: kun håndtaget, så siden
                      // stadig kan scrolles med fingeren.
                      if (venter || e.button !== 0) return;
                      const paaGreb = (e.target as HTMLElement).closest(
                        "[data-greb]",
                      );
                      if (e.pointerType !== "mouse" && !paaGreb) return;
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setTraek({ fra: plads, til: plads });
                    }}
                    onPointerMove={(e) => {
                      if (!traek) return;
                      // Landingspladsen: antal andre linjer, hvis midte er over fingeren.
                      let til = 0;
                      raekker.current.forEach((el, j) => {
                        if (!el || j === traek.til) return;
                        const r = el.getBoundingClientRect();
                        if (r.top + r.height / 2 < e.clientY) til++;
                      });
                      if (til !== traek.til) setTraek({ ...traek, til });
                      // Rul siden, når man trækker mod kanten.
                      if (e.clientY < 60) window.scrollBy(0, -12);
                      else if (e.clientY > window.innerHeight - 60)
                        window.scrollBy(0, 12);
                    }}
                    onPointerUp={() => {
                      if (traek) flyt(traek.fra, traek.til);
                      setTraek(null);
                    }}
                    onPointerCancel={() => setTraek(null)}
                    className={`flex cursor-grab items-center gap-2 px-2 py-1.5 ${greb ? "relative z-10 cursor-grabbing bg-red-50 shadow-md ring-2 ring-red-700" : ""}`}
                  >
                    <button
                      type="button"
                      data-greb
                      disabled={venter}
                      onKeyDown={(e) => {
                        // Tastatur: pil op/ned på håndtaget flytter linjen.
                        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                          e.preventDefault();
                          flyt(plads, plads + (e.key === "ArrowUp" ? -1 : 1));
                        }
                      }}
                      aria-label={`Træk ${navn} ${ude ? "ude" : "hjemme"} (pil op/ned flytter)`}
                      className="flex h-8 w-6 shrink-0 touch-none items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                    >
                      <svg
                        width="10"
                        height="16"
                        viewBox="0 0 10 16"
                        aria-hidden="true"
                        fill="currentColor"
                      >
                        <circle cx="2" cy="2" r="1.5" />
                        <circle cx="8" cy="2" r="1.5" />
                        <circle cx="2" cy="8" r="1.5" />
                        <circle cx="8" cy="8" r="1.5" />
                        <circle cx="2" cy="14" r="1.5" />
                        <circle cx="8" cy="14" r="1.5" />
                      </svg>
                    </button>
                    <span className="w-6 text-right text-sm font-bold tabular-nums text-red-700">
                      {i + 1}.
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-slate-950">
                      <span className="font-semibold">{navn}</span>{" "}
                      <span
                        className={`ml-1 inline-block rounded px-1 text-[10px] font-bold leading-[14px] text-white ${ude ? "bg-slate-700" : "bg-red-700"}`}
                      >
                        {ude ? "U" : "H"}
                      </span>{" "}
                      <span className="text-xs text-slate-500">
                        {ude ? "ude" : "hjemme"}
                      </span>
                    </span>
                  </li>
                );
              },
            )}
          </ol>
        </section>

        <section aria-label="Hold">
          <div
            className="hidden gap-3 px-3 pb-1 text-xs font-semibold text-slate-500 md:grid md:grid-cols-[10rem_minmax(0,1fr)_7rem_4.5rem] md:items-center"
            aria-hidden="true"
          >
            <span>Hold</span>
            <span>Ansvarlige</span>
            <span
              className="text-center"
              title="Kampe fra DBUs hjemmeside og Banebooking vises automatisk i kalenderen"
            >
              Vis kampe automatisk
            </span>
            <span />
          </div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {hold.map((h, i) => (
              <li
                key={h.navn}
                className="flex flex-wrap items-center gap-3 px-3 py-2 md:grid md:grid-cols-[10rem_minmax(0,1fr)_7rem_4.5rem] md:items-center"
              >
                <span className="w-40 text-sm font-semibold text-slate-950 md:w-auto">
                  {h.navn}
                </span>
                {gemte.includes(h.navn) ? (
                  <AnsvarligeChips
                    ansvarlige={ansvarlige.filter(
                      (a) => !a.alleHold && a.hold.includes(h.navn),
                    )}
                    alleHold={ansvarlige.filter((a) => a.alleHold)}
                    vaelg={(a) =>
                      setAaben({ hold: a.alleHold ? ALLE : h.navn, a })
                    }
                    ny={() => setAaben({ hold: h.navn, a: null })}
                  />
                ) : (
                  <span className="min-w-0 flex-1 text-xs text-slate-500">
                    Gem holdet først
                  </span>
                )}
                <label
                  className="flex items-center gap-1.5 text-sm text-slate-700 md:justify-center"
                  title="Kampe fra DBUs hjemmeside og Banebooking vises automatisk i kalenderen"
                >
                  <input
                    type="checkbox"
                    checked={h.visKampe}
                    disabled={venter}
                    onChange={(e) =>
                      opdater(
                        hold.map((x, j) =>
                          j === i ? { ...x, visKampe: e.target.checked } : x,
                        ),
                      )
                    }
                    className="h-4 w-4 accent-red-700"
                  />
                  <span className="md:sr-only">Vis kampe automatisk</span>
                </label>
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    className={KNAP}
                    disabled={hold.length === 1 || venter}
                    onClick={() =>
                      opdater(
                        hold.filter((_, j) => j !== i),
                        prio.filter(
                          (k) => k !== h.navn && k !== udeNoegle(h.navn),
                        ),
                      )
                    }
                  >
                    Slet
                  </button>
                </span>
                {aaben?.hold === h.navn && (
                  <div className="basis-full md:col-span-full">
                    <AnsvarligForm
                      key={aaben.a?.id ?? "ny"}
                      start={aaben.a ?? { hold: [h.navn] }}
                      hold={gemte}
                      alle={ansvarlige}
                      luk={() => setAaben(null)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>

          <form onSubmit={tilfoej} className="mt-4 flex gap-2">
            <label htmlFor="nythold" className="sr-only">
              Nyt hold
            </label>
            <input
              id="nythold"
              value={nyt}
              maxLength={40}
              onChange={(e) => setNyt(e.target.value)}
              placeholder="Nyt hold, fx U19 Piger"
              className={`${FELT} flex-1`}
            />
            <button type="submit" className={KNAP} disabled={venter}>
              Opret hold
            </button>
          </form>
        </section>
      </div>

      {(virkning.mister.length > 0 || virkning.faar.length > 0) && (
        <div
          role="status"
          className="mt-5 max-w-2xl rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          <p className="font-semibold">
            Gemmer du, ændres kameraerne for bookinger, der allerede er lavet:
          </p>
          {virkning.mister.length > 0 && (
            <p>
              Mister kameraet og kommer på venteliste:{" "}
              {virkning.mister.map(hvad).join(", ")}.
            </p>
          )}
          {virkning.faar.length > 0 && (
            <p>Får et kamera: {virkning.faar.map(hvad).join(", ")}.</p>
          )}
          <p className="mt-1 text-xs">
            Når du gemmer, får de en mail om det (med kopi til VEO-mailen):{" "}
            {[...virkning.mister, ...virkning.faar]
              .map((b) => b.hold)
              .filter((h, i, l) => l.indexOf(h) === i)
              .join(", ")}
            .
          </p>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!aendret || venter}
          onClick={() =>
            gem(async () => {
              const s = await gemVeoHold({ hold, prioritet: prio });
              setBesked(
                s.ok
                  ? { ok: true, tekst: "Gemt." }
                  : { ok: false, tekst: s.fejl },
              );
            })
          }
          className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {venter ? "Gemmer …" : "Gem"}
        </button>
        {aendret && !venter && (
          <button
            type="button"
            className={KNAP}
            onClick={() => {
              setHold(start);
              setPrio(startPrio);
              setBesked(null);
            }}
          >
            Fortryd
          </button>
        )}
        {besked && (
          <p
            role="status"
            className={`text-sm font-semibold ${besked.ok ? "text-green-700" : "text-red-700"}`}
          >
            {besked.tekst}
          </p>
        )}
      </div>
      <p className="mt-4 text-xs leading-5 text-slate-500">
        Et nyt hold kommer nederst i prioriteringen, både hjemme og ude. Sletter
        du et hold, bliver dets bookinger stående, men de kommer bagerst i køen.
        Ændringer gælder med det samme, også for bookinger, der allerede er
        lavet. Mister eller får en booking et kamera, får bestilleren en mail.
      </p>
    </div>
  );
}
