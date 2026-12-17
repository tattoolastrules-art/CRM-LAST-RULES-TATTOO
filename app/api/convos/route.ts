import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getConvo, getConvosSince, addConvoMsg, markConvoRead, checkWindowAlerts, asignarConvo, actualizarChat, type Convo } from "@/lib/convos";
import { getLeads, updateLead } from "@/lib/leads";
import { sendWhatsAppText, sendWhatsAppImage, sendWhatsAppMedia, uploadWhatsAppMedia, waConfigured, sendWhatsAppTemplate } from "@/lib/whatsapp";
import { randomUUID } from "node:crypto";
import { subirArchivo, urlFirmada } from "@/lib/archivo";
import { sendMetaDM, sendMetaAttachment } from "@/lib/meta-send";
import { plantillaWa, paramsPlantilla, textoPlantilla, campoFaltante } from "@/lib/plantillas-wa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireSession() {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  return s && s.role !== "tatuador" ? s : null; // el rol «tatuador» solo ve la Agenda, no los chats
}

// ?since=<ISO> → solo los chats que cambiaron desde esa marca (la bandeja la
// guarda y la manda en cada consulta). Sin since: todos.
export async function GET(req: Request) {
  if (!(await requireSession())) return Response.json({ error: "no_autorizado" }, { status: 403 });
  // el polling del inbox también dispara la revisión de ventanas de 24h (máx. cada 10 min)
  await checkWindowAlerts().catch(() => {});
  const since = new URL(req.url).searchParams.get("since") || undefined;
  const { convos, now } = await getConvosSince(since);
  return Response.json({ convos, now, full: !since, waReady: waConfigured() });
}

// Horas desde el último mensaje del cliente (para las ventanas de Meta).
// Sin mensajes del cliente guardados: se toma el chat como viejo si su última actividad lo es.
function horasDesdeCliente(c: Convo | null | undefined): number | undefined {
  if (!c) return undefined;
  const delCliente = (c.messages || []).filter((m) => m.sender === "coleccionista");
  const ultimo = delCliente[delCliente.length - 1]?.at || c.lastAt;
  if (!ultimo) return undefined;
  return (Date.now() - new Date(ultimo).getTime()) / 3_600_000;
}

// El lead de Reservas (mismo contacto y canal) refleja el estado del chat.
async function sincronizarLead(c: Convo) {
  const leads = await getLeads();
  const lead = leads.find((l) => l.contacto === c.id && l.origen === c.canal);
  if (!lead) return;
  const estado =
    c.bandeja === "descartado" || c.etapa === "perdido" ? "descartado"
    // «cerrado» en Reservas activa los mensajes automáticos de cuidados (lib/followups.ts)
    : c.etapa === "seguimiento_post" ? "cerrado"
    : ["asesoria", "agendando", "abono", "cerrado"].includes(c.etapa || "") ? "agendado"
    : ["calificando", "cotizado", "seguimiento_interes"].includes(c.etapa || "") ? "contactado"
    : lead.estado;
  const f = c.ficha || {};
  await updateLead(lead.id, {
    estado,
    ...(f.presupuesto ? { presupuesto: f.presupuesto } : {}),
    ...(f.maestro ? { maestro: f.maestro } : {}),
    ...(f.fechaCita ? { fechaCita: f.fechaCita } : {}),
    ...(f.notas ? { notas: f.notas } : {}),
  });
}

// Respuesta de los envíos: solo el chat que cambió (la bandeja lo mezcla).
const unChat = (c: unknown) => ({ ok: true, convos: c ? [c] : [] });

export async function POST(req: Request) {
  const ses = await requireSession();
  if (!ses) return Response.json({ error: "no_autorizado" }, { status: 403 });
  const yo = { email: ses.email, nombre: ses.name }; // queda en cada mensaje que envíe esta persona

  const ct = req.headers.get("content-type") || "";

  // Envío de archivo (multipart): foto, nota de voz/audio, video o PDF, por WhatsApp, Instagram o Messenger
  if (ct.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const contacto = String(form.get("contacto") || "");
    const caption = String(form.get("caption") || "");
    const thumb = String(form.get("thumb") || "");
    if (!file || !contacto) return Response.json({ error: "faltan datos" }, { status: 400 });
    try {
      const convo = await getConvo(contacto);
      const canal = convo?.canal || "whatsapp";
      const mime = (file.type || "application/octet-stream").split(";")[0].trim().toLowerCase();
      const tipo = mime.startsWith("image/") ? "image" : mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : "document";
      const buf = Buffer.from(await file.arrayBuffer());
      const ext = ({ "audio/mp4": "m4a", "audio/aac": "aac", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/webm": "webm", "audio/wav": "wav", "video/mp4": "mp4", "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" } as Record<string, string>)[mime] || "bin";
      const nombre = tipo === "document" ? (file.name || `archivo.${ext}`) : tipo === "image" ? "foto.jpg" : `${tipo === "audio" ? "nota" : "video"}.${ext}`;
      const adjTipo = { image: "imagen", audio: "audio", video: "video", document: "documento" }[tipo] as "imagen" | "audio" | "video" | "documento";
      let img: string | undefined;
      let adj: { tipo: typeof adjTipo; url: string; nombre?: string } | undefined;

      if (canal === "whatsapp") {
        const mediaId = await uploadWhatsAppMedia(buf, mime, nombre);
        if (tipo === "image") await sendWhatsAppImage(contacto, mediaId, caption || undefined);
        else await sendWhatsAppMedia(contacto, tipo, mediaId, { caption: caption || undefined, filename: nombre });
        if (tipo === "image") img = /^data:image\/(jpeg|png|gif|webp);base64,/i.test(thumb) ? thumb : undefined;
        else {
          await subirArchivo(`wa/${mediaId}`, buf, mime).catch(() => false); // copia para verlo en el chat siempre
          adj = { tipo: adjTipo, url: `/api/media/wa/${mediaId}`, ...(tipo === "document" ? { nombre } : {}) };
        }
      } else {
        // Instagram / Messenger: Meta baja el archivo desde un enlace temporal de nuestro archivo
        if (tipo === "audio" && !/^audio\/(mp4|aac|x-m4a|m4a|wav|x-wav|wave)$/.test(mime))
          return Response.json({ error: "Instagram solo acepta audios .m4a, .aac o .wav. Graba la nota de voz desde el micrófono del chat o adjunta un audio en esos formatos." }, { status: 400 });
        const id = randomUUID();
        if (!(await subirArchivo(`ext/${id}`, buf, mime))) return Response.json({ error: "No se pudo guardar el archivo para enviarlo (revisa el almacenamiento)" }, { status: 500 });
        const enlace = await urlFirmada(`ext/${id}`);
        if (!enlace) return Response.json({ error: "No se pudo preparar el enlace del archivo" }, { status: 500 });
        await sendMetaAttachment(contacto, tipo === "document" ? "file" : tipo, enlace, horasDesdeCliente(convo));
        adj = { tipo: adjTipo, url: `/api/media/s/${id}`, ...(tipo === "document" ? { nombre } : {}) };
        if (caption) await sendMetaDM(contacto, caption, horasDesdeCliente(convo));
      }
      const c = await addConvoMsg(contacto, "", "equipo", caption || "", img, canal, adj, undefined, yo);
      return Response.json(unChat(c));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  }

  const b = await req.json();
  if (b.action === "send" && b.contacto && b.text) {
    try {
      const convo = await getConvo(String(b.contacto));
      const canal = convo?.canal || "whatsapp";
      if (canal === "whatsapp") await sendWhatsAppText(String(b.contacto), String(b.text));
      else await sendMetaDM(String(b.contacto), String(b.text), horasDesdeCliente(convo));
      const c = await addConvoMsg(String(b.contacto), "", "equipo", String(b.text), undefined, canal, undefined, undefined, yo);
      return Response.json(unChat(c));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  }
  // Envío de PLANTILLA aprobada (única forma de escribir con la ventana de 24h cerrada)
  if (b.action === "template" && b.contacto && b.template) {
    try {
      const convo = await getConvo(String(b.contacto));
      if ((convo?.canal || "whatsapp") !== "whatsapp") {
        return Response.json({ error: "las plantillas solo existen en WhatsApp" }, { status: 400 });
      }
      const nombre = (convo?.nombre || "").split(" ")[0] || "🖤";
      const p = plantillaWa(String(b.template));
      if (!p) return Response.json({ error: "plantilla desconocida" }, { status: 400 });
      // textos: uno por campo ({{2}}, {{3}}…). «texto» suelto queda por compatibilidad.
      const extras: string[] = Array.isArray(b.textos) ? b.textos.map((t: unknown) => String(t ?? "")) : [String(b.texto || "")];
      const falta = campoFaltante(p, extras);
      if (falta) return Response.json({ error: `escribe: ${falta.etiqueta.toLowerCase()}` }, { status: 400 });
      const params = paramsPlantilla(p, nombre, extras);
      const textoChat = textoPlantilla(p, nombre, params.slice(1));
      await sendWhatsAppTemplate(String(b.contacto), p.nombre, params);
      const c = await addConvoMsg(String(b.contacto), "", "equipo", textoChat, undefined, undefined, undefined, undefined, yo);
      return Response.json(unChat(c));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  }
  // Etapa, temperatura, archivar / descartar y ficha del cliente.
  if (b.action === "ficha" && b.contacto) {
    try {
      const c = await actualizarChat(String(b.contacto), {
        etapa: b.etapa, temperatura: b.temperatura, bandeja: b.bandeja, motivo: b.motivo, ficha: b.ficha,
      }, ses.name || ses.email);
      if (!c) return Response.json({ error: "chat no encontrado" }, { status: 404 });
      // el lead del CRM (Reservas) sigue al chat: estado y datos clave de la ficha
      await sincronizarLead(c).catch(() => {});
      return Response.json(unChat(c));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 400 });
    }
  }
  // Tomar / soltar el chat. Soltar el de otra persona solo lo puede un administrador.
  if ((b.action === "tomar" || b.action === "soltar") && b.contacto) {
    const actual = await getConvo(String(b.contacto));
    if (!actual) return Response.json({ error: "chat no encontrado" }, { status: 404 });
    if (b.action === "soltar" && actual.asignado && actual.asignado.email !== ses.email && ses.role !== "admin") {
      return Response.json({ error: "Solo quien lo atiende o un administrador puede soltarlo" }, { status: 403 });
    }
    const c = await asignarConvo(String(b.contacto), b.action === "tomar" ? yo : null);
    return Response.json(unChat(c));
  }
  if (b.action === "read" && b.id) {
    await markConvoRead(String(b.id));
    return Response.json({ ok: true });
  }
  return Response.json({ error: "acción inválida" }, { status: 400 });
}
