// Archivo permanente de la multimedia de los chats (Supabase Storage, bucket privado "media").
//
// Meta solo guarda las fotos, videos, audios y documentos de WhatsApp unos 30 días,
// y los enlaces de Instagram/Messenger también caducan. Por eso cada archivo que
// llega se copia aquí apenas entra: así se puede ver y descargar para siempre.
//   wa/<mediaId>   → archivos de WhatsApp (se sirven por /api/media/wa/<mediaId>)
//   ext/<uuid>     → archivos de Instagram/Messenger (se sirven por /api/media/s/<uuid>)
// Solo funciona con Supabase configurado; sin él todo sigue como antes.
import { randomUUID } from "node:crypto";

const SB_URL = process.env.LR_LOCAL === "1" ? "" : (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const activo = () => !!(SB_URL && SB_KEY);
const MAX = 45 * 1024 * 1024; // el plan gratis de Supabase acepta hasta 50 MB por archivo

const auth = () => ({ apikey: SB_KEY, ...(SB_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${SB_KEY}` } : {}) });
const obj = (ruta: string) => `${SB_URL}/storage/v1/object/media/${ruta}`;

export async function subirArchivo(ruta: string, datos: ArrayBuffer | Uint8Array, mime: string): Promise<boolean> {
  if (!activo() || datos.byteLength > MAX) return false;
  const r = await fetch(obj(ruta), {
    method: "POST",
    headers: { ...auth(), "Content-Type": mime || "application/octet-stream", "x-upsert": "true" },
    body: datos instanceof Uint8Array ? new Uint8Array(datos) : datos,
    cache: "no-store",
  });
  return r.ok;
}

/** Devuelve el archivo guardado (o null si no está). */
export async function leerArchivo(ruta: string): Promise<Response | null> {
  if (!activo()) return null;
  const r = await fetch(obj(ruta), { headers: auth(), cache: "no-store" });
  return r.ok && r.body ? r : null;
}

/** Copia un archivo de WhatsApp al archivo permanente (si no estaba ya). */
export async function archivarWa(mediaId: string): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!activo() || !token || !/^\d{5,40}$/.test(mediaId)) return false;
  try {
    const head = await fetch(`${obj(`wa/${mediaId}`)}`, { method: "HEAD", headers: auth(), cache: "no-store" });
    if (head.ok) return true;
    const info = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!info.ok) return false;
    const meta = (await info.json()) as { url?: string; mime_type?: string; file_size?: number };
    if (!meta.url || (meta.file_size && meta.file_size > MAX)) return false;
    const bin = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` } });
    if (!bin.ok) return false;
    const mime = (meta.mime_type || bin.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
    return await subirArchivo(`wa/${mediaId}`, await bin.arrayBuffer(), mime);
  } catch {
    return false;
  }
}

/**
 * Copia un archivo de Instagram/Messenger (enlace que caduca) al archivo permanente
 * y devuelve la dirección nueva. Si algo falla, devuelve el enlace original.
 */
export async function archivarUrl(url: string): Promise<string> {
  if (!activo() || !/^https:\/\//.test(url)) return url;
  try {
    const host = new URL(url).hostname;
    // solo servidores de archivos de Meta (no seguimos enlaces arbitrarios)
    if (!/(^|\.)(fbsbx\.com|fbcdn\.net|cdninstagram\.com|facebook\.com|instagram\.com)$/.test(host)) return url;
    const bin = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!bin.ok) return url;
    const largo = Number(bin.headers.get("content-length") || 0);
    if (largo > MAX) return url;
    const mime = (bin.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
    if (/^text\/html/i.test(mime)) return url; // era una página, no un archivo
    const id = randomUUID();
    return (await subirArchivo(`ext/${id}`, await bin.arrayBuffer(), mime)) ? `/api/media/s/${id}` : url;
  } catch {
    return url;
  }
}

// Tipos que se muestran en el navegador; cualquier otro se descarga y no se ejecuta.
export const mimeSeguro = (mime: string) =>
  /^(image\/(jpeg|png|gif|webp)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/i.test(mime);

/** Arma la respuesta segura para servir un archivo. */
export function servir(cuerpo: BodyInit, mimeOriginal: string, descargar: boolean, largo?: string | null, nombre = "archivo") {
  let mime = (mimeOriginal || "application/octet-stream").split(";")[0].trim().toLowerCase();
  const seguro = mimeSeguro(mime);
  if (!seguro) mime = "application/octet-stream";
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "application/pdf": "pdf", "audio/ogg": "ogg", "audio/mpeg": "mp3", "video/mp4": "mp4" }[mime];
  const archivo = nombre.replace(/[^\w.\- ]+/g, "_").slice(0, 80) + (ext && !nombre.includes(".") ? `.${ext}` : "");
  return new Response(cuerpo, {
    headers: {
      "Content-Type": mime,
      ...(largo ? { "Content-Length": largo } : {}),
      "Content-Disposition": `${!seguro || descargar ? "attachment" : "inline"}; filename="${archivo}"`,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      // (el visor de PDF de Chrome no abre con sandbox; a los demás se les aplica)
      ...(mime === "application/pdf" ? {} : { "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'" }),
    },
  });
}

/** Enlace temporal (10 min) a un archivo guardado, para que Meta lo descargue al enviarlo por Instagram/Messenger. */
export async function urlFirmada(ruta: string, segundos = 600): Promise<string | null> {
  if (!activo()) return null;
  try {
    const r = await fetch(`${SB_URL}/storage/v1/object/sign/media/${ruta}`, {
      method: "POST",
      headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: segundos }),
      cache: "no-store",
    });
    if (!r.ok) return null;
    const d = (await r.json()) as { signedURL?: string };
    if (!d.signedURL) return null;
    return d.signedURL.startsWith("http") ? d.signedURL : `${SB_URL}/storage/v1${d.signedURL.startsWith("/") ? "" : "/"}${d.signedURL}`;
  } catch {
    return null;
  }
}
