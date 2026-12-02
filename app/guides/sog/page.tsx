import type { Metadata } from "next";
import { EmbedHoejde } from "@/components/vejledninger/embed-hoejde";
import { Soegefelt } from "@/components/vejledninger/soegefelt";

// Søgefeltet alene, til at indlejre på klubbens Træner login-side:
//
//   <iframe src="https://…/guides/sog?embed=1" style="width:100%;height:64px;border:0"></iframe>
//
// Resultatet åbner i hele vinduet (/guides?q=…&fra=traener), ikke i rammen.
// Uden embed=1 vises feltet på en almindelig side, fx til afprøvning.
export const metadata: Metadata = {
  title: "Søg · Vejledninger · Vejle Boldklub",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ embed?: string }> };

export default async function SoegSide({ searchParams }: Props) {
  const embed = (await searchParams).embed === "1";

  if (embed) {
    // Ingen ramme, ingen luft: iframen er netop så høj som feltet.
    //
    // Iframen står på en rød baggrund på klubbens Træner login-side, så html og
    // body skal være gennemsigtige — kun det hvide felt må ses. Reglen
    // html.vb-embed i vejledninger.css gælder ikke her: den fil indlæses ikke af
    // denne side, og klassen sættes først i browseren. Derfor en style-blok, der
    // kommer med i serverens HTML og virker fra første billede.
    return (
      <main className="vb-guide bg-transparent">
        <style>{"html,body{background:transparent!important}"}</style>
        <EmbedHoejde>
          <Soegefelt fraTraener top />
        </EmbedHoejde>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f6f7f9] px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <Soegefelt fraTraener top autoFocus />
      </div>
    </main>
  );
}
