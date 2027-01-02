"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  kameraTid,
  STANDARD_KAMERATID,
  type KameraTid,
  type Sted,
  kampLaengde,
  kampSlutMin,
  klampet,
  KVARTER,
  minutter,
  normalEmail,
  normalTlf,
  virkning,
  visKl,
  visTlf,
  type KalenderKamp,
  type VeoBooking,
} from "@/features/veobooking/koe";
import {
  fortrydVeoFravalg,
  fortrydVeoSletning,
  fravaelgVeoKamp,
  gemVeoBooking,
  sletVeoBooking,
  type Indtastning,
  type Svar,
} from "@/features/veobooking/handlinger";
import {
  mandagForUge,
  naboUge,
  ugeNoegleForDato,
  ugensDatoer,
  ugeTitel,
} from "@/features/lokalebooking/uge";
import UgePlan, { MaglerSvar } from "./uge-plan";
import { FELT, huskKontakt, laesKontakt, MAERKAT, TIDER } from "./faelles";
import BookingListe from "./booking-liste";

type Props = {
  bookinger: VeoBooking[];
  iDag: string;
  // Holdene i fortrinsrækkefølge, fra Admin.
  hold: readonly string[];
  // Fortrinslisten til køen, med udekampe for hold, hvor de ikke tæller med.
  rang?: readonly string[];
  // Hold, der kan vælges, når der bookes. Resten er kun med i køen.
  bookbare?: readonly string[];
  // Dage før kampdagen, hvor fortrinsretten holder op med at gælde.
  fristDage: number;
  // Den offentlige kalender: ingen formular, ingen knapper, ingen kontakter.
  kunLaes?: boolean;
  kunneIkkeLaese?: boolean;
  // Kampe fra DBU for hold med "Vis kampe i kalender", som ikke er booket.
  kampe?: KalenderKamp[];
  // Kameraets tid før og efter kampen, fra Admin.
  kameraTid?: KameraTid;
  // Alle kommende ubookede kampe, også for hold, hvis kampe ikke vises. Bruges
  // til at advare, når holdet allerede har en kamp den dag.
  dublettjek?: KalenderKamp[];
  // Adressen på VEO-vejledningen, når den er publiceret.
  vejledning?: string;
  // Trænersiden: de hold, den indloggede ansvarlige må booke og rette. Mangler
  // den, må alt (Admin). Serveren tjekker det samme i hver handling.
  mine?: readonly string[];
  // Den indloggede ansvarliges kontaktoplysninger, udfyldt på forhånd.
  kontakt?: { navn: string; mobil: string; email: string };
  // Login-boksen øverst på trænersiden.
  login?: React.ReactNode;
};

const NAV =
  "whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

const TOM: Indtastning = {
  hold: "",
  dato: "",
  sted: "hjemme",
  modstander: "",
  start: "",
  slut: "",
  kampStart: "",
  kampSlut: "",
  navn: "",
  mobil: "",
  email: "",
};

function kortDag(dato: string): string {
  return new Intl.DateTimeFormat("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${dato}T00:00:00Z`));
}

function og(l: string[]): string {
  return l.length > 1
    ? `${l.slice(0, -1).join(", ")} og ${l.at(-1)}`
    : (l[0] ?? "");
}

export default function VeoSide({
  bookinger,
  iDag,
  hold: alleHold,
  rang: rangProp,
  bookbare: bookbareProp,
  fristDage,
  kunLaes,
  kunneIkkeLaese,
  kampe: alleKampe = [],
  kameraTid: kt = STANDARD_KAMERATID,
  dublettjek = [],
  vejledning,
  mine,
  kontakt,
  login,
}: Props) {
  const kampe = alleKampe.filter((k) => !k.fravalgt);
  const fravalgte = alleKampe.filter((k) => k.fravalgt);
  const router = useRouter();
  const kanRette = (h: string) => !mine || mine.includes(h);
  const bookbare = useMemo(
    () => (bookbareProp ?? alleHold).filter((h) => !mine || mine.includes(h)),
    [bookbareProp, alleHold, mine],
  );
  const rang = rangProp ?? alleHold;
  // Den indloggede ansvarliges oplysninger går forud for de huskede.
  const lk = useCallback(
    () => (kontakt ? { ...laesKontakt(), ...kontakt } : laesKontakt()),
    [kontakt],
  );
  // Datoer med en booking eller en ubooket kamp, fra i dag og frem.
  const kommende = useMemo(
    () =>
      [...new Set([...bookinger.map((b) => b.dato), ...(kunLaes ? [] : kampe.map((k) => k.dato))])]
        .filter((d) => d >= iDag)
        .sort(),
    [bookinger, kampe, kunLaes, iDag],
  );
  // Er der intet i denne uge, åbner kalenderen på ugen med det næste.
  const [uge, setUge] = useState(() => {
    const denne = ugeNoegleForDato(iDag);
    const foerste = kommende[0];
    return foerste && ugeNoegleForDato(foerste) !== denne && !kommende.some((d) => ugeNoegleForDato(d) === denne)
      ? ugeNoegleForDato(foerste)
      : denne;
  });
  const [v, setV] = useState<Indtastning>(TOM);
  const [retId, setRetId] = useState<string | null>(null);
  // En DBU-kamp, der er trykket på i kalenderen: Book eller Skal ikke bruge VEO.
  const [valgt, setValgt] = useState<KalenderKamp | null>(null);
  // Formularen vises først, når man trykker "Ny booking", en booking eller en kamp.
  const [aaben, setAaben] = useState(false);
  // Prioriteringen kan foldes ud fra teksten øverst (Kim 31.12.2026).
  const [visPrio, setVisPrio] = useState(false);
  const [fejl, setFejl] = useState("");
  const [toast, setToast] = useState<{
    tekst: string;
    fortryd?: string;
  } | null>(null);
  const [venter, start] = useTransition();
  const formRef = useRef<HTMLElement>(null);

  // Siden vises i en høj iframe på klubbens hjemmeside. Der kan siden ikke
  // rulle sikkert, og "fixed" lander i bunden af iframen, uden for skærmen
  // (Jan 31.12.2026: Book rullede til bunden af formularen). Så åbnes
  // formularen, kampens valg og beskeder lige der, hvor man trykkede.
  const rodRef = useRef<HTMLDivElement>(null);
  const sidstTryk = useRef<{ y: number; t: number } | null>(null);
  const [anker, setAnker] = useState<{ form: number | null; valgt: number | null; toast: number | null }>({
    form: null,
    valgt: null,
    toast: null,
  });
  useEffect(() => {
    const ned = (e: PointerEvent) => {
      sidstTryk.current = { y: e.pageY, t: Date.now() };
    };
    document.addEventListener("pointerdown", ned, true);
    return () => document.removeEventListener("pointerdown", ned, true);
  }, []);
  const ankerY = useCallback((): number | null => {
    const iRamme = window.self !== window.top || window.innerWidth < 768;
    const t = sidstTryk.current;
    const rod = rodRef.current;
    if (!iRamme || !t || !rod || Date.now() - t.t > 3000) return null;
    const top = rod.getBoundingClientRect().top + window.scrollY;
    return Math.max(0, t.y - top - 40);
  }, []);

  // Navn, mobil og hold huskes i browseren. Klubbens hjemmeside fortæller ikke
  // iframen, hvem der er logget ind, så det er det nærmeste, vi kommer.
  useEffect(() => {
    if (kunLaes) return;
    const k = lk();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage findes først i browseren
    setV((f) => ({
      ...f,
      navn: k.navn,
      mobil: visTlf(k.mobil),
      email: k.email,
      hold: bookbare.includes(k.hold) ? k.hold : bookbare.length === 1 ? bookbare[0] : "",
    }));
  }, [kunLaes, bookbare, lk]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- placeringen kræver sidens mål
    setAnker((a) => ({ ...a, toast: toast ? ankerY() : null }));
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.fortryd ? 15000 : 6000);
    return () => clearTimeout(t);
  }, [toast, ankerY]);

  const datoer = ugensDatoer(mandagForUge(uge)!);
  const naesteEfterUgen = kommende.find((d) => d > datoer[6]);
  const ude = v.sted === "ude";

  const saet = (felt: keyof Indtastning, vaerdi: string) => {
    setFejl("");
    setV((f) => {
      const n = { ...f, [felt]: vaerdi };
      // Ændres hold eller dato, er det ikke længere DBU-kampen, der bookes.
      if (felt === "hold" || felt === "dato") n.kampId = undefined;
      // Kameraets tid foreslås ud fra kampen og Admins tider før og efter.
      // Fra og Til kan rettes bagefter.
      if (felt === "kampStart" || felt === "kampSlut" || felt === "sted") {
        if (felt === "kampStart" && vaerdi && !n.kampSlut)
          n.kampSlut = klampet(minutter(vaerdi) + kampLaengde(n.hold));
        if (n.kampStart && n.kampSlut && n.kampStart < n.kampSlut) {
          const t = kameraTid(n.sted as Sted, n.kampStart, n.kampSlut, kt);
          n.start = t.start;
          n.slut = t.slut;
        }
      }
      return n;
    });
    if (felt === "dato" && /^\d{4}-\d\d-\d\d$/.test(vaerdi))
      setUge(ugeNoegleForDato(vaerdi));
  };

  const svar = (s: Svar, efter?: () => void, fortryd?: string) => {
    if (s.ok) {
      setToast({ tekst: s.besked, fortryd });
      efter?.();
      router.refresh();
    } else {
      setFejl(s.fejl);
    }
  };

  const nulstil = () => {
    setRetId(null);
    setFejl("");
    const k = lk();
    setV({
      ...TOM,
      hold: v.hold,
      navn: k.navn || v.navn,
      mobil: visTlf(k.mobil) || v.mobil,
      email: k.email || (retId ? "" : v.email),
    });
  };

  const luk = () => {
    nulstil();
    setAaben(false);
    setAnker((a) => ({ ...a, form: null }));
  };

  const aabn = () => {
    setAaben(true);
    const y = ankerY();
    setAnker((a) => ({ ...a, form: y }));
    if (y === null)
      requestAnimationFrame(() =>
        formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }),
      );
  };

  const vaelgKampen = (k: KalenderKamp | null) => {
    setValgt(k);
    setAnker((a) => ({ ...a, valgt: k ? ankerY() : null }));
  };

  // En kamp fra DBU fylder formularen ud. Med huskede kontaktoplysninger er
  // der kun "Book tiden" tilbage.
  const ikkeMit = (h: string) =>
    setToast({
      tekst: `Kun holdets ansvarlige kan booke og rette for ${h}.${
        mine && mine.length === 0 ? " Er det dig, så log ind med din mail øverst på siden." : ""
      }`,
    });

  const vaelgKamp = (k: KalenderKamp) => {
    if (venter) return;
    if (!kanRette(k.hold)) return ikkeMit(k.hold);
    const kontakt = lk();
    // Tiderne vælges i kvarterer: start rundes ned, slut op, så kampen er dækket.
    const ned = (m: number) => klampet(Math.floor(m / KVARTER) * KVARTER);
    const op = (m: number) => klampet(Math.ceil(m / KVARTER) * KVARTER);
    const kampMin = minutter(k.kl);
    const slutMin = kampSlutMin(k);
    setRetId(null);
    setFejl("");
    setV({
      ...TOM,
      hold: k.hold,
      dato: k.dato,
      sted: k.sted,
      modstander: k.modstander,
      ...kameraTid(k.sted, ned(kampMin), op(slutMin), kt),
      kampStart: ned(kampMin),
      kampSlut: op(slutMin),
      navn: kontakt.navn || v.navn,
      mobil: visTlf(kontakt.mobil) || v.mobil,
      email: kontakt.email || v.email,
      kampId: k.id,
    });
    aabn();
  };

  const gem = (e: React.FormEvent) => {
    e.preventDefault();
    const fejlTekst = tjekFormular(v, iDag, !retId);
    if (fejlTekst) return setFejl(fejlTekst);
    const id = retId;
    start(async () => {
      const s = await gemVeoBooking(
        { ...v, mobil: normalTlf(v.mobil), email: v.email.trim() },
        id ?? "",
      );
      svar(s, () => {
        if (!id)
          huskKontakt(v.navn, normalTlf(v.mobil), v.hold, normalEmail(v.email));
        setUge(ugeNoegleForDato(v.dato));
        luk();
      });
    });
  };

  const ret = (b: VeoBooking) => {
    if (venter) return;
    if (!kanRette(b.hold)) return ikkeMit(b.hold);
    setRetId(b.id);
    setFejl("");
    setV({
      hold: b.hold,
      dato: b.dato,
      sted: b.sted,
      modstander: b.modstander,
      start: b.start,
      slut: b.slut,
      // Ældre hjemmebookinger har ingen kamptid: kameraets tid bruges.
      kampStart: b.kampStart ?? b.start,
      kampSlut: b.kampSlut ?? b.slut,
      navn: b.navn ?? "",
      mobil: visTlf(b.mobil),
      // Trænersiden får ikke mailen med. Tom betyder: behold den gemte.
      email: b.email ?? "",
      kampId: b.kampId ?? undefined,
    });
    aabn();
  };

  const slet = (b: VeoBooking) => {
    if (venter) return;
    if (!kanRette(b.hold)) return ikkeMit(b.hold);
    start(async () => {
      const s = await sletVeoBooking(b.id);
      svar(
        s,
        () => {
          if (retId === b.id) nulstil();
        },
        b.id,
      );
    });
  };

  // "Skal ikke bruge VEO": kampen er afklaret og forsvinder fra kalenderen.
  const fravaelg = (k: KalenderKamp) => {
    if (venter) return;
    if (!kanRette(k.hold)) return ikkeMit(k.hold);
    start(async () =>
      svar(await fravaelgVeoKamp(k.id, lk().navn || v.navn)),
    );
  };
  const fortrydFravalg = (k: KalenderKamp) => {
    if (venter) return;
    if (!kanRette(k.hold)) return ikkeMit(k.hold);
    start(async () => svar(await fortrydVeoFravalg(k.id)));
  };

  const fortryd = (id: string) => {
    setToast(null);
    start(async () => svar(await fortrydVeoSletning(id)));
  };

  // Har holdet allerede en kamp eller en booking den dag? Så vises den, og man
  // kan bruge den i stedet. Det spærrer ikke: et hold kan godt spille to kampe.
  const dubletter = useMemo(() => {
    if (kunLaes || retId || v.kampId || !v.hold || !v.dato)
      return { kampe: [] as KalenderKamp[], bookinger: [] as VeoBooking[] };
    const kampeSammeDag = [...alleKampe, ...dublettjek].filter(
      (k, i, l) =>
        k.hold === v.hold && k.dato === v.dato && l.findIndex((x) => x.id === k.id) === i,
    );
    return {
      kampe: kampeSammeDag,
      bookinger: bookinger.filter((b) => b.hold === v.hold && b.dato === v.dato),
    };
  }, [kunLaes, retId, v.kampId, v.hold, v.dato, alleKampe, dublettjek, bookinger]);

  // Hvad sker der, hvis bookingen gemmes? Regnes på samme måde som på serveren.
  const status = useMemo(() => {
    if (kunLaes) return "";
    if (!v.dato || !v.start || !v.slut)
      return "Vælg dato og tid for at se, om der er et kamera ledigt.";
    if (v.start >= v.slut)
      return "Sluttidspunktet skal ligge efter starttidspunktet.";
    const gammel = bookinger.find((x) => x.id === retId);
    const ny: VeoBooking = {
      id: retId ?? "ny",
      hold: v.hold,
      dato: v.dato,
      sted: ude ? "ude" : "hjemme",
      modstander: v.modstander,
      start: v.start,
      slut: v.slut,
      kampStart: null,
      kampSlut: null,
      oprettet: gammel?.oprettet ?? new Date().toISOString(),
    };
    const dag = kortDag(v.dato);
    const samtidig = bookinger.filter(
      (x) =>
        x.id !== ny.id &&
        x.dato === ny.dato &&
        x.start < ny.slut &&
        x.slut > ny.start,
    );
    const navne = og(
      samtidig.map((x) => `${x.hold} kl. ${visKl(x.start)}–${visKl(x.slut)}`),
    );
    if (!v.hold)
      return samtidig.length
        ? `Allerede booket ${dag}: ${navne}. Vælg hold for at se, om I får et kamera.`
        : `Begge kameraer er ledige ${dag} i tidsrummet.`;
    const { plads, mister } = virkning(ny, bookinger, rang, fristDage);
    const kontakt = (l: VeoBooking[]) =>
      og(l.map((x) => `${x.hold} (${x.navn}${x.mobil ? `, ${visTlf(x.mobil)}` : ""})`));
    if (plads.venteliste)
      return `!Begge kameraer er optaget ${dag}. I kommer på venteliste som nr. ${plads.nr} efter ${kontakt(plads.foran)}.`;
    if (mister.length)
      return `!${v.hold} har fortrinsret og får et kamera ${dag}. På venteliste kommer ${kontakt(mister)}. Giv dem besked.`;
    return samtidig.length
      ? `I får et kamera ${dag}. Samtidig: ${navne}.`
      : `Begge kameraer er ledige ${dag} i tidsrummet.`;
  }, [bookinger, v, ude, retId, kunLaes, rang, fristDage]);

  const advarsel = status.startsWith("!");

  return (
    <div ref={rodRef} className="relative">
      {(anker.form !== null && aaben) || (anker.valgt !== null && valgt) ? (
        <button
          type="button"
          aria-label="Luk"
          className="absolute inset-0 z-30 cursor-default bg-slate-900/20"
          onClick={() => (aaben ? luk() : vaelgKampen(null))}
        />
      ) : null}
      {kunneIkkeLaese && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          Bookingerne kunne ikke hentes lige nu. Prøv at genindlæse siden om
          lidt.
        </p>
      )}

      {login}

      {!kunLaes && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm leading-6 text-slate-600">
            Klubben har to VEO-kameraer. Er begge optaget, afgør{" "}
            <button
              type="button"
              aria-expanded={visPrio}
              onClick={() => setVisPrio((x) => !x)}
              className="font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
            >
              klubbens prioritering
            </button>
            , hvem der får dem. Book senest {fristDage}{" "}
            {fristDage === 1 ? "dag" : "dage"} før kampen for at bruge jeres
            fortrinsret.
            {vejledning && (
              <>
                {" "}
                <a
                  href={vejledning}
                  target="_blank"
                  rel="noopener"
                  className="font-semibold text-red-700 underline hover:text-red-800"
                >
                  Læs vejledningen
                </a>
              </>
            )}
          </p>
          {!aaben && (
            <button
              type="button"
              onClick={() => {
                if (bookbare.length === 0)
                  return setToast({
                    tekst: mine && mine.length === 0
                      ? "Log ind med din mail øverst på siden for at booke."
                      : "Der er ingen hold, du kan booke for.",
                  });
                nulstil();
                aabn();
              }}
              className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
            >
              Ny booking
            </button>
          )}
          {visPrio && (
            <div className="basis-full rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <p className="text-slate-600">
                Prioriteringen gælder for bookinger lavet mindst {fristDage}{" "}
                {fristDage === 1 ? "dag" : "dage"} før kampen. Senere bookinger
                kommer bagerst.
              </p>
              <ol className="mt-2 columns-1 gap-6 sm:columns-2 lg:columns-3">
                {rang.map((k, i) => {
                  const ude = k.startsWith("ude:");
                  return (
                    <li key={k} className="flex items-center gap-1.5 break-inside-avoid py-0.5">
                      <span className="w-6 text-right font-bold tabular-nums text-red-700">{i + 1}.</span>
                      <span className="text-slate-950">{ude ? k.slice(4) : k}</span>
                      <span className="text-xs text-slate-500">{ude ? "ude" : "hjemme"}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-5">
        {!kunLaes && aaben && (
          <section
            ref={formRef}
            style={anker.form !== null ? { top: anker.form } : undefined}
            className={`max-w-2xl scroll-mt-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 ${
              anker.form !== null ? "absolute inset-x-0 z-40 mx-auto shadow-2xl" : ""
            }`}
          >
            <h2 className="text-lg font-bold tracking-tight text-slate-950">
              {retId ? "Ret booking" : "Ny booking"}
            </h2>

            <form
              onSubmit={gem}
              noValidate
              className="mt-4 grid grid-cols-2 gap-3"
            >
              <div>
                <label htmlFor="hold" className={MAERKAT}>
                  Hold
                </label>
                <select
                  id="hold"
                  className={`${FELT} mt-1`}
                  value={v.hold}
                  onChange={(e) => saet("hold", e.target.value)}
                >
                  <option value="">Vælg hold</option>
                  {(retId && v.hold && !bookbare.includes(v.hold)
                    ? [...bookbare, v.hold]
                    : bookbare
                  ).map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dato" className={MAERKAT}>
                  Dato
                </label>
                <input
                  id="dato"
                  type="date"
                  className={`${FELT} mt-1`}
                  value={v.dato}
                  min={retId ? undefined : iDag}
                  onChange={(e) => saet("dato", e.target.value)}
                />
              </div>

              {(dubletter.kampe.length > 0 || dubletter.bookinger.length > 0) && (
                <div
                  role="status"
                  className="col-span-2 grid gap-2 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900"
                >
                  <p className="font-semibold">
                    {v.hold} har allerede noget {kortDag(v.dato)}:
                  </p>
                  {dubletter.bookinger.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Booking mod {b.modstander}, kamera kl. {visKl(b.start)}–{visKl(b.slut)}
                      </span>
                      <button
                        type="button"
                        onClick={() => ret(b)}
                        className="rounded-md border border-amber-500 bg-white px-2.5 py-1 text-xs! font-bold! text-amber-900 hover:bg-amber-100"
                      >
                        Ret den
                      </button>
                    </div>
                  ))}
                  {dubletter.kampe.map((k) => (
                    <div key={k.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Kamp mod {k.modstander} kl. {visKl(k.kl)} ({k.sted})
                        {k.fravalgt ? ", markeret Bruger ikke VEO" : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => vaelgKamp(k)}
                        className="rounded-md border border-amber-500 bg-white px-2.5 py-1 text-xs! font-bold! text-amber-900 hover:bg-amber-100"
                      >
                        Brug den
                      </button>
                    </div>
                  ))}
                  <p className="text-xs text-amber-800">
                    Er det en anden kamp, så fortsæt bare.
                  </p>
                </div>
              )}

              <fieldset className="col-span-2">
                <legend className={MAERKAT}>Hjemme eller ude</legend>
                <div className="mt-1 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-300">
                  {(["hjemme", "ude"] as const).map((s) => (
                    <label
                      key={s}
                      className={`cursor-pointer py-2 text-center text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-red-700 ${
                        v.sted === s
                          ? "bg-red-700 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="sted"
                        value={s}
                        checked={v.sted === s}
                        onChange={() => saet("sted", s)}
                        className="sr-only"
                      />
                      {s === "hjemme" ? "Hjemme" : "Ude"}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="col-span-2">
                <label htmlFor="mod" className={MAERKAT}>
                  Modstander
                </label>
                <input
                  id="mod"
                  maxLength={60}
                  autoComplete="off"
                  className={`${FELT} mt-1`}
                  value={v.modstander}
                  onChange={(e) => saet("modstander", e.target.value)}
                />
              </div>

              <TidVaelger
                id="start"
                label="Kampstart"
                vaerdi={v.kampStart}
                saet={(x) => saet("kampStart", x)}
              />
              <TidVaelger
                id="slut"
                label="Kampslut"
                vaerdi={v.kampSlut}
                saet={(x) => saet("kampSlut", x)}
              />

              {(
                <fieldset className="col-span-2 rounded-lg bg-slate-50 p-3">
                  <legend className="sr-only">Kamera reserveret</legend>
                  <p className="text-sm font-semibold text-slate-800">
                    Kamera reserveret
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-slate-600">
                    Foreslået {ude ? `${tekstMin(kt.udeFoer)} før og ${tekstMin(kt.udeEfter)} efter udekampen` : `${tekstMin(kt.hjemmeFoer)} før og ${tekstMin(kt.hjemmeEfter)} efter kampen`}. Ret tiderne, hvis det passer bedre.
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <TidVaelger
                      id="fra"
                      label="Fra"
                      vaerdi={v.start}
                      saet={(x) => saet("start", x)}
                    />
                    <TidVaelger
                      id="til"
                      label="Til"
                      vaerdi={v.slut}
                      saet={(x) => saet("slut", x)}
                    />
                  </div>
                </fieldset>
              )}

              <div>
                <label htmlFor="navn" className={MAERKAT}>
                  Dit navn
                </label>
                <input
                  id="navn"
                  maxLength={60}
                  autoComplete="name"
                  className={`${FELT} mt-1`}
                  value={v.navn}
                  onChange={(e) => saet("navn", e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="mobil" className={MAERKAT}>
                  Mobilnummer
                </label>
                <input
                  id="mobil"
                  type="tel"
                  maxLength={20}
                  autoComplete="tel"
                  className={`${FELT} mt-1`}
                  value={v.mobil}
                  onChange={(e) => saet("mobil", e.target.value)}
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="email" className={MAERKAT}>
                  Din mail
                </label>
                <input
                  id="email"
                  type="email"
                  maxLength={120}
                  autoComplete="email"
                  className={`${FELT} mt-1`}
                  value={v.email}
                  placeholder={retId ? "Tom: den gemte mail beholdes" : ""}
                  onChange={(e) => saet("email", e.target.value)}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Til besked om venteliste. Vises ikke for andre.
                </p>
              </div>

              <p
                role="status"
                className={`col-span-2 rounded-lg px-3 py-2 text-sm ${
                  advarsel
                    ? "bg-red-50 font-semibold text-red-900"
                    : "bg-slate-50 text-slate-700"
                }`}
              >
                {advarsel ? status.slice(1) : status}
              </p>

              {fejl && (
                <p
                  role="alert"
                  className="col-span-2 text-sm font-semibold text-red-700"
                >
                  {fejl}
                </p>
              )}

              <div className="col-span-2 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={venter || kunneIkkeLaese}
                  className="rounded-lg bg-red-700 px-4 py-2.5 text-sm! font-bold! text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {venter
                    ? "Gemmer …"
                    : retId
                      ? "Gem ændring"
                      : advarsel && status.includes("venteliste som")
                        ? "Skriv på venteliste"
                        : "Book tiden"}
                </button>
                <button
                  type="button"
                  onClick={luk}
                  disabled={venter}
                  className={NAV}
                >
                  Annullér
                </button>
                {retId && (
                  <>
                    <button
                      type="button"
                      disabled={venter}
                      onClick={() => {
                        const b = bookinger.find((x) => x.id === retId);
                        if (b) slet(b);
                      }}
                      className={NAV}
                    >
                      Slet booking
                    </button>
                    {v.kampId && (
                      <button
                        type="button"
                        disabled={venter}
                        onClick={() => {
                          const b = bookinger.find((x) => x.id === retId);
                          if (!b?.kampId) return;
                          start(async () => {
                            const s1 = await sletVeoBooking(b.id);
                            if (!s1.ok) return setFejl(s1.fejl);
                            svar(await fravaelgVeoKamp(b.kampId!, lk().navn || v.navn), luk);
                          });
                        }}
                        className={NAV}
                      >
                        Skal ikke bruge VEO
                      </button>
                    )}
                  </>
                )}
              </div>
            </form>
          </section>
        )}

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold tracking-tight text-slate-950">
              Kalender{" "}
              <span className="font-semibold text-slate-500">
                · {ugeTitel(uge)}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={NAV}
                onClick={() => setUge(naboUge(uge, -1))}
              >
                ← Forrige
              </button>
              <button
                type="button"
                className={NAV}
                onClick={() => setUge(ugeNoegleForDato(iDag))}
              >
                I dag
              </button>
              <button
                type="button"
                className={NAV}
                onClick={() => setUge(naboUge(uge, 1))}
              >
                Næste →
              </button>
              {naesteEfterUgen && (
                <button
                  type="button"
                  className={NAV}
                  onClick={() => setUge(ugeNoegleForDato(naesteEfterUgen))}
                >
                  Næste kamp
                </button>
              )}
            </div>
          </div>
          {valgt && !kunLaes && (
            <div
              role="dialog"
              aria-label="Kamp"
              style={anker.valgt !== null ? { top: anker.valgt } : undefined}
              className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm ${
                anker.valgt !== null ? "absolute inset-x-0 z-40 shadow-2xl" : ""
              }`}
            >
              <span className="w-full min-w-0 text-slate-950 sm:w-auto sm:flex-1">
                <span className="font-semibold">{valgt.hold}</span> mod {valgt.modstander} ({valgt.sted}),{" "}
                {kortDag(valgt.dato)} kl. {visKl(valgt.kl)}
                <span className="ml-2 align-middle">
                  {valgt.fravalgt ? (
                    <span className="text-xs font-semibold text-slate-500">
                      Bruger ikke VEO{valgt.fravalgtAf ? ` · valgt af ${valgt.fravalgtAf}` : ""}
                    </span>
                  ) : (
                    <MaglerSvar />
                  )}
                </span>
              </span>
              <button
                type="button"
                disabled={venter}
                className={NAV}
                onClick={() => {
                  const k = valgt;
                  vaelgKampen(null);
                  vaelgKamp(k);
                }}
              >
                {valgt.fravalgt ? "Book alligevel" : "Book"}
              </button>
              <button
                type="button"
                disabled={venter}
                className={NAV}
                onClick={() => {
                  const k = valgt;
                  vaelgKampen(null);
                  if (k.fravalgt) fortrydFravalg(k);
                  else fravaelg(k);
                }}
              >
                {valgt.fravalgt ? "Fortryd, mangler svar" : "Skal ikke bruge VEO"}
              </button>
              <button type="button" className={NAV} onClick={() => vaelgKampen(null)}>
                Luk
              </button>
            </div>
          )}
          <div className="mt-3">
            <UgePlan
              datoer={datoer}
              bookinger={bookinger}
              iDag={iDag}
              hold={rang}
              fristDage={fristDage}
              vaelgBooking={kunLaes ? undefined : ret}
              vaelgDag={
                kunLaes
                  ? undefined
                  : (d) => {
                      if (!aaben) nulstil();
                      saet("dato", d);
                      aabn();
                    }
              }
              kampe={kunLaes ? [] : alleKampe}
              kameraTid={kt}
              vaelgKamp={kunLaes ? undefined : (k) => (kanRette(k.hold) ? vaelgKampen(k) : ikkeMit(k.hold))}
            />
          </div>
        </section>
      </div>

      {!kunLaes && kampe.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold tracking-tight text-slate-950">
            Kampe uden svar
          </h2>
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {kampe.slice(0, 12).map((k) => (
              <li
                key={k.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm"
              >
                <span className="w-full shrink-0 text-slate-600 sm:w-40">
                  {kortDag(k.dato)} kl. {visKl(k.kl)}
                </span>
                <span className="w-full min-w-0 text-slate-950 sm:w-auto sm:flex-1">
                  <span className="font-semibold">{k.hold}</span> mod{" "}
                  {k.modstander} ({k.sted})
                </span>
                <MaglerSvar />
                {kanRette(k.hold) && (
                  <>
                    <button
                      type="button"
                      onClick={() => vaelgKamp(k)}
                      disabled={venter}
                      className={NAV}
                    >
                      Book
                    </button>
                    <button
                      type="button"
                      onClick={() => fravaelg(k)}
                      disabled={venter}
                      className={NAV}
                    >
                      Skal ikke bruge VEO
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!kunLaes && fravalgte.length > 0 && (
        <details className="mt-4 rounded-xl border border-slate-200 bg-white">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700">
            Bruger ikke VEO ({fravalgte.length})
          </summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {fravalgte.map((k) => (
              <li
                key={k.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm"
              >
                <span className="w-full shrink-0 text-slate-600 sm:w-40">
                  {kortDag(k.dato)} kl. {visKl(k.kl)}
                </span>
                <span className="w-full min-w-0 text-slate-950 sm:w-auto sm:flex-1">
                  <span className="font-semibold">{k.hold}</span> mod{" "}
                  {k.modstander} ({k.sted})
                </span>
                <span className="text-xs text-slate-500">
                  Bruger ikke VEO
                  {k.fravalgtAf ? ` · valgt af ${k.fravalgtAf}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => fortrydFravalg(k)}
                  disabled={venter}
                  className={NAV}
                >
                  Fortryd
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-6">
        <BookingListe
          bookinger={bookinger}
          iDag={iDag}
          hold={alleHold}
          rang={rang}
          fristDage={fristDage}
          ret={kunLaes ? undefined : ret}
          slet={kunLaes ? undefined : slet}
          optaget={venter}
        />
      </div>

      {toast && (
        <div
          role="status"
          style={anker.toast !== null ? { top: anker.toast } : undefined}
          className={`${anker.toast !== null ? "absolute" : "fixed bottom-4"} left-1/2 z-50 flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 py-2 pl-4 pr-2 text-sm text-white shadow-lg`}
        >
          <span>{toast.tekst}</span>
          {toast.fortryd ? (
            <button
              type="button"
              onClick={() => fortryd(toast.fortryd!)}
              className="rounded-lg bg-white px-3 py-1.5 text-sm! font-bold! text-slate-900 hover:bg-slate-100"
            >
              Fortryd
            </button>
          ) : (
            <button
              type="button"
              aria-label="Luk"
              onClick={() => setToast(null)}
              className="rounded-lg px-2 py-1 text-lg! leading-none text-slate-300 hover:text-white"
            >
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function tekstMin(m: number): string {
  if (m % 60 === 0 && m >= 60) return m === 60 ? "1 time" : `${m / 60} timer`;
  return `${m} min.`;
}

function tjekFormular(v: Indtastning, iDag: string, ny: boolean): string {
  if (!v.hold) return "Vælg et hold.";
  if (!v.dato) return "Vælg en dato.";
  if (ny && v.dato < iDag) return "Datoen er passeret. Vælg en kommende dato.";
  if (!v.modstander.trim()) return "Skriv modstanderen.";
  if (!v.kampStart || !v.kampSlut) return "Vælg kampstart og kampslut.";
  if (v.kampStart >= v.kampSlut) return "Kampslut skal ligge efter kampstart.";
  if (!v.start || v.start > v.kampStart)
    return "Kameraet skal være reserveret fra senest kampstart.";
  if (!v.slut || v.slut < v.kampSlut)
    return "Kameraet skal være reserveret til mindst kampslut.";
  if (v.navn.trim().length < 2)
    return "Skriv dit navn, så de andre hold kan kontakte dig.";
  if (!normalTlf(v.mobil)) return "Skriv et mobilnummer med 8 cifre.";
  if (ny && !normalEmail(v.email))
    return "Skriv din mail, så du får besked, hvis I rykkes på venteliste.";
  if (v.email.trim() && !normalEmail(v.email))
    return "Mailadressen ser ikke rigtig ud.";
  return "";
}

function TidVaelger({
  id,
  label,
  vaerdi,
  saet,
}: {
  id: string;
  label: string;
  vaerdi: string;
  saet: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={MAERKAT}>
        {label}
      </label>
      <select
        id={id}
        className={`${FELT} mt-1`}
        value={vaerdi}
        onChange={(e) => saet(e.target.value)}
      >
        <option value="">Vælg</option>
        {TIDER.map((t) => (
          <option key={t} value={t}>
            {visKl(t)}
          </option>
        ))}
      </select>
    </div>
  );
}
