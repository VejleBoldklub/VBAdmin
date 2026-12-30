import Image from "next/image";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentHold } from "@/features/veobooking/data";
import HoldListe from "./hold-liste";

// Holdene til VEO-kameraerne og deres fortrinsret.
//
// Ruten er dækket af proxy.ts. Handlingen kontrollerer derudover selv sin
// adgang, se actions.ts.
export const dynamic = "force-dynamic";

export default async function VeoBookingAdmin() {
  const hold = await hentHold();

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Holdenes fortrinsret">
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        Er begge VEO-kameraer optaget, går holdet øverst på listen forrest. De andre kommer på
        venteliste. Kun holdene her kan vælges, når trænerne booker på{" "}
        <a
          href="/veobooking"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-red-700 underline underline-offset-2"
        >
          bookingsiden
        </a>
        . Ændringer gælder med det samme, også for bookinger, der allerede er lavet.
      </p>
      <div className="mt-6">
        <HoldListe start={hold} />
      </div>
    </AdminPageShell>
  );
}
