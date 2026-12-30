import { NextResponse } from "next/server";
import { synkroniserKampe } from "@/features/veobooking/kampsync";

// Henter VEO-holdenes kampe fra DBU. Kaldes hver nat af Vercel Cron (vercel.json).
//
// Er CRON_SECRET sat i Vercel, kræves den, som Vercel Cron sender den. Ellers
// kan alle kalde adressen, men kampsync.ts kører højst hver tiende minut, og
// den henter kun offentlige data.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const hemmelig = process.env.CRON_SECRET;
  if (hemmelig && req.headers.get("authorization") !== `Bearer ${hemmelig}`)
    return NextResponse.json({ ok: false }, { status: 401 });
  const r = await synkroniserKampe();
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
