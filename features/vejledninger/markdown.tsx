import type { ReactNode } from "react";

// Den lille del af Markdown, et trin kan indeholde:
//
//   afsnit        adskilt af en tom linje
//   punktliste    linjer, der starter med "- " eller "* "
//   **fed**
//   [tekst](adresse)   kun http, https og mailto
//
// Resten vises som almindelig tekst. Der bygges React-elementer, aldrig HTML
// fra en streng, så indholdet ikke kan indeholde script eller andre tags — og
// et link med en anden protokol, fx javascript:, bliver stående som tekst.

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function erSikkerAdresse(adresse: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(adresse);
}

function inline(tekst: string, noegle: string): ReactNode[] {
  const dele: ReactNode[] = [];
  let sidst = 0;
  let i = 0;

  for (const m of tekst.matchAll(INLINE)) {
    if (m.index > sidst) dele.push(tekst.slice(sidst, m.index));

    if (m[1] !== undefined) {
      dele.push(
        <strong key={`${noegle}-${i++}`} className="font-bold text-inherit">
          {m[1]}
        </strong>
      );
    } else if (erSikkerAdresse(m[3])) {
      const mail = m[3].toLowerCase().startsWith("mailto:");
      dele.push(
        <a
          key={`${noegle}-${i++}`}
          href={m[3]}
          // Ude af iframen og i en ny fane. En træner, der åbner baneplanen fra
          // en vejledning, skal ikke miste sin plads i den.
          target={mail ? "_top" : "_blank"}
          rel={mail ? undefined : "noopener noreferrer"}
          className="vb-guide-link"
        >
          {m[2]}
        </a>
      );
    } else {
      dele.push(m[0]);
    }

    sidst = m.index + m[0].length;
  }

  if (sidst < tekst.length) dele.push(tekst.slice(sidst));
  return dele;
}

export function Markdown({ tekst, className }: { tekst: string; className?: string }) {
  const blokke = tekst
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blokke.length === 0) return null;

  return (
    <div className={className}>
      {blokke.map((blok, b) => {
        const linjer = blok.split("\n");

        if (linjer.every((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <ul key={b} className="vb-guide-liste">
              {linjer.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ""), `${b}-${j}`)}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={b}>
            {linjer.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l, `${b}-${j}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

// Teksten uden opmærkning, til diagrammets korte uddrag.
export function renTekst(tekst: string): string {
  return tekst
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\s+/g, " ")
    .trim();
}
