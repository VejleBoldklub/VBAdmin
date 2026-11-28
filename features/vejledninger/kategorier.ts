// Kategorierne på oversigten, i den rækkefølge de vises.
//
// Står her og ikke som en regel i databasen, så en ny kategori kun kræver en
// linje mere i listen. En vejledning med en kategori, der ikke (længere) står
// her, vises stadig — under sin egen overskrift, efter de kendte.
export const KATEGORIER = ["Kampe", "Booking", "Økonomi", "VB Parken", "Træner i VB"] as const;

export function sorterKategorier(navne: string[]): string[] {
  const kendte = KATEGORIER.filter((k) => navne.includes(k));
  const andre = [...new Set(navne.filter((n) => !KATEGORIER.some((k) => k === n)))].sort((a, b) =>
    a.localeCompare(b, "da")
  );
  return [...kendte, ...andre];
}
