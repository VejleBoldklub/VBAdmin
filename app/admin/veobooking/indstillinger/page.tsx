import Image from "next/image";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentFristDage } from "@/features/veobooking/data";
import VeoFaner from "../faner";
import FristFelt from "./frist-felt";

// Indstillinger for VEO-booking. Lige nu kun fristen for fortrinsretten.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se ../actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoIndstillingerAdmin() {
  const frist = await hentFristDage();

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Indstillinger">
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="indstillinger" />
      <div className="mt-6">
        <FristFelt start={frist} />
      </div>
    </AdminPageShell>
  );
}
