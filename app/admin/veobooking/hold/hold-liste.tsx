"use client";

import { useMemo, useState, useTransition } from "react";
import {
  pladser,
  rangListe,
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
  foer: HoldRaekke[],
  efter: HoldRaekke[],
  fristDage: number,
) {
  const r0 = rangListe(foer);
  const r1 = rangListe(efter);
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
  const [hold, setHold] = useState(start);
  const [nyt, setNyt] = useState("");
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(
    null,
  );
  const [venter, gem] = useTransition();

  const aendret = JSON.stringify(hold) !== JSON.stringify(start);
  const virkning = useMemo(
    () =>
      aendret
        ? skift(bookinger, start, hold, fristDage)
        : { mister: [], faar: [] },
    [aendret, bookinger, start, hold, fristDage],
  );

  const opdater = (n: HoldRaekke[]) => {
    setHold(n);
    setBesked(null);
  };

  const flyt = (i: number, d: number) => {
    const n = [...hold];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    opdater(n);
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
    opdater([...hold, { navn, visKampe: false, udeTaeller: true }]);
    setNyt("");
  };

  return (
    <div>
      {/* Ansvarlige for alle hold står ét sted, ikke på hver linje. De kan
          booke for alle hold, men et hold uden egen ansvarlig vises stadig sådan,
          og mails om holdets konflikter går kun til holdets egne. */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <span className="text-sm font-semibold text-slate-950">Ansvarlige for alle hold:</span>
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
      <div
        className="hidden gap-3 px-3 pb-1 text-xs font-semibold text-slate-500 md:grid md:grid-cols-[2rem_10rem_minmax(0,1fr)_6.5rem_6.5rem_8.5rem] md:items-center"
        aria-hidden="true"
      >
        <span />
        <span>Hold</span>
        <span>Ansvarlige</span>
        <span
          className="text-center"
          title="Hent kampe fra DBUs hjemmeside og Banebooking"
        >
          Hent kampe
        </span>
        <span className="text-center">Udekampe tæller med</span>
        <span />
      </div>
      <ol className=" divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {hold.map((h, i) => (
          <li
            key={h.navn}
            className="flex flex-wrap items-center gap-3 px-3 py-2 md:grid md:grid-cols-[2rem_10rem_minmax(0,1fr)_6.5rem_6.5rem_8.5rem] md:items-center"
          >
            <span className="w-6 text-right text-sm font-bold tabular-nums text-red-700">
              {i + 1}.
            </span>
            <span className="w-40 text-sm font-semibold text-slate-950 md:w-auto">
              {h.navn}
            </span>
            {gemte.includes(h.navn) ? (
              <AnsvarligeChips
                ansvarlige={ansvarlige.filter((a) => !a.alleHold && a.hold.includes(h.navn))}
                alleHold={ansvarlige.filter((a) => a.alleHold)}
                vaelg={(a) => setAaben({ hold: a.alleHold ? ALLE : h.navn, a })}
                ny={() => setAaben({ hold: h.navn, a: null })}
              />
            ) : (
              <span className="min-w-0 flex-1 text-xs text-slate-500">
                Gem holdet først
              </span>
            )}
            <label
              className="flex items-center gap-1.5 text-sm text-slate-700 md:justify-center"
              title="Hent kampe fra DBUs hjemmeside og Banebooking"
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
              <span className="md:sr-only">
                Hent kampe fra DBUs hjemmeside og Banebooking
              </span>
            </label>
            <label className="flex items-center gap-1.5 text-sm text-slate-700 md:justify-center">
              <input
                type="checkbox"
                checked={h.udeTaeller}
                disabled={venter}
                onChange={(e) =>
                  opdater(
                    hold.map((x, j) =>
                      j === i ? { ...x, udeTaeller: e.target.checked } : x,
                    ),
                  )
                }
                className="h-4 w-4 accent-red-700"
              />
              <span className="md:sr-only">Udekampe tæller med</span>
            </label>
            <span className="flex gap-1.5">
              <button
                type="button"
                className={KNAP}
                disabled={i === 0 || venter}
                onClick={() => flyt(i, -1)}
                aria-label={`Flyt ${h.navn} op`}
              >
                ↑
              </button>
              <button
                type="button"
                className={KNAP}
                disabled={i === hold.length - 1 || venter}
                onClick={() => flyt(i, 1)}
                aria-label={`Flyt ${h.navn} ned`}
              >
                ↓
              </button>
              <button
                type="button"
                className={KNAP}
                disabled={hold.length === 1 || venter}
                onClick={() => opdater(hold.filter((_, j) => j !== i))}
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
      </ol>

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
          Opret hold nederst
        </button>
      </form>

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
              const s = await gemVeoHold(hold);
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
        Sletter du et hold, bliver dets bookinger stående, men de kommer bagerst
        i køen. Ændringer gælder med det samme, også for bookinger, der allerede
        er lavet. Mister eller får en booking et kamera, får bestilleren en
        mail.
      </p>
    </div>
  );
}
