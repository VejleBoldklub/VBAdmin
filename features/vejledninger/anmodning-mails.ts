import "server-only";
import { sendMail } from "@/features/lokalebooking/mail";
import { visVaerdi } from "./handlinger";
import type { AnmodningData, AnmodningStatus } from "./anmodning-typer";

// Mails om anmodninger fra vejledningerne.
//
// Afsendelsen går gennem lokalebookingens mail-lag, så transporten (SMTP hos
// One.com eller Resend) er den samme for hele VBAdmin. Som dér må en mail aldrig
// vælte det, den handler om: en anmodning, der er gemt, står, selv om mailen
// ikke kom ud, og en beslutning er truffet, når den står i databasen.

const FRA_NAVN = "Vejledninger · Vejle Boldklub";

// Hvem får besked om nye anmodninger. Kan flyttes med en miljøvariabel uden en
// kodeændring, fx hvis kampfordeleren skifter adresse.
export function anmodningsModtager(): string {
  return process.env.VEJLEDNING_ANMODNING_MAIL?.trim() || "kampfordeler@vejleboldklub.dk";
}

function esc(tekst: string): string {
  return tekst
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function tabel(data: AnmodningData): { html: string; tekst: string } {
  const raekker = data.filter((d) => d.vaerdi.trim() !== "");
  return {
    html:
      `<table style="border-collapse:collapse;margin:12px 0">` +
      raekker
        .map(
          (d) =>
            `<tr><td style="padding:4px 16px 4px 0;color:#64748b">${esc(d.label)}</td>` +
            `<td style="padding:4px 0;font-weight:600">${esc(visVaerdi(d, d.vaerdi))}</td></tr>`
        )
        .join("") +
      `</table>`,
    tekst: raekker.map((d) => `${d.label}: ${visVaerdi(d, d.vaerdi)}`).join("\n"),
  };
}

function ramme(indhold: string): string {
  return `<div style="font-family:Roboto,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0f172a;max-width:560px">${indhold}<p style="color:#64748b;font-size:13px;margin-top:24px">Vejle Boldklub · Vejledninger til trænere</p></div>`;
}

export async function sendNyAnmodning(a: {
  guideTitel: string;
  navn: string;
  mail: string;
  data: AnmodningData;
  link: string;
}) {
  const t = tabel(a.data);
  const resultat = await sendMail({
    til: anmodningsModtager(),
    emne: `Ny anmodning: ${a.guideTitel} – ${a.navn}`,
    svarTil: a.mail,
    fraNavn: FRA_NAVN,
    modul: "vejledninger",
    html: ramme(
      `<p><strong>${esc(a.navn)}</strong> (${esc(a.mail)}) har sendt en anmodning fra vejledningen <strong>${esc(a.guideTitel)}</strong>.</p>` +
        t.html +
        `<p><a href="${esc(a.link)}" style="color:#a50d12;font-weight:600">Se anmodningen og ledigheden i baneplanen</a></p>` +
        `<p style="color:#64748b">Svar på denne mail for at skrive direkte til træneren.</p>`
    ),
    tekst: `${a.navn} (${a.mail}) har sendt en anmodning fra vejledningen "${a.guideTitel}".\n\n${t.tekst}\n\nSe anmodningen: ${a.link}\n\nSvar på denne mail for at skrive direkte til træneren.`,
  });
  if (!resultat.ok) console.error("Mail om ny anmodning blev ikke sendt:", resultat.grund);
}

export async function sendBeslutning(a: {
  guideTitel: string;
  navn: string;
  mail: string;
  status: Exclude<AnmodningStatus, "ny">;
  kommentar: string | null;
  data: AnmodningData;
}) {
  const godkendt = a.status === "godkendt";
  const t = tabel(a.data);
  const overskrift = godkendt ? "Din anmodning er godkendt" : "Din anmodning er afvist";
  const kommentarHtml = a.kommentar
    ? `<p style="background:#f8fafc;border-left:3px solid ${godkendt ? "#2f7d4a" : "#e8191f"};padding:8px 12px;white-space:pre-line">${esc(a.kommentar)}</p>`
    : "";

  const resultat = await sendMail({
    til: a.mail,
    emne: `${overskrift}: ${a.guideTitel}`,
    svarTil: anmodningsModtager(),
    fraNavn: FRA_NAVN,
    modul: "vejledninger",
    html: ramme(
      `<p>Hej ${esc(a.navn)}</p>` +
        `<p><strong style="color:${godkendt ? "#2f7d4a" : "#a50d12"}">${overskrift}.</strong></p>` +
        kommentarHtml +
        `<p style="margin-top:16px">Det drejer sig om:</p>` +
        t.html +
        `<p>Har du spørgsmål, så svar på denne mail.</p>`
    ),
    tekst: `Hej ${a.navn}\n\n${overskrift}.\n${a.kommentar ? `\n${a.kommentar}\n` : ""}\nDet drejer sig om:\n${t.tekst}\n\nHar du spørgsmål, så svar på denne mail.`,
  });
  if (!resultat.ok) console.error("Mail om beslutning blev ikke sendt:", resultat.grund);
  return resultat.ok;
}
