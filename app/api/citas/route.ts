import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getCitas, upsertCita, removeCita, setGcalId } from "@/lib/citas";
import { sincronizarCita, borrarEventoCita } from "@/lib/gcal-estudio";
import { notifyStudio } from "@/lib/notify";
import { findByEmail } from "@/lib/users";
import { verifyPerm } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireSession() {
  return verifyPerm("agenda");
}

// Según el rol: ver la agenda de todos o solo la del tatuador que sea; y poder o no agendar/editar.
export async function GET() {
  const s = await requireSession();
  if (!s) return Response.json({ error: "no_autorizado" }, { status: 403 });
  const todas = await getCitas();
  if (s.permisos.agenda_todas) return Response.json({ citas: todas });
  const yo = await findByEmail(s.email);
  return Response.json({ citas: yo?.maestroId ? todas.filter((c) => c.maestroId === yo.maestroId) : [], soloLectura: true });
}

export async function POST(req: Request) {
  const s = await requireSession();
  if (!s) return Response.json({ error: "no_autorizado" }, { status: 403 });
  if (!s.permisos.agenda_editar) return Response.json({ error: "Tu rol solo puede ver la agenda; para agendar o cambiar una cita escribe a atención." }, { status: 403 });
  const b = await req.json();
  // Sin «ver la agenda de todos»: solo puede tocar (y ver en la respuesta) las citas de su propio tatuador
  const miMaestro = s.permisos.agenda_todas ? null : (await findByEmail(s.email))?.maestroId || "-";
  const mias = <T extends { maestroId: string }>(l: T[]) => (miMaestro === null ? l : l.filter((c) => c.maestroId === miMaestro));
  if (miMaestro !== null) {
    // se revisa el mismo id que usa cada acción: upsert → item.id, delete → id
    const objetivo = b.action === "delete" ? b.id : b.action === "upsert" ? b.item?.id : undefined;
    if (b.action !== "upsert" && b.action !== "delete") return Response.json({ error: "acción inválida" }, { status: 400 });
    const previa = objetivo ? (await getCitas()).find((x) => x.id === String(objetivo)) : undefined;
    if ((previa && previa.maestroId !== miMaestro) || (b.action === "upsert" && b.item?.maestroId !== miMaestro))
      return Response.json({ error: "Solo puedes agendar y editar las citas de tu propia agenda" }, { status: 403 });
  }
  if (b.action === "upsert" && b.item) {
    const esNueva = !b.item.id;
    const citas = await upsertCita(b.item);
    if (esNueva) {
      const c = b.item;
      notifyStudio(`📅 NUEVA CITA (manual)\n${c.coleccionista || "?"}${c.pieza ? " · " + c.pieza : ""}${c.estilo ? "\n🎨 " + c.estilo : ""}\n🗓 ${c.fecha} ${c.start}:00 (${c.durHours || 1}h)\n${c.tipo === "asesoria" ? "Asesoría" : "Sesión"}${c.abono ? " · abono ✓" : ""}`).catch(() => {});
    }
    // Calendario del estudio en Google: crea/actualiza el evento e invita al tatuador (si está conectado)
    try {
      const cita = b.item.id ? citas.find((x) => x.id === b.item.id) : citas[0];
      if (cita) {
        const gid = await sincronizarCita(cita, "");
        if (gid && gid !== cita.gcalId) { await setGcalId(cita.id, gid); cita.gcalId = gid; }
      }
    } catch { /* la cita queda guardada aunque Google falle */ }
    return Response.json({ citas: mias(citas) });
  }
  if (b.action === "delete" && b.id) {
    const previa = (await getCitas()).find((x) => x.id === b.id);
    const citas = await removeCita(b.id);
    await borrarEventoCita(previa?.gcalId).catch(() => {});
    return Response.json({ citas: mias(citas) });
  }
  return Response.json({ error: "acción inválida" }, { status: 400 });
}
