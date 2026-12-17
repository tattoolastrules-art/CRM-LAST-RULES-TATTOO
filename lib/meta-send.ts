// Envío de DMs y gestión de comentarios por la API de Meta (Messenger e Instagram).
// AUTOSUFICIENTE con el token: si FB_PAGE_TOKEN no es un token de página (p. ej.
// pegaron el del usuario del sistema), deriva el token de página al vuelo con
// GET /{page-id}?fields=access_token y lo cachea. Así cualquiera de los dos sirve.
const GRAPH = "https://graph.facebook.com/v23.0";
const PAGE_ID = process.env.FB_PAGE_ID || "797899886739979";

let cachedPageToken: string | null = null;

export function fbConfigured(): boolean {
  return !!process.env.FB_PAGE_TOKEN;
}

async function pageToken(): Promise<string> {
  if (cachedPageToken) return cachedPageToken;
  const envTok = process.env.FB_PAGE_TOKEN || "";
  if (!envTok) throw new Error("FB_PAGE_TOKEN no configurado");
  try {
    const r = await fetch(`${GRAPH}/${PAGE_ID}?fields=access_token&access_token=${encodeURIComponent(envTok)}`);
    const d = (await r.json()) as { access_token?: string };
    if (d.access_token) {
      cachedPageToken = d.access_token;
      return d.access_token;
    }
    if (r.status >= 400 && r.status < 500) {
      // respuesta definitiva del Graph (sin permiso de derivar): el del entorno es lo que hay
      cachedPageToken = envTok;
    }
    // 5xx / respuesta rara: NO cachear, reintentar el intercambio en la próxima llamada
  } catch {
    /* fallo de red transitorio: NO cachear el fallback */
  }
  return envTok;
}

// Ventanas de Meta para Instagram y Messenger: respuesta libre hasta 24 h después
// del último mensaje del cliente; con la etiqueta HUMAN_AGENT, hasta 7 días.
// Después de eso Meta no deja escribirle por la API (solo desde la app).
export const HORAS_VENTANA = 24;
export const HORAS_AGENTE_HUMANO = 24 * 7;

export class VentanaCerradaError extends Error {}

export async function sendMetaDM(recipientId: string, text: string, horasDesdeCliente?: number): Promise<void> {
  return enviarMeta(recipientId, { text: text.slice(0, 1000) }, horasDesdeCliente);
}

// Foto, audio, video o archivo por Instagram/Messenger: Meta lo descarga desde una dirección pública temporal.
export async function sendMetaAttachment(
  recipientId: string,
  tipo: "image" | "audio" | "video" | "file",
  url: string,
  horasDesdeCliente?: number,
): Promise<void> {
  return enviarMeta(recipientId, { attachment: { type: tipo, payload: { url, is_reusable: false } } }, horasDesdeCliente);
}

async function enviarMeta(recipientId: string, message: Record<string, unknown>, horasDesdeCliente?: number): Promise<void> {
  if (horasDesdeCliente !== undefined && horasDesdeCliente > HORAS_AGENTE_HUMANO) {
    throw new VentanaCerradaError(
      "Instagram y Messenger solo dejan responder hasta 7 días después del último mensaje del cliente. " +
        "Este chat ya pasó ese plazo: escríbele desde la app de Instagram o espera a que vuelva a escribir.",
    );
  }
  const etiqueta = horasDesdeCliente !== undefined && horasDesdeCliente > HORAS_VENTANA;
  const token = await pageToken();
  const r = await fetch(`${GRAPH}/${PAGE_ID}/messages?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: recipientId },
      ...(etiqueta ? { messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" } : { messaging_type: "RESPONSE" }),
      message,
    }),
  });
  if (!r.ok) {
    const crudo = (await r.text()).slice(0, 300);
    // 10/2018278 = fuera de la ventana permitida; 551 = la persona no está disponible
    if (/2018278|outside of allowed window|"code":10\b/.test(crudo)) {
      throw new VentanaCerradaError(
        etiqueta
          ? "Meta no dejó enviar: pasaron más de 24 h desde el último mensaje del cliente y la app aún no tiene aprobado el permiso de «agente humano». Escríbele desde la app de Instagram."
          : "Meta no dejó enviar: el plazo para responder este chat ya se cerró. Escríbele desde la app de Instagram.",
      );
    }
    if (/"code":551\b|not available/.test(crudo)) {
      throw new Error("Meta dice que esta persona no está disponible (puede haber bloqueado la cuenta o borrado el chat).");
    }
    throw new Error("Meta send: " + crudo);
  }
}

// Publica los "ice breakers" (preguntas listas al abrir el chat) en Instagram o
// Messenger vía messenger_profile. Se ven al iniciar una conversación nueva y
// el toque llega al webhook como postback con su payload.
export async function setIceBreakers(
  platform: "instagram" | "messenger",
  items: { question: string; payload: string }[],
): Promise<void> {
  const token = await pageToken();
  const url =
    `${GRAPH}/me/messenger_profile?access_token=${encodeURIComponent(token)}` +
    (platform === "instagram" ? "&platform=instagram" : "");
  const body = items.length
    ? {
        ice_breakers: [
          {
            locale: "default",
            call_to_actions: items.slice(0, 4).map((i) => ({
              question: i.question.slice(0, 80),
              payload: i.payload.slice(0, 1000),
            })),
          },
        ],
      }
    : null;
  const r = body
    ? await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    : await fetch(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: ["ice_breakers"] }) });
  if (!r.ok) throw new Error("ice breakers " + platform + ": " + (await r.text()).slice(0, 300));
}

// Private Reply oficial de Meta: manda un DM al autor de un comentario
// (válido hasta 7 días después del comentario; funciona en IG y FB)
export async function sendPrivateReply(commentId: string, text: string): Promise<void> {
  const token = await pageToken();
  const r = await fetch(`${GRAPH}/${PAGE_ID}/messages?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { comment_id: commentId },
      messaging_type: "RESPONSE",
      message: { text: text.slice(0, 1000) },
    }),
  });
  if (!r.ok) throw new Error("private reply: " + (await r.text()).slice(0, 300));
}

// Responde un comentario (IG: /replies · FB: /comments) con el token de página
export async function replyComment(commentId: string, platform: "instagram" | "facebook", text: string): Promise<void> {
  const token = await pageToken();
  const path = platform === "instagram" ? `${commentId}/replies` : `${commentId}/comments`;
  const r = await fetch(`${GRAPH}/${path}?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: text.slice(0, 900) }),
  });
  if (!r.ok) throw new Error("reply comment: " + (await r.text()).slice(0, 300));
}

// Like a un comentario — SOLO Facebook (Instagram no expone like por API)
export async function likeComment(commentId: string): Promise<void> {
  const token = await pageToken();
  const r = await fetch(`${GRAPH}/${commentId}/likes?access_token=${encodeURIComponent(token)}`, { method: "POST" });
  if (!r.ok) throw new Error("like comment: " + (await r.text()).slice(0, 300));
}

// Oculta / muestra un comentario (IG usa "hide", FB usa "is_hidden")
export async function hideComment(commentId: string, platform: "instagram" | "facebook", hide: boolean): Promise<void> {
  const token = await pageToken();
  const body = platform === "instagram" ? { hide } : { is_hidden: hide };
  const r = await fetch(`${GRAPH}/${commentId}?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("hide comment: " + (await r.text()).slice(0, 300));
}

// Descarga una imagen de un CDN de Meta (adjuntos de IG/Messenger) en base64 para la visión de Ana
export async function fetchUrlBase64(url: string): Promise<{ b64: string; mime: string } | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 4_500_000) return null;
    return { b64: buf.toString("base64"), mime: r.headers.get("content-type")?.split(";")[0] || "image/jpeg" };
  } catch {
    return null;
  }
}

// Nombre del contacto (mejor esfuerzo: Messenger da name; Instagram da username)
// OJO: pedir name y username JUNTOS revienta en Messenger (username es solo de IG).
export async function fetchMetaName(senderId: string): Promise<string> {
  if (!senderId || !fbConfigured()) return "";
  let token = "";
  try {
    token = await pageToken();
  } catch {
    return "";
  }
  for (const campo of ["name", "username"] as const) {
    try {
      const r = await fetch(`${GRAPH}/${senderId}?fields=${campo}&access_token=${encodeURIComponent(token)}`);
      if (!r.ok) continue;
      const d = (await r.json()) as { name?: string; username?: string };
      if (d.name) return d.name;
      if (d.username) return "@" + d.username;
    } catch {
      /* siguiente campo */
    }
  }
  return "";
}

// ── Historial: conversaciones pasadas de Instagram/Messenger (API de conversaciones) ──
// Meta no reenvía por webhook lo que se escribió antes; esto lo lee para importarlo.
export interface MsgHistorial {
  deCliente: boolean;
  text: string;
  at: string;
  adj?: { tipo: "imagen" | "video" | "documento"; url: string; nombre?: string };
}
export interface ConvHistorial {
  contacto: string; // IGSID / PSID del cliente (el mismo id que usa el webhook)
  nombre: string;
  mensajes: MsgHistorial[]; // de más viejo a más nuevo
}

let cuentaIg: string | null = null;
async function idsDelNegocio(token: string): Promise<Set<string>> {
  if (cuentaIg === null) {
    try {
      const r = await fetch(`${GRAPH}/${PAGE_ID}?fields=instagram_business_account&access_token=${encodeURIComponent(token)}`);
      const d = (await r.json()) as { instagram_business_account?: { id?: string } };
      cuentaIg = d.instagram_business_account?.id || "";
    } catch {
      cuentaIg = "";
    }
  }
  return new Set([PAGE_ID, cuentaIg].filter(Boolean));
}

type GraphAdj = {
  image_data?: { url?: string };
  video_data?: { url?: string };
  file_url?: string;
  name?: string;
};
type GraphMsg = {
  id: string;
  message?: string;
  created_time: string;
  from?: { id?: string };
  attachments?: { data?: GraphAdj[] };
};
type GraphConv = {
  id: string;
  participants?: { data?: { id: string; name?: string; username?: string }[] };
  messages?: { data?: GraphMsg[] };
};

// Lee una página de conversaciones (por cursor). porPagina pequeño: cada una trae sus mensajes.
export async function leerHistorialMeta(
  plataforma: "instagram" | "messenger",
  despues?: string,
  porPagina = 10,
): Promise<{ conversaciones: ConvHistorial[]; siguiente?: string }> {
  const token = await pageToken();
  const negocio = await idsDelNegocio(token);
  const campos =
    "participants,messages.limit(80){message,created_time,from,attachments{image_data{url},video_data{url},file_url,name}}";
  const url =
    `${GRAPH}/${PAGE_ID}/conversations?platform=${plataforma}&limit=${porPagina}` +
    `&fields=${encodeURIComponent(campos)}&access_token=${encodeURIComponent(token)}` +
    (despues ? `&after=${encodeURIComponent(despues)}` : "");
  const r = await fetch(url);
  const d = (await r.json()) as { data?: GraphConv[]; paging?: { cursors?: { after?: string }; next?: string }; error?: { message?: string } };
  if (!r.ok || d.error) throw new Error("conversaciones " + plataforma + ": " + (d.error?.message || r.status));
  const conversaciones: ConvHistorial[] = [];
  for (const c of d.data || []) {
    const cliente = (c.participants?.data || []).find((p) => !negocio.has(p.id));
    if (!cliente) continue;
    const mensajes: MsgHistorial[] = [];
    for (const m of [...(c.messages?.data || [])].reverse()) {
      const a = m.attachments?.data?.[0];
      const adj: MsgHistorial["adj"] = a?.image_data?.url
        ? { tipo: "imagen", url: a.image_data.url }
        : a?.video_data?.url
          ? { tipo: "video", url: a.video_data.url }
          : a?.file_url
            ? { tipo: "documento", url: a.file_url, ...(a.name ? { nombre: a.name } : {}) }
            : undefined;
      if (!m.message && !adj) continue;
      mensajes.push({
        deCliente: !!m.from?.id && !negocio.has(m.from.id),
        text: m.message || "",
        at: new Date(m.created_time).toISOString(),
        ...(adj ? { adj } : {}),
      });
    }
    conversaciones.push({
      contacto: cliente.id,
      nombre: cliente.name || (cliente.username ? "@" + cliente.username : ""),
      mensajes,
    });
  }
  return { conversaciones, siguiente: d.paging?.next ? d.paging?.cursors?.after : undefined };
}
