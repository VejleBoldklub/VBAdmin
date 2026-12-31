import Link from "next/link";
import { hentIndstillinger } from "@/features/veobooking/data";

// Undermenuen i VEO-booking i Admin: kalender, hold, indstillinger og vejledning.
export default async function VeoFaner({
  aktiv,
}: {
  aktiv: "kalender" | "hold" | "indstillinger" | "vejledning";
}) {
  const fane = (href: string, navn: string, er: boolean) => (
    <Link
      href={href}
      prefetch={false}
      aria-current={er ? "page" : undefined}
      className={`rounded-lg px-3.5 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 ${
        er
          ? "bg-red-700 text-white"
          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {navn}
    </Link>
  );
  // Så det ikke glemmes, når VEO går i gang (Kim 31.12.2026).
  const { mailsTilAnsvarlige } = await hentIndstillinger();
  return (
    <>
      {!mailsTilAnsvarlige && (
        <p
          role="status"
          className="mt-4 max-w-3xl rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"
        >
          Mails til ansvarlige er slået fra. De går kun til VEO-mailen.{" "}
          <Link
            href="/admin/veobooking/indstillinger"
            className="text-red-700 underline underline-offset-2"
          >
            Slå til under Indstillinger
          </Link>
          , når VEO er officielt i gang.
        </p>
      )}
      <nav className="mt-4 flex flex-wrap gap-2" aria-label="VEO-booking">
        {fane("/admin/veobooking", "Kalender", aktiv === "kalender")}
        {fane("/admin/veobooking/hold", "Hold", aktiv === "hold")}
        {fane(
          "/admin/veobooking/indstillinger",
          "Indstillinger",
          aktiv === "indstillinger",
        )}
        {fane(
          "/admin/veobooking/vejledning",
          "Vejledning",
          aktiv === "vejledning",
        )}
      </nav>
    </>
  );
}
