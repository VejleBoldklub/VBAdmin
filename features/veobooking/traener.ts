import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { harAdgangTil, hentBruger } from "@/lib/adgang";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Holdansvarlige på trænersiden.
//
// Klubbens hjemmeside fortæller ikke VBAdmin, hvem der er logget ind. Derfor
// logger en ansvarlig ind med sin mail: VBAdmin sender en engangskode, og når
// den er skrevet, gemmes en cookie i browseren (180 dage). Siden ligger i en
// iframe fra admin.vejleboldklub.dk på www.vejleboldklub.dk, altså samme site,
// så cookien virker også i Safari.
//
// Et hold kan kun bookes og ændres af dets ansvarlige og af Admin. Et hold uden
// ansvarlige kan kun bookes fra Admin (Kim, 2026-12-30). Reglen håndhæves på
// serveren i hver handling (se handlinger.ts).

export const COOKIE = "veo_traener";
const DAGE = 180;
const KODE_MIN = 60;

// alleHold: ansvarlig for alle hold, også dem, der oprettes senere (fx Jan).
// Så står alle holdene i `hold`, når personen er logget ind på trænersiden.
export type Traener = { id: string; navn: string; email: string; mobil: string; hold: string[]; alleHold: boolean };

type Raekke = Omit<Traener, "alleHold"> & { alle_hold: boolean | null };
const somTraener = ({ alle_hold, ...r }: Raekke): Traener => ({ ...r, hold: r.hold ?? [], alleHold: alle_hold === true });

async function alleHoldNavne(): Promise<string[]> {
  const { data } = await supabaseAdmin.from("veo_hold").select("navn").order("raekkefoelge");
  return ((data ?? []) as { navn: string }[]).map((h) => h.navn);
}

export type Hvem = { admin: boolean; traener: Traener | null };

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const kodeHash = (email: string, kode: string) =>
  hash(`veo-kode:${email}:${kode}:${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`);

export type Ansvarlig = Traener;

export async function hentAnsvarlige(): Promise<Ansvarlig[]> {
  const { data, error } = await supabaseAdmin
    .from("veo_ansvarlige")
    .select("id,navn,email,mobil,hold,alle_hold")
    .order("navn");
  if (error) {
    console.error(`Kunne ikke læse VEO-ansvarlige: ${error.message}`);
    return [];
  }
  return ((data ?? []) as Raekke[]).map(somTraener);
}

export async function hentTraener(): Promise<Traener | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{30,80}$/.test(token)) return null;
  const { data } = await supabaseAdmin
    .from("veo_sessioner")
    .select("udloeber, veo_ansvarlige(id,navn,email,mobil,hold,alle_hold)")
    .eq("token_hash", hash(token))
    .maybeSingle();
  const r = data as { udloeber: string; veo_ansvarlige: Raekke | null } | null;
  if (!r?.veo_ansvarlige || Date.parse(r.udloeber) < Date.now()) return null;
  const t = somTraener(r.veo_ansvarlige);
  return t.alleHold ? { ...t, hold: await alleHoldNavne() } : t;
}

// Kom kaldet fra Admin-modulet? Next sender sidens adresse som Referer ved
// server actions (samme domæne).
async function fraAdmin(): Promise<boolean> {
  const r = (await headers()).get("referer");
  if (!r) return false;
  try {
    return new URL(r).pathname.startsWith("/admin");
  } catch {
    return false;
  }
}

// På trænersiden gælder login som holdansvarlig, også for en Admin-bruger: der
// booker og retter man kun for sine egne hold (Kim 31.12.2026: "i træner login
// kan man kun editere sit eget hold"). Admin kan alt i Admin-modulet. En
// Admin-bruger, der ikke er logget ind som ansvarlig, beholder Admin på
// trænersiden. Det er en regel for arbejdsgangen, ikke en sikkerhedsgrænse:
// Admin-brugeren kan altid alt i Admin.
export async function hvem(): Promise<Hvem> {
  const [bruger, traener] = await Promise.all([hentBruger(), hentTraener()]);
  const admin = !!bruger && harAdgangTil(bruger, "veobooking");
  if (admin && traener && !(await fraAdmin())) return { admin: false, traener };
  return { admin, traener };
}

export function maaRette(h: Hvem, hold: string): boolean {
  return h.admin || !!h.traener?.hold.includes(hold);
}

export function ikkeDitHold(hold: string): string {
  return `Kun holdets ansvarlige kan booke og rette for ${hold}. Er det dig, så log ind med din mail øverst på siden. Ellers skriv til veo.booking@vejleboldklub.dk.`;
}

// Laver en kode, hvis mailen tilhører en ansvarlig. Returnerer null ellers, så
// kalderen svarer det samme, uanset om mailen står på listen.
export async function nyKode(email: string): Promise<{ kode: string; navn: string } | null> {
  const { data } = await supabaseAdmin.from("veo_ansvarlige").select("navn").eq("email", email).maybeSingle();
  if (!data) return null;
  // Højst 5 koder pr. mail i timen.
  const time = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabaseAdmin
    .from("veo_koder")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .gte("oprettet", time);
  if ((count ?? 0) >= 5) return null;
  const kode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await supabaseAdmin.from("veo_koder").insert({
    email,
    kode_hash: kodeHash(email, kode),
    udloeber: new Date(Date.now() + KODE_MIN * 60_000).toISOString(),
  });
  if (error) {
    console.error(`Kunne ikke gemme VEO-kode: ${error.message}`);
    return null;
  }
  return { kode, navn: (data as { navn: string }).navn };
}

// Tjekker koden og logger browseren ind. Højst 5 forsøg pr. kode og 10 pr. mail i timen.
export async function bekraeftKode(email: string, kode: string): Promise<boolean> {
  // Koden gælder en time. Derfor også et loft over forkerte forsøg pr. mail i
  // timen på tværs af koder, så nye koder ikke giver flere gæt.
  const { data: seneste } = await supabaseAdmin
    .from("veo_koder")
    .select("forsoeg")
    .eq("email", email)
    .gte("oprettet", new Date(Date.now() - KODE_MIN * 60_000).toISOString());
  const forkerte = ((seneste ?? []) as { forsoeg: number }[]).reduce((n, r) => n + r.forsoeg, 0);
  if (forkerte >= 10) return false;
  const { data } = await supabaseAdmin
    .from("veo_koder")
    .select("id,kode_hash,udloeber,forsoeg")
    .eq("email", email)
    .is("brugt", null)
    .order("oprettet", { ascending: false })
    .limit(1)
    .maybeSingle();
  const k = data as { id: string; kode_hash: string; udloeber: string; forsoeg: number } | null;
  if (!k || Date.parse(k.udloeber) < Date.now() || k.forsoeg >= 5) return false;
  if (k.kode_hash !== kodeHash(email, kode)) {
    await supabaseAdmin.from("veo_koder").update({ forsoeg: k.forsoeg + 1 }).eq("id", k.id);
    return false;
  }
  await supabaseAdmin.from("veo_koder").update({ brugt: new Date().toISOString() }).eq("id", k.id);
  const { data: a } = await supabaseAdmin.from("veo_ansvarlige").select("id").eq("email", email).maybeSingle();
  if (!a) return false;
  const token = randomBytes(32).toString("base64url");
  const udloeber = new Date(Date.now() + DAGE * 86400_000);
  const { error } = await supabaseAdmin
    .from("veo_sessioner")
    .insert({ token_hash: hash(token), ansvarlig_id: (a as { id: string }).id, udloeber: udloeber.toISOString() });
  if (error) {
    console.error(`Kunne ikke gemme VEO-login: ${error.message}`);
    return false;
  }
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: udloeber,
  });
  return true;
}

export async function logUd(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await supabaseAdmin.from("veo_sessioner").delete().eq("token_hash", hash(token));
  jar.delete(COOKIE);
}
