// Agenda del equipo: cada persona conecta su Google Calendar y el CRM guarda el permiso
// (refresh token) en el servidor, así el administrador puede ver las agendas de todos juntas.
// Privacidad: los eventos que la persona marca como «Privado» en Google se muestran solo como
// «Ocupado» (sin título ni detalles). Cada persona puede desconectarse cuando quiera.
import { loadJSON, saveJSON } from "./store";
import { refresh } from "./google";

type Entrada = { nombre: string; rt: string; desde: string };
const KEY = "gcal_equipo";

export async function conectados(): Promise<Record<string, Entrada>> {
  return loadJSON<Record<string, Entrada>>(KEY, {});
}
export async function guardarConexion(email: string, nombre: string, rt: string) {
  const d = await conectados();
  d[email.toLowerCase()] = { nombre, rt, desde: new Date().toISOString() };
  await saveJSON(KEY, d);
}
export async function quitarConexion(email: string) {
  const d = await conectados();
  delete d[email.toLowerCase()];
  await saveJSON(KEY, d);
}

export interface EventoEquipo { id: string; titulo: string; inicio: string; fin: string; todoElDia: boolean; privado: boolean }
export interface AgendaPersona { email: string; nombre: string; eventos: EventoEquipo[]; error?: string }

type GEv = { id: string; summary?: string; visibility?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; status?: string };

export async function agendaDelEquipo(dias = 21): Promise<AgendaPersona[]> {
  const d = await conectados();
  const desde = new Date(); desde.setDate(desde.getDate() - 1);
  const hasta = new Date(); hasta.setDate(hasta.getDate() + dias);
  return Promise.all(
    Object.entries(d).map(async ([email, e]): Promise<AgendaPersona> => {
      try {
        const t = await refresh(e.rt);
        if (!t.access_token) return { email, nombre: e.nombre, eventos: [], error: "Hay que volver a conectar su Google Calendar" };
        const p = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", timeMin: desde.toISOString(), timeMax: hasta.toISOString(), maxResults: "100" });
        const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`, { headers: { Authorization: `Bearer ${t.access_token}` } });
        const j = (await r.json()) as { items?: GEv[]; error?: { message?: string } };
        if (!r.ok) return { email, nombre: e.nombre, eventos: [], error: j.error?.message || "No se pudo leer" };
        const eventos = (j.items || [])
          .filter((x) => x.status !== "cancelled")
          .map((x): EventoEquipo => {
            const privado = x.visibility === "private" || x.visibility === "confidential";
            const todoElDia = !x.start?.dateTime;
            return {
              id: x.id,
              titulo: privado ? "Ocupado" : x.summary || "(sin título)",
              inicio: x.start?.dateTime || x.start?.date || "",
              fin: x.end?.dateTime || x.end?.date || "",
              todoElDia,
              privado,
            };
          });
        return { email, nombre: e.nombre, eventos };
      } catch {
        return { email, nombre: e.nombre, eventos: [], error: "No se pudo leer" };
      }
    }),
  );
}
