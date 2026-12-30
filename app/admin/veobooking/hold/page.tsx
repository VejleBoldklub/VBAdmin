import Image from "next/image";
import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentHoldListe } from "@/features/veobooking/data";
import VeoFaner from "../faner";
import HoldListe from "./hold-liste";
import Ansvarlige from "./ansvarlige";
import { hentAnsvarlige } from "@/features/veobooking/traener";

// Holdene til VEO-kameraerne, deres fortrinsret, og om deres kampe vises i kalenderen.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoHoldAdmin() {
  const [hold, ansvarlige] = await Promise.all([hentHoldListe(), hentAnsvarlige()]);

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
        ). Kun hold med en ansvarlig (nederst) kan booke på trænersiden. Sæt flueben ved &quot;Vis kampe i kalender&quot; for de hold, der bruger VEO meget:
        så står deres kampe fra DBU i kalenderen og kan bookes med ét klik.
      </p>
      <div className="mt-6">
        <HoldListe start={hold} />
      </div>
      <Ansvarlige ansvarlige={ansvarlige} hold={hold.map((h) => h.navn)} />
    </AdminPageShell>
  );
}
