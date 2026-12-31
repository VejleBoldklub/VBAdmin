import Image from "next/image";
import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentHoldListe } from "@/features/veobooking/data";
import VeoFaner from "../faner";
import HoldListe from "./hold-liste";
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
        ). Kun holdets ansvarlige kan booke på trænersiden. De logger ind med deres mail og en kode. Tryk på et navn for at rette det. Sæt flueben ved &quot;Hent kampe fra DBUs hjemmeside og Banebooking&quot; for de hold, der bruger VEO meget:
        så står deres kampe fra DBU og Banebooking i kalenderen og kan bookes med ét klik.
      </p>
      <div className="mt-6">
        <HoldListe start={hold} ansvarlige={ansvarlige} />
      </div>
    </AdminPageShell>
  );
}
