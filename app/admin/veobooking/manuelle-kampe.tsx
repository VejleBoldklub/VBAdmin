"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FELT, MAERKAT } from "@/components/veobooking/faelles";
import { visKl, type KalenderKamp, type VeoBooking } from "@/features/veobooking/koe";
import type { ManuelKamp } from "@/features/veobooking/data";
import { afgoerVeoDublet, gemManuelKamp, sletManuelKamp, visVeoKamp } from "./actions";

// Kampe, DBU ikke har (træningskampe, turneringer, flyttede kampe), skrives
// ind her. De står i kalenderen som DBU's kampe: Mangler svar, Book og Skal
// ikke bruge VEO. Nattens hentning fra DBU retter dem ikke.

type Form = { hold: string; dato: string; kl: string; slut: string; modstander: string; sted: "hjemme" | "ude" };
const TOM: Form = { hold: "", dato: "", kl: "", slut: "", modstander: "", sted: "hjemme" };

function kortDag(dato: string): string {
  return new Intl.DateTimeFormat("da-DK", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${dato}T00:00:00Z`),
  );
}

const KNAP =
  "rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs! font-bold! text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

export default function ManuelleKampe({
  iDag,
  hold,
  manuelle,
  kampe,
  bookinger,
}: {
  iDag: string;
  hold: readonly string[];
  manuelle: ManuelKamp[];
  // Alle kommende ubookede kampe, til at finde dubletter.
  kampe: KalenderKamp[];
  bookinger: VeoBooking[];
}) {
  const router = useRouter();
  const [f, setF] = useState<Form>(TOM);
  const [retId, setRetId] = useState<string | null>(null);
  const [fejl, setFejl] = useState("");
  const [besked, setBesked] = useState("");
  const [venter, start] = useTransition();

  const saet = <K extends keyof Form>(k: K, v: Form[K]) => {
    setFejl("");
    setBesked("");
    setF((x) => ({ ...x, [k]: v }));
  };

  // Har holdet allerede en kamp eller booking den dag? Vises, men spærrer ikke.
  const samme = useMemo(() => {
    if (!f.hold || !f.dato) return { kampe: [] as KalenderKamp[], bookinger: [] as VeoBooking[] };
    return {
      kampe: kampe.filter((k) => k.hold === f.hold && k.dato === f.dato && k.id !== retId),
      bookinger: bookinger.filter((b) => b.hold === f.hold && b.dato === f.dato && b.kampId !== retId),
    };
  }, [f.hold, f.dato, kampe, bookinger, retId]);

  const luk = () => {
    setF((x) => ({ ...TOM, hold: x.hold }));
    setRetId(null);
    setFejl("");
  };

  const gem = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const s = await gemManuelKamp(f, retId ?? "");
      if (!s.ok) return setFejl(s.fejl);
      setBesked(retId ? "Kampen er rettet." : `Tilføjet: ${f.hold} mod ${f.modstander}, ${kortDag(f.dato)}. Den står nu i kalenderen.`);
      luk();
      router.refresh();
    });
  };

  const ret = (k: ManuelKamp) => {
    setRetId(k.id);
    setFejl("");
    setBesked("");
    setF({ hold: k.hold, dato: k.dato, kl: k.kl, slut: k.slut ?? "", modstander: k.modstander, sted: k.sted });
  };

  const slet = (k: ManuelKamp) => {
    if (!window.confirm(`Slet ${k.hold} mod ${k.modstander}, ${kortDag(k.dato)}? En booking til kampen bliver stående.`)) return;
    start(async () => {
      const s = await sletManuelKamp(k.id);
      if (!s.ok) return setFejl(s.fejl);
      if (retId === k.id) luk();
      setBesked("Kampen er slettet.");
      router.refresh();
    });
  };

  const afgoer = (k: ManuelKamp, valg: "saml" | "behold") => {
    start(async () => {
      const s = await afgoerVeoDublet(k.id, valg);
      if (!s.ok) return setFejl(s.fejl);
      setBesked(valg === "saml" ? "Kampene er lagt sammen." : "De to kampe bliver stående hver for sig.");
      router.refresh();
    });
  };

  // Brug en kamp, der allerede findes, i stedet for at oprette en ny. En DBU-kamp
  // for et hold, hvis kampe ikke vises, kommer så i kalenderen.
  const brug = (k: KalenderKamp) => {
    start(async () => {
      const s = await visVeoKamp(k.id);
      if (!s.ok) return setFejl(s.fejl);
      luk();
      setBesked(`${k.hold} mod ${k.modstander}, ${kortDag(k.dato)}, står nu i kalenderen. Book den eller vælg VEO fra der.`);
      router.refresh();
    });
  };

  const usikre = manuelle.filter((k) => k.muligDublet);
  const egne = manuelle.filter((k) => !k.banebooking);

  return (
    <section className="mt-10 grid gap-5 border-t border-slate-200 pt-6">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-slate-950">Kampe, der ikke står hos DBU</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
          Kampe hjemme i VB Parken hentes også fra klubbens banebooking. Skriv kun kampe ind her, der hverken står hos DBU
          eller i banebookingen, fx udekampe, der er træningskampe. De står i kalenderen ligesom DBU&apos;s kampe, også
          for hold, hvis kampe ellers ikke vises. Nattens hentning ændrer dem ikke.
        </p>
      </div>

      {usikre.length > 0 && (
        <div className="grid gap-2 rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <p className="font-bold">Mulige dubletter</p>
          <p className="text-xs">DBU har en kamp samme dag for samme hold. Er det den samme kamp?</p>
          {usikre.map((k) => (
            <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 pt-2">
              <span>
                <strong>{k.hold}</strong>, {kortDag(k.dato)}: {k.banebooking ? "banebooking" : "din kamp"} mod {k.modstander} kl. {visKl(k.kl)} / DBU: mod{" "}
                {k.muligDublet!.modstander} kl. {visKl(k.muligDublet!.kl)} ({k.muligDublet!.sted})
              </span>
              <span className="flex gap-2">
                <button type="button" disabled={venter} onClick={() => afgoer(k, "saml")} className={KNAP}>
                  Samme kamp, læg sammen
                </button>
                <button type="button" disabled={venter} onClick={() => afgoer(k, "behold")} className={KNAP}>
                  To kampe
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={gem} noValidate className="grid max-w-2xl grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <h3 className="col-span-2 font-bold text-slate-900 sm:col-span-3">{retId ? "Ret kamp" : "Tilføj kamp"}</h3>
        <div>
          <label htmlFor="mk-hold" className={MAERKAT}>Hold</label>
          <select id="mk-hold" className={`${FELT} mt-1`} value={f.hold} onChange={(e) => saet("hold", e.target.value)}>
            <option value="">Vælg hold</option>
            {hold.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="mk-dato" className={MAERKAT}>Dato</label>
          <input id="mk-dato" type="date" min={retId ? undefined : iDag} className={`${FELT} mt-1`} value={f.dato} onChange={(e) => saet("dato", e.target.value)} />
        </div>
        <fieldset>
          <legend className={MAERKAT}>Hjemme eller ude</legend>
          <div className="mt-1 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-300">
            {(["hjemme", "ude"] as const).map((s) => (
              <label
                key={s}
                className={`cursor-pointer py-2 text-center text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-red-700 ${
                  f.sted === s ? "bg-red-700 text-white" : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <input type="radio" name="mk-sted" value={s} checked={f.sted === s} onChange={() => saet("sted", s)} className="sr-only" />
                {s === "hjemme" ? "Hjemme" : "Ude"}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="mk-mod" className={MAERKAT}>Modstander</label>
          <input id="mk-mod" maxLength={60} autoComplete="off" className={`${FELT} mt-1`} value={f.modstander} onChange={(e) => saet("modstander", e.target.value)} />
        </div>
        <div>
          <label htmlFor="mk-kl" className={MAERKAT}>Kampstart</label>
          <input id="mk-kl" type="time" step={300} className={`${FELT} mt-1`} value={f.kl} onChange={(e) => saet("kl", e.target.value)} />
        </div>
        <div>
          <label htmlFor="mk-slut" className={MAERKAT}>Kampslut</label>
          <input id="mk-slut" type="time" step={300} className={`${FELT} mt-1`} value={f.slut} onChange={(e) => saet("slut", e.target.value)} />
        </div>

        {(samme.kampe.length > 0 || samme.bookinger.length > 0) && (
          <div role="status" className="col-span-2 grid gap-1 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-3">
            <p className="font-semibold">{f.hold} har allerede noget {kortDag(f.dato)}:</p>
            {samme.kampe.map((k) => (
              <div key={k.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Kamp mod {k.modstander} kl. {visKl(k.kl)} ({k.sted}){k.manuel ? ", skrevet ind her" : k.id.startsWith("bb-") ? ", fra Banebooking" : ", fra DBU"}
                  {k.fravalgt ? ", Bruger ikke VEO" : ""}
                </span>
                {!retId && (
                  <button type="button" disabled={venter} onClick={() => brug(k)} className={KNAP}>
                    Brug den
                  </button>
                )}
              </div>
            ))}
            {samme.bookinger.map((b) => (
              <p key={b.id}>
                Booking mod {b.modstander}, kamera kl. {visKl(b.start)}–{visKl(b.slut)}
              </p>
            ))}
            <p className="mt-1 text-xs">
              Er det en anden kamp, så tilføj bare.
            </p>
          </div>
        )}

        {fejl && (
          <p role="alert" className="col-span-2 text-sm font-semibold text-red-700 sm:col-span-3">
            {fejl}
          </p>
        )}
        <div className="col-span-2 flex gap-2 sm:col-span-3">
          <button
            type="submit"
            disabled={venter}
            className="rounded-lg bg-red-700 px-4 py-2 text-sm! font-bold! text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
          >
            {retId ? "Gem" : "Tilføj kamp"}
          </button>
          {(retId || f.dato || f.modstander) && (
            <button type="button" onClick={luk} className="rounded-lg border border-slate-300 px-4 py-2 text-sm! font-semibold! text-slate-700 hover:bg-slate-50">
              Annullér
            </button>
          )}
        </div>
      </form>
      {besked && (
        <p role="status" className="text-sm font-semibold text-green-800">
          {besked}
        </p>
      )}

      {egne.length > 0 && (
        <div className="max-w-3xl overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Dato</th>
                <th className="px-3 py-2">Kl.</th>
                <th className="px-3 py-2">Hold</th>
                <th className="px-3 py-2">Modstander</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {egne.map((k) => (
                <tr key={k.id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap px-3 py-2">{kortDag(k.dato)}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {visKl(k.kl)}
                    {k.slut ? `–${visKl(k.slut)}` : ""}
                  </td>
                  <td className="px-3 py-2">{k.hold}</td>
                  <td className="px-3 py-2">
                    {k.modstander} <span className="text-slate-500">({k.sted})</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <span className="inline-flex gap-2">
                      <button type="button" disabled={venter} onClick={() => ret(k)} className={KNAP}>
                        Ret
                      </button>
                      <button type="button" disabled={venter} onClick={() => slet(k)} className={KNAP}>
                        Slet
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
