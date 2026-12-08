// Copia al archivo permanente (Supabase Storage) toda la multimedia de los chats que
// Meta todavía tiene: archivos de WhatsApp (/api/media/wa/<id>) y enlaces de
// Instagram/Messenger (que caducan). Se puede correr las veces que sea.
//   node --env-file=.env.local scripts/archivar-multimedia.mjs
import { randomUUID } from "node:crypto";

const U = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WA = process.env.WHATSAPP_TOKEN;
if (!U || !K) { console.error("Faltan SUPABASE_* en .env.local"); process.exit(1); }
const H = { apikey: K };
const obj = (r) => `${U}/storage/v1/object/media/${r}`;
const subir = async (ruta, datos, mime) =>
  (await fetch(obj(ruta), { method: "POST", headers: { ...H, "Content-Type": mime, "x-upsert": "true" }, body: datos })).ok;

async function wa(id) {
  if ((await fetch(obj(`wa/${id}`), { method: "HEAD", headers: H })).ok) return "ya";
  if (!WA) return "sin token";
  const info = await fetch(`https://graph.facebook.com/v21.0/${id}`, { headers: { Authorization: `Bearer ${WA}` } });
  if (!info.ok) return "vencido";
  const m = await info.json();
  const bin = await fetch(m.url, { headers: { Authorization: `Bearer ${WA}` } });
  if (!bin.ok) return "error";
  return (await subir(`wa/${id}`, new Uint8Array(await bin.arrayBuffer()), m.mime_type || "application/octet-stream")) ? "ok" : "error";
}

async function ext(url) {
  if (!/^https:\/\/[^/]*(fbsbx\.com|fbcdn\.net|cdninstagram\.com)\//.test(url)) return null;
  const bin = await fetch(url).catch(() => null);
  if (!bin?.ok) return null;
  const mime = (bin.headers.get("content-type") || "application/octet-stream").split(";")[0];
  if (mime.startsWith("text/html")) return null;
  const id = randomUUID();
  return (await subir(`ext/${id}`, new Uint8Array(await bin.arrayBuffer()), mime)) ? `/api/media/s/${id}` : null;
}

const filas = await (await fetch(`${U}/rest/v1/convos?select=id,data`, { headers: H })).json();
const cuenta = { ok: 0, ya: 0, vencido: 0, error: 0, "sin token": 0, ext: 0, extVencido: 0 };
for (const { id, data } of filas) {
  let cambio = false;
  for (const m of data.messages || []) {
    const w = m.adj?.url?.match(/^\/api\/media\/wa\/(\d+)/)?.[1];
    if (w) cuenta[await wa(w)]++;
    for (const campo of ["img", "adj"]) {
      const url = campo === "img" ? m.img : m.adj?.tipo !== "enlace" ? m.adj?.url : undefined;
      if (typeof url === "string" && url.startsWith("https://")) {
        const nueva = await ext(url);
        if (nueva) { if (campo === "img") m.img = nueva; else m.adj.url = nueva; cambio = true; cuenta.ext++; }
        else cuenta.extVencido++;
      }
    }
  }
  if (cambio) {
    await fetch(`${U}/rest/v1/convos?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ data, updated_at: new Date().toISOString() }),
    });
  }
}
console.log("WhatsApp → copiados:", cuenta.ok, "· ya estaban:", cuenta.ya, "· Meta ya los borró:", cuenta.vencido, "· errores:", cuenta.error + cuenta["sin token"]);
console.log("Instagram/Messenger → copiados:", cuenta.ext, "· ya no disponibles:", cuenta.extVencido);
