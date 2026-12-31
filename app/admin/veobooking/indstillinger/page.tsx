import Image from "next/image";
import { AdminPageShell } from "@/components/admin-page-shell";
import { danskTid } from "@/features/lokalebooking/regler";
import { hentIndstillinger, hentKampOverblik } from "@/features/veobooking/data";
import VeoFaner from "../faner";
import IndstillingerForm from "./indstillinger-form";

// Indstillinger for VEO-booking: frist, svaradresse, link til hjemmesiden og hentning af kampe fra DBU.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se ../actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoIndstillingerAdmin() {
  const [ind, overblik] = await Promise.all([hentIndstillinger(), hentKampOverblik(danskTid(new Date()).dato)]);

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Indstillinger" wide>
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="indstillinger" />
      {/* Samme venstre kant som de andre VEO-faner; selve felterne beholder
          deres bredde (Kim 31.12.2026). */}
      <div className="mt-6 max-w-4xl">
        <IndstillingerForm start={ind} overblik={overblik} />
      </div>
    </AdminPageShell>
  );
}
