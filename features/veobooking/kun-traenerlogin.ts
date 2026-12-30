import "server-only";
import { headers } from "next/headers";
import { harAdgangTil, hentBruger } from "@/lib/adgang";

// Afgør, om VEO-siderne (booking og kalender) må vises: kun indlejret på klubbens hjemmeside bag
// Trænerlogin, eller for en, der er logget ind i VBAdmin med adgang til
// VEO-booking.
//
// Sådan virker det, og så stærkt er det:
//
// 1. Svarheaderen "Content-Security-Policy: frame-ancestors" (next.config.ts)
//    får browseren til at nægte at vise siden i en ramme på andre domæner end
//    vejleboldklub.dk.
// 2. Her afvises en forespørgsel, som browseren ikke selv har mærket som en
//    ramme (Sec-Fetch-Dest: iframe). Åbner man linket direkte, er den mærket
//    "document", og man får en besked om at gå via Trænerlogin. Sidens egne
//    opdateringer efter en booking kommer fra siden selv og er mærket
//    same-origin.
//
// Tilsammen betyder det, at linket ikke kan åbnes eller deles og bruges i en
// almindelig browser. Det er IKKE et login: headerne sættes af browseren og
// kan efterlignes af en, der skriver sit eget program. Klubbens hjemmeside
// fortæller ikke VBAdmin, hvem der er logget ind, så en egentlig spærre ville
// kræve adgang til DBU's eller Umbracos medlemslogin.

const KLUBDOMAENE = /^https:\/\/([a-z0-9-]+\.)*vejleboldklub\.dk(\/|$)/i;

export async function maaSeTraenerside(): Promise<boolean> {
  const h = await headers();
  const dest = h.get("sec-fetch-dest");
  const site = h.get("sec-fetch-site");

  if (dest === "iframe") return true;
  if (dest === "empty" && site === "same-origin") return true;

  // Ældre browsere uden Sec-Fetch-headere: henvisningen skal komme fra klubben.
  if (!dest && KLUBDOMAENE.test(h.get("referer") ?? "")) return true;

  const bruger = await hentBruger();
  return !!bruger && harAdgangTil(bruger, "veobooking");
}
