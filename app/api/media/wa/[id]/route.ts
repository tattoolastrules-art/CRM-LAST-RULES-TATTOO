import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { verifySession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Archivo recibido por WhatsApp (foto, video, nota de voz, PDF, sticker…), pedido a
// Meta en el momento: no ocupa espacio ni transferencia en la base de datos.
// Meta lo guarda ~30 días; después ya no se puede abrir desde aquí.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/media/wa/[id]">) {
  const c = await cookies();
  if (!(await verifySession(c.get("lr_session")?.value))) return new Response("no autorizado", { status: 403 });
  const { id } = await ctx.params;
  const token = process.env.WHATSAPP_TOKEN;
  if (!token || !/^\d{5,40}$/.test(id)) return new Response("no encontrado", { status: 404 });
  try {
    const info = await fetch(`https://graph.facebook.com/v21.0/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!info.ok) return new Response("Este archivo ya no está disponible en WhatsApp (Meta lo guarda unos 30 días).", { status: 410 });
    const meta = (await info.json()) as { url?: string; mime_type?: string };
    if (!meta.url) return new Response("no encontrado", { status: 404 });
    const bin = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` } });
    if (!bin.ok || !bin.body) return new Response("no se pudo descargar", { status: 502 });
    let mime = (meta.mime_type || bin.headers.get("content-type") || "application/octet-stream").split(";")[0].trim().toLowerCase();
    // Solo se muestran en el navegador fotos, video, audio y PDF. Cualquier otro
    // archivo (p. ej. un .html que mande un cliente) se descarga y no se ejecuta.
    const seguro = /^(image\/(jpeg|png|gif|webp)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/.test(mime);
    if (!seguro) mime = "application/octet-stream";
    const descargar = !seguro || new URL(req.url).searchParams.get("d") === "1";
    return new Response(bin.body, {
      headers: {
        "Content-Type": mime,
        ...(bin.headers.get("content-length") ? { "Content-Length": String(bin.headers.get("content-length")) } : {}),
        "Content-Disposition": descargar ? "attachment" : "inline",
        "Cache-Control": "private, max-age=2592000, immutable",
        "X-Content-Type-Options": "nosniff",
        // (el visor de PDF de Chrome no abre con sandbox; a los demás se les aplica)
        ...(mime === "application/pdf" ? {} : { "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'" }),
      },
    });
  } catch {
    return new Response("no se pudo descargar", { status: 502 });
  }
}
