"use client";

import "./vejledninger.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { IconHierarchy2, IconPrinter, IconStairs } from "@tabler/icons-react";
import { harNaeste, type GuideNode } from "@/features/vejledninger/typer";
import { afstandTilSlut, vejTil, type Valg } from "@/features/vejledninger/validering";
import { Diagram } from "./diagram";
import { sendAnmodning as sendAnmodningTilServer } from "@/features/vejledninger/anmodning";
import { Interaktiv, type SendAnmodning } from "./interaktiv";

// En vejledning med begge visninger: trin for trin og diagram.
//
// Bruges af den offentlige side og af editorens forhåndsvisning. Tilstanden —
// hvor man er, og hvad man har svaret — ligger her, så et klik i diagrammet kan
// sende en ind i den interaktive visning ved præcis det felt.

export type Visning = "interaktiv" | "diagram";

const UDSKRIV_KNAP =
  "inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f]";

type Props = {
  noder: GuideNode[];
  startVisning?: Visning;
  // Editoren skal ikke have fokus flyttet ind i forhåndsvisningen.
  iEditor?: boolean;
  // Editoren viser diagrammet for sig, ved siden af. Så er fanerne overflødige.
  kunInteraktiv?: boolean;
  // Indlejret: "Udskriv / PDF" åbner den fulde side i et nyt vindue frem for at
  // udskrive rammen, som kun er en del af klubbens side.
  udskrivHref?: string;
  // Den fulde side åbnet fra embed-knappen: udskriv med det samme.
  udskrivVedStart?: boolean;
  // Den publicerede vejlednings adresse. Uden den — i editoren — sendes en
  // anmodning ikke, men forhåndsvisningen går videre, som om den var sendt.
  guideSlug?: string;
};

export function GuideVisning({
  noder,
  startVisning = "interaktiv",
  iEditor = false,
  kunInteraktiv = false,
  udskrivHref,
  udskrivVedStart = false,
  guideSlug,
}: Props) {
  const [visning, setVisning] = useState<Visning>(startVisning);
  const [historikRaa, setHistorik] = useState<Valg[]>(() =>
    noder[0] ? [{ noegle: noder[0].noegle, svar: null }] : []
  );
  const [retning, setRetning] = useState<"frem" | "tilbage">("frem");
  const [vaerdier, setVaerdier] = useState<Record<string, string>>({});

  const sendAnmodning: SendAnmodning = guideSlug
    ? (noegle, navn, mail, honeypot) =>
        sendAnmodningTilServer(guideSlug, noegle, vaerdier, navn, mail, honeypot)
    : async () => ({ ok: true });

  const afstand = useMemo(() => afstandTilSlut(noder), [noder]);

  // I editoren kan et trin forsvinde eller skifte nøgle, mens man står på det.
  // Historikken skæres så af, hvor den ikke længere passer, frem for at vise et
  // tomt kort.
  const historik = useMemo(() => {
    const findes = new Set(noder.map((n) => n.noegle));
    const i = historikRaa.findIndex((v) => !findes.has(v.noegle));
    const gyldig = i === -1 ? historikRaa : historikRaa.slice(0, i);
    if (gyldig.length > 0) return gyldig;
    return noder[0] ? [{ noegle: noder[0].noegle, svar: null }] : [];
  }, [historikRaa, noder]);

  const efterNoegle = useMemo(() => new Map(noder.map((n) => [n.noegle, n])), [noder]);
  const aktuel = efterNoegle.get(historik[historik.length - 1]?.noegle ?? "");

  function frem(svar: "Ja" | "Nej" | null) {
    if (!aktuel) return;
    const til =
      harNaeste(aktuel.type) ? aktuel.naeste : svar === "Ja" ? aktuel.ja : svar === "Nej" ? aktuel.nej : null;
    if (!til || !efterNoegle.has(til)) return;

    setRetning("frem");
    setHistorik([...historik.slice(0, -1), { noegle: aktuel.noegle, svar }, { noegle: til, svar: null }]);
  }

  function tilbage() {
    if (historik.length <= 1) return;
    setRetning("tilbage");
    const ny = historik.slice(0, -1);
    setHistorik([...ny.slice(0, -1), { ...ny[ny.length - 1], svar: null }]);
  }

  function gaaTil(indeks: number) {
    setRetning("tilbage");
    setHistorik([...historik.slice(0, indeks), { ...historik[indeks], svar: null }]);
  }

  function forfra() {
    if (!noder[0]) return;
    setRetning("tilbage");
    setHistorik([{ noegle: noder[0].noegle, svar: null }]);
    setVaerdier({});
  }

  function vaelgIDiagram(noegle: string) {
    setRetning("frem");
    setHistorik(vejTil(noder, noegle));
    setVisning("interaktiv");
    if (!iEditor) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function udskriv() {
    setVisning("diagram");
    // Diagrammet skal nå at blive tegnet og målt, før udskriften tages.
    window.setTimeout(() => window.print(), 350);
  }

  // Kun én gang, også når React i udvikling kører effekten to gange.
  const udskrevet = useRef(false);
  useEffect(() => {
    if (!udskrivVedStart || udskrevet.current) return;
    udskrevet.current = true;
    udskriv();
  }, [udskrivVedStart]);

  return (
    <div className="vb-guide">
      <div
        className={`vb-print-skjul flex items-center justify-between gap-3 ${kunInteraktiv ? "hidden" : ""}`}
      >
        <div
          role="group"
          aria-label="Visning"
          className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm"
        >
          <Fane aktiv={visning === "interaktiv"} onClick={() => setVisning("interaktiv")}>
            <IconStairs aria-hidden="true" className="size-4" stroke={2} />
            Trin for trin
          </Fane>
          <Fane aktiv={visning === "diagram"} onClick={() => setVisning("diagram")}>
            <IconHierarchy2 aria-hidden="true" className="size-4" stroke={2} />
            Diagram
          </Fane>
        </div>

        {!iEditor &&
          (udskrivHref ? (
            <a href={udskrivHref} target="_blank" rel="noopener noreferrer" className={UDSKRIV_KNAP}>
              <IconPrinter aria-hidden="true" className="size-4" stroke={2} />
              <span className="hidden sm:inline">Udskriv / PDF</span>
              <span className="sm:hidden">Udskriv</span>
            </a>
          ) : (
            <button type="button" onClick={udskriv} className={UDSKRIV_KNAP}>
              <IconPrinter aria-hidden="true" className="size-4" stroke={2} />
              <span className="hidden sm:inline">Udskriv / PDF</span>
              <span className="sm:hidden">Udskriv</span>
            </button>
          ))}
      </div>

      <div className={kunInteraktiv ? "" : "mt-5"}>
        {visning === "interaktiv" || kunInteraktiv ? (
          <Interaktiv
            noder={noder}
            historik={historik}
            retning={retning}
            afstand={afstand}
            vaerdier={vaerdier}
            saetVaerdier={setVaerdier}
            sendAnmodning={sendAnmodning}
            frem={frem}
            tilbage={tilbage}
            gaaTil={gaaTil}
            forfra={forfra}
            flytFokus={!iEditor}
          />
        ) : (
          <div className="vb-fade">
            {/* "Du er her" vises først, når træneren er kommet videre end start —
                ellers ville første trin altid se valgt ud. */}
            <Diagram noder={noder} aktiv={historik.length > 1 ? aktuel?.noegle : null} onVaelg={vaelgIDiagram} />
          </div>
        )}
      </div>
    </div>
  );
}

function Fane({
  aktiv,
  onClick,
  children,
}: {
  aktiv: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={aktiv}
      onClick={onClick}
      className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] ${
        aktiv ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-950"
      }`}
    >
      {children}
    </button>
  );
}
