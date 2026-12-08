import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { verifySession } from "@/lib/auth";
import { leerArchivo, servir } from "@/lib/archivo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Archivo de Instagram/Messenger guardado en el archivo permanente. ?d=1 → descargar.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/media/s/[id]">) {
  const c = await cookies();
  if (!(await verifySession(c.get("lr_session")?.value))) return new Response("no autorizado", { status: 403 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("no encontrado", { status: 404 });
  const f = await leerArchivo(`ext/${id}`).catch(() => null);
  if (!f) return new Response("no encontrado", { status: 404 });
  const descargar = new URL(req.url).searchParams.get("d") === "1";
  return servir(f.body!, f.headers.get("content-type") || "", descargar, f.headers.get("content-length"), `archivo-${id.slice(0, 8)}`);
}
