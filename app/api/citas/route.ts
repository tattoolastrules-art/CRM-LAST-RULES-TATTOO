import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getCitas, upsertCita, removeCita } from "@/lib/citas";
import { notifyStudio } from "@/lib/notify";
import { findByEmail } from "@/lib/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireSession() {
  const c = await cookies();
  return verifySession(c.get("lr_session")?.value);
}

// Administrador y atención de chats ven y editan la agenda de todos; el tatuador solo ve la suya y no edita.
export async function GET() {
  const s = await requireSession();
  if (!s) return Response.json({ error: "no_autorizado" }, { status: 403 });
  const todas = await getCitas();
  if (s.role !== "tatuador") return Response.json({ citas: todas });
  const yo = await findByEmail(s.email);
  return Response.json({ citas: yo?.maestroId ? todas.filter((c) => c.maestroId === yo.maestroId) : [], soloLectura: true });
}

export async function POST(req: Request) {
  const s = await requireSession();
  if (!s) return Response.json({ error: "no_autorizado" }, { status: 403 });
  if (s.role === "tatuador") return Response.json({ error: "El tatuador solo puede ver su agenda; para agendar o cambiar una cita escribe a atención." }, { status: 403 });
  const b = await req.json();
  if (b.action === "upsert" && b.item) {
    const esNueva = !b.item.id;
    const citas = await upsertCita(b.item);
    if (esNueva) {
      const c = b.item;
      notifyStudio(`📅 NUEVA CITA (manual)\n${c.coleccionista || "?"}${c.pieza ? " · " + c.pieza : ""}${c.estilo ? "\n🎨 " + c.estilo : ""}\n🗓 ${c.fecha} ${c.start}:00 (${c.durHours || 1}h)\n${c.tipo === "asesoria" ? "Asesoría" : "Sesión"}${c.abono ? " · abono ✓" : ""}`).catch(() => {});
    }
    return Response.json({ citas });
  }
  if (b.action === "delete" && b.id) return Response.json({ citas: await removeCita(b.id) });
  return Response.json({ error: "acción inválida" }, { status: 400 });
}
