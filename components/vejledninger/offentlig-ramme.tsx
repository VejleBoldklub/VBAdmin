import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmbedHoejde } from "./embed-hoejde";
import "./vejledninger.css";

// Rammen om de offentlige vejledningssider.
//
// Uden for klubbens side har siden sin egen lette header og footer, så et link
// sendt direkte til en træner ser færdigt ud. Indlejret (?embed=1) er begge
// dele væk og baggrunden gennemsigtig: dér leverer klubbens Umbraco-side
// rammen, og siden må hverken tegne klubbens logo en gang til eller afvige fra
// sidens egen baggrund. Det følger reglen for offentlige sider i SYSTEM.md §11.
export function OffentligRamme({ embed, children }: { embed: boolean; children: ReactNode }) {
  if (embed) {
    return (
      <main className="vb-guide bg-transparent text-slate-950">
        <EmbedHoejde>
          <div className="mx-auto w-full max-w-3xl px-1 py-2 sm:px-2">{children}</div>
        </EmbedHoejde>
      </main>
    );
  }

  return (
    <main className="vb-guide min-h-screen bg-[#f6f7f9] text-slate-950">
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 sm:px-6">
        <header className="vb-print-skjul flex items-center justify-between gap-4 py-4">
          <Link
            href="/guides"
            className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8191f] focus-visible:ring-offset-2"
          >
            <Image src="/vb-logo.png" alt="Vejle Boldklub" width={500} height={500} className="h-10 w-auto" />
            <span className="leading-tight">
              <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-[#e8191f]">
                Vejle Boldklub
              </span>
              <span className="block text-base font-bold tracking-tight">Vejledninger</span>
            </span>
          </Link>
        </header>

        <div className="flex-1 pb-10 pt-2">{children}</div>

        <footer className="vb-print-skjul border-t border-slate-200 py-5 text-xs text-slate-500">
          Vejle Boldklub · Vejledninger til trænere
        </footer>
      </div>
    </main>
  );
}
