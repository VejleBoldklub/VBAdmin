"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { kraevAdgang } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { beskrivSupabaseFejl } from "@/lib/infoskaerm/data";
import { billedtype, FIL_MAKS } from "@/lib/infoskaerm/billedtype";
import { billedUrl, BUCKET, hentGuideTilAdmin } from "@/features/vejledninger/data";
import { somFelter, somHandlinger } from "@/features/vejledninger/handlinger";
import { erIkon } from "@/features/vejledninger/ikoner";
import {
  erNodeFarve,
  erNodeType,
  harNaeste,
  MAKS,
  NOEGLE,
  SLUG,
  type GuideInput,
  type GuideNode,
  type NodeInput,
  type Svar,
} from "@/features/vejledninger/typer";
import { blokererGem, blokererPublicering, validerNoder } from "@/features/vejledninger/validering";

// Adminfladens handlinger for vejledningerne.
//
// Hver handling kontrollerer selv sin adgang. En server action er et
// endepunkt, der kan rammes fra enhver rute i appen — også fra de offentlige
// vejledningssider, som med vilje ikke er bag login. Skrivningen sker med
// service_role, både i tabellerne og i Storage.

const ADMIN_STI = "/admin/vejledninger";

const IKKE_ADGANG =
  "Du er ikke logget ind med adgang til Vejledninger længere. Genindlæs siden og prøv igen.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Et billede ligger altid i sin vejlednings mappe. Stien kommer fra browseren
// og må derfor ikke kunne pege på en anden vejlednings billede.
function erBilledSti(guideId: string, sti: string): boolean {
  return new RegExp(`^${guideId}/[0-9a-f-]{36}\\.(jpg|png|webp)$`).test(sti);
}

function nej(fejl: string): { ok: false; fejl: string } {
  return { ok: false, fejl };
}

function opdater(slug?: string) {
  revalidatePath(ADMIN_STI, "layout");
  revalidatePath("/guides");
  if (slug) revalidatePath(`/guides/${slug}`);
}

function oversaetDbFejl(error: PostgrestError): string {
  if (error.code === "23505") return "Adressen (slug) er allerede brugt af en anden vejledning.";
  if (error.code === "23503") return "Et trin peger på et trin, der ikke findes.";
  if (error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST202") {
    return "Tabellerne findes ikke endnu. Kør supabase/vejledninger.sql i Supabase.";
  }
  return beskrivSupabaseFejl(error);
}

// ---------------------------------------------------------------------------
// Kontrol af det, editoren sender
// ---------------------------------------------------------------------------

function tekst(v: unknown, maks: number): string | null {
  if (typeof v !== "string") return null;
  const ren = v.trim();
  return ren.length > maks ? null : ren;
}

function noegleEllerNull(v: unknown): string | null | false {
  if (v === null || v === "") return null;
  return typeof v === "string" && NOEGLE.test(v) ? v : false;
}

type Renset = {
  meta: Omit<GuideInput, "noder">;
  noder: NodeInput[];
};

function rens(guideId: string, input: GuideInput): Renset | string {
  if (typeof input !== "object" || input === null) return "Ugyldige data.";

  const slug = tekst(input.slug, MAKS.slug);
  if (!slug || !SLUG.test(slug)) {
    return "Adressen (slug) må kun indeholde små bogstaver, tal og bindestreger, fx aflyse-en-kamp.";
  }

  const titel = tekst(input.titel, MAKS.titel);
  if (!titel) return `Titlen skal udfyldes og må højst være ${MAKS.titel} tegn.`;

  const kategori = tekst(input.kategori, MAKS.kategori);
  if (!kategori) return "Vælg en kategori.";

  if (!erIkon(input.ikon)) return "Vælg et ikon fra listen.";

  const beskrivelse = tekst(input.beskrivelse ?? "", MAKS.beskrivelse);
  if (beskrivelse === null) return `Beskrivelsen må højst være ${MAKS.beskrivelse} tegn.`;

  const minutter = input.estimeretMinutter;
  if (
    minutter !== null &&
    (!Number.isInteger(minutter) || minutter < 1 || minutter > MAKS.minutter)
  ) {
    return `Den estimerede tid skal være et helt antal minutter mellem 1 og ${MAKS.minutter}.`;
  }

  if (!Number.isInteger(input.sortering) || Math.abs(input.sortering) > 100000) {
    return "Sorteringen skal være et helt tal.";
  }

  if (typeof input.publiceret !== "boolean") return "Ugyldige data.";

  if (!Array.isArray(input.noder) || input.noder.length > MAKS.noder) {
    return `En vejledning kan højst have ${MAKS.noder} trin.`;
  }

  const noder: NodeInput[] = [];

  for (const [i, n] of input.noder.entries()) {
    const nr = i + 1;
    if (typeof n !== "object" || n === null) return `Trin ${nr} er ugyldigt.`;
    if (typeof n.noegle !== "string") return `Trin ${nr} mangler en nøgle.`;
    if (!erNodeType(n.type)) return `Trin ${nr} har en ukendt type.`;
    if (!erNodeFarve(n.farve)) return `Trin ${nr} har en ukendt farve.`;
    if (n.ikon !== null && !erIkon(n.ikon)) return `Trin ${nr} har et ukendt ikon.`;

    const overskrift = tekst(n.overskrift, MAKS.overskrift);
    const broedtekst = tekst(n.broedtekst ?? "", MAKS.broedtekst);
    if (overskrift === null || broedtekst === null) return `Teksten i trin ${nr} er for lang.`;

    if (n.billedeSti !== null && (typeof n.billedeSti !== "string" || !erBilledSti(guideId, n.billedeSti))) {
      return `Billedet i trin ${nr} er ugyldigt.`;
    }

    const naeste = noegleEllerNull(n.naeste);
    const ja = noegleEllerNull(n.ja);
    const nejNoegle = noegleEllerNull(n.nej);
    if (naeste === false || ja === false || nejNoegle === false) {
      return `Trin ${nr} peger på et ugyldigt trin.`;
    }

    // Kun de henvisninger, typen bruger, gemmes. Skifter et trin fra spørgsmål
    // til slut, må de gamle Ja/Nej ikke blive hængende.
    noder.push({
      noegle: n.noegle.trim(),
      type: n.type,
      farve: n.farve,
      ikon: n.ikon,
      overskrift,
      broedtekst,
      billedeSti: n.billedeSti,
      naeste: harNaeste(n.type) ? naeste : null,
      ja: n.type === "question" ? ja : null,
      nej: n.type === "question" ? nejNoegle : null,
      // Kun velformede knapper og felter. Indholdet kontrolleres af
      // validerNoder nedenfor; felter giver kun mening på et input-trin.
      handlinger: somHandlinger(n.handlinger).map((h) => ({
        ...h,
        label: h.label.trim(),
        vaerdi: h.vaerdi.trim(),
      })),
      felter: n.type === "input" ? somFelter(n.felter).map((f) => ({ ...f, label: f.label.trim() })) : [],
    });
  }

  return {
    meta: {
      slug,
      titel,
      kategori,
      ikon: input.ikon,
      beskrivelse,
      estimeretMinutter: minutter,
      sortering: input.sortering,
      publiceret: input.publiceret,
    },
    noder,
  };
}

function somNoder(noder: NodeInput[]): GuideNode[] {
  return noder.map((n) => ({ ...n, billedeUrl: null }));
}

// Billeder i vejledningens mappe, som intet trin bruger længere: fjernet fra
// et trin, eller lagt op i en editor, der aldrig blev gemt.
async function ryddBilleder(guideId: string, iBrug: Set<string>) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).list(guideId, { limit: 1000 });
  if (error || !data) return;

  const overskydende = data.map((f) => `${guideId}/${f.name}`).filter((sti) => !iBrug.has(sti));
  if (overskydende.length > 0) await supabaseAdmin.storage.from(BUCKET).remove(overskydende);
}

// ---------------------------------------------------------------------------
// Handlingerne
// ---------------------------------------------------------------------------

export async function opretGuide(): Promise<Svar<{ id: string }>> {
  if (!(await kraevAdgang("vejledninger"))) return nej(IKKE_ADGANG);

  const slug = `ny-vejledning-${crypto.randomUUID().slice(0, 6)}`;

  const { data, error } = await supabaseAdmin
    .from("guides")
    .insert({ slug, titel: "Ny vejledning", kategori: "Kampe", ikon: "route", publiceret: false })
    .select("id")
    .single();

  if (error || !data) {
    console.error("Kunne ikke oprette vejledning:", error);
    return nej(`Kunne ikke oprette: ${error ? oversaetDbFejl(error) : "ukendt fejl"}`);
  }

  // Et start-trin og et slut-trin, så der er noget at bygge videre på, og så
  // vejledningen fra begyndelsen er gyldig.
  const { error: trinFejl } = await supabaseAdmin.from("guide_nodes").insert([
    {
      guide_id: data.id,
      noegle: "start",
      type: "step",
      farve: "neutral",
      overskrift: "Første trin",
      broedtekst: "",
      naeste: "slut",
      sortering: 0,
    },
    {
      guide_id: data.id,
      noegle: "slut",
      type: "end",
      farve: "green",
      ikon: "circle-check",
      overskrift: "Færdig",
      broedtekst: "",
      sortering: 1,
    },
  ]);

  if (trinFejl) console.error("Kunne ikke oprette start-trin:", trinFejl);

  opdater();
  return { ok: true, id: data.id };
}

export async function gemGuide(
  id: string,
  input: GuideInput
): Promise<Svar<{ opdateretAt: string | null }>> {
  if (!(await kraevAdgang("vejledninger"))) return nej(IKKE_ADGANG);
  if (!UUID.test(id)) return nej("Ukendt vejledning.");

  const renset = rens(id, input);
  if (typeof renset === "string") return nej(renset);

  const problemer = validerNoder(somNoder(renset.noder));

  if (blokererGem(problemer)) {
    const p = problemer.find((x) => x.niveau === "blokerer")!;
    return nej(`Kan ikke gemmes: ${p.noegle ? `trin "${p.noegle}": ` : ""}${p.tekst}`);
  }

  if (renset.meta.publiceret && blokererPublicering(problemer)) {
    const p = problemer.find((x) => x.niveau === "fejl")!;
    return nej(
      `Kan ikke publiceres, før alle veje ender i et slut-trin: ${
        p.noegle ? `trin "${p.noegle}": ` : ""
      }${p.tekst} Slå "Publiceret" fra for at gemme som kladde.`
    );
  }

  const { data: foer } = await supabaseAdmin.from("guides").select("slug").eq("id", id).maybeSingle();

  const { error } = await supabaseAdmin.rpc("gem_vejledning", {
    p_guide_id: id,
    p_guide: {
      slug: renset.meta.slug,
      titel: renset.meta.titel,
      kategori: renset.meta.kategori,
      ikon: renset.meta.ikon,
      beskrivelse: renset.meta.beskrivelse,
      estimeret_minutter: renset.meta.estimeretMinutter,
      sortering: renset.meta.sortering,
      publiceret: renset.meta.publiceret,
    },
    p_noder: renset.noder.map((n, i) => ({
      noegle: n.noegle,
      type: n.type,
      farve: n.farve,
      ikon: n.ikon,
      overskrift: n.overskrift,
      broedtekst: n.broedtekst,
      billede_sti: n.billedeSti,
      naeste: n.naeste,
      ja: n.ja,
      nej: n.nej,
      sortering: i,
      handlinger: n.handlinger,
      felter: n.felter,
    })),
  });

  if (error) {
    console.error("Kunne ikke gemme vejledning:", error);
    return nej(`Kunne ikke gemme: ${oversaetDbFejl(error)}`);
  }

  await ryddBilleder(
    id,
    new Set(renset.noder.map((n) => n.billedeSti).filter((s): s is string => s !== null))
  );

  const { data: efter } = await supabaseAdmin
    .from("guides")
    .select("opdateret_at")
    .eq("id", id)
    .maybeSingle();

  // Den gamle adresse skal også have sin cache smidt, hvis slug er ændret.
  if (typeof foer?.slug === "string" && foer.slug !== renset.meta.slug) opdater(foer.slug);
  opdater(renset.meta.slug);

  return { ok: true, opdateretAt: typeof efter?.opdateret_at === "string" ? efter.opdateret_at : null };
}

export async function saetPubliceret(id: string, publiceret: boolean): Promise<Svar> {
  if (!(await kraevAdgang("vejledninger"))) return nej(IKKE_ADGANG);
  if (!UUID.test(id) || typeof publiceret !== "boolean") return nej("Ukendt vejledning.");

  if (publiceret) {
    const { guide, fejl } = await hentGuideTilAdmin(supabaseAdmin, id);
    if (fejl) return nej(`Kunne ikke hente vejledningen: ${fejl}`);
    if (!guide) return nej("Vejledningen findes ikke.");

    const problemer = validerNoder(guide.noder);
    if (blokererPublicering(problemer)) {
      return nej(
        "Vejledningen kan ikke publiceres endnu: ikke alle veje ender i et slut-trin. Åbn den i editoren for at se hvor."
      );
    }
  }

  const { data, error } = await supabaseAdmin
    .from("guides")
    .update({ publiceret })
    .eq("id", id)
    .select("slug")
    .maybeSingle();

  if (error) {
    console.error("Kunne ikke ændre publicering:", error);
    return nej(`Kunne ikke gemme: ${oversaetDbFejl(error)}`);
  }

  opdater(typeof data?.slug === "string" ? data.slug : undefined);
  return { ok: true };
}

export async function duplikerGuide(id: string): Promise<Svar<{ id: string }>> {
  if (!(await kraevAdgang("vejledninger"))) return nej(IKKE_ADGANG);
  if (!UUID.test(id)) return nej("Ukendt vejledning.");

  const { guide, fejl } = await hentGuideTilAdmin(supabaseAdmin, id);
  if (fejl) return nej(`Kunne ikke hente vejledningen: ${fejl}`);
  if (!guide) return nej("Vejledningen findes ikke.");

  const slug = `${guide.slug.slice(0, MAKS.slug - 12)}-kopi-${crypto.randomUUID().slice(0, 4)}`;

  const { data: ny, error } = await supabaseAdmin
    .from("guides")
    .insert({
      slug,
      titel: `${guide.titel.slice(0, MAKS.titel - 8)} (kopi)`,
      kategori: guide.kategori,
      ikon: guide.ikon,
      beskrivelse: guide.beskrivelse,
      estimeret_minutter: guide.estimeretMinutter,
      sortering: guide.sortering + 1,
      // En kopi er altid en kladde. Den skal ikke dukke op hos trænerne ved
      // siden af originalen, før nogen har rettet i den.
      publiceret: false,
    })
    .select("id")
    .single();

  if (error || !ny) {
    console.error("Kunne ikke duplikere vejledning:", error);
    return nej(`Kunne ikke duplikere: ${error ? oversaetDbFejl(error) : "ukendt fejl"}`);
  }

  // Billederne kopieres, så de to vejledninger ikke deler filer. Ellers ville
  // sletningen af den ene tage billederne fra den anden.
  const noder = [];
  for (const [i, n] of guide.noder.entries()) {
    let sti: string | null = null;
    if (n.billedeSti) {
      const nySti = `${ny.id}/${crypto.randomUUID()}.${n.billedeSti.split(".").pop()}`;
      const { error: kopiFejl } = await supabaseAdmin.storage.from(BUCKET).copy(n.billedeSti, nySti);
      if (kopiFejl) console.error("Kunne ikke kopiere billede:", kopiFejl);
      else sti = nySti;
    }

    noder.push({
      guide_id: ny.id,
      noegle: n.noegle,
      type: n.type,
      farve: n.farve,
      ikon: n.ikon,
      overskrift: n.overskrift,
      broedtekst: n.broedtekst,
      billede_sti: sti,
      naeste: n.naeste,
      ja: n.ja,
      nej: n.nej,
      sortering: i,
      handlinger: n.handlinger,
      felter: n.felter,
    });
  }

  if (noder.length > 0) {
    const { error: trinFejl } = await supabaseAdmin.from("guide_nodes").insert(noder);
    if (trinFejl) {
      console.error("Kunne ikke kopiere trin:", trinFejl);
      await supabaseAdmin.from("guides").delete().eq("id", ny.id);
      return nej(`Kunne ikke duplikere trinene: ${oversaetDbFejl(trinFejl)}`);
    }
  }

  opdater();
  return { ok: true, id: ny.id };
}

export async function sletGuide(id: string): Promise<Svar> {
  if (!(await kraevAdgang("vejledninger"))) return nej(IKKE_ADGANG);
  if (!UUID.test(id)) return nej("Ukendt vejledning.");

  const { data, error } = await supabaseAdmin
    .from("guides")
    .delete()
    .eq("id", id)
    .select("slug")
    .maybeSingle();

  if (error) {
    console.error("Kunne ikke slette vejledning:", error);
    return nej(`Kunne ikke slette: ${oversaetDbFejl(error)}`);
  }

  // Trinene er slettet med vejledningen. Billederne har ingen række at høre
  // til og fjernes nu.
  await ryddBilleder(id, new Set());

  opdater(typeof data?.slug === "string" ? data.slug : undefined);
  return { ok: true };
}

export async function lagBilledeOp(
  guideId: string,
  formular: FormData
): Promise<Svar<{ sti: string; url: string }>> {
  if (!(await kraevAdgang("vejledninger"))) return nej(IKKE_ADGANG);
  if (!UUID.test(guideId)) return nej("Ukendt vejledning.");

  const fil = formular.get("fil");
  if (!(fil instanceof File) || fil.size === 0) return nej("Vælg et billede.");
  if (fil.size > FIL_MAKS) return nej("Billedet er for stort. Prøv et mindre billede.");

  const bytes = new Uint8Array(await fil.arrayBuffer());
  const type = billedtype(bytes);
  if (!type) return nej("Filen er ikke et billede, siden kan vise (JPEG, PNG eller WebP).");

  const sti = `${guideId}/${crypto.randomUUID()}.${type.endelse}`;

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(sti, bytes, { contentType: type.mime, cacheControl: "31536000", upsert: false });

  if (error) {
    console.error("Kunne ikke lægge billede i Storage:", error);
    return nej(
      `Billedet kunne ikke gemmes: ${error.message}. Findes bucketen ikke, mangler ` +
        "supabase/vejledninger.sql at blive kørt."
    );
  }

  // Billedet hører først til trinet, når vejledningen gemmes. Bliver den
  // aldrig gemt, ryddes filen op ved næste gem.
  return { ok: true, sti, url: billedUrl(supabaseAdmin, sti) };
}
