"use client";

// Vises, hvis siden går i stå, typisk fordi VBAdmin er blevet opdateret, mens
// siden stod åben. En genindlæsning henter den nye udgave.
export default function Fejl({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="min-h-screen bg-white px-4 py-10 text-center text-slate-900">
      <h1 className="text-lg font-bold">Siden er blevet opdateret</h1>
      <p className="mt-2 text-sm text-slate-600">Genindlæs siden og prøv igen. Har du fået en kode, gælder den stadig.</p>
      <button
        type="button"
        onClick={() => {
          reset();
          location.reload();
        }}
        className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm! font-bold! text-white hover:bg-red-800"
      >
        Genindlæs
      </button>
    </main>
  );
}
