import type { Metadata } from "next";
import Image from "next/image";
import { danskTid } from "@/features/lokalebooking/regler";
import { hentHold, hentVeoBookinger } from "@/features/veobooking/data";
import VeoSide from "@/components/veobooking/veo-side";

// Offentlig kalender over VEO-bookingerne, til at dele på klubbens Facebook.
//
// Kun til at se: ingen formular og ingen knapper. Og vigtigere: navn og mobil
// hentes slet ikke fra databasen her, så de findes hverken i teksten eller i
// sidens data. Siden viser hold, modstander, hjemme/ude og tider.
//
// Hvem der kan rette, afgøres ikke af denne side. Handlingerne i
// features/veobooking/handlinger.ts er endepunkter for sig, men siden her
// hverken viser eller kalder dem.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "VEO-kalender · Vejle Boldklub",
  description: "Kampe, som Vejle Boldklubs hold filmer med VEO-kameraerne.",
};

export default async function VeoKalenderPage() {
  const iDag = danskTid(new Date()).dato;
  const hold = await hentHold();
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
        <VeoSide bookinger={r.ok ? r.bookinger : []} iDag={iDag} hold={hold} kunLaes kunneIkkeLaese={!r.ok} />
      </div>
    </main>
  );
}
