"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Ansvarlig } from "@/features/veobooking/traener";
import { gemVeoAnsvarlig, sletVeoAnsvarlig } from "../actions";

// Holdansvarlige: kun de kan booke og rette for deres hold på trænersiden.
// Et hold uden ansvarlig kan kun bookes her i Admin.

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-40";
const ROED =
  "rounded-lg bg-red-700 px-4 py-2 text-sm! font-bold! text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2";
const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

type Form = { navn: string; email: string; mobil: string; hold: string[] };
const TOM: Form = { navn: "", email: "", mobil: "", hold: [] };

export default function Ansvarlige({ ansvarlige, hold }: { ansvarlige: Ansvarlig[]; hold: string[] }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(TOM);
  const [retId, setRetId] = useState<string | null>(null);
  const [aaben, setAaben] = useState(false);
  const [fejl, setFejl] = useState("");
  const [venter, start] = useTransition();

  const daekket = new Set(ansvarlige.flatMap((a) => a.hold));
  const uden = hold.filter((h) => !daekket.has(h));

  const luk = () => {
    setF(TOM);
    setRetId(null);
    setAaben(false);
    setFejl("");
  };

  const gem = (e: React.FormEvent) => {
    e.preventDefault();
    setFejl("");
    start(async () => {
      const s = await gemVeoAnsvarlig(f, retId ?? "");
      if (!s.ok) return setFejl(s.fejl);
      luk();
      router.refresh();
    });
  };

  const slet = (a: Ansvarlig) => {
    if (!window.confirm(`Slet ${a.navn} som ansvarlig? ${a.navn} bliver logget ud på trænersiden.`)) return;
    start(async () => {
      const s = await sletVeoAnsvarlig(a.id);
      if (!s.ok) return setFejl(s.fejl);
      if (retId === a.id) luk();
      router.refresh();
    });
  };

  return (
    <section className="mt-10 max-w-2xl">
      <h2 className="text-lg font-bold text-slate-950">Ansvarlige</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        Kun holdets ansvarlige kan booke og rette på trænersiden. De logger ind med deres mail og en kode. En person kan
        være ansvarlig for flere hold. Her i Admin kan du rette alt.
      </p>

      {uden.length > 0 && (
        <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="font-bold">Ingen ansvarlig, kan ikke booke</p>
          <p className="mt-1">{uden.join(", ")}</p>
        </div>
      )}

      {ansvarlige.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {ansvarlige.map((a) => (
            <li key={a.id} className="flex flex-wrap items-start gap-3 px-3 py-2.5">
              <div className="min-w-48 flex-1 text-sm">
                <p className="font-semibold text-slate-950">{a.navn}</p>
                <p className="text-slate-600">
                  {a.email}
                  {a.mobil ? ` · ${a.mobil}` : ""}
                </p>
                <p className="mt-0.5 text-slate-800">
                  {a.hold.length > 0 ? a.hold.join(", ") : <span className="text-amber-700">Intet hold valgt</span>}
                </p>
              </div>
              <button
                type="button"
                className={KNAP}
                disabled={venter}
                onClick={() => {
                  setRetId(a.id);
                  setF({ navn: a.navn, email: a.email, mobil: a.mobil, hold: a.hold });
                  setAaben(true);
                  setFejl("");
                }}
              >
                Ret
              </button>
              <button type="button" className={KNAP} disabled={venter} onClick={() => slet(a)}>
                Slet
              </button>
            </li>
          ))}
        </ul>
      )}

      {!aaben ? (
        <button type="button" className={`${ROED} mt-4`} onClick={() => setAaben(true)}>
          Tilføj ansvarlig
        </button>
      ) : (
        <form onSubmit={gem} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="text-sm font-bold text-slate-900">{retId ? "Ret ansvarlig" : "Ny ansvarlig"}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">
              Navn
              <input className={`${FELT} mt-1`} value={f.navn} onChange={(e) => setF({ ...f, navn: e.target.value })} required />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Mail
              <input
                type="email"
                className={`${FELT} mt-1`}
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
                required
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Mobil
              <input
                inputMode="tel"
                className={`${FELT} mt-1`}
                value={f.mobil}
                onChange={(e) => setF({ ...f, mobil: e.target.value })}
              />
            </label>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold text-slate-700">Hold</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
              {hold.map((h) => (
                <label key={h} className="flex items-center gap-1.5 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-red-700"
                    checked={f.hold.includes(h)}
                    onChange={(e) =>
                      setF({ ...f, hold: e.target.checked ? [...f.hold, h] : f.hold.filter((x) => x !== h) })
                    }
                  />
                  {h}
                </label>
              ))}
            </div>
          </fieldset>
          {fejl && (
            <p role="alert" className="text-sm text-red-700">
              {fejl}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className={ROED} disabled={venter}>
              Gem
            </button>
            <button type="button" className={KNAP} disabled={venter} onClick={luk}>
              Annuller
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
