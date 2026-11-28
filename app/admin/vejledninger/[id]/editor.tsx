"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Diagram } from "@/components/vejledninger/diagram";
import { GuideVisning } from "@/components/vejledninger/guide-visning";
import { GuideIkon, IKON_NAVNE } from "@/features/vejledninger/ikoner";
import { KATEGORIER } from "@/features/vejledninger/kategorier";
import { tilSlug, type Guide, type NodeType } from "@/features/vejledninger/typer";
import {
  blokererGem,
  blokererPublicering,
  validerNoder,
} from "@/features/vejledninger/validering";
import { gemGuide } from "../actions";
import {
  fraNoder,
  naesteFeltNoegle,
  nytTrin,
  tilInput,
  tilNoder,
  type EditorNode,
} from "./editor-tilstand";
import { NodeKort, NYT_TRIN } from "./node-kort";

const FELT =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700";

const ETIKET = "block text-xs font-bold uppercase tracking-[0.12em] text-slate-500";

const NODE_TYPE_KORT: Record<NodeType, string> = {
  step: "Trin",
  question: "Spørgsmål",
  input: "Felter",
  "send-anmodning": "Send anmodning",
  end: "Slut-trin",
};

type Meta = {
  slug: string;
  titel: string;
  kategori: string;
  ikon: string;
  beskrivelse: string;
  estimeretMinutter: string;
  sortering: string;
  publiceret: boolean;
};

export function Editor({ guide }: { guide: Guide }) {
  const [meta, setMeta] = useState<Meta>({
    slug: guide.slug,
    titel: guide.titel,
    kategori: guide.kategori,
    ikon: guide.ikon,
    beskrivelse: guide.beskrivelse,
    estimeretMinutter: guide.estimeretMinutter?.toString() ?? "",
    sortering: guide.sortering.toString(),
    publiceret: guide.publiceret,
  });
  const [noder, setNoder] = useState<EditorNode[]>(() => fraNoder(guide.noder));
  const [aendret, setAendret] = useState(false);
  const [fejl, setFejl] = useState<string | null>(null);
  const [gemt, setGemt] = useState(false);
  const [fremhaevet, setFremhaevet] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const visteNoder = useMemo(() => tilNoder(noder), [noder]);
  const problemer = useMemo(() => validerNoder(visteNoder), [visteNoder]);
  const kanGemmes = !blokererGem(problemer);
  const kanPubliceres = !blokererPublicering(problemer);

  // Advarsel, hvis siden forlades med ændringer, der ikke er gemt.
  useEffect(() => {
    if (!aendret) return;
    const advar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", advar);
    return () => window.removeEventListener("beforeunload", advar);
  }, [aendret]);

  function markerAendret() {
    setAendret(true);
    setGemt(false);
  }

  function saetMeta<K extends keyof Meta>(felt: K, vaerdi: Meta[K]) {
    setMeta((m) => ({ ...m, [felt]: vaerdi }));
    markerAendret();
  }

  function skiftNode(uid: string, aendring: Partial<EditorNode>) {
    setNoder((ns) => ns.map((n) => (n.uid === uid ? { ...n, ...aendring } : n)));
    markerAendret();
  }

  function henvis(uid: string, felt: "naeste" | "ja" | "nej", vaerdi: string) {
    if (vaerdi === NYT_TRIN) {
      setNoder((ns) => {
        const ny = nytTrin(ns, "step");
        const i = ns.findIndex((n) => n.uid === uid);
        const med = ns.map((n) => (n.uid === uid ? { ...n, [felt]: ny.uid } : n));
        return [...med.slice(0, i + 1), ny, ...med.slice(i + 1)];
      });
    } else {
      skiftNode(uid, { [felt]: vaerdi || null });
    }
    markerAendret();
  }

  function flyt(uid: string, retning: -1 | 1) {
    setNoder((ns) => {
      const i = ns.findIndex((n) => n.uid === uid);
      const j = i + retning;
      if (i < 0 || j < 0 || j >= ns.length) return ns;
      const kopi = [...ns];
      [kopi[i], kopi[j]] = [kopi[j], kopi[i]];
      return kopi;
    });
    markerAendret();
  }

  function slet(uid: string) {
    const node = noder.find((n) => n.uid === uid);
    const peger = noder.filter((n) => [n.naeste, n.ja, n.nej].includes(uid)).length;
    const tekst = peger
      ? `Slet "${node?.overskrift}"? ${peger} andre trin peger på det og skal have en ny vej.`
      : `Slet "${node?.overskrift}"?`;
    if (!window.confirm(tekst)) return;

    // Henvisninger til trinet fjernes, så de ikke peger ud i ingenting. De
    // trin står derefter med en tom dropdown, som valideringen viser.
    setNoder((ns) =>
      ns
        .filter((n) => n.uid !== uid)
        .map((n) => ({
          ...n,
          naeste: n.naeste === uid ? null : n.naeste,
          ja: n.ja === uid ? null : n.ja,
          nej: n.nej === uid ? null : n.nej,
        }))
    );
    markerAendret();
  }

  function tilfoej(type: NodeType) {
    setNoder((ns) => [...ns, nytTrin(ns, type)]);
    markerAendret();
  }

  function visTrin(noegle: string) {
    const node = noder.find((n) => n.noegle === noegle);
    if (!node) return;
    setFremhaevet(node.uid);
    document.getElementById(`trin-${node.uid}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => setFremhaevet((f) => (f === node.uid ? null : f)), 1600);
  }

  function gem() {
    const minutter = meta.estimeretMinutter.trim();
    startTransition(async () => {
      try {
        const svar = await gemGuide(guide.id, {
          slug: meta.slug.trim(),
          titel: meta.titel,
          kategori: meta.kategori,
          ikon: meta.ikon,
          beskrivelse: meta.beskrivelse,
          estimeretMinutter: minutter === "" ? null : Number(minutter),
          sortering: Number(meta.sortering || "0"),
          publiceret: meta.publiceret,
          noder: tilInput(noder),
        });
        if (svar.ok) {
          setFejl(null);
          setGemt(true);
          setAendret(false);
        } else {
          setFejl(svar.fejl);
          setGemt(false);
        }
      } catch (err) {
        console.error("Kald til gemGuide fejlede:", err);
        setFejl(err instanceof Error ? err.message : "Serveren svarede ikke. Prøv igen.");
      }
    });
  }

  const generelle = problemer.filter((p) => p.noegle === null);
  const antal = {
    fejl: problemer.filter((p) => p.niveau !== "advarsel").length,
    advarsler: problemer.filter((p) => p.niveau === "advarsel").length,
  };

  // En kategori, der ikke længere står i listen, skal stadig kunne vælges.
  const kategorier = KATEGORIER.some((k) => k === meta.kategori)
    ? [...KATEGORIER]
    : [...KATEGORIER, meta.kategori];

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/admin/vejledninger"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
        >
          ← Alle vejledninger
        </Link>
        {guide.publiceret && (
          <a
            href={`/guides/${guide.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-red-700 underline underline-offset-2"
          >
            Åbn offentlig side
          </a>
        )}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Venstre: formularen */}
        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="text-base font-bold text-slate-950">Vejledningen</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className={ETIKET}>Titel</span>
                <input
                  className={`${FELT} mt-1.5 font-semibold`}
                  value={meta.titel}
                  onChange={(e) => saetMeta("titel", e.target.value)}
                />
              </label>

              <label className="block sm:col-span-2">
                <span className={ETIKET}>Adresse</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="shrink-0 text-sm text-slate-500">/guides/</span>
                  <input
                    className={`${FELT} font-mono`}
                    value={meta.slug}
                    onChange={(e) => saetMeta("slug", e.target.value.toLowerCase())}
                  />
                  <button
                    type="button"
                    onClick={() => saetMeta("slug", tilSlug(meta.titel))}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                  >
                    Fra titel
                  </button>
                </div>
                {guide.publiceret && meta.slug !== guide.slug && (
                  <span className="mt-1 block text-xs font-semibold text-amber-800">
                    Links til den gamle adresse holder op med at virke.
                  </span>
                )}
              </label>

              <label className="block">
                <span className={ETIKET}>Kategori</span>
                <select
                  className={`${FELT} mt-1.5`}
                  value={meta.kategori}
                  onChange={(e) => saetMeta("kategori", e.target.value)}
                >
                  {kategorier.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className={ETIKET}>Ikon</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#e8191f] to-[#a50d12] text-white">
                    <GuideIkon navn={meta.ikon} className="size-5" />
                  </span>
                  <select className={FELT} value={meta.ikon} onChange={(e) => saetMeta("ikon", e.target.value)}>
                    {IKON_NAVNE.map((i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </div>
              </label>

              <label className="block sm:col-span-2">
                <span className={ETIKET}>Kort beskrivelse</span>
                <textarea
                  rows={2}
                  className={`${FELT} mt-1.5`}
                  value={meta.beskrivelse}
                  onChange={(e) => saetMeta("beskrivelse", e.target.value)}
                />
              </label>

              <label className="block">
                <span className={ETIKET}>Estimeret tid (min)</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  inputMode="numeric"
                  className={`${FELT} mt-1.5`}
                  value={meta.estimeretMinutter}
                  onChange={(e) => saetMeta("estimeretMinutter", e.target.value)}
                />
              </label>

              <label className="block">
                <span className={ETIKET}>Sortering</span>
                <input
                  type="number"
                  inputMode="numeric"
                  className={`${FELT} mt-1.5`}
                  value={meta.sortering}
                  onChange={(e) => saetMeta("sortering", e.target.value)}
                />
                <span className="mt-1 block text-xs text-slate-500">Lavest står først i kategorien.</span>
              </label>
            </div>
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Trin <span className="font-normal text-slate-500">({noder.length})</span>
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Det første trin er start. Vælg i dropdownen, hvor hvert trin fører hen.
                </p>
              </div>
            </div>

            {generelle.length > 0 && (
              <ul className="mt-3 space-y-1">
                {generelle.map((p, i) => (
                  <li key={i} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
                    {p.tekst}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 space-y-4">
              {noder.map((node, i) => (
                <NodeKort
                  key={node.uid}
                  guideId={guide.id}
                  node={node}
                  nr={i + 1}
                  alle={noder}
                  problemer={problemer.filter((p) => p.noegle !== null && p.noegle === node.noegle)}
                  erFoerste={i === 0}
                  erSidste={i === noder.length - 1}
                  fremhaevet={fremhaevet === node.uid}
                  onSkift={(a) => skiftNode(node.uid, a)}
                  onHenvis={(felt, v) => henvis(node.uid, felt, v)}
                  onFlyt={(r) => flyt(node.uid, r)}
                  onSlet={() => slet(node.uid)}
                  nyFeltNoegle={() => naesteFeltNoegle(noder)}
                />
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {(["step", "question", "input", "send-anmodning", "end"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => tilfoej(t)}
                  className="rounded-lg border border-dashed border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                >
                  ＋ {NODE_TYPE_KORT[t]}
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Højre: forhåndsvisningen. Den viser editorens tilstand, også det,
            der ikke er gemt endnu. */}
        <aside className="min-w-0 space-y-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto lg:pb-28">
          <section>
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
              Forhåndsvisning · trin for trin
            </h2>
            <div className="mt-3 rounded-[1.75rem] bg-[#f6f7f9] p-3 ring-1 ring-slate-200 sm:p-4">
              <GuideVisning noder={visteNoder} iEditor kunInteraktiv />
            </div>
          </section>

          <section>
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
              Forhåndsvisning · diagram
            </h2>
            <div className="vb-guide mt-3">
              <Diagram noder={visteNoder} onVaelg={visTrin} klikTekst="Klik på et felt for at rette trinet" />
            </div>
          </section>
        </aside>
      </div>

      {/* Gem-bjælken står fast i bunden, så den kan nås fra ethvert trin. */}
      <div className="sticky bottom-0 z-20 -mx-5 mt-8 border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={meta.publiceret}
              onChange={(e) => saetMeta("publiceret", e.target.checked)}
              className="size-4 accent-green-700"
            />
            Publiceret
          </label>

          <button
            type="button"
            onClick={gem}
            disabled={isPending || !kanGemmes || (meta.publiceret && !kanPubliceres)}
            className="rounded-lg bg-red-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
          >
            {isPending ? "Gemmer…" : "Gem"}
          </button>

          <span aria-live="polite" className="text-sm text-slate-600">
            {gemt ? "Gemt ✓" : aendret ? "Ændringer er ikke gemt" : ""}
          </span>

          <span className="ml-auto text-sm">
            {antal.fejl === 0 ? (
              <span className="font-semibold text-green-800">✓ Alle veje ender i et slut-trin</span>
            ) : (
              <span className="font-semibold text-red-700">
                {antal.fejl} {antal.fejl === 1 ? "problem" : "problemer"}
                {meta.publiceret && !kanPubliceres ? " — kan ikke publiceres" : ""}
                {!kanGemmes ? " — kan ikke gemmes" : ""}
              </span>
            )}
            {antal.advarsler > 0 && (
              <span className="ml-2 text-amber-800">
                · {antal.advarsler} {antal.advarsler === 1 ? "advarsel" : "advarsler"}
              </span>
            )}
          </span>
        </div>

        {fejl && (
          <p role="alert" className="mt-2 text-sm font-semibold text-red-700">
            {fejl}
          </p>
        )}
      </div>
    </div>
  );
}
