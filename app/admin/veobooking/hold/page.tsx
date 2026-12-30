import Image from "next/image";
import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentHoldListe } from "@/features/veobooking/data";
import VeoFaner from "../faner";
import HoldListe from "./hold-liste";

// Holdene til VEO-kameraerne, deres fortrinsret, og om de kan booke.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoHoldAdmin() {
  const hold = await hentHoldListe();

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Hold">
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="hold" />
      <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">
        Rækkefølgen er holdenes fortrinsret: er begge VEO-kameraer optaget, går holdet øverst forrest, hvis det har
        booket i god tid (se{" "}
        <Link href="/admin/veobooking/indstillinger" className="font-semibold text-red-700 underline underline-offset-2">
          Indstillinger
        </Link>
        ). Fjern fluebenet ved &quot;Kan booke&quot;, så kan holdet ikke vælges, når der
        bookes.
      </p>
      <div className="mt-6">
        <HoldListe start={hold} />
      </div>
    </AdminPageShell>
  );
}
