import Image from "next/image";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentFristDage, hentHoldListe } from "@/features/veobooking/data";
import VeoFaner from "../faner";
import HoldListe from "./hold-liste";

// Holdene til VEO-kameraerne, deres fortrinsret, og fristen for den.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoHoldAdmin() {
  const [hold, frist] = await Promise.all([hentHoldListe(), hentFristDage()]);

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Hold og fortrinsret">
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="hold" />
      <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">
        Er begge VEO-kameraer optaget, går holdet øverst på listen forrest, hvis det har booket i god tid. De andre
        kommer på venteliste, og bestilleren får en mail.
      </p>
      <div className="mt-6">
        <HoldListe start={hold} startFrist={frist} />
      </div>
    </AdminPageShell>
  );
}
