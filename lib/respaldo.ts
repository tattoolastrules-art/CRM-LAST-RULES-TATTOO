// Copias de seguridad del CRM en Google Drive (carpeta "Respaldo CRM Last Rules").
//  - Cada semana: un archivo JSON con TODO (chats, clientes, citas, comentarios,
//    contenido de la web, ajustes, equipo sin contraseñas).
//  - Cada día: las fotos, videos, audios y documentos nuevos de los chats.
// Usa el permiso "drive.file": el CRM solo ve los archivos que él mismo crea.
// Lo dispara el cron diario (/api/cron) y el botón "Respaldar ahora" en Sistema.
import { loadJSON, saveJSON, sb, usingSupabase } from "./store";
import { refresh } from "./google";

const SB_URL = process.env.LR_LOCAL === "1" ? "" : (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const sbAuth = () => ({ apikey: SB_KEY, ...(SB_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${SB_KEY}` } : {}) });

export interface EstadoRespaldo {
  refreshToken?: string;
  cuenta?: string;
  carpetaId?: string;
  carpetaArchivosId?: string;
  ultimoJson?: string; // fecha ISO del último respaldo completo
  ultimoArchivos?: string;
  subidos?: string[]; // archivos de chats ya copiados a Drive
  ultimoError?: string;
}

const CLAVE = "respaldo_drive";
export const leerEstado = () => loadJSON<EstadoRespaldo>(CLAVE, {});
const guardarEstado = (e: EstadoRespaldo) => saveJSON(CLAVE, e);

/** Lo que se puede mostrar en pantalla (sin el token). */
export async function estadoPublico() {
  const e = await leerEstado();
  return {
    conectado: !!e.refreshToken,
    cuenta: e.cuenta || "",
    ultimoJson: e.ultimoJson || "",
    ultimoArchivos: e.ultimoArchivos || "",
    archivos: e.subidos?.length || 0,
    ultimoError: e.ultimoError || "",
    carpeta: e.carpetaId ? `https://drive.google.com/drive/folders/${e.carpetaId}` : "",
  };
}

export async function conectarDrive(refreshToken: string, accessToken: string) {
  const e = await leerEstado();
  let cuenta = "";
  try {
    const r = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)", { headers: { Authorization: `Bearer ${accessToken}` } });
    cuenta = ((await r.json()) as { user?: { emailAddress?: string } }).user?.emailAddress || "";
  } catch { /* opcional */ }
  // cuenta nueva → carpeta nueva
  const misma = e.cuenta && e.cuenta === cuenta;
  await guardarEstado({ ...(misma ? e : {}), refreshToken, cuenta, ultimoError: "" });
}

async function token(e: EstadoRespaldo): Promise<string> {
  if (!e.refreshToken) throw new Error("Drive no está conectado");
  const t = await refresh(e.refreshToken);
  if (!t.access_token) throw new Error("Google rechazó el acceso: vuelve a conectar Drive (" + (t.error || "sin token") + ")");
  return t.access_token;
}

async function carpeta(at: string, nombre: string, padre?: string): Promise<string> {
  const r = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: nombre, mimeType: "application/vnd.google-apps.folder", ...(padre ? { parents: [padre] } : {}) }),
  });
  if (!r.ok) throw new Error("No se pudo crear la carpeta en Drive: " + r.status);
  return ((await r.json()) as { id: string }).id;
}

async function existe(at: string, id?: string) {
  if (!id) return false;
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,trashed`, { headers: { Authorization: `Bearer ${at}` } });
  return r.ok && !((await r.json()) as { trashed?: boolean }).trashed;
}

async function subir(at: string, padre: string, nombre: string, mime: string, datos: Uint8Array) {
  const limite = "lr" + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: nombre, parents: [padre] });
  const cuerpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\nContent-Type: ${mime}\r\n\r\n`),
    Buffer.from(datos),
    Buffer.from(`\r\n--${limite}--`),
  ]);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${at}`, "Content-Type": `multipart/related; boundary=${limite}` },
    body: cuerpo,
  });
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function respaldoCompleto(): Promise<Uint8Array> {
  const kv = await sb<{ key: string; value: unknown }[]>("kv?select=key,value");
  const convos = await sb<{ id: string; data: unknown }[]>("convos?select=id,data");
  const datos: Record<string, unknown> = {};
  for (const { key, value } of kv) {
    if (key === CLAVE) continue; // no se respalda el token de Drive
    datos[key] = key === "users" && Array.isArray(value)
      ? value.map((u: Record<string, unknown>) => ({ ...u, passHash: u.passHash ? "(oculta)" : "" }))
      : value;
  }
  datos.convos = convos.map((c) => c.data);
  return new TextEncoder().encode(JSON.stringify({ creado: new Date().toISOString(), datos }));
}

// Archivos de los chats: Storage (wa/, ext/) + fotos viejas de la tabla media.
async function listarArchivos(): Promise<string[]> {
  const out: string[] = [];
  for (const prefijo of ["wa", "ext"]) {
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${SB_URL}/storage/v1/object/list/media`, {
        method: "POST",
        headers: { ...sbAuth(), "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: prefijo, limit: 1000, offset }),
      });
      if (!r.ok) break;
      const lista = (await r.json()) as { name: string; id: string | null }[];
      for (const f of lista) if (f.id) out.push(`${prefijo}/${f.name}`);
      if (lista.length < 1000) break;
    }
  }
  const fotos = await sb<{ id: string }[]>("media?select=id").catch(() => []);
  for (const f of fotos) out.push(`db/${f.id}`);
  return out;
}

async function bajarArchivo(ruta: string): Promise<{ mime: string; datos: Uint8Array } | null> {
  if (ruta.startsWith("db/")) {
    const [m] = await sb<{ mime: string; data: string }[]>(`media?id=eq.${encodeURIComponent(ruta.slice(3))}&select=mime,data`);
    return m ? { mime: m.mime, datos: new Uint8Array(Buffer.from(m.data, "base64")) } : null;
  }
  const r = await fetch(`${SB_URL}/storage/v1/object/media/${ruta}`, { headers: sbAuth() });
  if (!r.ok) return null;
  return { mime: (r.headers.get("content-type") || "application/octet-stream").split(";")[0], datos: new Uint8Array(await r.arrayBuffer()) };
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "audio/ogg": "ogg", "audio/mpeg": "mp3", "application/pdf": "pdf" };

/**
 * Hace lo que toque: el respaldo completo si pasó una semana (o si se fuerza) y
 * los archivos nuevos de los chats, sin pasarse del tiempo (segundos).
 */
export async function respaldar(opts: { forzar?: boolean; segundos?: number } = {}) {
  if (!usingSupabase) return { ok: false, error: "Sin Supabase" };
  const e = await leerEstado();
  if (!e.refreshToken) return { ok: false, error: "Drive no está conectado" };
  const limite = Date.now() + (opts.segundos ?? 200) * 1000;
  let json = false, archivos = 0;
  try {
    const at = await token(e);
    if (!(await existe(at, e.carpetaId))) { e.carpetaId = await carpeta(at, "Respaldo CRM Last Rules"); e.carpetaArchivosId = undefined; e.subidos = []; }
    if (!(await existe(at, e.carpetaArchivosId))) { e.carpetaArchivosId = await carpeta(at, "Archivos de los chats", e.carpetaId); e.subidos = []; }

    const semana = 6.5 * 24 * 3600 * 1000;
    if (opts.forzar || !e.ultimoJson || Date.now() - Date.parse(e.ultimoJson) > semana) {
      const fecha = new Date().toISOString().slice(0, 10);
      await subir(at, e.carpetaId!, `respaldo-crm-${fecha}.json`, "application/json", await respaldoCompleto());
      e.ultimoJson = new Date().toISOString();
      json = true;
      await guardarEstado(e);
    }

    const hechos = new Set(e.subidos || []);
    for (const ruta of await listarArchivos()) {
      if (hechos.has(ruta)) continue;
      if (Date.now() > limite) break;
      const f = await bajarArchivo(ruta).catch(() => null);
      if (f) {
        const nombre = ruta.replace("/", "-") + (EXT[f.mime] ? "." + EXT[f.mime] : "");
        await subir(at, e.carpetaArchivosId!, nombre, f.mime, f.datos);
        archivos++;
      }
      hechos.add(ruta);
      if (archivos % 10 === 0) { e.subidos = [...hechos]; await guardarEstado(e); }
    }
    e.subidos = [...hechos];
    if (archivos) e.ultimoArchivos = new Date().toISOString();
    e.ultimoError = "";
    await guardarEstado(e);
    return { ok: true, json, archivos };
  } catch (err) {
    e.ultimoError = `${new Date().toISOString().slice(0, 16)} · ${(err as Error).message}`.slice(0, 300);
    await guardarEstado(e).catch(() => {});
    return { ok: false, error: e.ultimoError, json, archivos };
  }
}
