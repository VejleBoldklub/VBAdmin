"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { klampet, minutter, normalEmail, normalTlf, SIDSTE, TRANSPORT, virkning, visTlf, type VeoBooking } from "@/features/veobooking/koe";
import { laesKampprogram } from "@/features/veobooking/kampprogram";
import { importerVeoKampe, type Indtastning } from "@/features/veobooking/handlinger";
import { FELT, huskKontakt, laesKontakt, MAERKAT } from "./faelles";

// Et helt kampprogram fra KampKlar på mit.dbu på én gang. Træneren ser kampene
// og vælger dem, før noget bliver booket.

type Props = {
  bookinger: VeoBooking[];
  iDag: string;
  alleHold: readonly string[];
  bookbare: readonly string[];
  fristDage: number;
  deaktiveret: boolean;
  efterImport: (forsteDato: string) => void;
  visBesked: (tekst: string) => void;
};

const KORT = new Intl.DateTimeFormat("da-DK", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

type Raekke = {
  noegle: string;
  b: Indtastning;
  sted: "hjemme" | "ude";
  kl: string;
  dato: string;
  modstander: string;
  konflikt: boolean;
  kanVaelges: boolean;
  note: string;
  problem: boolean;
};

export default function KampImport({ bookinger, iDag, alleHold, bookbare, fristDage, deaktiveret, efterImport, visBesked }: Props) {
  const [tekst, setTekst] = useState("");
  const [hold, setHold] = useState("");
  const [laengde, setLaengde] = useState("90");
  const [navn, setNavn] = useState("");
  const [mobil, setMobil] = useState("");
  const [email, setEmail] = useState("");
  const [fravalgt, setFravalgt] = useState<Record<string, boolean>>({});
  const [fejl, setFejl] = useState("");
  const [venter, start] = useTransition();

  useEffect(() => {
    const k = laesKontakt();
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage findes først i browseren */
    setNavn(k.navn);
    setMobil(visTlf(k.mobil));
    setEmail(k.email);
    if (bookbare.includes(k.hold)) setHold(k.hold);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [bookbare]);

  const { raekker, sprungetOver } = useMemo(() => {
    const { kampe, sprungetOver } = laesKampprogram(tekst);
    const set = new Set<string>();
    const valgte: VeoBooking[] = [];
    const ud: Raekke[] = [];
    for (const k of [...kampe].sort((a, b) => (a.dato + a.kl < b.dato + b.kl ? -1 : 1))) {
      const ude = k.sted === "ude";
      const slutMin = Math.min(SIDSTE, minutter(k.kl) + Number(laengde));
      const kampSlut = klampet(slutMin);
      const b: Indtastning = {
        hold,
        dato: k.dato,
        sted: k.sted,
        modstander: k.modstander,
        start: ude ? klampet(minutter(k.kl) - TRANSPORT) : k.kl,
        slut: ude ? klampet(slutMin + TRANSPORT) : kampSlut,
        kampStart: ude ? k.kl : "",
        kampSlut: ude ? kampSlut : "",
        navn: "",
        mobil: "",
        email: "",
      };
      const r: Raekke = { ...k, b, kanVaelges: false, note: "", problem: false };
      ud.push(r);
      if (set.has(k.noegle)) {
        r.note = "Står to gange i teksten";
        continue;
      }
      set.add(k.noegle);
      if (minutter(k.kl) % 15 !== 0 || b.start >= b.slut || minutter(k.kl) >= SIDSTE) {
        r.note = "Tidspunktet kan ikke bookes her. Book kampen i formularen ovenfor.";
        r.problem = true;
        continue;
      }
      if (k.dato < iDag) {
        r.note = "Datoen er passeret";
        continue;
      }
      if (
        hold &&
        bookinger.some(
          (x) => x.hold === hold && x.dato === k.dato && (x.modstander === k.modstander || (x.kampStart ?? x.start) === k.kl)
        )
      ) {
        r.note = "Allerede booket";
        continue;
      }
      r.kanVaelges = true;
      if (!fravalgt[k.noegle]) {
        const vb: VeoBooking = {
          id: k.noegle,
          hold,
          dato: b.dato,
          sted: b.sted as "hjemme" | "ude",
          modstander: b.modstander,
          start: b.start,
          slut: b.slut,
          kampStart: null,
          kampSlut: null,
          oprettet: new Date().toISOString(),
        };
        if (hold) {
          const { plads, mister } = virkning(vb, [...bookinger, ...valgte], alleHold, fristDage);
          r.problem = plads.venteliste;
          r.note = plads.venteliste
            ? `Venteliste nr. ${plads.nr} efter ${plads.foran.map((x) => x.hold).join(" og ")}`
            : mister.length
              ? `I får et kamera. På venteliste kommer ${mister.map((x) => `${x.hold} (${x.navn})`).join(" og ")}`
              : "I får et kamera";
        }
        valgte.push(vb);
      }
    }
    return { raekker: ud, sprungetOver };
  }, [tekst, hold, laengde, bookinger, iDag, fravalgt, alleHold, fristDage]);

  const valgte = raekker.filter((r) => r.kanVaelges && !fravalgt[r.noegle]);
  const konflikter = raekker.filter((r) => r.konflikt).length;
  const tom = tekst.trim() === "";

  const book = () => {
    setFejl("");
    if (!hold) return setFejl("Vælg hold.");
    if (navn.trim().length < 2) return setFejl("Skriv dit navn, så de andre hold kan kontakte dig.");
    const tlf = normalTlf(mobil);
    if (!tlf) return setFejl("Skriv et mobilnummer med 8 cifre.");
    const mail = normalEmail(email);
    if (!mail) return setFejl("Skriv din mail, så du får besked, hvis I rykkes på venteliste.");
    start(async () => {
      const s = await importerVeoKampe(valgte.map((r) => ({ ...r.b, hold, navn: navn.trim(), mobil: tlf, email: mail })));
      if (!s.ok) return setFejl(s.fejl);
      huskKontakt(navn.trim(), tlf, hold, mail);
      const forste = valgte[0].dato;
      setTekst("");
      setFravalgt({});
      visBesked(s.besked);
      efterImport(forste);
    });
  };

  return (
    <details className="group rounded-xl border border-slate-200 bg-slate-50">
      <summary className="cursor-pointer list-none px-4 py-3 text-base font-bold tracking-tight text-slate-950 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700 sm:px-5">
        <span className="mr-2 inline-block text-red-700 transition-transform group-open:rotate-90">›</span>
        Indsæt et helt kampprogram
      </summary>

      <div className="grid gap-6 border-t border-slate-200 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="grid gap-3">
          <p className="text-sm leading-6 text-slate-700">
            Kopiér holdets aktivitetsliste fra KampKlar på mit.dbu med overskrift, dato og klokkeslæt, og sæt den ind
            her. Du ser kampene, før noget bliver booket.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ihold" className={MAERKAT}>
                Hold
              </label>
              <select id="ihold" className={`${FELT} mt-1`} value={hold} onChange={(e) => setHold(e.target.value)}>
                <option value="">Vælg hold</option>
                {bookbare.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ilen" className={MAERKAT}>
                Kampens længde
              </label>
              <select id="ilen" className={`${FELT} mt-1`} value={laengde} onChange={(e) => setLaengde(e.target.value)}>
                <option value="75">1 t. 15 min.</option>
                <option value="90">1 t. 30 min.</option>
                <option value="105">1 t. 45 min.</option>
                <option value="120">2 t.</option>
              </select>
            </div>
            <div>
              <label htmlFor="inavn" className={MAERKAT}>
                Dit navn
              </label>
              <input id="inavn" maxLength={60} autoComplete="name" className={`${FELT} mt-1`} value={navn} onChange={(e) => setNavn(e.target.value)} />
            </div>
            <div>
              <label htmlFor="imobil" className={MAERKAT}>
                Mobilnummer
              </label>
              <input id="imobil" type="tel" maxLength={20} autoComplete="tel" className={`${FELT} mt-1`} value={mobil} onChange={(e) => setMobil(e.target.value)} />
            </div>
            <div className="col-span-2">
              <label htmlFor="iemail" className={MAERKAT}>
                Din mail
              </label>
              <input id="iemail" type="email" maxLength={120} autoComplete="email" className={`${FELT} mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="itxt" className={MAERKAT}>
              Kampprogram
            </label>
            <textarea
              id="itxt"
              rows={8}
              spellCheck={false}
              className={`${FELT} mt-1 font-mono text-xs`}
              value={tekst}
              onChange={(e) => {
                setTekst(e.target.value);
                setFravalgt({});
                setFejl("");
              }}
            />
          </div>
        </div>

        <div>
          {tom ? (
            <div className="text-sm leading-6 text-slate-700">
              <h3 className="font-bold text-slate-950">Sådan kopierer du listen</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-red-700">
                <li>Log ind på mit.dbu, og åbn holdets aktiviteter i KampKlar. Vælg typen &quot;Kamp&quot;.</li>
                <li>Vælg datoen, du vil have kampe fra, og tryk &quot;Søg&quot;.</li>
                <li>Sæt musen lige før ordet &quot;Overskrift&quot; i tabellen, og hold venstre knap nede.</li>
                <li>Træk ned til og med den sidste kamp, og slip. Hele listen skal være markeret.</li>
                <li>
                  Tryk Ctrl+C for at kopiere (Cmd+C på Mac). Klik i feltet &quot;Kampprogram&quot;, og tryk Ctrl+V
                  (Cmd+V på Mac).
                </li>
              </ol>
            </div>
          ) : (
            <>
              <p role="status" className="text-sm text-slate-700">
                {!raekker.length
                  ? 'Der blev ikke fundet nogen kampe. Teksten skal have kampens navn, for eksempel "Vejle B - VSK Aarhus", en dato og et klokkeslæt.'
                  : `${raekker.length} ${raekker.length === 1 ? "kamp" : "kampe"} fundet, ${valgte.length} valgt.` +
                    (sprungetOver
                      ? ` ${sprungetOver} ${sprungetOver === 1 ? "aktivitet er" : "aktiviteter er"} sprunget over, fordi det ikke er en kamp med Vejle.`
                      : "") +
                    (konflikter ? ` ${konflikter} er markeret "Konflikt med kampinfo" i programmet, så tjek tidspunktet.` : "")}
              </p>
              <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
                {raekker.map((r, i) => (
                  <li key={r.noegle + i}>
                    <label className={`flex gap-3 py-2 text-sm ${r.kanVaelges ? "cursor-pointer" : "text-slate-400"}`}>
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 shrink-0 accent-red-700"
                        disabled={!r.kanVaelges || venter}
                        checked={r.kanVaelges && !fravalgt[r.noegle]}
                        onChange={(e) => setFravalgt((f) => ({ ...f, [r.noegle]: !e.target.checked }))}
                      />
                      <span>
                        <span className="block font-semibold text-slate-900">
                          {KORT.format(new Date(`${r.dato}T00:00:00Z`))} kl. {r.kl.replace(":", ".")}, {r.sted} mod{" "}
                          {r.modstander}
                        </span>
                        {(r.note || r.konflikt) && (
                          <span className={`block text-xs ${r.problem ? "font-semibold text-red-700" : "text-slate-500"}`}>
                            {r.note}
                            {r.konflikt ? " Konflikt med kampinfo i programmet." : ""}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {fejl && (
                <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
                  {fejl}
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={book}
                  disabled={!valgte.length || venter || deaktiveret}
                  className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {venter
                    ? "Booker …"
                    : !hold && valgte.length
                      ? "Vælg hold for at booke"
                      : valgte.length === 1
                        ? "Book 1 kamp"
                        : valgte.length
                          ? `Book ${valgte.length} kampe`
                          : "Book valgte kampe"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTekst("");
                    setFravalgt({});
                    setFejl("");
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50"
                >
                  Ryd
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </details>
  );
}
