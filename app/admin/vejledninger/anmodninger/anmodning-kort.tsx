"use client";

import { useState, useTransition } from "react";
import { STATUS_NAVNE, type Anmodning } from "@/features/vejledninger/anmodning-typer";
import { visVaerdi } from "@/features/vejledninger/handlinger";
import type { BaneStatus, PlanLedighed } from "@/features/vejledninger/ledighed";
import { besluttAnmodning } from "./actions";

const STATUS_FARVE = {
  ny: "bg-amber-100 text-amber-900 ring-amber-200",
  godkendt: "bg-green-100 text-green-900 ring-green-200",
  afvist: "bg-red-100 text-red-900 ring-red-200",
} as const;

const BANE_FARVE: Record<BaneStatus, string> = {
  ledig: "border-green-200 bg-green-50 text-green-900",
  delvis: "border-amber-200 bg-amber-50 text-amber-900",
  optaget: "border-slate-200 bg-slate-100 text-slate-500",
};

const BANE_TEKST: Record<BaneStatus, string> = { ledig: "Ledig", delvis: "Halv ledig", optaget: "Optaget" };

function tidspunkt(iso: string): string {
  return new Date(iso).toLocaleString("da-DK", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Copenhagen",
  });
}

export function AnmodningKort({
  anmodning: a,
  ledighed,
}: {
  anmodning: Anmodning;
  ledighed: { planer: PlanLedighed[]; fejl: string | null } | null;
}) {
  const [kommentar, setKommentar] = useState("");
  const [besked, setBesked] = useState<string | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function beslut(status: "godkendt" | "afvist") {
    if (status === "afvist" && !window.confirm("Afvis anmodningen? Træneren får en mail.")) return;
    startTransition(async () => {
      try {
        const svar = await besluttAnmodning(a.id, status, kommentar);
        if (svar.ok) {
          setFejl(null);
          setBesked(
            svar.mailSendt
              ? `${STATUS_NAVNE[status]}. Træneren har fået en mail.`
              : `${STATUS_NAVNE[status]}, men mailen til træneren kunne ikke sendes. Skriv til ${a.traenerMail}.`
          );
        } else setFejl(svar.fejl);
      } catch (err) {
        console.error("Beslutning fejlede:", err);
        setFejl("Serveren svarede ikke. Prøv igen.");
      }
    });
  }

  const udfyldte = a.data.filter((d) => d.vaerdi.trim() !== "");

  return (
    <article id={`a-${a.id}`} className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{a.guideTitel}</p>
          <p className="mt-1 font-bold text-slate-950">
            {a.traenerNavn}{" "}
            <a href={`mailto:${a.traenerMail}`} className="font-normal text-red-700 underline underline-offset-2">
              {a.traenerMail}
            </a>
          </p>
          <p className="text-xs text-slate-500">Sendt {tidspunkt(a.oprettet)}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${STATUS_FARVE[a.status]}`}>
          {STATUS_NAVNE[a.status]}
        </span>
      </div>

      {udfyldte.length > 0 && (
        <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          {udfyldte.map((d) => (
            <div key={d.noegle} className="contents">
              <dt className="text-slate-500">{d.label}</dt>
              <dd className="font-semibold text-slate-900">{visVaerdi(d, d.vaerdi)}</dd>
            </div>
          ))}
        </dl>
      )}

      {ledighed && (
        <section className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Ledighed i baneplanen</h3>
          {ledighed.fejl && <p className="mt-2 text-sm text-red-700">{ledighed.fejl}</p>}
          {ledighed.planer.map((p) => (
            <div key={p.saeson} className="mt-2">
              <p className="text-sm text-slate-700">
                <span className="font-semibold">{p.saeson}</span> · {p.dag} {p.tidsrum}
              </p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-3">
                {p.baner.map((b) => (
                  <li key={b.bane} className={`rounded-xl border px-3 py-2 text-sm ${BANE_FARVE[b.status]}`}>
                    <p className="flex items-center justify-between gap-2 font-semibold">
                      {b.bane}
                      <span className="text-xs">{BANE_TEKST[b.status]}</span>
                    </p>
                    {b.tildelinger.map((t, i) => (
                      <p key={i} className="truncate text-xs">
                        {t.tid} {t.hold}
                        {t.halv ? " (halv)" : ""}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mt-2 text-xs text-slate-500">
            Ugeplanen for ugedagen, to timer fra det ønskede tidspunkt. Kampe og reservationer uden for baneplanen
            er ikke med.
          </p>
        </section>
      )}

      {a.status !== "ny" ? (
        <div className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-600">
          {a.kommentar && <p className="whitespace-pre-line text-slate-800">“{a.kommentar}”</p>}
          <p className="mt-1 text-xs">
            {STATUS_NAVNE[a.status]} {a.besluttetAt ? tidspunkt(a.besluttetAt) : ""}
            {a.besluttetAf ? ` af ${a.besluttetAf}` : ""}
          </p>
        </div>
      ) : besked ? (
        <p role="status" className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
          {besked}
        </p>
      ) : (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
              Kommentar til træneren (valgfri)
            </span>
            <textarea
              rows={2}
              value={kommentar}
              onChange={(e) => setKommentar(e.target.value)}
              placeholder="Fx: Bane 3 kl. 17.00 — dommer er bestilt."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => beslut("godkendt")}
              className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
            >
              Godkend
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => beslut("afvist")}
              className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
            >
              Afvis
            </button>
          </div>
          {fejl && (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-700">
              {fejl}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
