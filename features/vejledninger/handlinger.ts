import {
  erFeltType,
  erHandlingType,
  FELT_NOEGLE,
  MAKS,
  type Handling,
  type InputFelt,
} from "./typer";

// Knapperne på et trin og felterne på et input-trin: kontrol, skabeloner og
// de adresser, knapperne åbner.
//
// Bruges både i browseren (visning og editor) og på serveren (gem og
// anmodninger), og har derfor ingen importer ud over domænet selv.

const SKABELON = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g;

// Det, der står, hvor et felt ikke er udfyldt. Samme pladsholder som i de
// forudfyldte tekster, så træneren kan se, hvad der mangler.
export const MANGLER = "___";

// {{kampnr}} → den værdi, træneren skrev. Et felt, der ikke er udfyldt, bliver
// til ___ frem for at forsvinde, så teksten stadig kan læses og rettes.
export function udfyld(tekst: string, vaerdier: Record<string, string>): string {
  return tekst.replace(SKABELON, (_, noegle: string) => vaerdier[noegle]?.trim() || MANGLER);
}

// Feltnøglerne, en tekst henviser til.
export function henvisninger(tekst: string): string[] {
  return [...tekst.matchAll(SKABELON)].map((m) => m[1]);
}

function nummer(vaerdi: string): string {
  // Mellemrum og bindestreger er til læsning; et dansk nummer uden landekode
  // får +45, så det også virker fra en udenlandsk telefon.
  const ren = vaerdi.replace(/[\s-]/g, "");
  return /^\d{8}$/.test(ren) ? `+45${ren}` : ren;
}

// Adressen, knappen åbner. null for "kopier", som ikke er et link, og for et
// link med en protokol, siden ikke vil åbne.
export function handlingHref(h: Handling, vaerdier: Record<string, string>): string | null {
  const vaerdi = udfyld(h.vaerdi, vaerdier).trim();

  switch (h.type) {
    case "ring":
      return `tel:${nummer(vaerdi)}`;
    case "sms": {
      const tekst = udfyld(h.mailtekst, vaerdier);
      return `sms:${nummer(vaerdi)}${tekst ? `?body=${encodeURIComponent(tekst)}` : ""}`;
    }
    case "mail": {
      const dele: string[] = [];
      const emne = udfyld(h.mailemne, vaerdier);
      const tekst = udfyld(h.mailtekst, vaerdier);
      if (emne) dele.push(`subject=${encodeURIComponent(emne)}`);
      if (tekst) dele.push(`body=${encodeURIComponent(tekst)}`);
      return `mailto:${vaerdi}${dele.length ? `?${dele.join("&")}` : ""}`;
    }
    case "link":
      return /^https?:\/\//i.test(vaerdi) ? vaerdi : null;
    case "kopier":
      return null;
  }
}

// Kontrol af en knap. Returnerer en fejltekst eller null.
export function tjekHandling(h: Handling): string | null {
  if (!h.label.trim()) return "Knappen mangler en tekst.";
  if (h.label.length > MAKS.handlingLabel) return `Knappens tekst må højst være ${MAKS.handlingLabel} tegn.`;
  if (h.vaerdi.length > MAKS.handlingVaerdi) return "Knappens værdi er for lang.";
  if (h.mailemne.length > MAKS.mailemne) return "Emnet er for langt.";
  if (h.mailtekst.length > MAKS.mailtekst) return "Teksten er for lang.";

  const v = h.vaerdi.trim();
  if (!v) return `Knappen "${h.label}" mangler ${h.type === "kopier" ? "en tekst at kopiere" : "en modtager eller adresse"}.`;

  if ((h.type === "ring" || h.type === "sms") && !/^\+?[\d\s-]{6,20}$/.test(v)) {
    return `"${v}" er ikke et telefonnummer.`;
  }
  if (h.type === "mail" && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v)) {
    return `"${v}" er ikke en mailadresse.`;
  }
  if (h.type === "link" && !/^https?:\/\/\S+$/i.test(v)) {
    return "Et link skal starte med https://";
  }
  return null;
}

// Til data fra databasen og fra browseren: kun velformede knapper og felter
// kommer igennem.
export function somHandlinger(v: unknown): Handling[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (typeof x !== "object" || x === null) return [];
    const h = x as Record<string, unknown>;
    if (!erHandlingType(h.type)) return [];
    const tekst = (y: unknown) => (typeof y === "string" ? y : "");
    return [
      {
        type: h.type,
        label: tekst(h.label),
        vaerdi: tekst(h.vaerdi),
        mailemne: tekst(h.mailemne),
        mailtekst: tekst(h.mailtekst),
        primaer: h.primaer === true,
      },
    ];
  });
}

export function somFelter(v: unknown): InputFelt[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (typeof x !== "object" || x === null) return [];
    const f = x as Record<string, unknown>;
    if (typeof f.noegle !== "string" || typeof f.label !== "string" || !erFeltType(f.type)) return [];
    return [{ noegle: f.noegle, label: f.label, type: f.type, paakraevet: f.paakraevet === true }];
  });
}

export function tjekFelt(f: InputFelt): string | null {
  if (!FELT_NOEGLE.test(f.noegle)) {
    return `Feltnøglen "${f.noegle}" er ugyldig. Brug små bogstaver, tal og _, og start med et bogstav.`;
  }
  if (!f.label.trim()) return `Feltet "${f.noegle}" mangler en tekst.`;
  if (f.label.length > MAKS.feltLabel) return `Teksten på feltet "${f.noegle}" er for lang.`;
  return null;
}

// En udfyldt værdi, kontrolleret efter feltets type. Returnerer fejltekst
// eller null.
export function tjekVaerdi(f: InputFelt, vaerdi: string): string | null {
  const v = vaerdi.trim();
  if (!v) return f.paakraevet ? `Udfyld "${f.label}".` : null;
  if (v.length > MAKS.feltVaerdi) return `"${f.label}" er for langt.`;
  if (f.type === "tal" && !/^\d[\d\s.-]*$/.test(v)) return `"${f.label}" skal være et tal.`;
  if (f.type === "dato" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return `"${f.label}" skal være en dato.`;
  if (f.type === "tid" && !/^\d{2}:\d{2}$/.test(v)) return `"${f.label}" skal være et tidspunkt.`;
  return null;
}

// Til visning: 2026-12-05 → 5. december 2026.
export function visVaerdi(f: Pick<InputFelt, "type">, vaerdi: string): string {
  if (f.type === "dato" && /^\d{4}-\d{2}-\d{2}$/.test(vaerdi)) {
    const [a, m, d] = vaerdi.split("-").map(Number);
    return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString("da-DK", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  if (f.type === "tid") return vaerdi.replace(":", ".");
  return vaerdi;
}

// En mailknaps mulige veje ud. mailto: gør intet på en pc uden et
// standard-mailprogram, så på en pc tilbydes også webmail og kopiering.
export type MailVeje = {
  modtager: string;
  emne: string;
  tekst: string;
  mailto: string;
  gmail: string;
  outlook: string;
  // Alt i én tekst til udklipsholderen.
  kopi: string;
};

export function mailVeje(h: Handling, vaerdier: Record<string, string>): MailVeje {
  const modtager = udfyld(h.vaerdi, vaerdier).trim();
  const emne = udfyld(h.mailemne, vaerdier);
  const tekst = udfyld(h.mailtekst, vaerdier);
  const e = encodeURIComponent;

  return {
    modtager,
    emne,
    tekst,
    mailto: handlingHref(h, vaerdier) ?? `mailto:${modtager}`,
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${e(modtager)}&su=${e(emne)}&body=${e(tekst)}`,
    outlook: `https://outlook.office.com/mail/deeplink/compose?to=${e(modtager)}&subject=${e(emne)}&body=${e(tekst)}`,
    kopi: [`Til: ${modtager}`, emne && `Emne: ${emne}`, tekst && `\n${tekst}`].filter(Boolean).join("\n"),
  };
}

// Telefonnummeret til visning, som det står i knappen, fx "89 39 99 70".
export function visNummer(h: Handling, vaerdier: Record<string, string>): string {
  return udfyld(h.vaerdi, vaerdier).trim();
}
