import { NextRequest, NextResponse } from "next/server";
import { buscarNoCatalogo } from "@/lib/server/store";
import { descobrirRapido } from "@/lib/server/discovery";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const live = req.nextUrl.searchParams.get("live") !== "false";
  if (q.length < 2) return NextResponse.json([]);

  let perfumes = buscarNoCatalogo(q);
  if (!perfumes.length && live && q.length >= 3) {
    // rápido primeiro: fonte veloz salva e devolve; o SCAN completa depois
    perfumes = await descobrirRapido(q);
  }
  return NextResponse.json(perfumes);
}
