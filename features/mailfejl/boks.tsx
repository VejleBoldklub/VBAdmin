"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendMailIgen, skjulMailFejl } from "./handlinger";

export type Raekke = {
  id: string;
  oprettet: string;
  til: string;
  emne: string;
  grund: string;
  gensend: boolean;
  forsoeg: number;
};

function tid(iso: string): string {
  return new Date(iso).toLocaleString("da-DK", {
    timeZone: "Europe/Copenhagen",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Oversætter de almindelige SMTP-fejl, så man kan se, hvad der skal gøres.
function forklaring(grund: string): string {
  if (/535|auth/i.test(grund)) return "Login til mailserveren blev afvist (forkert adgangskode?)";
  if (/Mangler/i.test(grund)) return "Mailopsætningen mangler i Vercel";
  if (/timeout|ETIMEDOUT|ECONN/i.test(grund)) return "Mailserveren svarede ikke";
  if (/afviste modtageren/i.test(grund)) return "Modtageradressen blev afvist";
  return grund;
}

export function MailFejlBoks({ raekker }: { raekker: Raekke[] }) {
  const router = useRouter();
  const [venter, start] = useTransition();
  const [besked, setBesked] = useState<Record<string, string>>({});

  if (raekker.length === 0) return null;

  function koer(id: string, fn: (id: string) => Promise<{ ok: boolean; besked?: string; fejl?: string }>) {
    start(async () => {
      const r = await fn(id);
      setBesked((b) => ({ ...b, [id]: r.ok ? (r.besked ?? "") : (r.fejl ?? "") }));
      if (r.ok) router.refresh();
    });
  }

  return (
    <section className="mt-6 rounded-xl border-2 border-red-600 bg-red-50 p-4 sm:p-5" aria-labelledby="mailfejl-titel">
      <h2 id="mailfejl-titel" className="text-base font-bold text-red-800">
        {raekker.length === 1 ? "1 mail kunne ikke sendes" : `${raekker.length} mails kunne ikke sendes`}
      </h2>
      <ul className="mt-3 divide-y divide-red-200">
        {raekker.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{r.emne}</p>
              <p className="text-slate-700">
                Til {r.til} · {tid(r.oprettet)}
                {r.forsoeg > 1 ? ` · ${r.forsoeg} forsøg` : ""}
              </p>
              <p className="text-red-800">{forklaring(r.grund)}</p>
              {besked[r.id] && <p className="mt-1 font-semibold text-slate-900">{besked[r.id]}</p>}
            </div>
            <div className="flex gap-2">
              {r.gensend ? (
                <button
                  type="button"
                  disabled={venter}
                  onClick={() => koer(r.id, sendMailIgen)}
                  className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  Send igen
                </button>
              ) : (
                <span className="self-center text-xs text-slate-600">Kode/link: bed om en ny</span>
              )}
              <button
                type="button"
                disabled={venter}
                onClick={() => koer(r.id, skjulMailFejl)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-50"
              >
                Skjul
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
