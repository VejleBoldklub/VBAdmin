import type { Metadata } from "next";
import Link from "next/link";
import { IconChevronRight, IconClock } from "@tabler/icons-react";
import { OffentligRamme } from "@/components/vejledninger/offentlig-ramme";
import { hentPubliceredeGuides } from "@/features/vejledninger/data";
import { GuideIkon } from "@/features/vejledninger/ikoner";
import { sorterKategorier } from "@/features/vejledninger/kategorier";
import { supabasePublic } from "@/lib/supabase-public";

// Oversigt over de publicerede vejledninger, grupperet efter kategori.
//
// Kræver ikke login og er ikke linket fra forsiden. Adressen gives til
// trænerne eller indlejres på klubbens side under Trænerlogin.
export const metadata: Metadata = {
  title: "Vejledninger · Vejle Boldklub",
  robots: { index: false, follow: false },
};

// En vejledning, der lige er publiceret, skal kunne ses med det samme.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ embed?: string }> };

export default async function VejledningerOversigt({ searchParams }: Props) {
  const embed = (await searchParams).embed === "1";
  const guides = await hentPubliceredeGuides(supabasePublic());

  const kategorier = sorterKategorier(guides.map((g) => g.kategori));

  return (
    <OffentligRamme embed={embed}>
      <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight sm:text-3xl">
        Vejledninger til trænere
      </h1>
      <p className="mt-2 max-w-xl text-[15px] leading-6 text-slate-600">
        Trin for trin gennem de ting, der skal gøres i klubben. Vælg en vejledning, og svar ja eller
        nej undervejs.
      </p>

      {guides.length === 0 && (
        <p className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 text-slate-600">
          Der er ingen vejledninger endnu.
        </p>
      )}

      {kategorier.map((kategori) => (
        <section key={kategori} className="mt-9" aria-labelledby={`kategori-${kategori}`}>
          <h2
            id={`kategori-${kategori}`}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-slate-500"
          >
            <span className="h-3 w-1 rounded-full bg-[#e8191f]" />
            {kategori}
          </h2>

          <ul className="mt-3 grid gap-3">
            {guides
              .filter((g) => g.kategori === kategori)
              .map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/guides/${g.slug}${embed ? "?embed=1" : ""}`}
                    className="group flex items-center gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_14px_30px_-16px_rgba(15,23,42,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] focus-visible:ring-offset-2 sm:p-5"
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e8191f] to-[#a50d12] text-white shadow-sm">
                      <GuideIkon navn={g.ikon} className="size-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-bold leading-snug tracking-tight text-slate-950">
                        {g.titel}
                      </span>
                      {g.beskrivelse && (
                        <span className="mt-0.5 line-clamp-2 block text-sm leading-5 text-slate-600">
                          {g.beskrivelse}
                        </span>
                      )}
                      {g.estimeretMinutter && (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                          <IconClock aria-hidden="true" className="size-3.5" stroke={2} />
                          ca. {g.estimeretMinutter} min
                        </span>
                      )}
                    </span>
                    <IconChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#e8191f]"
                      stroke={2.2}
                    />
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </OffentligRamme>
  );
}
