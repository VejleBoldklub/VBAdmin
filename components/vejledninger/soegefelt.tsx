import { IconArrowRight, IconSearch } from "@tabler/icons-react";

// "Hvad skal du?" — søgefeltet.
//
// En almindelig GET-formular, så den virker uden JavaScript og i en iframe.
// Med target="_top" åbner resultatet i hele vinduet frem for i den lille ramme
// på Træner login-siden.

type Props = {
  q?: string;
  // Fra Træner login: resultatsiden viser så et link tilbage dertil.
  fraTraener?: boolean;
  // I iframen åbnes resultatet i hele vinduet.
  top?: boolean;
  autoFocus?: boolean;
  // På den indlejrede oversigt bliver søgningen i rammen.
  embed?: boolean;
};

export const PLADSHOLDER = "Hvad skal du? Fx aflys kamp, booking, kørsel";

export function Soegefelt({ q = "", fraTraener = false, top = false, autoFocus = false, embed = false }: Props) {
  return (
    <form action="/guides" method="get" target={top ? "_top" : undefined} role="search" className="w-full">
      {fraTraener && <input type="hidden" name="fra" value="traener" />}
      {embed && !top && <input type="hidden" name="embed" value="1" />}
      <div className="flex h-16 items-center gap-2 rounded-2xl border border-slate-300 bg-white pl-4 pr-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#e8191f] focus-within:ring-4 focus-within:ring-[#e8191f]/15">
        <IconSearch aria-hidden="true" className="size-5 shrink-0 text-[#e8191f]" stroke={2.4} />
        <label htmlFor="vb-soeg" className="sr-only">
          Søg i vejledninger og Træner login
        </label>
        <input
          id="vb-soeg"
          name="q"
          type="search"
          defaultValue={q}
          placeholder={PLADSHOLDER}
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={autoFocus}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-slate-950 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl bg-[#e8191f] px-4 text-[15px] font-bold text-white transition-colors hover:bg-[#a50d12] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e8191f]/30"
        >
          <span className="hidden sm:inline">Søg</span>
          <IconArrowRight aria-hidden="true" className="size-5" stroke={2.4} />
          <span className="sr-only sm:hidden">Søg</span>
        </button>
      </div>
    </form>
  );
}
