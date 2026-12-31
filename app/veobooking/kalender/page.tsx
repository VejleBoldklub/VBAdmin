import type { Metadata } from "next";
import Image from "next/image";
import { danskTid } from "@/features/lokalebooking/regler";
import { hentFristDage, hentHold, hentVeoBookinger } from "@/features/veobooking/data";
import { maaSeTraenerside } from "@/features/veobooking/kun-traenerlogin";
import KunTraenerlogin from "@/components/veobooking/kun-traenerlogin";
import VeoSide from "@/components/veobooking/veo-side";

// Kalender over VEO-bookingerne, kun til at se. Deles i trænernes lukkede
// Facebook-gruppe og vises, ligesom bookingsiden, kun indlejret bag Trænerlogin
// på klubbens hjemmeside. Se features/veobooking/kun-traenerlogin.ts.
//
// Navn og mobil hentes ikke her. Siden viser hold, modstander, hjemme/ude og
// tider.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "VEO-kalender · Vejle Boldklub",
  robots: { index: false, follow: false },
};

export default async function VeoKalenderPage() {
  if (!(await maaSeTraenerside())) return <KunTraenerlogin />;

  const iDag = danskTid(new Date()).dato;
  const [hold, fristDage] = await Promise.all([hentHold(), hentFristDage()]);
  const r = await hentVeoBookinger(iDag, false);

  return (
    <main className="min-h-screen bg-white px-3 py-4 text-slate-950 sm:px-5 sm:py-6">
      <div className="mx-auto w-full max-w-5xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-700">Vejle Boldklub</p>
        <div className="mt-1 flex items-center gap-3">
          <Image src="/veo-logo.png" alt="VEO" width={800} height={260} priority className="h-7 w-auto sm:h-8" />
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">VEO-kalender</h1>
        </div>
        <p className="mb-5 mt-1.5 text-sm leading-6 text-slate-600">
          Kampe, som klubbens hold har booket et af de to VEO-kameraer til.
        </p>
        <VeoSide bookinger={r.ok ? r.bookinger : []} iDag={iDag} hold={hold.alle} rang={hold.rang} bookbare={hold.bookbare} fristDage={fristDage} kunLaes kunneIkkeLaese={!r.ok} />
      </div>
    </main>
  );
}
