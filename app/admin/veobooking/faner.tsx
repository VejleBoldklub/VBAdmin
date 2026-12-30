import Link from "next/link";

// Undermenuen i VEO-booking i Admin: kalender, hold, indstillinger og vejledning.
export default function VeoFaner({ aktiv }: { aktiv: "kalender" | "hold" | "indstillinger" | "vejledning" }) {
  const fane = (href: string, navn: string, er: boolean) => (
    <Link
      href={href}
      prefetch={false}
      aria-current={er ? "page" : undefined}
      className={`rounded-lg px-3.5 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 ${
        er ? "bg-red-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {navn}
    </Link>
  );
  return (
    <nav className="mt-4 flex flex-wrap gap-2" aria-label="VEO-booking">
      {fane("/admin/veobooking", "Kalender", aktiv === "kalender")}
      {fane("/admin/veobooking/hold", "Hold", aktiv === "hold")}
      {fane("/admin/veobooking/indstillinger", "Indstillinger", aktiv === "indstillinger")}
      {fane("/admin/veobooking/vejledning", "Vejledning", aktiv === "vejledning")}
    </nav>
  );
}
