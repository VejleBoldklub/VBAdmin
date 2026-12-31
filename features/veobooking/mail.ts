import "server-only";
import { sendMail } from "@/features/lokalebooking/mail";
import { pladser, visKl, visTlf, type Plads, type VeoBooking } from "./koe";
import { hentAnsvarlige } from "./traener";
import { hentIndstillinger } from "./data";

// Mails til de hold, en ændring rykker på eller af ventelisten.
//
// Efter hver oprettelse, rettelse, sletning og import sammenlignes køen på de
// berørte datoer før og efter. Hver bestiller, hvis booking skiftede mellem
// kamera og venteliste, får en mail. Den, der selv lavede ændringen, får ingen:
// vedkommende ser resultatet på skærmen.
//
// En mail, der ikke kan sendes, logges og vælter ikke bookingen.

const ROED = "#b91c1c";
const MOERK = "#0f172a";
const GRAA = "#475569";
const FRA = "VEO-booking Vejle Boldklub";

function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function langDato(dato: string): string {
  return new Intl.DateTimeFormat("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${dato}T00:00:00Z`));
}

function kontakt(l: VeoBooking[]): string {
  return l.map((x) => `${x.hold} (${x.navn}, ${visTlf(x.mobil)})`).join(" og ");
}

export type Indhold = { emne: string; overskrift: string; linjer: string[] };

function venteliste(b: VeoBooking, p: Extract<Plads, { venteliste: true }>): Indhold {
  return {
    emne: `VEO: ${b.hold} mod ${b.modstander} er rykket på venteliste`,
    overskrift: "I er rykket på venteliste",
    linjer: [
      `Begge VEO-kameraer er nu optaget, når ${b.hold} spiller mod ${b.modstander} ${langDato(b.dato)} kl. ${visKl(b.start)}–${visKl(b.slut)}. Jeres booking står som nr. ${p.nr} på ventelisten.`,
      `Kameraerne er booket af ${kontakt(p.foran)}. Et hold højere på klubbens prioriteringsliste går forrest, når det booker i god tid.`,
      "Bliver et kamera ledigt, rykker I op igen, og så får I en mail.",
    ],
  };
}

export function langDatoKl(dato: string, kl: string): string {
  return `${langDato(dato)} kl. ${visKl(kl)}`;
}

function kamera(b: VeoBooking): Indhold {
  return {
    emne: `VEO: ${b.hold} mod ${b.modstander} har fået et kamera`,
    overskrift: "I har fået et VEO-kamera",
    linjer: [
      `Et kamera er blevet ledigt, så ${b.hold} har nu et VEO-kamera til kampen mod ${b.modstander} ${langDato(b.dato)} kl. ${visKl(b.start)}–${visKl(b.slut)}.`,
    ],
  };
}

function byg(hilsen: string, i: Indhold): { html: string; tekst: string } {
  const slut = "Se kalenderen under Trænerlogin på vejleboldklub.dk.";
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:${MOERK}">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">
<p style="margin:0;font-size:12px;font-weight:bold;letter-spacing:.15em;text-transform:uppercase;color:${ROED}">VEO-booking · Vejle Boldklub</p>
<h1 style="margin:8px 0 16px;font-size:20px">${esc(i.overskrift)}</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${esc(hilsen)}</p>
${i.linjer.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${esc(l)}</p>`).join("\n")}
<p style="margin:16px 0 0;font-size:13px;color:${GRAA}">${esc(slut)}</p>
</div></body></html>`;
  const tekst = [hilsen, "", ...i.linjer.flatMap((l) => [l, ""]), slut].join("\n");
  return { html, tekst };
}

// Svaradressen sættes i Admin under Indstillinger. Uden den går svar til
// afsenderen (booking@), som ikke læses af den VEO-ansvarlige.
export async function sendVeoMail(b: VeoBooking, i: Indhold, svarTil: string | null): Promise<void> {
  if (!b.email) return;
  // Mails til ansvarlige slået fra i Indstillinger: kun til VEO-mailen.
  if (!(await hentIndstillinger()).mailsTilAnsvarlige) {
    if (!svarTil) return;
    const { html, tekst } = byg(`Hej. Denne mail var til ${b.navn || b.hold} (${b.email}), men mails til ansvarlige er slået fra i Admin, så den er kun sendt hertil.`, i);
    const r = await sendMail({ til: svarTil, emne: i.emne, html, tekst, fraNavn: FRA, svarTil, konto: "veo", ref: { tabel: "veo_bookinger", id: b.id } });
    if (!r.ok) console.error(`VEO-mail om booking ${b.id} kunne ikke sendes: ${r.grund}`);
    return;
  }
  const { html, tekst } = byg(`Hej ${b.navn || b.hold}`, i);
  // VEO-adressen (svaradressen, veo.booking@) får en kopi af alle VEO-mails
  // (Kim 31.12.2026), så den VEO-ansvarlige kan følge med. Ikke koden til login.
  const cc = svarTil && svarTil.toLowerCase() !== b.email.toLowerCase() ? svarTil : null;
  const r = await sendMail({ til: b.email, emne: i.emne, html, tekst, fraNavn: FRA, svarTil, konto: "veo", cc, ref: { tabel: "veo_bookinger", id: b.id } });
  if (!r.ok) console.error(`VEO-mail til booking ${b.id} kunne ikke sendes: ${r.grund}`);
}

// Konflikter og fejl, som en person skal se på: til VEO-adressen (svaradressen
// fra Indstillinger, veo.booking@) og holdets ansvarlige. Uden hold kun til
// VEO-adressen.
export async function mailVeoAnsvarlige(
  hold: string | null,
  i: Indhold,
  svarTil: string | null,
  // Sand, når VEO-adressen allerede har mailen som kopi af bestillerens.
  udenVeoAdresse = false,
): Promise<void> {
  const tilAnsvarlige = (await hentIndstillinger()).mailsTilAnsvarlige;
  if (!tilAnsvarlige) udenVeoAdresse = false;
  const ansvarlige = hold && tilAnsvarlige ? (await hentAnsvarlige())
        // Kun holdets egne ansvarlige. En ansvarlig for alle hold får kopi via veo.booking@.
        .filter((a) => !a.alleHold && a.hold.includes(hold)).map((a) => a.email) : [];
  const veo = svarTil && !udenVeoAdresse ? [svarTil.toLowerCase()] : [];
  const til = [...new Set([...veo, ...ansvarlige.map((e) => e.toLowerCase())])];
  const { html, tekst } = byg(hold ? `Hej ansvarlige for ${hold}` : "Hej", i);
  await Promise.allSettled(
    til.map(async (t) => {
      const r = await sendMail({ til: t, emne: i.emne, html, tekst, fraNavn: FRA, svarTil, konto: "veo" });
      if (!r.ok) console.error(`VEO-mail om konflikt kunne ikke sendes: ${r.grund}`);
    }),
  );
}

// Sender mails til dem, der skiftede mellem kamera og venteliste. `egne` er de
// bookinger, ændringen gjaldt; de får ingen mail. `holdFoer` er fortrinslisten
// før ændringen, når det er selve listen, der er ændret i Admin > Hold.
export async function mailOmAendringer(
  foer: Map<string, VeoBooking[]>,
  efter: Map<string, VeoBooking[]>,
  egne: Set<string>,
  hold: readonly string[],
  fristDage: number,
  svarTil: string | null,
  holdFoer: readonly string[] = hold,
): Promise<void> {
  const opgaver: Promise<void>[] = [];
  for (const [dato, nu] of efter) {
    const p0 = pladser(foer.get(dato) ?? [], holdFoer, fristDage);
    const p1 = pladser(nu, hold, fristDage);
    for (const b of nu) {
      if (egne.has(b.id)) continue;
      const a = p0.get(b.id);
      const n = p1.get(b.id);
      if (!a || !n || a.venteliste === n.venteliste) continue;
      opgaver.push(sendVeoMail(b, n.venteliste ? venteliste(b, n) : kamera(b), svarTil));
    }
  }
  await Promise.allSettled(opgaver);
}
