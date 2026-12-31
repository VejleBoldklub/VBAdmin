"use client";

import { useState, useTransition } from "react";
import type { Indstillinger, KampOverblik } from "@/features/veobooking/data";
import { gemVeoIndstillinger, hentVeoKampeNu } from "../actions";

const FELT =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";
const KNAP =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-50";
const KORT = "rounded-xl border border-slate-200 bg-white p-4";
const MAERKAT = "block text-sm font-semibold text-slate-950";
const HJAELP = "mt-2 text-xs leading-5 text-slate-500";

function tid(iso: string | null): string {
  if (!iso) return "aldrig";
  return new Intl.DateTimeFormat("da-DK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Copenhagen",
  }).format(new Date(iso));
}

type Besked = { ok: boolean; tekst: string } | null;

function Status({ b }: { b: Besked }) {
  if (!b) return null;
  return (
    <p role="status" className={`text-sm font-semibold ${b.ok ? "text-green-700" : "text-red-700"}`}>
      {b.tekst}
    </p>
  );
}

export default function IndstillingerForm({ start, overblik }: { start: Indstillinger; overblik: KampOverblik | null }) {
  const [frist, setFrist] = useState(String(start.fristDage));
  const [svarTil, setSvarTil] = useState(start.svarTil ?? "");
  const [link, setLink] = useState(start.kalenderLink ?? "");
  const [side, setSide] = useState(start.banebookingSide ?? "");
  const [mails, setMails] = useState(start.mailsTilAnsvarlige);
  const kt = start.kameraTid;
  const [tider, setTider] = useState({
    hjemmeFoer: String(kt.hjemmeFoer),
    hjemmeEfter: String(kt.hjemmeEfter),
    udeFoer: String(kt.udeFoer),
    udeEfter: String(kt.udeEfter),
  });
  const [besked, setBesked] = useState<Besked>(null);
  const [kampBesked, setKampBesked] = useState<Besked>(null);
  const [kopieret, setKopieret] = useState(false);
  const [venter, koer] = useTransition();

  const aendret =
    (Object.keys(tider) as (keyof typeof tider)[]).some((n) => tider[n] !== String(kt[n])) ||
    frist !== String(start.fristDage) || svarTil !== (start.svarTil ?? "") || link !== (start.kalenderLink ?? "") ||
    side !== (start.banebookingSide ?? "") || mails !== start.mailsTilAnsvarlige;

  return (
    <div className="grid max-w-2xl gap-4">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          koer(async () => {
            const s = await gemVeoIndstillinger({ frist, svarTil, kalenderLink: link, banebookingSide: side, mailsTilAnsvarlige: mails, ...tider });
            setBesked(s.ok ? { ok: true, tekst: "Gemt." } : { ok: false, tekst: s.fejl });
          });
        }}
      >
        <div className={KORT}>
          <label htmlFor="frist" className={MAERKAT}>
            Fortrinsret gælder ved booking mindst
          </label>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="frist"
              type="number"
              inputMode="numeric"
              min={0}
              max={60}
              value={frist}
              onChange={(e) => {
                setFrist(e.target.value);
                setBesked(null);
              }}
              className={`${FELT} w-20`}
            />
            <span className="text-sm text-slate-700">dage før kampdagen</span>
          </div>
          <p className={HJAELP}>Senere bookinger går ikke foran nogen.</p>
        </div>

        <div className={KORT}>
          <p className={MAERKAT}>Kameraet reserveres omkring kampen</p>
          <div className="mt-2 grid gap-2 text-sm text-slate-700">
            {(
              [
                ["Hjemmekamp", "hjemmeFoer", "hjemmeEfter"],
                ["Udekamp", "udeFoer", "udeEfter"],
              ] as const
            ).map(([navn, foer, efter]) => (
              <div key={navn} className="flex flex-wrap items-center gap-2">
                <span className="w-28 font-semibold text-slate-950">{navn}</span>
                <input
                  aria-label={`${navn}: minutter før kampstart`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={360}
                  step={15}
                  value={tider[foer]}
                  onChange={(e) => {
                    setTider((t) => ({ ...t, [foer]: e.target.value }));
                    setBesked(null);
                  }}
                  className={`${FELT} w-20`}
                />
                <span>min. før kampstart og</span>
                <input
                  aria-label={`${navn}: minutter efter kampslut`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={360}
                  step={15}
                  value={tider[efter]}
                  onChange={(e) => {
                    setTider((t) => ({ ...t, [efter]: e.target.value }));
                    setBesked(null);
                  }}
                  className={`${FELT} w-20`}
                />
                <span>min. efter kampslut</span>
              </div>
            ))}
          </div>
          <p className={HJAELP}>
            Gælder nye bookinger. Bookinger, der allerede er lavet, beholder deres tider. 180 min. er 3 timer.
          </p>
        </div>

        <div className={`${KORT} ${mails ? "" : "border-amber-300 bg-amber-50"}`}>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <input
              type="checkbox"
              checked={mails}
              onChange={(e) => {
                setMails(e.target.checked);
                setBesked(null);
              }}
              className="h-4 w-4 accent-red-700"
            />
            Send mails til ansvarlige
          </label>
          <p className={HJAELP}>
            Slået fra, til VEO er officielt i gang: mails om bookinger, flyttede kampe og konflikter går kun til
            VEO-mailen herunder, ikke til bestillere og holdansvarlige. Koden til login sendes altid.
          </p>
        </div>

        <div className={KORT}>
          <label htmlFor="svartil" className={MAERKAT}>
            Svar på VEO-mails går til
          </label>
          <input
            id="svartil"
            type="email"
            value={svarTil}
            maxLength={120}
            placeholder="fx veo.booking@vejleboldklub.dk"
            onChange={(e) => {
              setSvarTil(e.target.value);
              setBesked(null);
            }}
            className={`${FELT} mt-2 w-full`}
          />
          <p className={HJAELP}>Mailene sendes fra booking@. Uden en adresse her lander svar i den postkasse.</p>
        </div>

        <div className={KORT}>
          <label htmlFor="link" className={MAERKAT}>
            Link til VEO-kalenderen på hjemmesiden
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="link"
              type="url"
              value={link}
              placeholder="https://www.vejleboldklub.dk/..."
              onChange={(e) => {
                setLink(e.target.value);
                setBesked(null);
                setKopieret(false);
              }}
              className={`${FELT} min-w-0 flex-1`}
            />
            {start.kalenderLink && link === start.kalenderLink && (
              <button
                type="button"
                className={KNAP}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    setKopieret(true);
                  } catch {
                    setKopieret(false);
                  }
                }}
              >
                {kopieret ? "Kopieret" : "Kopiér link"}
              </button>
            )}
          </div>
          <p className={HJAELP}>Til trænernes Facebook-gruppe. Siden ligger bag Trænerlogin.</p>
        </div>

        <div className={KORT}>
          <label htmlFor="baneside" className={MAERKAT}>
            Skjult banebookingside
          </label>
          <input
            id="baneside"
            type="text"
            value={side}
            maxLength={200}
            placeholder="https://www.vejleboldklub.dk/..."
            onChange={(e) => {
              setSide(e.target.value);
              setBesked(null);
            }}
            className={`${FELT} mt-2 w-full`}
          />
          <p className={HJAELP}>
            Siden uden login, som kampene fra banebookingen hentes fra hver nat. Adressen står kun her, så del den
            ikke. Får siden ny adresse, så ret den her samme dag.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={!aendret || venter}
            className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {venter ? "Gemmer …" : "Gem"}
          </button>
          <Status b={besked} />
        </div>
      </form>

      <div className={KORT}>
        <p className={MAERKAT}>Kampe fra DBU og Banebooking</p>
        <p className="mt-1 text-sm text-slate-700">
          Hentes hver nat fra DBUs hjemmeside og klubbens Banebooking. Sidst hentet: {tid(start.kampeHentet)}.
        </p>
        {overblik && (
          <p className="mt-2 text-sm text-slate-700">
            Kommende kampe: <strong>{overblik.i_alt}</strong> ({overblik.dbu} fra DBU, {overblik.banebooking} fra Banebooking
            {overblik.manuelle ? `, ${overblik.manuelle} skrevet ind i Admin` : ""}). <strong>{overblik.vises}</strong> står i
            kalenderen.
            {overblik.skjulteHold.length > 0 && (
              <>
                {" "}
                {overblik.i_alt - overblik.vises} er for hold uden fluebenet &quot;Hent kampe fra DBUs hjemmeside og Banebooking&quot; under Hold:{" "}
                {overblik.skjulteHold.map((h) => `${h.hold} (${h.antal})`).join(", ")}.
              </>
            )}
          </p>
        )}
        {start.kampeStatus && <p className={HJAELP}>Sidste hentning: {start.kampeStatus}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={venter}
            className={KNAP}
            onClick={() =>
              koer(async () => {
                const s = await hentVeoKampeNu();
                setKampBesked(s.ok ? { ok: true, tekst: s.tekst ?? "Hentet." } : { ok: false, tekst: s.fejl });
              })
            }
          >
            {venter ? "Henter …" : "Hent kampe nu"}
          </button>
          <Status b={kampBesked} />
        </div>
      </div>
    </div>
  );
}
