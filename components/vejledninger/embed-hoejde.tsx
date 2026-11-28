"use client";

import { useEffect, type ReactNode, useRef } from "react";

// Indlejret tilstand (?embed=1): siden vises i en iframe på klubbens
// Umbraco-side under Trænerlogin.
//
// En iframe kender ikke højden på det, den viser. Siden fortæller derfor selv
// forælderen, hvor høj den er, hver gang den ændrer sig — et nyt trin, et svar
// i brødkrummerne, et skift til diagrammet:
//
//   window.parent.postMessage({ type: "vb-guide-height", height }, "*")
//
// Modtageren på klubbens side sætter iframens højde ud fra beskeden.
// Målet er "*", fordi siden ikke ved, hvilket af klubbens domæner den sidder
// på; beskeden indeholder kun et tal. Hvem der må indlejre siden, styres af
// frame-ancestors i next.config.ts, ikke her.
//
// Højden måles på indholdet, ikke på dokumentet. Dokumentet er mindst lige så
// højt som iframen, og iframen ville derfor aldrig kunne blive lavere igen.
export function EmbedHoejde({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.add("vb-embed");

    const el = ref.current;
    if (!el || window.parent === window) return;

    let sidst = -1;
    const send = () => {
      const height = Math.ceil(el.getBoundingClientRect().height);
      if (height === sidst) return;
      sidst = height;
      window.parent.postMessage({ type: "vb-guide-height", height }, "*");
    };

    send();
    const ro = new ResizeObserver(send);
    ro.observe(el);
    window.addEventListener("load", send);

    return () => {
      ro.disconnect();
      window.removeEventListener("load", send);
      document.documentElement.classList.remove("vb-embed");
    };
  }, []);

  // flow-root, så marginer inde i indholdet tælles med i målingen.
  return (
    <div ref={ref} className="flow-root">
      {children}
    </div>
  );
}
