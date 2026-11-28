import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowLeft, IconChevronRight, IconClock, IconExternalLink, IconSearchOff } from "@tabler/icons-react";
import { OffentligRamme } from "@/components/vejledninger/offentlig-ramme";
import { Soegefelt } from "@/components/vejledninger/soegefelt";
import { erNy, hentPubliceredeGuides, hentPubliceredeGuidesMedTrin } from "@/features/vejledninger/data";
import { GuideIkon } from "@/features/vejledninger/ikoner";
import { sorterKategorier } from "@/features/vejledninger/kategorier";
import { hentSoegelinks } from "@/features/vejledninger/soegelinks";
import { soeg } from "@/features/vejledninger/soegning";
import type { GuideMeta } from "@/features/vejledninger/typer";
import { supabasePublic } from "@/lib/supabase-public";

// Oversigt over de publicerede vejledninger, grupperet efter kategori — eller,
// med ?q=, søgeresultater fra både vejledningerne og Træner login-linkene.
//
//   ?embed=1      indlejret i klubbens side (se OffentligRamme)
//   ?q=…          søgning
//   ?fra=traener  kommer fra søgefeltet på Træner login (/guides/sog): viser
//                 et link tilbage dertil
//
// Kræver ikke login og er ikke linket fra forsiden.
export const metadata: Metadata = {
  title: "Vejledninger · Vejle Boldklub",
  robots: { index: false, follow: false },
};

// En vejledning, der lige er publiceret, skal kunne ses med det samme.
export const dynamic = "force-dynamic";

const TRAENER_LOGIN = "https://www.vejleboldklub.dk/traener-login/";

type Props = { searchParams: Promise<{ embed?: string; q?: string; fra?: string }> };

export default async function VejledningerOversigt({ searchParams }: Props) {
  const sp = await searchParams;
  const embed = sp.embed === "1";
  const fraTraener = sp.fra === "traener";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";

  const tilbage = fraTraener && (
    <a
      href={TRAENER_LOGIN}
      target="_top"
      className="-ml-2 mb-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f]"
    >
      <IconArrowLeft aria-hidden="true" className="size-4" stroke={2.2} />
      Tilbage til Træner login
    </a>
  );

  if (q) {
    const [guides, links] = await Promise.all([
      hentPubliceredeGuidesMedTrin(supabasePublic()),
      hentSoegelinks(supabasePublic()),
    ]);
    const resultat = soeg(q, guides, links);
    const ingen = resultat.guides.length === 0 && resultat.links.length === 0;

    return (
      <OffentligRamme embed={embed}>
        {tilbage}
        <Soegefelt q={q} fraTraener={fraTraener} embed={embed} />

        <p className="mt-5 text-sm text-slate-600" aria-live="polite">
          {ingen
            ? `Ingen resultater for “${q}”.`
            : `${resultat.guides.length + resultat.links.length} resultat${
                resultat.guides.length + resultat.links.length === 1 ? "" : "er"
              } for “${q}”`}
        </p>

        {ingen && (
          <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700">
            <IconSearchOff aria-hidden="true" className="size-7 text-slate-400" stroke={1.8} />
            <p className="mt-2 font-semibold">Prøv et andet ord.</p>
            <p className="mt-1 text-sm text-slate-600">
              Fx “aflys”, “træningskamp”, “booking”, “kørsel” eller “kampfordeler”. Du kan også{" "}
              <Link href={`/guides${embed ? "?embed=1" : ""}`} className="vb-guide-link">
                se alle vejledninger
              </Link>
              .
            </p>
          </div>
        )}

        {resultat.guides.length > 0 && (
          <section className="mt-6" aria-labelledby="res-guides">
            <Overskrift id="res-guides">Vejledninger</Overskrift>
            <ul className="mt-3 grid gap-3">
              {resultat.guides.map(({ guide }) => (
                <li key={guide.id}>
                  <GuideKort g={guide} href={`/guides/${guide.slug}`} top ny={erNy(guide)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {resultat.links.length > 0 && (
          <section className="mt-8" aria-labelledby="res-links">
            <Overskrift id="res-links">Træner login</Overskrift>
            <ul className="mt-3 grid gap-2">
              {resultat.links.map(({ link }) => (
                <li key={link.id}>
                  <a
                    href={link.url}
                    target="_top"
                    className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] focus-visible:ring-offset-2"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#fdeced] text-[#a50d12]">
                      <IconExternalLink aria-hidden="true" className="size-[18px]" stroke={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold text-slate-950">{link.titel}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {link.url.replace(/^https:\/\/(www\.)?/, "")}
                      </span>
                    </span>
                    <IconChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-slate-400 group-hover:text-[#e8191f]"
                      stroke={2.2}
                    />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </OffentligRamme>
    );
  }

  const guides = await hentPubliceredeGuides(supabasePublic());
  const kategorier = sorterKategorier(guides.map((g) => g.kategori));

  return (
    <OffentligRamme embed={embed}>
      {tilbage}
      <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight sm:text-3xl">Vejledninger til trænere</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-6 text-slate-600">
        Trin for trin gennem de ting, der skal gøres i klubben. Vælg en vejledning, og svar ja eller nej
        undervejs.
      </p>

      <div className="mt-5">
        <Soegefelt fraTraener={fraTraener} embed={embed} />
      </div>

      {guides.length === 0 && (
        <p className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 text-slate-600">
          Der er ingen vejledninger endnu.
        </p>
      )}

      {kategorier.map((kategori) => (
        <section key={kategori} className="mt-9" aria-labelledby={`kategori-${kategori}`}>
          <Overskrift id={`kategori-${kategori}`}>{kategori}</Overskrift>
          <ul className="mt-3 grid gap-3">
            {guides
              .filter((g) => g.kategori === kategori)
              .map((g) => (
                <li key={g.id}>
                  <GuideKort g={g} href={`/guides/${g.slug}${embed ? "?embed=1" : ""}`} ny={erNy(g)} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </OffentligRamme>
  );
}

function Overskrift({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
      <span className="h-3 w-1 rounded-full bg-[#e8191f]" />
      {children}
    </h2>
  );
}

const KORT =
  "group flex items-center gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_14px_30px_-16px_rgba(15,23,42,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] focus-visible:ring-offset-2 sm:p-5";

// Et kort på oversigten og i søgeresultaterne. Med top=true åbner linket i
// hele vinduet — søgeresultaterne kan være åbnet fra en iframe.
function GuideKort({ g, href, top = false, ny }: { g: GuideMeta; href: string; top?: boolean; ny: boolean }) {
  const indhold = (
    <>
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e8191f] to-[#a50d12] text-white shadow-sm">
        <GuideIkon navn={g.ikon} className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[17px] font-bold leading-snug tracking-tight text-slate-950">{g.titel}</span>
          {ny && (
            <span className="rounded-full bg-[#e8191f] px-2 py-px text-[10px] font-bold uppercase tracking-[0.08em] text-white">
              Nyt
            </span>
          )}
        </span>
        {g.beskrivelse && (
          <span className="mt-0.5 line-clamp-2 block text-sm leading-5 text-slate-600">{g.beskrivelse}</span>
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
    </>
  );

  return top ? (
    <a href={href} target="_top" className={KORT}>
      {indhold}
    </a>
  ) : (
    <Link href={href} className={KORT}>
      {indhold}
    </Link>
  );
}
