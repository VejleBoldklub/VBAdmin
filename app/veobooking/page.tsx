import type { Metadata } from "next";
import Image from "next/image";
import { danskTid } from "@/features/lokalebooking/regler";
import {
  hentIndstillinger,
  hentHold,
  hentKampe,
  VEO_VEJLEDNING,
  veoVejledningPubliceret,
  hentVeoBookinger,
} from "@/features/veobooking/data";
import { maaSeTraenerside } from "@/features/veobooking/kun-traenerlogin";
import KunTraenerlogin from "@/components/veobooking/kun-traenerlogin";
import VeoSide from "@/components/veobooking/veo-side";

// Trænernes bookingside til klubbens to VEO-kameraer.
//
// Vises i en iframe på klubbens hjemmeside bag Trænerlogin, ligesom
// lokalebookingen. Siden tegner derfor hverken logo eller adminskal. Adressen er
// ikke hemmelig, og Trænerlogin er ingen spærre: se features/veobooking/.
//
// Navn og mobil på den, der har booket, står på siden, så to hold kan finde
// hinanden, når kameraerne er optaget. Den offentlige kalender på
// /veobooking/kalender viser dem ikke.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book et VEO-kamera · Vejle Boldklub",
  robots: { index: false, follow: false },
};

// Tidligere bookinger kan vises med "Vis tidligere". Et kvartal tilbage er nok.
function dageSiden(dato: string, dage: number): string {
  const d = new Date(`${dato}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dage);
  return d.toISOString().slice(0, 10);
}

export default async function VeoBookingPage() {
  // Navn og mobil hentes først, når det er afgjort, at siden må vises.
  if (!(await maaSeTraenerside())) {
    return <KunTraenerlogin />;
  }

  const iDag = danskTid(new Date()).dato;
  const [hold, ind, vejledning] = await Promise.all([hentHold(), hentIndstillinger(), veoVejledningPubliceret()]);
  const r = await hentVeoBookinger(dageSiden(iDag, 90), true);

  const kampe = await hentKampe(iDag, hold.visKampe);

  return (
    <main className="min-h-screen bg-white px-3 py-3 text-slate-950 sm:px-4 sm:py-4">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-4 flex items-center gap-3">
          <Image
            src="/veo-logo.png"
            alt="VEO"
            width={800}
            height={260}
            priority
            className="h-7 w-auto sm:h-8"
          />
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            Book et VEO-kamera
          </h1>
        </div>
        <VeoSide
          bookinger={r.ok ? r.bookinger : []}
          iDag={iDag}
          hold={hold.alle}
          bookbare={hold.bookbare}
          fristDage={ind.fristDage}
          kameraTid={ind.kameraTid}
          kampe={kampe.vis}
          dublettjek={kampe.alle}
          vejledning={vejledning ? `/guides/${VEO_VEJLEDNING}` : undefined}
          kunneIkkeLaese={!r.ok}
        />
      </div>
    </main>
  );
}
