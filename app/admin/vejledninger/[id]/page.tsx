import { notFound } from "next/navigation";
import { AdminPageShell } from "@/components/admin-page-shell";
import { hentGuideTilAdmin } from "@/features/vejledninger/data";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { Editor } from "./editor";

// Editoren for én vejledning. Formularen til venstre, forhåndsvisningen —
// både trin for trin og som diagram — til højre.
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function VejledningEditorSide({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { guide, fejl } = await hentGuideTilAdmin(supabaseAdmin, id);

  if (fejl) {
    return (
      <AdminPageShell eyebrow="Vejledninger" title="Rediger vejledning">
        <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-bold">Vejledningen kunne ikke hentes.</p>
          <p className="mt-1 font-mono text-xs leading-5 break-words">{fejl}</p>
        </div>
      </AdminPageShell>
    );
  }

  if (!guide) notFound();

  return (
    <AdminPageShell eyebrow="Vejledninger" title={guide.titel} wide>
      <Editor guide={guide} />
    </AdminPageShell>
  );
}
