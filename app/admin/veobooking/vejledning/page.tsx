import Image from "next/image";
import Link from "next/link";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentGuideTilAdmin } from "@/features/vejledninger/data";
import { Markdown } from "@/features/vejledninger/markdown";
import { VEO_VEJLEDNING } from "@/features/veobooking/data";
import { supabaseAdmin } from "@/lib/supabase-admin";
import VeoFaner from "../faner";

// VEO-vejledningen til trænerne. Den er én vejledning i modulet Vejledninger
// (slug "veo-booking"), så den kun findes ét sted. Her vises den, og der
// linkes til editoren. Når den er publiceret, linker trænernes VEO-side til den.
export const dynamic = "force-dynamic";

export default async function VeoVejledning() {
  const { data } = await supabaseAdmin.from("guides").select("id").eq("slug", VEO_VEJLEDNING).maybeSingle();
  const id = (data as { id: string } | null)?.id;
  const { guide } = id ? await hentGuideTilAdmin(supabaseAdmin, id) : { guide: null };

  return (
    <AdminPageShell eyebrow="VEO-booking" title="Vejledning til trænerne" wide>
      <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mt-4 h-8 w-auto" />
      <VeoFaner aktiv="vejledning" />
      {!guide ? (
        <p className="mt-6 text-sm text-slate-600">
          Vejledningen findes ikke. Opret en vejledning med adressen <code>{VEO_VEJLEDNING}</code> under Vejledninger.
        </p>
      ) : (
        <div className="mt-6 grid max-w-3xl gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                guide.publiceret ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"
              }`}
            >
              {guide.publiceret ? "Publiceret: trænerne kan se den" : "Kladde: trænerne kan ikke se den endnu"}
            </span>
            <Link
              href={`/admin/vejledninger/${guide.id}`}
              prefetch={false}
              className="rounded-lg bg-red-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-800"
            >
              Ret vejledningen
            </Link>
            {guide.publiceret && (
              <Link
                href={`/guides/${guide.slug}`}
                prefetch={false}
                target="_blank"
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Se den som træner
              </Link>
            )}
          </div>
          {!guide.publiceret && (
            <p className="text-sm text-slate-600">
              Trin med [MANGLER] skal udfyldes af den VEO-ansvarlige, før vejledningen publiceres. Publicér den under
              Vejledninger, så kommer der et link til den på trænernes VEO-side.
            </p>
          )}
          <ol className="grid gap-3">
            {guide.noder.map((n, i) => (
              <li
                key={n.noegle}
                className={`rounded-xl border p-4 ${n.farve === "warning" ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"}`}
              >
                <p className="text-xs font-semibold text-slate-500">Trin {i + 1}</p>
                <h2 className="font-bold text-slate-950">{n.overskrift}</h2>
                <Markdown tekst={n.broedtekst} className="mt-2 text-sm leading-6 text-slate-700" />
              </li>
            ))}
          </ol>
        </div>
      )}
    </AdminPageShell>
  );
}
