"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bekraeftVeoKode, logUdVeo, sendVeoKode } from "@/features/veobooking/handlinger";
import { FELT } from "./faelles";

// Login for holdansvarlige øverst på trænersiden: mail, så en kode fra mailen.
// Bagefter husker en cookie browseren, så det skal kun gøres én gang.

type Props = { traener: { navn: string; hold: string[]; alleHold?: boolean } | null };

const KNAP =
  "rounded-lg bg-red-700 px-4 py-2 text-sm! font-bold! text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2";

export default function TraenerLogin({ traener }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [kode, setKode] = useState("");
  const [trin, setTrin] = useState<"mail" | "kode">("mail");
  const [besked, setBesked] = useState("");
  const [fejl, setFejl] = useState("");
  const [venter, start] = useTransition();

  // Er VBAdmin opdateret, mens siden stod åben, fejler kaldet. Så genindlæses
  // siden i stedet for at gå i stå; en kode, der allerede er sendt, gælder stadig.
  const kald = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch {
      setFejl("Siden er blevet opdateret. Den genindlæses nu, prøv så igen.");
      setTimeout(() => location.reload(), 1500);
      return null;
    }
  };

  if (traener) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-950">
        <p>
          Logget ind som <strong>{traener.navn}</strong>
          {traener.alleHold ? (
            <> · kan booke for alle hold</>
          ) : traener.hold.length > 0 ? (
            <> · kan booke for {traener.hold.join(", ")}</>
          ) : (
            <> · ingen hold endnu</>
          )}
        </p>
        <button
          type="button"
          disabled={venter}
          onClick={() =>
            start(async () => {
              await kald(() => logUdVeo());
              router.refresh();
            })
          }
          className="text-sm! font-semibold! text-emerald-900 underline hover:text-emerald-700"
        >
          Log ud
        </button>
      </div>
    );
  }

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    setFejl("");
    start(async () => {
      const s = await kald(() => sendVeoKode(email));
      if (!s) return;
      if (!s.ok) return setFejl(s.fejl);
      setBesked(s.besked);
      setTrin("kode");
    });
  };

  const bekraeft = (e: React.FormEvent) => {
    e.preventDefault();
    setFejl("");
    start(async () => {
      const s = await kald(() => bekraeftVeoKode(email, kode));
      if (!s) return;
      if (!s.ok) return setFejl(s.fejl);
      router.refresh();
    });
  };

  return (
    <section className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
      <h2 className="text-sm font-bold text-slate-900">Log ind for at booke</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        Kun holdenes ansvarlige kan booke. Skriv din mail, så sender vi en kode. Du skal kun gøre
        det én gang på denne enhed. Vi gemmer en cookie, så siden kan huske dig. Står du ikke på listen, så skriv
        til{" "}
        <a href="mailto:veo.booking@vejleboldklub.dk" className="font-semibold text-red-700 underline">
          veo.booking@vejleboldklub.dk
        </a>
        .
      </p>
      {trin === "mail" ? (
        <form onSubmit={send} className="mt-2 flex flex-wrap items-center gap-2">
          <label htmlFor="veo-login-mail" className="sr-only">
            Mail
          </label>
          <input
            id="veo-login-mail"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="din@mail.dk"
            className={`${FELT} max-w-xs`}
          />
          <button type="submit" disabled={venter} className={KNAP}>
            Send kode
          </button>
          <button
            type="button"
            onClick={() => {
              if (!email.includes("@")) return setFejl("Skriv din mail først.");
              setFejl("");
              setBesked("");
              setTrin("kode");
            }}
            className="text-sm! text-slate-600 underline hover:text-slate-900"
          >
            Jeg har en kode
          </button>
        </form>
      ) : (
        <form onSubmit={bekraeft} className="mt-2 flex flex-wrap items-center gap-2">
          <label htmlFor="veo-login-kode" className="sr-only">
            Kode
          </label>
          <input
            id="veo-login-kode"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder="6 cifre"
            className={`${FELT} w-32 tracking-widest`}
          />
          <button type="submit" disabled={venter} className={KNAP}>
            Log ind
          </button>
          <button
            type="button"
            onClick={() => {
              setTrin("mail");
              setKode("");
              setFejl("");
            }}
            className="text-sm! text-slate-600 underline hover:text-slate-900"
          >
            Anden mail
          </button>
        </form>
      )}
      {/* Samme tekst til alle, så det ikke afsløres, om en mail er oprettet, men
          så den, der ikke er oprettet, ved, hvad de skal gøre (Kim 31.12.2026). */}
      {besked && trin === "kode" && (
        <p className="mt-2 text-sm text-slate-700">
          Er din mail oprettet som ansvarlig for et hold, får du en kode om et øjeblik. Kommer den ikke, så tjek spam,
          eller skriv til Jan Neergaard på{" "}
          <a href="mailto:veo.booking@vejleboldklub.dk" className="font-semibold text-red-700 underline underline-offset-2">
            veo.booking@vejleboldklub.dk
          </a>{" "}
          for at blive oprettet.
        </p>
      )}
      {fejl && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {fejl}
        </p>
      )}
    </section>
  );
}
