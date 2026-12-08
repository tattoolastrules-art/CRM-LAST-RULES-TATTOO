import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { verifySession } from "@/lib/auth";
import { getMedia } from "@/lib/convos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Foto de un chat (solo con sesión). No cambia nunca: el navegador la guarda en
// caché y no vuelve a pedirla, así no se gasta transferencia de la base.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/media/[id]">) {
  const c = await cookies();
  if (!(await verifySession(c.get("lr_session")?.value))) return new Response("no autorizado", { status: 403 });
  const { id } = await ctx.params;
  const m = await getMedia(id).catch(() => null);
  if (!m) return new Response("no encontrada", { status: 404 });
  // Solo fotos comunes se muestran; cualquier otra cosa se descarga y no se ejecuta.
  const seguro = /^image\/(jpeg|png|gif|webp)$/i.test(m.mime);
  return new Response(new Uint8Array(m.data), {
    headers: {
      "Content-Type": seguro ? m.mime : "application/octet-stream",
      ...(!seguro || new URL(req.url).searchParams.get("d") === "1" ? { "Content-Disposition": `attachment; filename="foto-${id.slice(0, 8)}.${m.mime.split("/")[1] || "jpg"}"` } : {}),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
