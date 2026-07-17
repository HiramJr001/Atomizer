import { NextRequest, NextResponse } from "next/server";
import { scanProfundo } from "@/lib/server/discovery";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  if (!slug) return NextResponse.json({ erro: "slug obrigatório" }, { status: 400 });
  const p = await scanProfundo(slug);
  if (!p) return NextResponse.json({ erro: "não encontrado" }, { status: 404 });
  return NextResponse.json(p);
}
