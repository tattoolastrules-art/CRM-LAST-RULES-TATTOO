// Conversaciones REALES de WhatsApp / Instagram / Messenger.
// El webhook agrega lo entrante y las respuestas de Ana; el panel agrega lo del equipo.
//
// Dic-2026: antes todo era UN bloque ("convos") con las fotos metidas adentro, y la
// bandeja lo bajaba completo cada 20 s → agotó la cuota de Neon. Ahora:
//  - Supabase: una fila por conversación (tabla convos) y las fotos en la tabla media.
//    La bandeja pide solo lo que cambió desde su última consulta (getConvosSince).
//  - Local sin Supabase: el bloque de siempre en data/convos.json.
import { randomUUID } from "crypto";
import { loadJSON, saveJSON, sb, usingSupabase } from "./store";
import type { Stage } from "./types";
import { archivarUrl } from "./archivo";
import {
  etapaDe, temperaturaDe, limpiarFicha,
  type Temperatura, type Bandeja, type FichaCliente, type CambioChat,
} from "./ficha-chat";

export interface ConvoMsg {
  id: string;
  sender: "coleccionista" | "ana" | "equipo";
  text: string;
  at: string;
  img?: string; // /api/media/<id> (Supabase) o dataURL (local)
  adj?: Adjunto; // video, audio, documento, sticker, foto grande o enlace
  por?: string; // nombre de quien respondió desde el CRM (solo mensajes del equipo)
}

// Quién está atendiendo el chat (lo toma a mano o al responder por primera vez)
export interface Asignado { email: string; nombre: string; at: string }
// Archivo adjunto que se ve/abre desde la bandeja. Las fotos/videos/audios/PDF de
// WhatsApp NO se guardan en la base: se piden a Meta al abrirlos (/api/media/wa/<id>).
export interface Adjunto {
  tipo: "imagen" | "video" | "audio" | "documento" | "sticker" | "enlace";
  url: string;
  nombre?: string;
}
export interface Convo {
  id: string; // el número (WhatsApp) o id de usuario (IG/Messenger) del contacto
  nombre: string;
  canal: "whatsapp" | "instagram" | "facebook";
  messages: ConvoMsg[];
  lastAt: string;
  unread: boolean;
  asignado?: Asignado;
  fuente?: string; // de dónde llegó el chat (anuncio, web · Google, Instagram…)
  alert24?: string; // marca del último aviso de "ventana por vencerse" (ts del mensaje que lo disparó)
  // Pipeline y ficha (lib/ficha-chat.ts)
  etapa?: Stage;
  temperatura?: Temperatura;
  bandeja?: Bandeja; // sin valor = activo
  motivoDescarte?: string;
  ficha?: FichaCliente;
  historial?: CambioChat[]; // últimos cambios de etapa/estado (quién y cuándo)
}

const MAX_MSGS = 80;
const MAX_IMGS = 10;
const MAX_CONVOS_LOCAL = 120;
const enc = encodeURIComponent;

// ---------- almacenamiento ----------

async function readAll(): Promise<Convo[]> {
  if (!usingSupabase) return loadJSON<Convo[]>("convos", []);
  const rows = await sb<{ data: Convo }[]>("convos?select=data&order=last_at.desc&limit=300");
  return rows.map((r) => r.data);
}

async function readOne(id: string): Promise<Convo | undefined> {
  if (!usingSupabase) return (await readAll()).find((c) => c.id === id);
  const rows = await sb<{ data: Convo }[]>(`convos?id=eq.${enc(id)}&select=data`);
  return rows[0]?.data;
}

async function writeOne(c: Convo): Promise<void> {
  if (!usingSupabase) {
    const all = (await readAll()).filter((x) => x.id !== c.id);
    await saveJSON("convos", [c, ...all].slice(0, MAX_CONVOS_LOCAL));
    return;
  }
  await sb("convos", {
    method: "POST",
    body: { id: c.id, data: c, last_at: c.lastAt, updated_at: new Date().toISOString() },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

// Fotos: en Supabase se guardan aparte y el chat lleva solo el enlace.
async function saveMedia(dataUrl: string): Promise<string> {
  if (/^https:\/\//i.test(dataUrl)) return dataUrl; // foto de Instagram/Messenger: se enlaza tal cual
  if (!usingSupabase) return dataUrl;
  // solo fotos comunes (jpeg/png/gif/webp); nada de SVG/HTML disfrazado de imagen
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) throw new Error("tipo de imagen no permitido");
  const id = randomUUID();
  await sb("media", { method: "POST", body: { id, mime: m[1], data: m[2] }, prefer: "return=minimal" });
  return `/api/media/${id}`;
}

async function deleteMedia(urls: string[]): Promise<void> {
  const ids = urls.map((u) => u.match(/^\/api\/media\/([\w-]+)$/)?.[1]).filter(Boolean) as string[];
  if (!usingSupabase || !ids.length) return;
  await sb(`media?id=in.(${ids.map(enc).join(",")})`, { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
}

export async function getMedia(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!usingSupabase || !/^[\w-]{8,64}$/.test(id)) return null;
  const rows = await sb<{ mime: string; data: string }[]>(`media?id=eq.${enc(id)}&select=mime,data`);
  if (!rows[0]) return null;
  return { mime: rows[0].mime, data: Buffer.from(rows[0].data, "base64") };
}

// ---------- lectura ----------

export async function getConvos(): Promise<Convo[]> {
  return readAll();
}

export async function getConvo(id: string): Promise<Convo | undefined> {
  return readOne(id);
}

// Solo las conversaciones que cambiaron después de `since` (ISO). Sin `since`: todas.
// `now` es la marca que el panel manda en la siguiente consulta.
export async function getConvosSince(since?: string): Promise<{ convos: Convo[]; now: string }> {
  const now = new Date().toISOString();
  if (!usingSupabase || !since || isNaN(Date.parse(since))) return { convos: await readAll(), now };
  // margen de 5 s por relojes y escrituras simultáneas (repetir una fila no hace daño)
  const desde = new Date(Date.parse(since) - 5000).toISOString();
  const rows = await sb<{ data: Convo }[]>(`convos?updated_at=gt.${enc(desde)}&select=data&order=last_at.desc`);
  return { convos: rows.map((r) => r.data), now };
}

// ---------- escritura ----------

// Lo que la cuenta del estudio envía A MANO desde la app de Instagram o Messenger
// llega al webhook como «eco». Se guarda en el chat como mensaje del equipo para que
// la conversación se vea completa. Para no duplicar: si el mismo texto ya lo mandó
// el CRM o Ana (o Meta reintenta el mismo eco) en los últimos 10 min, se ignora.
export async function addEcho(
  contacto: string,
  nombre: string,
  canal: Convo["canal"],
  text: string,
  img?: string,
  adj?: Adjunto,
): Promise<Convo | undefined> {
  if (!contacto || (!text && !img && !adj)) return;
  const c = await readOne(contacto);
  const limpio = (t: string) => t.replace(/\s+/g, " ").trim();
  const desde = Date.now() - 10 * 60 * 1000;
  const repetido = c?.messages.some(
    (m) => m.sender !== "coleccionista" && +new Date(m.at) >= desde && limpio(m.text) === limpio(text).slice(0, 1500),
  );
  if (repetido) return c;
  const app = canal === "instagram" ? "Instagram" : canal === "facebook" ? "Messenger" : "WhatsApp";
  return addConvoMsg(contacto, nombre, "equipo", text, img, canal, adj, undefined, { email: "", nombre: "Desde " + app });
}

// Mezcla en un chat el historial leído de Meta (lib/meta-send leerHistorialMeta) sin duplicar:
// un mensaje ya está si coincide el texto, el lado (cliente o negocio) y la hora con 3 min de margen.
// No toca "sin leer". Si el chat no existe y crear=true, nace archivado para no llenar la bandeja.
export async function fusionarHistorial(
  contacto: string,
  nombre: string,
  canal: "instagram" | "facebook",
  mensajes: { deCliente: boolean; text: string; at: string; adj?: Adjunto }[],
  crear = false,
): Promise<{ estado: "sin_chat" | "igual" | "actualizado" | "creado"; nuevos: number }> {
  if (!contacto || !mensajes.length) return { estado: "igual", nuevos: 0 };
  let c = await readOne(contacto);
  let estado: "actualizado" | "creado" = "actualizado";
  if (!c) {
    if (!crear) return { estado: "sin_chat", nuevos: 0 };
    c = { id: contacto, nombre: nombre || contacto, canal, messages: [], lastAt: mensajes[mensajes.length - 1].at, unread: false, bandeja: "archivado" };
    estado = "creado";
  }
  let renombrado = false;
  if (nombre && c.nombre !== nombre && (c.nombre === c.id || /\(DM\)$/.test(c.nombre))) { c.nombre = nombre; renombrado = true; }
  const limpio = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 1500);
  const app = canal === "instagram" ? "Instagram" : "Messenger";
  // Los enlaces de archivos de Meta caducan: se copian al archivo permanente (de a 5 a la vez)
  // para que las fotos/videos del historial se vean siempre.
  const guardados = new Map<string, string>();
  const urls = [...new Set(mensajes.map((m) => m.adj?.url).filter((u): u is string => !!u && /^https:\/\//.test(u)))];
  for (let i = 0; i < urls.length; i += 5) {
    await Promise.all(urls.slice(i, i + 5).map(async (u) => guardados.set(u, await archivarUrl(u))));
  }
  let reparados = 0;
  let nuevos = 0;
  for (const m0 of mensajes) {
    const m = m0.adj?.url && guardados.get(m0.adj.url) ? { ...m0, adj: { ...m0.adj, url: guardados.get(m0.adj.url)! } } : m0;
    const t = limpio(m.text);
    const ts = +new Date(m.at);
    const x0 = c.messages.find(
      (x) =>
        (x.sender === "coleccionista") === m.deCliente &&
        Math.abs(+new Date(x.at) - ts) <= 3 * 60 * 1000 &&
        (t ? limpio(x.text) === t : !x.text && !!(x.img || x.adj)),
    );
    if (x0) {
      // ya estaba: si su archivo sigue con el enlace que caduca, se cambia por la copia guardada
      if (x0.adj && m.adj?.url.startsWith("/api/media/s/") && /^https?:\/\//.test(x0.adj.url)) { x0.adj = { ...x0.adj, url: m.adj.url }; reparados++; }
      continue;
    }
    c.messages.push({
      id: "h" + ts.toString(36) + Math.random().toString(36).slice(2, 6),
      sender: m.deCliente ? "coleccionista" : "equipo",
      text: t,
      at: new Date(ts).toISOString(),
      ...(m.deCliente ? {} : { por: "Desde " + app }),
      ...(m.adj?.url ? { adj: { tipo: m.adj.tipo, url: String(m.adj.url).slice(0, 2000), ...(m.adj.nombre ? { nombre: String(m.adj.nombre).slice(0, 200) } : {}) } } : {}),
    });
    nuevos++;
  }
  if (!nuevos && estado === "actualizado") {
    if (renombrado || reparados) await writeOne(c); // el nombre nuevo o los archivos reparados
    return { estado: reparados ? "actualizado" : "igual", nuevos: 0 };
  }
  c.messages.sort((a, b) => +new Date(a.at) - +new Date(b.at));
  if (c.messages.length > MAX_MSGS) {
    const fuera = c.messages.slice(0, c.messages.length - MAX_MSGS);
    c.messages = c.messages.slice(-MAX_MSGS);
    await deleteMedia(fuera.map((m) => m.img).filter(Boolean) as string[]).catch(() => {});
  }
  const ultimo = c.messages[c.messages.length - 1]?.at;
  if (ultimo && +new Date(ultimo) > +new Date(c.lastAt)) c.lastAt = ultimo;
  await writeOne(c);
  return { estado, nuevos };
}

export async function addConvoMsg(
  contacto: string,
  nombre: string,
  sender: ConvoMsg["sender"],
  text: string,
  img?: string,
  canal?: Convo["canal"],
  adj?: Adjunto,
  fuente?: string,
  por?: { email: string; nombre: string },
): Promise<Convo | undefined> {
  if (!contacto || (!text && !img && !adj)) return;
  const now = new Date().toISOString();
  const c: Convo = (await readOne(contacto)) ?? {
    id: contacto, nombre: nombre || contacto, canal: canal || "whatsapp", messages: [], lastAt: now, unread: false,
  };
  if (nombre && c.nombre === c.id) c.nombre = nombre;
  // Si el eco de este mismo envío llegó antes (webhook más rápido que el CRM), se
  // corrige ese mensaje en vez de duplicarlo.
  if (sender !== "coleccionista" && text) {
    const t = String(text).replace(/\s+/g, " ").trim().slice(0, 1500);
    const desde = Date.now() - 10 * 60 * 1000;
    const eco = [...c.messages].reverse().find(
      (m) => m.sender === "equipo" && /^Desde /.test(m.por || "") && +new Date(m.at) >= desde && m.text.replace(/\s+/g, " ").trim() === t,
    );
    if (eco && !(sender === "equipo" && /^Desde /.test(por?.nombre || ""))) {
      eco.sender = sender;
      if (sender === "equipo" && por?.nombre) eco.por = por.nombre.slice(0, 60);
      else delete eco.por;
      await writeOne(c);
      return c;
    }
  }
  const imgRef = img && img.length < 300000 ? await saveMedia(img).catch(() => undefined) : undefined;
  c.messages.push({
    id: "m" + Date.now() + Math.random().toString(36).slice(2, 6),
    sender,
    text: String(text || "").slice(0, 1500),
    at: now,
    ...(imgRef ? { img: imgRef } : {}),
    ...(sender === "equipo" && por?.nombre ? { por: por.nombre.slice(0, 60) } : {}),
    ...(adj?.url ? { adj: { tipo: adj.tipo, url: String(adj.url).slice(0, 2000), ...(adj.nombre ? { nombre: String(adj.nombre).slice(0, 200) } : {}) } } : {}),
  });
  const quitadas: string[] = [];
  if (c.messages.length > MAX_MSGS) {
    for (const m of c.messages.slice(0, c.messages.length - MAX_MSGS)) if (m.img) quitadas.push(m.img);
    c.messages = c.messages.slice(-MAX_MSGS);
  }
  // limita cuántas imágenes guardamos por conversación
  const conImg = c.messages.filter((m) => m.img);
  if (conImg.length > MAX_IMGS) {
    let sobran = conImg.length - MAX_IMGS;
    c.messages = c.messages.map((m) => {
      if (m.img && sobran > 0) { sobran--; quitadas.push(m.img); const { img: _drop, ...rest } = m; return rest as ConvoMsg; }
      return m;
    });
  }
  // el primero del equipo que responde queda atendiendo el chat (si nadie lo tenía)
  if (sender === "equipo" && por?.email && !c.asignado) c.asignado = { email: por.email, nombre: por.nombre, at: now };
  if (fuente && (!c.fuente || /^Anuncio/.test(fuente))) c.fuente = fuente.slice(0, 200);
  c.lastAt = now;
  c.unread = sender === "coleccionista";
  // como en WhatsApp: un chat archivado vuelve a la cola si el cliente escribe.
  // Uno DESCARTADO no vuelve (queda en Descartados con su punto de no leído).
  if (sender === "coleccionista" && c.bandeja === "archivado") delete c.bandeja;
  await writeOne(c);
  await deleteMedia(quitadas);
  return c;
}

// Cambia etapa, temperatura, bandeja (archivar / descartar) y ficha de un chat.
// Cada cambio de estado queda en el historial con quién lo hizo.
export async function actualizarChat(
  contacto: string,
  patch: { etapa?: string; temperatura?: string | null; bandeja?: string; motivo?: string; ficha?: unknown },
  por: string,
): Promise<Convo | undefined> {
  const c = await readOne(contacto);
  if (!c) return;
  const now = new Date().toISOString();
  const cambios: string[] = [];
  if (patch.etapa !== undefined) {
    const e = etapaDe(patch.etapa);
    if (!e) throw new Error("etapa desconocida");
    if (c.etapa !== e.id) { c.etapa = e.id as Stage; cambios.push("Etapa → " + e.label); }
  }
  if (patch.temperatura !== undefined) {
    const t = patch.temperatura ? temperaturaDe(patch.temperatura) : undefined;
    if (patch.temperatura && !t) throw new Error("temperatura desconocida");
    if (c.temperatura !== t?.id) {
      if (t) c.temperatura = t.id as Temperatura; else delete c.temperatura;
      cambios.push("Temperatura → " + (t ? t.emoji + " " + t.label : "sin marcar"));
    }
  }
  if (patch.bandeja !== undefined) {
    const b = patch.bandeja as Bandeja;
    if (!["activo", "archivado", "descartado"].includes(b)) throw new Error("bandeja desconocida");
    if (b === "descartado") {
      const motivo = String(patch.motivo || "").trim().slice(0, 120);
      if (!motivo) throw new Error("elige el motivo del descarte");
      c.bandeja = "descartado";
      c.motivoDescarte = motivo;
      c.unread = false;
      cambios.push("Descartado: " + motivo);
    } else if (b === "archivado") {
      if (c.bandeja !== "archivado") { c.bandeja = "archivado"; c.unread = false; cambios.push("Archivado"); }
    } else if (c.bandeja) {
      cambios.push(c.bandeja === "descartado" ? "Recuperado de descartados" : "Desarchivado");
      delete c.bandeja;
      delete c.motivoDescarte;
    }
  }
  if (patch.ficha !== undefined) {
    const f: FichaCliente = limpiarFicha(patch.ficha);
    if (JSON.stringify(f) !== JSON.stringify(c.ficha || {})) {
      c.ficha = f;
      cambios.push("Ficha actualizada");
    }
  }
  if (cambios.length) {
    const h: CambioChat[] = cambios.map((cambio) => ({ at: now, por: por.slice(0, 60), cambio }));
    c.historial = [...(c.historial || []), ...h].slice(-40);
    await writeOne(c);
  }
  return c;
}

export async function markConvoRead(id: string): Promise<void> {
  const c = await readOne(id);
  if (c && c.unread) { c.unread = false; await writeOne(c); }
}

// Alerta de ventana de 24h: si un chat quedó SIN RESPONDER y le quedan pocas horas
// de ventana (WhatsApp/Meta solo dejan escribir libre 24h tras el último mensaje
// del cliente), avisa por push y al WhatsApp del estudio. Un solo aviso por ventana.
// Revisa solo los chats con movimiento en las últimas 24 h y como máximo cada 10 min.
export async function checkWindowAlerts(force = false): Promise<number> {
  if (!force) {
    const marca = await loadJSON<{ at?: string }>("alert24_check", {});
    if (marca.at && Date.now() - Date.parse(marca.at) < 10 * 60 * 1000) return 0;
    await saveJSON("alert24_check", { at: new Date().toISOString() });
  }
  const { pushAll } = await import("./push");
  const { notifyStudio } = await import("./notify");
  const now = Date.now();
  const recientes = usingSupabase
    ? (await sb<{ data: Convo }[]>(`convos?last_at=gt.${enc(new Date(now - 24 * 3600e3).toISOString())}&select=data`)).map((r) => r.data)
    : await readAll();
  let avisos = 0;
  for (const c of recientes) {
    const lastIn = [...c.messages].reverse().find((m) => m.sender === "coleccionista");
    if (!lastIn) continue;
    const last = c.messages[c.messages.length - 1];
    const restanteH = 24 - (now - new Date(lastIn.at).getTime()) / 3600e3;
    const sinResponder = last.sender === "coleccionista";
    if (sinResponder && restanteH > 0 && restanteH <= 6 && c.alert24 !== lastIn.at) {
      c.alert24 = lastIn.at;
      await writeOne(c);
      avisos++;
      const h = Math.max(1, Math.floor(restanteH));
      const canal = c.canal === "whatsapp" ? "WhatsApp" : c.canal === "instagram" ? "Instagram" : "Messenger";
      await pushAll(`⏳ Chat por vencerse · ${c.nombre}`, `Quedan ~${h}h para responder por ${canal}. Después solo con plantilla.`, "/os").catch(() => {});
      await notifyStudio(`⏳ CHAT POR VENCERSE (${canal})\n${c.nombre}\nÚltimo mensaje sin responder — quedan ~${h} horas de ventana. Respondan ya o luego tocará plantilla.`).catch(() => {});
    }
  }
  return avisos;
}

// Tomar (quien) o soltar (null) un chat. Devuelve el chat actualizado.
export async function asignarConvo(contacto: string, quien: { email: string; nombre: string } | null): Promise<Convo | undefined> {
  const c = await readOne(contacto);
  if (!c) return;
  if (quien) c.asignado = { email: quien.email, nombre: quien.nombre, at: new Date().toISOString() };
  else delete c.asignado;
  await writeOne(c);
  return c;
}
