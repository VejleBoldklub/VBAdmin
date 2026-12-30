import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Billeder til infoskærmen sendes gennem en server action. Browseren
      // skalerer dem ned først, så de normalt er under 1 MB, men standarden på
      // 1 MB er for tæt på. Grænsen holdes under Vercels egen på 4,5 MB, så det
      // er handlingen og ikke Vercel, der afviser et for stort billede.
      bodySizeLimit: "4mb",
    },
  },
  async headers() {
    return [
      {
        // Vejledningerne indlejres i en iframe på klubbens Umbraco-side under
        // Trænerlogin, og kun dér. Alle andre steder afviser browseren at vise
        // siden i en ramme. :path* rammer også /guides selv.
        source: "/guides/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'self' https://vejleboldklub.dk https://*.vejleboldklub.dk https://*.umbraco.io",
          },
        ],
      },
      {
        // VEO-bookingen må kun vises indlejret bag Trænerlogin på klubbens
        // hjemmeside. Se features/veobooking/kun-traenerlogin.ts. Gælder både
        // bookingsiden og kalenderen.
        source: "/veobooking/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' https://vejleboldklub.dk https://*.vejleboldklub.dk",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/baneplan/efteraar-foraar",
        destination: "/legacy/efteraar-foraar.html",
      },
      {
        source: "/baneplan/vinter",
        destination: "/legacy/vinter.html",
      },
    ];
  },
};

export default nextConfig;
