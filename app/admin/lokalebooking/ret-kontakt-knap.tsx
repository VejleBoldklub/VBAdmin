"use client";

import { useRef, useState, useTransition } from "react";
import { retKontakt } from "@/features/lokalebooking/admin-handlinger";

// Ret bookerens navn, mail, mobil og hold på en booking.

type RetKontaktKnapProps = {
  id: string;
  navn: string;
  email: string;
  mobil: string;
  hold: string | null;
  erSerie: boolean;
};

const FELT =
  "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-1 focus:ring-red-700";

export default function RetKontaktKnap({
  id,
  navn,
  email,
  mobil,
  hold,
  erSerie,
}: RetKontaktKnapProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [venter, startOvergang] = useTransition();
  const [fejl, setFejl] = useState<string | null>(null);

  const aabn = () => {
    setFejl(null);
    dialog.current?.showModal();
  };

  const luk = () => {
    if (!venter) dialog.current?.close();
  };

  const gem = (fd: FormData) =>
    startOvergang(async () => {
      const tekst = (n: string) => {
        const v = fd.get(n);
        return typeof v === "string" ? v : "";
      };
      const svar = await retKontakt(
        id,
        {
          navn: tekst("navn"),
          email: tekst("email"),
          mobil: tekst("mobil"),
          hold: tekst("hold"),
        },
        erSerie && fd.get("helSerie") === "on",
      );
      if (!svar.ok) {
        setFejl(svar.fejl);
        return;
      }
      dialog.current?.close();
    });

  return (
    <>
      <button
        type="button"
        onClick={aabn}
        className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
      >
        Ret kontakt
      </button>

      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) luk();
        }}
        onCancel={(e) => {
          if (venter) e.preventDefault();
        }}
        className="fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 p-0 text-left shadow-xl backdrop:bg-slate-950/40"
      >
        <form action={gem} className="p-5 sm:p-6">
          <h2 className="text-lg font-bold tracking-tight text-slate-950">
            Ret kontakt
          </h2>

          <div className="mt-4 grid gap-3">
            <label className="text-sm font-semibold text-slate-800">
              Navn
              <input
                name="navn"
                defaultValue={navn}
                required
                maxLength={100}
                className={FELT}
              />
            </label>
            <label className="text-sm font-semibold text-slate-800">
              Mail
              <input
                name="email"
                type="email"
                defaultValue={email}
                required
                className={FELT}
              />
            </label>
            <label className="text-sm font-semibold text-slate-800">
              Mobil
              <input
                name="mobil"
                type="tel"
                defaultValue={mobil}
                required
                maxLength={20}
                className={FELT}
              />
            </label>
            <label className="text-sm font-semibold text-slate-800">
              Hold
              <input
                name="hold"
                defaultValue={hold ?? ""}
                maxLength={100}
                className={FELT}
              />
            </label>
            {erSerie && (
              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  name="helSerie"
                  defaultChecked
                  className="h-4 w-4 accent-red-700"
                />
                Ret hele serien
              </label>
            )}
          </div>

          {fejl && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {fejl}
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={venter}
              className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {venter ? "Gemmer …" : "Gem"}
            </button>
            <button
              type="button"
              onClick={luk}
              disabled={venter}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Fortryd
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
