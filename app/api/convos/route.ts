import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getConvo, getConvosSince, addConvoMsg, markConvoRead, checkWindowAlerts, asignarConvo } from "@/lib/convos";
import { sendWhatsAppText, sendWhatsAppImage, uploadWhatsAppMedia, waConfigured, sendWhatsAppTemplate } from "@/lib/whatsapp";
import { sendMetaDM } from "@/lib/meta-send";
import { plantillaWa, paramsPlantilla, textoPlantilla } from "@/lib/plantillas-wa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireSession() {
  const c = await cookies();
  return verifySession(c.get("lr_session")?.value);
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

// Respuesta de los envíos: solo el chat que cambió (la bandeja lo mezcla).
const unChat = (c: unknown) => ({ ok: true, convos: c ? [c] : [] });

export async function POST(req: Request) {
  const ses = await requireSession();
  if (!ses) return Response.json({ error: "no_autorizado" }, { status: 403 });
  const yo = { email: ses.email, nombre: ses.name }; // queda en cada mensaje que envíe esta persona

  const ct = req.headers.get("content-type") || "";

  // Envío de imagen (multipart)
  if (ct.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const contacto = String(form.get("contacto") || "");
    const caption = String(form.get("caption") || "");
    const thumb = String(form.get("thumb") || "");
    if (!file || !contacto) return Response.json({ error: "faltan datos" }, { status: 400 });
    try {
      const canal = (await getConvo(contacto))?.canal || "whatsapp";
      if (canal !== "whatsapp") return Response.json({ error: "por ahora las fotos solo se envían por WhatsApp" }, { status: 400 });
      const buf = Buffer.from(await file.arrayBuffer());
      const mediaId = await uploadWhatsAppMedia(buf, file.type || "image/jpeg");
      await sendWhatsAppImage(contacto, mediaId, caption || undefined);
      const c = await addConvoMsg(contacto, "", "equipo", caption || "", /^data:image\/(jpeg|png|gif|webp);base64,/i.test(thumb) ? thumb : undefined, undefined, undefined, undefined, yo);
      return Response.json(unChat(c));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  }

  const b = await req.json();
  if (b.action === "send" && b.contacto && b.text) {
    try {
      const canal = (await getConvo(String(b.contacto)))?.canal || "whatsapp";
      if (canal === "whatsapp") await sendWhatsAppText(String(b.contacto), String(b.text));
      else await sendMetaDM(String(b.contacto), String(b.text));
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
      const texto = String(b.texto || "").replace(/\s+/g, " ").trim();
      if (p.campo && !texto) return Response.json({ error: `escribe: ${p.campo.etiqueta.toLowerCase()}` }, { status: 400 });
      const params = paramsPlantilla(p, nombre, texto);
      const textoChat = textoPlantilla(p, nombre, params[1] || "");
      await sendWhatsAppTemplate(String(b.contacto), p.nombre, params);
      const c = await addConvoMsg(String(b.contacto), "", "equipo", textoChat, undefined, undefined, undefined, undefined, yo);
      return Response.json(unChat(c));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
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
