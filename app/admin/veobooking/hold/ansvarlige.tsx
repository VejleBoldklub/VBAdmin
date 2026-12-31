"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Ansvarlig } from "@/features/veobooking/traener";
import { gemVeoAnsvarlig, sletVeoAnsvarlig } from "../actions";

// Holdansvarlige vises på holdets egen række. Et klik på et navn eller på
// "+ Ansvarlig" åbner formularen her under rækken. Kun holdets ansvarlige kan
// booke og rette på trænersiden; et hold uden ansvarlig kan kun bookes i Admin.

const KNAP =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm! font-semibold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-40";
const ROED =
  "rounded-lg bg-red-700 px-4 py-2 text-sm! font-bold! text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2";
const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

// Navnene på holdets række, eller "Ingen ansvarlig".
export function AnsvarligeChips({
  ansvarlige,
  alleHold = [],
  vaelg,
  ny,
  disabled,
}: {
  ansvarlige: Ansvarlig[];
  // Ansvarlige for alle hold: vises lysere på hver række (Kim 31.12.2026).
  alleHold?: Ansvarlig[];
  vaelg: (a: Ansvarlig) => void;
  ny: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
      {ansvarlige.length === 0 && (
        <span
          title={
            alleHold.length
              ? "Holdet har ingen egen ansvarlig, kun en for alle hold."
              : "Ingen kan booke for holdet på trænersiden, kun Admin."
          }
          className="rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-300"
        >
          {alleHold.length ? "Mangler egen" : "Ingen ansvarlig"}
        </span>
      )}
      {ansvarlige.map((a) => (
        <button
          key={a.id}
          type="button"
          disabled={disabled}
          onClick={() => vaelg(a)}
          title={`${a.email}${a.mobil ? ` · ${a.mobil}` : " · mangler mobil"}`}
          className={`rounded-full px-2.5 py-0.5 text-xs! font-semibold! ${a.mobil ? "bg-slate-100 text-slate-800 hover:bg-slate-200" : "bg-amber-50 text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"}`}
        >
          {a.navn}
          {!a.mobil && " · mangler mobil"}
        </button>
      ))}
      {alleHold.map((a) => (
        <button
          key={a.id}
          type="button"
          disabled={disabled}
          onClick={() => vaelg(a)}
          title={`${a.email} · ansvarlig for alle hold`}
          className="rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-xs! font-medium! text-slate-500 hover:bg-slate-50"
        >
          {a.navn} · alle hold
        </button>
      ))}
      <button
        type="button"
        disabled={disabled}
        onClick={ny}
        className="rounded-full px-2 py-0.5 text-xs! font-semibold! text-red-700 hover:bg-red-50"
      >
        + Ansvarlig
      </button>
    </div>
  );
}

type Form = { navn: string; email: string; mobil: string; hold: string[]; alleHold: boolean };

export function AnsvarligForm({
  start,
  hold,
  alle,
  luk,
}: {
  // Eksisterende person, eller kun det hold, der blev trykket på.
  start: Ansvarlig | { hold: string[]; alleHold?: boolean };
  hold: string[];
  alle: Ansvarlig[];
  luk: () => void;
}) {
  const router = useRouter();
  const id = "id" in start ? start.id : null;
  const [f, setF] = useState<Form>(
    "id" in start
      ? { navn: start.navn, email: start.email, mobil: start.mobil, hold: start.hold, alleHold: start.alleHold }
      : { navn: "", email: "", mobil: "", hold: start.hold, alleHold: start.alleHold === true },
  );
  const [fejl, setFejl] = useState("");
  const [venter, gaa] = useTransition();

  // Skrives en mail, der allerede er ansvarlig, så rettes den person i stedet.
  const kendt = !id ? alle.find((a) => a.email === f.email.trim().toLowerCase()) : undefined;

  const gem = (e: React.FormEvent) => {
    e.preventDefault();
    setFejl("");
    const data = kendt
      ? { ...f, hold: [...new Set([...kendt.hold, ...f.hold])], alleHold: f.alleHold || kendt.alleHold }
      : f;
    gaa(async () => {
      const s = await gemVeoAnsvarlig(data, kendt?.id ?? id ?? "");
      if (!s.ok) return setFejl(s.fejl);
      luk();
      router.refresh();
    });
  };

  const slet = () => {
    if (!id || !("navn" in start)) return;
    if (!window.confirm(`Slet ${start.navn} som ansvarlig for alle hold? ${start.navn} bliver logget ud på trænersiden.`)) return;
    gaa(async () => {
      const s = await sletVeoAnsvarlig(id);
      if (!s.ok) return setFejl(s.fejl);
      luk();
      router.refresh();
    });
  };

  return (
    <form onSubmit={gem} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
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
            required
          />
        </label>
      </div>
      {kendt && (
        <p className="text-xs text-slate-600">
          {kendt.navn} er allerede ansvarlig for {kendt.alleHold ? "alle hold" : kendt.hold.join(", ") || "intet hold"}.
          {f.alleHold && !kendt.alleHold ? " Personen bliver ansvarlig for alle hold." : " Holdet lægges til."}
        </p>
      )}
      <fieldset>
        <legend className="text-xs font-semibold text-slate-600">Ansvarlig for</legend>
        <label className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <input
            type="checkbox"
            className="h-4 w-4 accent-red-700"
            checked={f.alleHold}
            onChange={(e) => setF({ ...f, alleHold: e.target.checked })}
          />
          Alle hold, også hold, der oprettes senere
        </label>
        <div className={`mt-1 flex flex-wrap gap-x-4 gap-y-1 ${f.alleHold ? "hidden" : ""}`}>
          {hold.map((h) => (
            <label key={h} className="flex items-center gap-1.5 text-sm text-slate-800">
              <input
                type="checkbox"
                className="h-4 w-4 accent-red-700"
                checked={f.hold.includes(h)}
                onChange={(e) => setF({ ...f, hold: e.target.checked ? [...f.hold, h] : f.hold.filter((x) => x !== h) })}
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
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={ROED} disabled={venter}>
          Gem
        </button>
        <button type="button" className={KNAP} disabled={venter} onClick={luk}>
          Annuller
        </button>
        {id && (
          <button type="button" className={`${KNAP} ml-auto`} disabled={venter} onClick={slet}>
            Slet ansvarlig
          </button>
        )}
      </div>
    </form>
  );
}
