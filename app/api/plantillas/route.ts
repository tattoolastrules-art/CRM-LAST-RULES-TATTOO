import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { PLANTILLAS_WA } from "@/lib/plantillas-wa";
import { crearPlantillaMeta, listarPlantillasMeta, waConfigured } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function sesion() {
  const c = await cookies();
  return verifySession(c.get("lr_session")?.value);
}

// Catálogo + estado en Meta de cada plantilla (APPROVED, PENDING, REJECTED o NO_CREADA).
export async function GET() {
  const s = await sesion();
  if (!s) return Response.json({ error: "no_autorizado" }, { status: 403 });
  let estados: Record<string, { status: string; motivo?: string }> = {};
  let error = "";
  if (waConfigured()) {
    try {
      for (const t of await listarPlantillasMeta()) {
        if (t.language === "es") estados[t.name] = { status: t.status, motivo: t.rejected_reason };
      }
    } catch (e) {
      error = (e as Error).message;
      estados = {};
    }
  }
  return Response.json({
    admin: s.role === "admin",
    error,
    // Si no se pudo leer Meta, el estado es DESCONOCIDA (no se bloquea el envío: Meta rechaza sola la que no esté aprobada).
    plantillas: PLANTILLAS_WA.map((p) => ({ nombre: p.nombre, ...(estados[p.nombre] || { status: error || !waConfigured() ? "DESCONOCIDA" : "NO_CREADA" }) })),
  });
}

// Manda a revisión de Meta las plantillas del catálogo que aún no existen (solo admin).
export async function POST() {
  const s = await sesion();
  if (!s || s.role !== "admin") return Response.json({ error: "Solo el administrador" }, { status: 403 });
  if (!waConfigured()) return Response.json({ error: "WhatsApp no está conectado" }, { status: 400 });
  const existentes = new Set((await listarPlantillasMeta()).filter((t) => t.language === "es").map((t) => t.name));
  const resultado: { nombre: string; ok: boolean; detalle: string }[] = [];
  for (const p of PLANTILLAS_WA) {
    if (existentes.has(p.nombre)) continue;
    try {
      const r = await crearPlantillaMeta({
        nombre: p.nombre,
        categoria: p.categoria,
        cuerpo: p.cuerpo,
        ejemplos: ["Laura", ...(p.campos || []).map((c) => c.ejemplo)],
      });
      resultado.push({ nombre: p.nombre, ok: true, detalle: r.status });
    } catch (e) {
      resultado.push({ nombre: p.nombre, ok: false, detalle: (e as Error).message });
    }
  }
  return Response.json({ resultado });
}
