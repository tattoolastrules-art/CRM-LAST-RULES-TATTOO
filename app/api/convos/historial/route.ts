import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { fusionarHistorial } from "@/lib/convos";
import { fbConfigured, leerHistorialMeta } from "@/lib/meta-send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // baja y guarda las fotos del historial

// Importa el historial de Instagram/Messenger (lo escrito antes de los ecos del webhook).
// Solo admin. Va por páginas: cada llamada procesa una tanda y devuelve el cursor siguiente.
// body: { plataforma: "instagram" | "messenger", despues?: string, crear?: boolean }
export async function POST(req: Request) {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  if (!s || s.role !== "admin") return Response.json({ error: "Solo el administrador" }, { status: 403 });
  if (!fbConfigured()) return Response.json({ error: "Falta FB_PAGE_TOKEN" }, { status: 400 });

  const b = (await req.json().catch(() => ({}))) as { plataforma?: string; despues?: string; crear?: boolean };
  const plataforma = b.plataforma === "messenger" ? "messenger" : "instagram";
  const canal = plataforma === "messenger" ? "facebook" : "instagram";
  try {
    const { conversaciones, siguiente } = await leerHistorialMeta(plataforma, b.despues || undefined);
    const r = { revisadas: conversaciones.length, actualizados: 0, creados: 0, sinChat: 0, iguales: 0, nuevos: 0 };
    for (const conv of conversaciones) {
      const x = await fusionarHistorial(conv.contacto, conv.nombre, canal, conv.mensajes, !!b.crear);
      if (x.estado === "actualizado") r.actualizados++;
      else if (x.estado === "creado") r.creados++;
      else if (x.estado === "sin_chat") r.sinChat++;
      else r.iguales++;
      r.nuevos += x.nuevos;
    }
    return Response.json({ ...r, siguiente: siguiente || null });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
