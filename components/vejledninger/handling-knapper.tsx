"use client";

import { useState } from "react";
import {
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconMail,
  IconMessage,
  IconPhone,
  type Icon,
} from "@tabler/icons-react";
import { handlingHref, udfyld } from "@/features/vejledninger/handlinger";
import type { Handling, HandlingType } from "@/features/vejledninger/typer";

// Knapperne på et trin: ring, mail, sms, link og kopiér.
//
// Store nok til en tommelfinger. Den primære knap er rød og fylder bredden på
// en telefon; de sekundære er lyse. Under en ring- eller mailknap står nummeret
// eller adressen, så træneren kan se, hvem der ringes til, før der trykkes.

const IKON: Record<HandlingType, Icon> = {
  ring: IconPhone,
  mail: IconMail,
  sms: IconMessage,
  link: IconExternalLink,
  kopier: IconCopy,
};

const PRIMAER =
  "bg-[#e8191f] text-white shadow-sm hover:bg-[#a50d12] focus-visible:ring-[#e8191f]/30";
const SEKUNDAER =
  "border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-slate-900/15";

export function HandlingKnapper({
  handlinger,
  vaerdier,
}: {
  handlinger: Handling[];
  vaerdier: Record<string, string>;
}) {
  // Primære først, så den vigtigste handling altid står øverst.
  const sorteret = [...handlinger].sort((a, b) => Number(b.primaer) - Number(a.primaer));

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      {sorteret.map((h, i) =>
        h.type === "kopier" ? (
          <KopierKnap key={i} handling={h} tekst={udfyld(h.vaerdi, vaerdier)} />
        ) : (
          <LinkKnap key={i} handling={h} vaerdier={vaerdier} />
        )
      )}
    </div>
  );
}

function undertekst(h: Handling): string | null {
  if (h.type === "ring" || h.type === "sms") return h.vaerdi;
  if (h.type === "mail") return h.vaerdi;
  return null;
}

function LinkKnap({ handling: h, vaerdier }: { handling: Handling; vaerdier: Record<string, string> }) {
  const href = handlingHref(h, vaerdier);
  if (!href) return null;
  const Ikon = IKON[h.type];
  const under = undertekst(h);
  const ekstern = h.type === "link";

  return (
    <a
      href={href}
      // tel:, mailto: og sms: åbner telefonens egen app. I klubbens iframe skal
      // de rettes mod toppen, ellers kan browseren blokere dem.
      target={ekstern ? "_blank" : "_top"}
      rel={ekstern ? "noopener noreferrer" : undefined}
      className={`inline-flex min-h-14 items-center gap-3 rounded-2xl px-5 py-2.5 text-left transition-[background-color,border-color,transform] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 ${
        h.primaer ? PRIMAER : SEKUNDAER
      }`}
    >
      <Ikon aria-hidden="true" className="size-6 shrink-0" stroke={2.1} />
      <span className="min-w-0">
        <span className="block text-[17px] font-bold leading-tight">{udfyld(h.label, vaerdier)}</span>
        {under && (
          <span className={`block text-sm tabular-nums ${h.primaer ? "text-white/85" : "text-slate-500"}`}>
            {under}
          </span>
        )}
      </span>
    </a>
  );
}

function KopierKnap({ handling: h, tekst }: { handling: Handling; tekst: string }) {
  const [kopieret, setKopieret] = useState(false);

  async function kopier() {
    try {
      await navigator.clipboard.writeText(tekst);
    } catch {
      // Ældre browsere og nogle iframes har ikke clipboard-API'et. Teksten
      // markeres så i stedet, så den kan kopieres med fingeren.
      const omraade = document.createElement("textarea");
      omraade.value = tekst;
      document.body.appendChild(omraade);
      omraade.select();
      document.execCommand("copy");
      omraade.remove();
    }
    setKopieret(true);
    window.setTimeout(() => setKopieret(false), 2000);
  }

  return (
    <div className="w-full">
      <p className="whitespace-pre-line rounded-2xl bg-slate-50 px-4 py-3 text-[15px] leading-6 text-slate-800 ring-1 ring-slate-200 select-all">
        {tekst}
      </p>
      <button
        type="button"
        onClick={kopier}
        className={`mt-2 inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 ${
          h.primaer ? PRIMAER : SEKUNDAER
        }`}
      >
        {kopieret ? (
          <IconCheck aria-hidden="true" className="size-5" stroke={2.4} />
        ) : (
          <IconCopy aria-hidden="true" className="size-5" stroke={2} />
        )}
        <span aria-live="polite">{kopieret ? "Kopieret" : h.label}</span>
      </button>
    </div>
  );
}
