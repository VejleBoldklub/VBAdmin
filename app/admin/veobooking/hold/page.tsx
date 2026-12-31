import Image from "next/image";
import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentFristDage, hentHoldListe, hentVeoBookinger } from "@/features/veobooking/data";
import { danskTid } from "@/features/lokalebooking/regler";
import VeoFaner from "../faner";
import HoldListe from "./hold-liste";
import { hentAnsvarlige } from "@/features/veobooking/traener";

// Holdene til VEO-kameraerne, deres fortrinsret, og om deres kampe vises i kalenderen.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoHoldAdmin() {
  const iDag = danskTid(new Date()).dato;
  const [hold, ansvarlige, r, fristDage] = await Promise.all([
    hentHoldListe(),
    hentAnsvarlige(),
    hentVeoBookinger(iDag, false),
    hentFristDage(),
  ]);

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Hold" wide>
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="hold" />
      <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">
        Prioritering til venstre er fortrinsretten for bookinger lavet i god tid, med hvert holds
        hjemme- og udekampe hver for sig. Træk en linje eller brug pilene (se også{" "}
        <Link href="/admin/veobooking/indstillinger" className="font-semibold text-red-700 underline underline-offset-2">
          Indstillinger
        </Link>
        ). Kun ansvarlige kan booke på trænersiden. Tryk på et navn for at rette det og vælge hold.
      </p>
      <div className="mt-6">
        <HoldListe start={hold} ansvarlige={ansvarlige} bookinger={r.ok ? r.bookinger : []} fristDage={fristDage} />
      </div>
    </AdminPageShell>
  );
}
