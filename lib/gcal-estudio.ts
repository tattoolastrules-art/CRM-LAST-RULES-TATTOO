// Calendario del estudio: un calendario de Google llamado «LAST RULES TATTOO Studio» en la cuenta del
// estudio. Cada cita del CRM se crea ahí y se invita al correo de agenda del tatuador, así le aparece en
// su Google sin que el CRM lea ni toque su calendario personal.
import { loadJSON, saveJSON } from "./store";
import { refresh } from "./google";
import type { Cita } from "./citas";
import { getUsers } from "./users";

const KEY = "gcal_estudio";
const NOMBRE = "LAST RULES TATTOO Studio";
const TZ = "America/Bogota";
type Estado = { rt?: string; calId?: string; desde?: string };

export const estado = () => loadJSON<Estado>(KEY, {});
export async function guardarEstudio(rt: string) {
  const e = await estado();
  await saveJSON(KEY, { ...e, rt, desde: new Date().toISOString() });
}
export async function desconectarEstudio() { await saveJSON(KEY, {}); }

async function acceso(): Promise<{ at: string; calId: string } | null> {
  const e = await estado();
  if (!e.rt) return null;
  const t = await refresh(e.rt);
  if (!t.access_token) return null;
  const h = { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" };
  let calId = e.calId;
  if (calId) { // ¿sigue existiendo?
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}`, { headers: h });
    if (!r.ok) calId = undefined;
  }
  if (!calId) {
    const l = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=owner", { headers: h });
    const lj = (await l.json()) as { items?: { id: string; summary?: string }[] };
    calId = lj.items?.find((c) => c.summary === NOMBRE)?.id;
    if (!calId) {
      const c = await fetch("https://www.googleapis.com/calendar/v3/calendars", { method: "POST", headers: h, body: JSON.stringify({ summary: NOMBRE, timeZone: TZ }) });
      calId = ((await c.json()) as { id?: string }).id;
    }
    if (!calId) return null;
    await saveJSON(KEY, { ...e, calId });
  }
  return { at: t.access_token, calId };
}

// Los ids de evento de Google solo llevan a-v y 0-9: cualquier otra cosa no se usa en la URL
const idValido = (id?: string): id is string => !!id && /^[a-v0-9]{5,1024}$/.test(id);

const pad = (n: number) => String(n).padStart(2, "0");
const horaLocal = (fecha: string, h: number) => `${fecha}T${pad(Math.floor(h))}:${pad(Math.round((h % 1) * 60))}:00`;

/** Crea o actualiza la cita en el calendario del estudio e invita al tatuador. Devuelve el id del evento. */
export async function sincronizarCita(c: Cita, nombreTatuador: string): Promise<string | undefined> {
  const a = await acceso();
  if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(c.fecha)) return undefined;
  const correo = (await getUsers()).find((u) => u.activo && u.maestroId === c.maestroId && u.agendaEmail)?.agendaEmail;
  const fin = c.start + c.durHours;
  const cuerpo = {
    summary: `${c.tipo === "asesoria" ? "Asesoría" : "Sesión"} · ${c.pieza || c.coleccionista || "cita"}${nombreTatuador ? " · " + nombreTatuador : ""}`,
    description: [`Cliente: ${c.coleccionista}`, c.estilo && `Estilo: ${c.estilo}`, c.abono ? "Abono recibido ✓" : "Sin abono"].filter(Boolean).join("\n"),
    start: { dateTime: horaLocal(c.fecha, c.start), timeZone: TZ },
    end: { dateTime: horaLocal(c.fecha, Math.min(fin, 23.99)), timeZone: TZ },
    ...(correo ? { attendees: [{ email: correo }] } : {}),
  };
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(a.calId)}/events`;
  const h = { Authorization: `Bearer ${a.at}`, "Content-Type": "application/json" };
  const r = idValido(c.gcalId)
    ? await fetch(`${base}/${encodeURIComponent(c.gcalId)}?sendUpdates=all`, { method: "PATCH", headers: h, body: JSON.stringify(cuerpo) })
    : await fetch(`${base}?sendUpdates=all`, { method: "POST", headers: h, body: JSON.stringify(cuerpo) });
  if (!r.ok) return c.gcalId;
  return ((await r.json()) as { id?: string }).id;
}

export async function borrarEventoCita(gcalId?: string) {
  if (!idValido(gcalId)) return;
  const a = await acceso();
  if (!a) return;
  await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(a.calId)}/events/${encodeURIComponent(gcalId)}?sendUpdates=all`, { method: "DELETE", headers: { Authorization: `Bearer ${a.at}` } });
}
