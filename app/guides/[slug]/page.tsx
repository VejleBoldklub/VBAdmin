import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowLeft, IconClock, IconListNumbers } from "@tabler/icons-react";
import { GuideVisning } from "@/components/vejledninger/guide-visning";
import { OffentligRamme } from "@/components/vejledninger/offentlig-ramme";
import { hentPubliceretGuide } from "@/features/vejledninger/data";
import { GuideIkon } from "@/features/vejledninger/ikoner";
import { supabasePublic } from "@/lib/supabase-public";

// Én vejledning. Kræver ikke login.
//
//   ?embed=1           indlejret i en iframe på klubbens side — se OffentligRamme
//   ?visning=diagram   åbner diagrammet frem for trin for trin, fx til et link,
//                      der skal udskrives
//   ?udskriv=1         åbner udskriftsdialogen med det samme. Bruges af
//                      "Udskriv / PDF" i indlejret tilstand, som åbner den
//                      fulde side i et nyt vindue frem for at udskrive rammen
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ embed?: string; visning?: string; udskriv?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = await hentPubliceretGuide(supabasePublic(), slug);

  return {
    title: guide ? `${guide.titel} · Vejledninger · Vejle Boldklub` : "Vejledninger · Vejle Boldklub",
    robots: { index: false, follow: false },
  };
}

export default async function VejledningSide({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const embed = sp.embed === "1";

  const guide = await hentPubliceretGuide(supabasePublic(), slug);
  if (!guide) notFound();

  const antalSpoergsmaal = guide.noder.filter((n) => n.type === "question").length;

  return (
    <OffentligRamme embed={embed}>
      {/* Ikke i indlejret tilstand: listen ville åbne inde i rammen på
          klubbens side, hvor den ikke hører hjemme. */}
      {!embed && (
        <Link
          href="/guides"
          className="vb-print-skjul -ml-2 mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f]"
        >
          <IconArrowLeft aria-hidden="true" className="size-4" stroke={2.2} />
          Alle vejledninger
        </Link>
      )}

      <div className="flex items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e8191f] to-[#a50d12] text-white shadow-[0_10px_24px_-12px_rgba(165,13,18,0.7)]">
          <GuideIkon navn={guide.ikon} className="size-7" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#e8191f]">{guide.kategori}</p>
          <h1 className="mt-1 text-[1.75rem] font-bold leading-[1.15] tracking-tight sm:text-[2rem]">
            {guide.titel}
          </h1>
        </div>
      </div>

      {guide.beskrivelse && (
        <p className="mt-3 max-w-xl text-[15px] leading-6 text-slate-600">{guide.beskrivelse}</p>
      )}

      <div className="vb-print-skjul mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
        {guide.estimeretMinutter && (
          <span className="inline-flex items-center gap-1">
            <IconClock aria-hidden="true" className="size-3.5" stroke={2} />
            ca. {guide.estimeretMinutter} min
          </span>
        )}
        {antalSpoergsmaal > 0 && (
          <span className="inline-flex items-center gap-1">
            <IconListNumbers aria-hidden="true" className="size-3.5" stroke={2} />
            {antalSpoergsmaal} spørgsmål undervejs
          </span>
        )}
      </div>

      <div className="mt-6">
        <GuideVisning
          noder={guide.noder}
          startVisning={sp.visning === "diagram" || sp.udskriv === "1" ? "diagram" : "interaktiv"}
          udskrivHref={embed ? `/guides/${guide.slug}?visning=diagram&udskriv=1` : undefined}
          udskrivVedStart={!embed && sp.udskriv === "1"}
          guideSlug={guide.slug}
        />
      </div>
    </OffentligRamme>
  );
}
