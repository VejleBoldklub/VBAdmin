"use client";

import { useEffect, useRef, useState } from "react";
import { IconArrowLeft, IconArrowRight, IconCheck, IconRefresh, IconX } from "@tabler/icons-react";
import { GuideIkon, standardIkon } from "@/features/vejledninger/ikoner";
import { Markdown } from "@/features/vejledninger/markdown";
import type { GuideNode, InputFelt, Svar } from "@/features/vejledninger/typer";
import { tjekVaerdi, udfyld, visVaerdi } from "@/features/vejledninger/handlinger";
import type { Valg } from "@/features/vejledninger/validering";
import { HandlingKnapper } from "./handling-knapper";
import { FARVE } from "./udseende";

// Ét trin ad gangen, som et stort kort.
//
// Bygget til en træner på sidelinjen med telefonen i den ene hånd: knapperne
// er store nok til en tommelfinger, teksten er stor, og der er aldrig mere end
// ét valg at tage stilling til. Tilstanden ejes af GuideVisning, så et klik i
// diagrammet kan springe ind et bestemt sted.

export type SendAnmodning = (noegle: string, navn: string, mail: string, honeypot: string) => Promise<Svar>;

type Props = {
  noder: GuideNode[];
  historik: Valg[];
  retning: "frem" | "tilbage";
  afstand: Map<string, number>;
  // Det, træneren har udfyldt på input-trin undervejs.
  vaerdier: Record<string, string>;
  saetVaerdier: (nye: Record<string, string>) => void;
  sendAnmodning: SendAnmodning;
  frem: (svar: "Ja" | "Nej" | null) => void;
  tilbage: () => void;
  gaaTil: (indeks: number) => void;
  forfra: () => void;
  // Fra editoren: fokus må ikke flytte sig ind i forhåndsvisningen, mens der
  // skrives i formularen ved siden af.
  flytFokus?: boolean;
};

const FELT =
  "mt-1.5 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-950 shadow-sm focus-visible:border-[#e8191f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e8191f]/15";

const PRIMAER_KNAP =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#e8191f] px-5 text-lg font-bold text-white shadow-sm transition-[background-color,transform] hover:bg-[#a50d12] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e8191f]/30 sm:w-auto sm:min-w-64";

export function Interaktiv({
  noder,
  historik,
  retning,
  afstand,
  vaerdier,
  saetVaerdier,
  sendAnmodning,
  frem,
  tilbage,
  gaaTil,
  forfra,
  flytFokus = true,
}: Props) {
  const overskriftRef = useRef<HTMLHeadingElement>(null);
  const foersteGang = useRef(true);

  const efterNoegle = new Map(noder.map((n) => [n.noegle, n]));
  const aktuel = efterNoegle.get(historik[historik.length - 1]?.noegle ?? "");
  const trinNr = historik.length;

  // Skærmlæsere skal have det nye trin læst op. Ikke ved første visning — så
  // ville siden hoppe ned til kortet, før man har set titlen.
  useEffect(() => {
    if (foersteGang.current) {
      foersteGang.current = false;
      return;
    }
    if (flytFokus) overskriftRef.current?.focus({ preventScroll: true });
  }, [trinNr, aktuel?.noegle, flytFokus]);

  if (!aktuel) {
    return (
      <p className="rounded-3xl border border-slate-200 bg-white p-6 text-slate-600">
        Vejledningen har ingen trin endnu.
      </p>
    );
  }

  const f = FARVE[aktuel.farve];
  const erSlut = aktuel.type === "end";

  // Værdierne, som de skal stå i tekster og knapper: en dato som "lørdag 5.
  // december 2026", ikke "2026-12-05". Formularerne bruger de rå værdier.
  const tekstVaerdier = Object.fromEntries(
    noder
      .flatMap((n) => (n.type === "input" ? n.felter : []))
      .filter((felt) => vaerdier[felt.noegle]?.trim())
      .map((felt) => [felt.noegle, visVaerdi(felt, vaerdier[felt.noegle])])
  );

  // Fremdriften måles mod den korteste vej, der er tilbage. Den er ikke
  // nødvendigvis den, man ender med at gå, men den er ærlig: linjen kan aldrig
  // vise længere, end man faktisk er.
  const tilbageTil = afstand.get(aktuel.noegle) ?? 1;
  const procent = erSlut ? 100 : Math.max(6, Math.round(((trinNr - 1) / (trinNr - 1 + tilbageTil)) * 100));

  const svar = historik
    .map((v, i) => ({ ...v, i, node: efterNoegle.get(v.noegle) }))
    .filter((v) => v.svar && v.node);

  const eyebrow = erSlut
    ? "Sådan ender det"
    : aktuel.type === "question"
      ? "Spørgsmål"
      : aktuel.type === "input"
        ? "Udfyld"
        : aktuel.type === "send-anmodning"
          ? "Send anmodning"
          : `Trin ${trinNr}`;

  // Felterne, træneren har udfyldt på vejen hertil — til opsummeringen før en
  // anmodning sendes.
  const udfyldteFelter = historik
    .map((v) => efterNoegle.get(v.noegle))
    .flatMap((n) => (n?.type === "input" ? n.felter : []));

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={tilbage}
          disabled={historik.length <= 1}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f]"
        >
          <IconArrowLeft aria-hidden="true" className="size-4" stroke={2.2} />
          Tilbage
        </button>
        <p className="text-sm font-semibold tabular-nums text-slate-500" aria-live="polite">
          {erSlut ? "Færdig" : `Trin ${trinNr}`}
        </p>
      </div>

      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200/80"
        role="progressbar"
        aria-label="Fremdrift"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={procent}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${
            erSlut && aktuel.farve === "green" ? "bg-[#2f7d4a]" : "bg-[#e8191f]"
          }`}
          style={{ width: `${procent}%` }}
        />
      </div>

      {svar.length > 0 && (
        <nav aria-label="Dine svar" className="mt-4">
          <ol className="flex flex-wrap gap-2">
            {svar.map((v) => (
              <li key={v.i} className="vb-fade min-w-0 max-w-full">
                <button
                  type="button"
                  onClick={() => gaaTil(v.i)}
                  title="Gå tilbage til dette spørgsmål"
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-left text-xs font-medium text-slate-600 shadow-sm transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f]"
                >
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${
                      v.svar === "Ja" ? "bg-[#2f7d4a]" : "bg-[#e8191f]"
                    }`}
                  >
                    {v.svar === "Ja" ? (
                      <IconCheck aria-hidden="true" className="size-3" stroke={3} />
                    ) : (
                      <IconX aria-hidden="true" className="size-3" stroke={3} />
                    )}
                    {v.svar}
                  </span>
                  <span className="truncate">{v.node!.overskrift}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <article
        key={`${trinNr}-${aktuel.noegle}`}
        className={`mt-4 overflow-hidden rounded-[1.75rem] border shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-18px_rgba(15,23,42,0.28)] ${
          erSlut ? `${f.flade} ${f.kant}` : "border-slate-200 bg-white"
        } ${retning === "frem" ? "vb-ind-frem" : "vb-ind-tilbage"}`}
      >
        <div className={`h-1.5 ${f.streg}`} />
        <div className="p-5 sm:p-8">
          <div className="flex items-center gap-3">
            <span
              className={`grid size-12 shrink-0 place-items-center rounded-2xl ${
                aktuel.type === "question" ? "bg-slate-900 text-white" : f.boble
              }`}
            >
              <GuideIkon navn={aktuel.ikon} reserve={standardIkon(aktuel.type, aktuel.farve)} className="size-6" />
            </span>
            <p className={`text-xs font-bold uppercase tracking-[0.16em] ${erSlut ? f.accent : "text-slate-500"}`}>
              {eyebrow}
            </p>
          </div>

          <h2
            ref={overskriftRef}
            tabIndex={-1}
            className={`mt-4 text-[1.6rem] font-bold leading-[1.2] tracking-tight outline-none sm:text-[1.85rem] ${
              erSlut ? f.tekst : "text-slate-950"
            }`}
          >
            {udfyld(aktuel.overskrift, tekstVaerdier)}
          </h2>

          <Markdown
            tekst={udfyld(aktuel.broedtekst, tekstVaerdier)}
            className={`vb-guide-tekst mt-3 text-[1.05rem] leading-7 ${erSlut ? f.tekst : "text-slate-700"}`}
          />

          {aktuel.billedeUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={aktuel.billedeUrl}
              alt=""
              loading="lazy"
              className="mt-5 w-full rounded-2xl border border-slate-200 bg-slate-50 object-contain"
            />
          )}

          {aktuel.handlinger.length > 0 && (
            <div className="mt-6">
              <HandlingKnapper handlinger={aktuel.handlinger} vaerdier={tekstVaerdier} />
            </div>
          )}

          <div className="mt-7">
            {aktuel.type === "question" && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => frem("Ja")}
                  className="inline-flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-[#2f7d4a] px-4 text-xl font-bold text-white shadow-sm transition-[background-color,transform] hover:bg-[#24613a] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2f7d4a]/30"
                >
                  <IconCheck aria-hidden="true" className="size-6" stroke={2.6} />
                  Ja
                </button>
                <button
                  type="button"
                  onClick={() => frem("Nej")}
                  className="inline-flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-[#e8191f] px-4 text-xl font-bold text-white shadow-sm transition-[background-color,transform] hover:bg-[#a50d12] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e8191f]/30"
                >
                  <IconX aria-hidden="true" className="size-6" stroke={2.6} />
                  Nej
                </button>
              </div>
            )}

            {aktuel.type === "step" && (
              <button
                type="button"
                onClick={() => frem(null)}
                className={
                  aktuel.handlinger.some((h) => h.primaer)
                    ? "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 text-lg font-bold text-slate-800 transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-900/15 sm:w-auto sm:min-w-64"
                    : PRIMAER_KNAP
                }
              >
                Det har jeg gjort
                <IconArrowRight aria-hidden="true" className="size-5" stroke={2.4} />
              </button>
            )}

            {aktuel.type === "input" && (
              <InputFormular
                key={aktuel.noegle}
                felter={aktuel.felter}
                vaerdier={vaerdier}
                onFaerdig={(nye) => {
                  saetVaerdier(nye);
                  frem(null);
                }}
              />
            )}

            {aktuel.type === "send-anmodning" && (
              <AnmodningFormular
                key={aktuel.noegle}
                felter={udfyldteFelter}
                vaerdier={vaerdier}
                send={(navn, mail, hp) => sendAnmodning(aktuel.noegle, navn, mail, hp)}
                onSendt={() => frem(null)}
              />
            )}

            {erSlut && (
              <button
                type="button"
                onClick={forfra}
                className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 text-lg font-bold text-white shadow-sm transition-[background-color,transform] hover:bg-slate-800 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-900/25 sm:w-auto sm:min-w-56"
              >
                <IconRefresh aria-hidden="true" className="size-5" stroke={2.2} />
                Start forfra
              </button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}

const INPUT_TYPE: Record<InputFelt["type"], string> = {
  tekst: "text",
  tal: "text",
  dato: "date",
  tid: "time",
};

function InputFormular({
  felter,
  vaerdier,
  onFaerdig,
}: {
  felter: InputFelt[];
  vaerdier: Record<string, string>;
  onFaerdig: (nye: Record<string, string>) => void;
}) {
  const [udkast, setUdkast] = useState<Record<string, string>>(() =>
    Object.fromEntries(felter.map((f) => [f.noegle, vaerdier[f.noegle] ?? ""]))
  );
  const [fejl, setFejl] = useState<Record<string, string>>({});

  function fortsaet(e: React.FormEvent) {
    e.preventDefault();
    const nyeFejl: Record<string, string> = {};
    for (const f of felter) {
      const t = tjekVaerdi(f, udkast[f.noegle] ?? "");
      if (t) nyeFejl[f.noegle] = t;
    }
    setFejl(nyeFejl);
    if (Object.keys(nyeFejl).length === 0) onFaerdig({ ...vaerdier, ...udkast });
  }

  return (
    <form onSubmit={fortsaet} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        {felter.map((f) => (
          <label key={f.noegle} className={f.type === "tekst" ? "block sm:col-span-2" : "block"}>
            <span className="text-sm font-semibold text-slate-800">
              {f.label}
              {f.paakraevet && <span className="text-[#e8191f]"> *</span>}
            </span>
            <input
              type={INPUT_TYPE[f.type]}
              inputMode={f.type === "tal" ? "numeric" : undefined}
              value={udkast[f.noegle] ?? ""}
              onChange={(e) => setUdkast((u) => ({ ...u, [f.noegle]: e.target.value }))}
              aria-invalid={fejl[f.noegle] ? true : undefined}
              className={`${FELT} ${fejl[f.noegle] ? "border-[#e8191f]" : ""}`}
            />
            {fejl[f.noegle] && (
              <span role="alert" className="mt-1 block text-sm font-semibold text-[#a50d12]">
                {fejl[f.noegle]}
              </span>
            )}
          </label>
        ))}
      </div>
      <button type="submit" className={`mt-6 ${PRIMAER_KNAP}`}>
        Fortsæt
        <IconArrowRight aria-hidden="true" className="size-5" stroke={2.4} />
      </button>
    </form>
  );
}

function AnmodningFormular({
  felter,
  vaerdier,
  send,
  onSendt,
}: {
  felter: InputFelt[];
  vaerdier: Record<string, string>;
  send: (navn: string, mail: string, honeypot: string) => Promise<Svar>;
  onSendt: () => void;
}) {
  const [navn, setNavn] = useState("");
  const [mail, setMail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [fejl, setFejl] = useState<string | null>(null);
  const [sender, setSender] = useState(false);

  const udfyldte = felter.filter((f) => vaerdier[f.noegle]?.trim());

  async function indsend(e: React.FormEvent) {
    e.preventDefault();
    setSender(true);
    setFejl(null);
    try {
      const svar = await send(navn, mail, honeypot);
      if (svar.ok) onSendt();
      else setFejl(svar.fejl);
    } catch (err) {
      console.error("Anmodningen kunne ikke sendes:", err);
      setFejl("Anmodningen kunne ikke sendes. Prøv igen.");
    } finally {
      setSender(false);
    }
  }

  return (
    <form onSubmit={indsend}>
      {udfyldte.length > 0 && (
        <dl className="mb-5 grid gap-x-4 gap-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200 sm:grid-cols-[auto_1fr]">
          {udfyldte.map((f) => (
            <div key={f.noegle} className="contents">
              <dt className="text-slate-500">{f.label}</dt>
              <dd className="font-semibold text-slate-900">{visVaerdi(f, vaerdier[f.noegle])}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-slate-800">
            Dit navn <span className="text-[#e8191f]">*</span>
          </span>
          <input
            required
            autoComplete="name"
            value={navn}
            onChange={(e) => setNavn(e.target.value)}
            className={FELT}
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-slate-800">
            Din mail <span className="text-[#e8191f]">*</span>
          </span>
          <input
            required
            type="email"
            autoComplete="email"
            value={mail}
            onChange={(e) => setMail(e.target.value)}
            className={FELT}
          />
        </label>
        {/* Honeypot: skjult for mennesker, udfyldt af robotter. */}
        <label className="absolute -left-[9999px]" aria-hidden="true">
          Hjemmeside
          <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
        </label>
      </div>

      <p className="mt-3 text-sm text-slate-500">Du får svar på mail, når anmodningen er behandlet.</p>

      {fejl && (
        <p role="alert" className="mt-3 rounded-xl bg-[#fdeced] px-4 py-3 text-sm font-semibold text-[#a50d12]">
          {fejl}
        </p>
      )}

      <button type="submit" disabled={sender} className={`mt-5 ${PRIMAER_KNAP}`}>
        {sender ? "Sender…" : "Send anmodning"}
        {!sender && <IconArrowRight aria-hidden="true" className="size-5" stroke={2.4} />}
      </button>
    </form>
  );
}
