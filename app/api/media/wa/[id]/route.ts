import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { verifySession } from "@/lib/auth";
import { leerArchivo, subirArchivo, servir } from "@/lib/archivo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Archivo recibido por WhatsApp (foto, video, nota de voz, PDF, sticker…).
// 1) Si ya está en el archivo permanente (Supabase Storage) se sirve de ahí.
// 2) Si no, se pide a Meta (lo guarda ~30 días) y de paso se copia al archivo
//    permanente para que no se pierda.
// ?d=1 → descargar en vez de abrir.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/media/wa/[id]">) {
  const c = await cookies();
  if (!(await verifySession(c.get("lr_session")?.value))) return new Response("no autorizado", { status: 403 });
  const { id } = await ctx.params;
  if (!/^\d{5,40}$/.test(id)) return new Response("no encontrado", { status: 404 });
  const descargar = new URL(req.url).searchParams.get("d") === "1";

  const guardado = await leerArchivo(`wa/${id}`).catch(() => null);
  if (guardado) return servir(guardado.body!, guardado.headers.get("content-type") || "", descargar, guardado.headers.get("content-length"), `whatsapp-${id}`);

  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return new Response("no encontrado", { status: 404 });
  try {
    const info = await fetch(`https://graph.facebook.com/v21.0/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!info.ok) return new Response("Este archivo ya no está disponible: WhatsApp lo borró (lo guarda unos 30 días) y no alcanzó a copiarse.", { status: 410 });
    const meta = (await info.json()) as { url?: string; mime_type?: string };
    if (!meta.url) return new Response("no encontrado", { status: 404 });
    const bin = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` } });
    if (!bin.ok) return new Response("no se pudo descargar", { status: 502 });
    const mime = (meta.mime_type || bin.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
    const datos = new Uint8Array(await bin.arrayBuffer());
    await subirArchivo(`wa/${id}`, datos, mime).catch(() => false);
    return servir(datos, mime, descargar, String(datos.byteLength), `whatsapp-${id}`);
  } catch {
    return new Response("no se pudo descargar", { status: 502 });
  }
}
