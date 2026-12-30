// Læser et kampprogram, som træneren har kopieret fra KampKlar på mit.dbu.
//
// Teksten er tabellen, som browseren kopierer den: kampens overskrift
// ("Vejle B - VSK Aarhus"), en type, en dato (dd-mm-åååå) og "Kl. tt:mm",
// adskilt af tabulatorer eller linjeskift. Kun kampe med Vejle i overskriften
// tages med. Alt andet tælles som sprunget over.
//
// Ingen importer: bruges kun i browseren til forhåndsvisningen. Serveren
// kontrollerer hver booking for sig, når de gemmes.

export type FundetKamp = {
  noegle: string;
  sted: "hjemme" | "ude";
  modstander: string;
  dato: string;
  kl: string;
  konflikt: boolean;
};

function p2(n: number): string {
  return String(n).padStart(2, "0");
}

export function laesKampprogram(tekst: string): { kampe: FundetKamp[]; sprungetOver: number } {
  const kampe: FundetKamp[] = [];
  let titel = "";
  let type = "";
  let dato = "";
  let sprungetOver = 0;
  let sidste: FundetKamp | null = null;

  for (const raa of tekst.split(/[\t\r\n]+/)) {
    const x = raa.replace(/\s+/g, " ").trim();
    if (!x) continue;

    const d = x.match(/\b(\d{1,2})[-./](\d{1,2})[-./](\d{4})\b/);
    const k = x.match(/\bkl\.? ?(\d{1,2})[:.](\d\d)\b/i);

    if (d) {
      const aar = Number(d[3]);
      const md = Number(d[2]);
      const dag = Number(d[1]);
      const tjek = new Date(Date.UTC(aar, md - 1, dag));
      dato =
        tjek.getUTCDate() === dag && tjek.getUTCMonth() === md - 1
          ? `${aar}-${p2(md)}-${p2(dag)}`
          : "";
    }

    if (k) {
      const dele = titel.split(/ [-–] /);
      const hjemme = /^vejle\b/i.test(dele[0] ?? "");
      const ude = /^vejle\b/i.test(dele.at(-1) ?? "");
      const t = Number(k[1]);
      const m = Number(k[2]);
      sidste = null;
      if (dele.length > 1 && (hjemme || ude) && dato && t < 24 && m < 60 && (!type || /kamp/i.test(type))) {
        const kl = `${p2(t)}:${p2(m)}`;
        sidste = {
          noegle: `${dato} ${kl} ${titel}`,
          sted: hjemme ? "hjemme" : "ude",
          modstander: (hjemme ? dele.slice(1) : dele.slice(0, -1)).join(" - ").slice(0, 60),
          dato,
          kl,
          konflikt: false,
        };
        kampe.push(sidste);
      } else {
        sprungetOver++;
      }
      titel = type = dato = "";
      continue;
    }

    if (d) continue;
    if (/ [-–] /.test(x)) {
      titel = x;
      type = "";
    } else if (/^konflikt/i.test(x)) {
      if (sidste) sidste.konflikt = true;
    } else if (titel) {
      type = x;
    }
  }

  return { kampe, sprungetOver };
}
