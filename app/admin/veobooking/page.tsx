import Image from "next/image";
import { AdminPageShell } from "@/components/admin-page-shell";
import VeoSide from "@/components/veobooking/veo-side";
import { danskTid } from "@/features/lokalebooking/regler";
import { hentIndstillinger, hentHold, hentKampe, hentManuelleKampe, hentVeoBookinger } from "@/features/veobooking/data";
import ManuelleKampe from "./manuelle-kampe";
import VeoFaner from "./faner";

// Alle VEO-bookinger i Admin: samme kalender og formular som trænersiden, med
// bestillerens mail. Her kan klubben oprette, rette og aflyse.
//
// Ruten er dækket af proxy.ts. Handlingerne i features/veobooking/handlinger.ts
// godtager en, der er logget ind med adgang til VEO-booking.
export const dynamic = "force-dynamic";

function dageSiden(dato: string, dage: number): string {
  const d = new Date(`${dato}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dage);
  return d.toISOString().slice(0, 10);
}

export default async function VeoBookingAdmin() {
  const iDag = danskTid(new Date()).dato;
  const [hold, ind, r] = await Promise.all([
    hentHold(),
    hentIndstillinger(),
    hentVeoBookinger(dageSiden(iDag, 365), true, true),
  ]);

  const [kampe, manuelle] = await Promise.all([hentKampe(iDag, hold.visKampe), hentManuelleKampe(iDag)]);

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Kalender og bookinger" wide>
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="kalender" />
      <div className="mt-6">
        <VeoSide
          bookinger={r.ok ? r.bookinger : []}
          iDag={iDag}
          hold={hold.alle}
          rang={hold.rang}
          bookbare={hold.bookbare}
          fristDage={ind.fristDage}
          kameraTid={ind.kameraTid}
          kampe={kampe.vis}
          dublettjek={kampe.alle}
          kunneIkkeLaese={!r.ok}
        />
      </div>
      <ManuelleKampe
        iDag={iDag}
        hold={hold.alle}
        manuelle={manuelle}
        kampe={kampe.alle}
        bookinger={(r.ok ? r.bookinger : []).filter((b) => b.dato >= iDag)}
      />
    </AdminPageShell>
  );
}
