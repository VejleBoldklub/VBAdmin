import Image from "next/image";

// Vises, når en VEO-side åbnes uden for Trænerlogin.
export default function KunTraenerlogin() {
  return (
      <main className="min-h-screen bg-white px-4 py-10 text-slate-950">
        <div className="mx-auto max-w-md text-center">
          <Image src="/veo-logo.png" alt="VEO" width={800} height={260} className="mx-auto h-8 w-auto" />
          <h1 className="mt-5 text-xl font-bold tracking-tight">VEO-booking åbnes via Trænerlogin</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Siden kan kun bruges inde på Trænerlogin på Vejle Boldklubs hjemmeside. Log ind der, og vælg VEO-booking.
          </p>
          <a
            href="https://www.vejleboldklub.dk"
            className="mt-5 inline-block rounded-lg bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800"
          >
            Gå til vejleboldklub.dk
          </a>
        </div>
      </main>
    
  );
}
