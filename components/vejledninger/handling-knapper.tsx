"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  IconBrandGmail,
  IconBrandOffice,
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconMail,
  IconMailForward,
  IconMessage,
  IconPhone,
  type Icon,
} from "@tabler/icons-react";
import { handlingHref, mailVeje, udfyld, visNummer } from "@/features/vejledninger/handlinger";
import type { Handling, HandlingType } from "@/features/vejledninger/typer";

// Knapperne på et trin: ring, mail, sms, link og kopiér.
//
// Bruges to steder i to størrelser:
//   stor    på kortet i trin for trin — store nok til en tommelfinger
//   maerke  som lille mærke på kortene i diagrammet
// Adfærden er den samme begge steder.
//
// mailto: og tel: virker på en telefon, men på en pc uden et opsat
// mailprogram sker der ingenting, når man trykker. På en pc åbner en mailknap
// derfor en lille menu med mailprogram, Gmail, Outlook og kopiér, og en
// ringeknap viser nummeret stort med "Kopiér nummer". På en telefon går de
// direkte til mailto: og tel: som før.

const IKON: Record<HandlingType, Icon> = {
  ring: IconPhone,
  mail: IconMail,
  sms: IconMessage,
  link: IconExternalLink,
  kopier: IconCopy,
};

// ---------------------------------------------------------------------------
// Telefon eller pc?
// ---------------------------------------------------------------------------

// Touch eller smal skærm regnes som telefon. Serveren ved det ikke og gætter
// på telefon — så virker knappen som et almindeligt link, indtil siden er
// indlæst, og det er den sikre vej.
const MOBIL = "(pointer: coarse), (max-width: 639px)";

function abonner(kald: () => void) {
  const mq = window.matchMedia(MOBIL);
  mq.addEventListener("change", kald);
  return () => mq.removeEventListener("change", kald);
}

function useErMobil(): boolean {
  return useSyncExternalStore(
    abonner,
    () => window.matchMedia(MOBIL).matches,
    () => true
  );
}

async function tilUdklipsholder(tekst: string) {
  try {
    await navigator.clipboard.writeText(tekst);
  } catch {
    // Ældre browsere og nogle iframes har ikke clipboard-API'et.
    const omraade = document.createElement("textarea");
    omraade.value = tekst;
    omraade.style.position = "fixed";
    omraade.style.opacity = "0";
    document.body.appendChild(omraade);
    omraade.select();
    document.execCommand("copy");
    omraade.remove();
  }
}

function useKopieret(): [boolean, (tekst: string) => void] {
  const [kopieret, setKopieret] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [
    kopieret,
    (tekst: string) => {
      void tilUdklipsholder(tekst);
      setKopieret(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setKopieret(false), 2000);
    },
  ];
}

// ---------------------------------------------------------------------------
// Udseende
// ---------------------------------------------------------------------------

export type Stoerrelse = "stor" | "maerke";

// moerk: mærket står på et mørkt kort (spørgsmål i diagrammet).
function klasser(h: Handling, stoerrelse: Stoerrelse, moerk: boolean): string {
  if (stoerrelse === "stor") {
    return `inline-flex min-h-14 items-center gap-3 rounded-2xl px-5 py-2.5 text-left transition-[background-color,border-color,transform] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 ${
      h.primaer
        ? "bg-[#e8191f] text-white shadow-sm hover:bg-[#a50d12] focus-visible:ring-[#e8191f]/30"
        : "border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-slate-900/15"
    }`;
  }
  return `relative inline-flex max-w-full items-center gap-1 rounded-full py-px pl-1.5 pr-2 text-[10.5px] font-semibold ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] ${
    h.primaer
      ? "bg-[#e8191f] text-white ring-[#e8191f] hover:bg-[#a50d12] print:bg-white print:text-[#a50d12]"
      : moerk
        ? "bg-white/10 text-white ring-white/20 hover:bg-white/20"
        : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
  }`;
}

const MAERKE_IKON_FARVE: Record<HandlingType, string> = {
  ring: "text-[#2f7d4a]",
  sms: "text-[#2f7d4a]",
  mail: "text-[#a50d12]",
  link: "text-[#1d4ed8]",
  kopier: "text-slate-600",
};

function Indhold({
  h,
  stoerrelse,
  moerk,
  label,
  under,
  ikon,
}: {
  h: Handling;
  stoerrelse: Stoerrelse;
  moerk: boolean;
  label: string;
  under?: string | null;
  ikon?: Icon;
}) {
  const Ikon = ikon ?? IKON[h.type];
  if (stoerrelse === "maerke") {
    return (
      <>
        <Ikon
          aria-hidden="true"
          className={`size-3 shrink-0 ${h.primaer ? "text-white print:text-[#a50d12]" : moerk ? "text-white" : MAERKE_IKON_FARVE[h.type]}`}
          stroke={2.4}
        />
        {/* Størrelsen står på teksten, ikke på knappen. globals.css giver
            links font: inherit uden for Tailwinds lag, og det vinder over
            Tailwinds klasser på selve <a>-elementet. */}
        <span className="truncate text-[10.5px] font-semibold leading-[1.5]">{label}</span>
      </>
    );
  }
  return (
    <>
      <Ikon aria-hidden="true" className="size-6 shrink-0" stroke={2.1} />
      <span className="min-w-0">
        <span className="block text-[17px] font-bold leading-tight">{label}</span>
        {under && (
          <span className={`block text-sm tabular-nums ${h.primaer ? "text-white/85" : "text-slate-500"}`}>{under}</span>
        )}
      </span>
    </>
  );
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

// Lægges i document.body og placeres ud fra knappens position på skærmen. Så
// klippes den ikke af diagrammets ramme, og den står rigtigt, selv om
// diagrammet er skaleret ned. Under knappen, eller over, hvis der ikke er
// plads nedenunder.
function Menu({ anker, onLuk, children }: { anker: HTMLElement; onLuk: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const r = anker.getBoundingClientRect();
    const menu = ref.current?.getBoundingClientRect();
    const b = menu?.width ?? 260;
    const h = menu?.height ?? 200;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - b - 8));
    const under = r.bottom + 6;
    const top = under + h > window.innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : under;
    setPos({ left, top });
  }, [anker]);

  useEffect(() => {
    const klik = (e: PointerEvent) => {
      const maal = e.target as Node;
      if (!ref.current?.contains(maal) && !anker.contains(maal)) onLuk();
    };
    const tast = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onLuk();
        anker.focus();
      }
    };
    // En menu med fast position ville blive hængende, mens siden ruller væk.
    const rul = () => onLuk();
    document.addEventListener("pointerdown", klik);
    document.addEventListener("keydown", tast);
    window.addEventListener("scroll", rul, true);
    window.addEventListener("resize", rul);
    return () => {
      document.removeEventListener("pointerdown", klik);
      document.removeEventListener("keydown", tast);
      window.removeEventListener("scroll", rul, true);
      window.removeEventListener("resize", rul);
    };
  }, [anker, onLuk]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      className="vb-guide vb-fade fixed z-[1000] w-64 rounded-xl border border-slate-200 bg-white p-1.5 text-left text-slate-900 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.35)]"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {children}
    </div>,
    document.body
  );
}

const MENU_PUNKT =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none";

function MenuLink({ href, ny, ikon: Ikon, children }: { href: string; ny: boolean; ikon: Icon; children: ReactNode }) {
  return (
    <a
      role="menuitem"
      href={href}
      target={ny ? "_blank" : "_top"}
      rel={ny ? "noopener noreferrer" : undefined}
      className={MENU_PUNKT}
    >
      <Ikon aria-hidden="true" className="size-4 shrink-0 text-slate-500" stroke={2} />
      <span className="text-sm font-semibold">{children}</span>
    </a>
  );
}

function MenuKopier({ tekst, children }: { tekst: string; children: ReactNode }) {
  const [kopieret, kopier] = useKopieret();
  return (
    <button type="button" role="menuitem" onClick={() => kopier(tekst)} className={MENU_PUNKT}>
      {kopieret ? (
        <IconCheck aria-hidden="true" className="size-4 shrink-0 text-[#2f7d4a]" stroke={2.6} />
      ) : (
        <IconCopy aria-hidden="true" className="size-4 shrink-0 text-slate-500" stroke={2} />
      )}
      <span aria-live="polite">{kopieret ? "Kopieret" : children}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Én knap
// ---------------------------------------------------------------------------

export function HandlingKnap({
  handling: h,
  vaerdier,
  stoerrelse = "stor",
  moerk = false,
}: {
  handling: Handling;
  vaerdier: Record<string, string>;
  stoerrelse?: Stoerrelse;
  moerk?: boolean;
}) {
  const erMobil = useErMobil();
  // Knappen, menuen hører til. null betyder lukket.
  const [anker, setAnker] = useState<HTMLElement | null>(null);
  const [kopieret, kopier] = useKopieret();
  const label = udfyld(h.label, vaerdier);
  const k = klasser(h, stoerrelse, moerk);

  if (h.type === "kopier") {
    const tekst = udfyld(h.vaerdi, vaerdier);
    return (
      <button
        type="button"
        onClick={() => kopier(tekst)}
        title={stoerrelse === "maerke" ? tekst : undefined}
        className={`${k} ${stoerrelse === "stor" ? "min-h-12 font-bold" : ""}`}
      >
        <Indhold
          h={h}
          stoerrelse={stoerrelse}
          moerk={moerk}
          label={kopieret ? "Kopieret" : label}
          ikon={kopieret ? IconCheck : undefined}
        />
      </button>
    );
  }

  const href = handlingHref(h, vaerdier);
  if (!href) return null;

  // Telefon: direkte link. Link: altid ny fane.
  const direkte = erMobil || h.type === "link" || h.type === "sms";
  const ekstern = h.type === "link";
  const under = h.type === "ring" || h.type === "sms" || h.type === "mail" ? udfyld(h.vaerdi, vaerdier) : null;

  return (
    <>
      <a
        href={href}
        // tel:, mailto: og sms: åbner telefonens egen app. I klubbens iframe skal
        // de rettes mod toppen, ellers kan browseren blokere dem.
        target={ekstern ? "_blank" : "_top"}
        rel={ekstern ? "noopener noreferrer" : undefined}
        aria-haspopup={direkte ? undefined : "menu"}
        aria-expanded={direkte ? undefined : anker !== null}
        onClick={(e) => {
          if (direkte) return;
          e.preventDefault();
          const el = e.currentTarget;
          setAnker((a) => (a ? null : el));
        }}
        className={k}
      >
        <Indhold h={h} stoerrelse={stoerrelse} moerk={moerk} label={label} under={under} />
      </a>

      {anker && h.type === "mail" && (
        <Menu anker={anker} onLuk={() => setAnker(null)}>
          <MailMenu h={h} vaerdier={vaerdier} />
        </Menu>
      )}

      {anker && h.type === "ring" && (
        <Menu anker={anker} onLuk={() => setAnker(null)}>
          <div className="px-3 pb-2 pt-2">
            <p className="text-xs font-semibold text-slate-500">{label}</p>
            <p className="mt-0.5 select-all text-3xl font-bold tabular-nums tracking-tight text-slate-950">
              {visNummer(h, vaerdier)}
            </p>
          </div>
          <MenuKopier tekst={visNummer(h, vaerdier)}>Kopiér nummer</MenuKopier>
          <MenuLink href={href} ny={false} ikon={IconPhone}>
            Ring op fra denne computer
          </MenuLink>
        </Menu>
      )}
    </>
  );
}

function MailMenu({ h, vaerdier }: { h: Handling; vaerdier: Record<string, string> }) {
  const v = mailVeje(h, vaerdier);
  return (
    <>
      <p className="truncate px-3 pb-1.5 pt-1.5 text-xs font-semibold text-slate-500">Til {v.modtager}</p>
      <MenuLink href={v.mailto} ny={false} ikon={IconMailForward}>
        Åbn i mailprogram
      </MenuLink>
      <MenuLink href={v.gmail} ny ikon={IconBrandGmail}>
        Åbn i Gmail
      </MenuLink>
      <MenuLink href={v.outlook} ny ikon={IconBrandOffice}>
        Åbn i Outlook
      </MenuLink>
      <MenuKopier tekst={v.kopi}>Kopiér adresse og tekst</MenuKopier>
    </>
  );
}

// ---------------------------------------------------------------------------
// Alle knapper på et trin i trin for trin
// ---------------------------------------------------------------------------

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
          // Den tekst, der kopieres, står synligt over knappen, så træneren
          // kan læse den og rette den til.
          <div key={i} className="w-full">
            <p className="select-all whitespace-pre-line rounded-2xl bg-slate-50 px-4 py-3 text-[15px] leading-6 text-slate-800 ring-1 ring-slate-200">
              {udfyld(h.vaerdi, vaerdier)}
            </p>
            <div className="mt-2">
              <HandlingKnap handling={h} vaerdier={vaerdier} />
            </div>
          </div>
        ) : (
          <HandlingKnap key={i} handling={h} vaerdier={vaerdier} />
        )
      )}
    </div>
  );
}
