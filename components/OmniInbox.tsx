"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { ArrowLeft } from "lucide-react";
import {
  Search,
  Smile,
  Paperclip,
  Mic,
  CalendarPlus,
  Square,
  FileText,
  Send,
  Sparkles,
  Camera,
  ThumbsUp,
  MessageCircleMore,
  Archive,
  ArchiveRestore,
  Ban,
  ClipboardList,
  X,
} from "lucide-react";
import AgendarCita from "./AgendarCita";
import type { Conversation, Channel, Message } from "@/lib/types";
import { PLANTILLAS_WA, plantillaWa, textoPlantilla, campoFaltante } from "@/lib/plantillas-wa";
import {
  ETAPAS, TEMPERATURAS, MOTIVOS_DESCARTE, CAMPOS_FICHA, etapaDe, temperaturaDe,
  type Temperatura, type Bandeja, type FichaCliente, type CambioChat,
} from "@/lib/ficha-chat";

type EstadoTpl = { status: string; motivo?: string };
const ESTADO_TPL: Record<string, [string, string]> = {
  APPROVED: ["Aprobada", "text-[#00a884]"],
  PENDING: ["En revisión", "text-[#f5a623]"],
  IN_APPEAL: ["En revisión", "text-[#f5a623]"],
  REJECTED: ["Rechazada", "text-[#ef6a6a]"],
  PAUSED: ["Pausada", "text-[#ef6a6a]"],
  DISABLED: ["Desactivada", "text-[#ef6a6a]"],
  NO_CREADA: ["Sin enviar a Meta", "text-[#8696a0]"],
  DESCONOCIDA: ["No se pudo leer el estado", "text-[#8696a0]"],
};

type Item = Conversation & {
  real?: boolean;
  temperatura?: Temperatura;
  bandeja?: Bandeja;
  motivoDescarte?: string;
  ficha?: FichaCliente;
  historial?: CambioChat[];
};
const EMOJIS = ["🖤", "🤍", "✨", "👑", "😊", "🙌", "🔥", "🙏"];

// Reduce la imagen en el navegador antes de enviarla por WhatsApp
async function resizeImage(file: File, maxDim = 1600, quality = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width, h = img.height;
      if (w > maxDim || h > maxDim) { const r = Math.min(maxDim / w, maxDim / h); w = Math.round(w * r); h = Math.round(h * r); }
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no ctx"));
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", quality);
    };
    img.onerror = () => reject(new Error("img error"));
    img.src = URL.createObjectURL(file);
  });
}

type AdjuntoT = { tipo: "imagen" | "video" | "audio" | "documento" | "sticker" | "enlace"; url: string; nombre?: string };

// Botón para descargar un archivo del chat (solo los que guarda el CRM: /api/media/…).
function Descargar({ url }: { url?: string }) {
  if (!url || !url.startsWith("/api/media/")) return null;
  return (
    <a href={url + (url.includes("?") ? "&" : "?") + "d=1"} download
      className="mb-1 mr-2 inline-flex items-center gap-1 rounded bg-black/25 px-2 py-0.5 text-[11px] text-[#53bdeb] hover:underline">
      ⬇ Descargar
    </a>
  );
}

// Muestra el adjunto de un mensaje (con su botón de descarga).
function Adjunto({ adj }: { adj?: AdjuntoT }) {
  if (!adj?.url) return null;
  return (
    <>
      <AdjuntoVista adj={adj} />
      {adj.tipo !== "enlace" && <Descargar url={adj.url} />}
    </>
  );
}

// Foto, sticker, video, nota de voz, PDF/archivo o enlace.
function AdjuntoVista({ adj }: { adj?: AdjuntoT }) {
  const [falla, setFalla] = useState(false);
  if (!adj?.url) return null;
  const abrir = () => window.open(adj.url, "_blank", "noopener");
  const link = "mb-1 flex items-center gap-1.5 rounded-md bg-black/25 px-2.5 py-2 text-[13px] text-[#53bdeb] underline-offset-2 hover:underline";
  if (falla) {
    return <a href={adj.url} target="_blank" rel="noopener noreferrer" className={link}>📎 Abrir archivo</a>;
  }
  if (adj.tipo === "imagen" || adj.tipo === "sticker") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={adj.url} alt={adj.tipo} loading="lazy" onError={() => setFalla(true)} onClick={abrir}
        className={adj.tipo === "sticker" ? "mb-1 h-28 w-28 cursor-pointer object-contain" : "mb-1 max-h-56 w-full cursor-pointer rounded-md object-cover"} />
    );
  }
  if (adj.tipo === "video") {
    return <video src={adj.url} controls preload="metadata" playsInline onError={() => setFalla(true)} className="mb-1 max-h-64 w-full rounded-md bg-black" />;
  }
  if (adj.tipo === "audio") {
    return <audio src={adj.url} controls preload="none" onError={() => setFalla(true)} className="mb-1 w-60 max-w-full" />;
  }
  if (adj.tipo === "documento") {
    return (
      <a href={adj.url} target="_blank" rel="noopener noreferrer" className={link}>
        📄 <span className="truncate">{adj.nombre || "Documento"}</span>
      </a>
    );
  }
  return (
    <a href={adj.url} target="_blank" rel="noopener noreferrer" className={link}>
      🔗 <span className="truncate">{adj.nombre || adj.url}</span>
    </a>
  );
}

// Texto del mensaje con los enlaces (http/https/www) clicables.
function TextoConEnlaces({ texto }: { texto: string }) {
  if (!texto) return null;
  const partes = texto.split(/((?:https?:\/\/|www\.)[^\s<>"]+)/gi);
  return (
    <>
      {partes.map((p, i) =>
        /^(https?:\/\/|www\.)/i.test(p) ? (
          <a key={i} href={p.startsWith("www.") ? "https://" + p : p} target="_blank" rel="noopener noreferrer"
            className="break-all text-[#53bdeb] underline">{p}</a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function mapReal(list: Array<Record<string, unknown>>): Item[] {
  return list.map((c) => ({
    id: "r:" + c.id,
    contact: { name: (c.nombre as string) || (c.id as string), avatarHue: c.canal === "instagram" ? 330 : c.canal === "facebook" ? 215 : 150 },
    channel: ((c.canal as Channel) || "whatsapp") as Channel,
    stage: (c.etapa as Conversation["stage"]) || "nuevo",
    temperatura: (c.temperatura as Temperatura) || undefined,
    bandeja: (c.bandeja as Bandeja) || undefined,
    motivoDescarte: (c.motivoDescarte as string) || undefined,
    ficha: (c.ficha as FichaCliente) || undefined,
    historial: (c.historial as CambioChat[]) || undefined,
    idea: ((c.ficha as FichaCliente | undefined)?.idea) || "",
    unread: !!c.unread,
    lastAt: c.lastAt as string,
    fuente: (c.fuente as string) || undefined,
    asignado: (c.asignado as Conversation["asignado"]) || undefined,
    messages: ((c.messages as Array<Record<string, string>>) || []).map((m) => ({
      id: m.id,
      at: m.at,
      text: m.text,
      img: m.img,
      adj: (m as unknown as { adj?: unknown }).adj,
      por: m.por || undefined,
      sender: m.sender === "coleccionista" ? "coleccionista" : m.sender === "equipo" ? "maestro" : "lana",
    })),
    real: true,
  })) as unknown as Item[];
}
import { CHANNEL_LABELS } from "@/lib/types";
import { CHANNEL_COLOR } from "@/lib/brand";

function chIcon(ch: Channel, size = 12) {
  if (ch === "instagram") return <Camera size={size} />;
  if (ch === "facebook") return <ThumbsUp size={size} />;
  return <MessageCircleMore size={size} />;
}

function timeOf(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
}

// Comentario de IG/FB registrado por el webhook (bandeja Comentarios)
interface CommentRow {
  id: string;
  platform: "instagram" | "facebook";
  from: string;
  text: string;
  at: string;
  replied?: { text: string; at: string };
  liked?: boolean;
  hidden?: boolean;
  dmSent?: boolean;
}

// Ventana de 24h: cuánto queda para poder responder libre (desde el último mensaje del cliente)
function ventanaDe(c?: Item): { abierta: boolean; horas: number; horasDesde: number } | null {
  if (!c?.real) return null;
  const lastIn = [...c.messages].reverse().find((m) => m.sender === "coleccionista");
  if (!lastIn) return null;
  const horasDesde = (Date.now() - +new Date(lastIn.at)) / 3600e3;
  const rest = 24 - horasDesde;
  return { abierta: rest > 0, horas: Math.max(0, rest), horasDesde };
}

export default function OmniInbox() {
  const [convos, setConvos] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [chFilter, setChFilter] = useState<Channel | "all">("all");
  const [mobileChat, setMobileChat] = useState(false); // en celular: lista ↔ chat
  const [vista, setVista] = useState<Bandeja>("activo"); // Chats / Archivados / Descartados
  const [tempFiltro, setTempFiltro] = useState<Temperatura | "">("");
  const [fichaOpen, setFichaOpen] = useState(false);
  const [fichaDraft, setFichaDraft] = useState<FichaCliente>({});
  const [descOpen, setDescOpen] = useState(false);
  const [motivo, setMotivo] = useState("");
  const draftRef = useRef<HTMLTextAreaElement>(null);
  // la caja crece con el texto (también al pegar) hasta ~6 líneas; luego hace scroll
  useEffect(() => {
    const el = draftRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [draft]);
  const [real, setReal] = useState<Item[]>([]);
  const [sending, setSending] = useState(false);
  const [agendando, setAgendando] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplKind, setTplKind] = useState("lr_seguimiento");
  const [tplTexts, setTplTexts] = useState<string[]>([]); // uno por campo de la plantilla
  const [tplEstados, setTplEstados] = useState<Record<string, EstadoTpl>>({});
  const [tplAdmin, setTplAdmin] = useState(false);
  const [tplAviso, setTplAviso] = useState("");
  const [yo, setYo] = useState<{ email: string; name: string; role: string } | null>(null);
  useEffect(() => {
    fetch("/api/auth").then((r) => r.json()).then((d) => d.user && setYo(d.user)).catch(() => {});
  }, []);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [showComments, setShowComments] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [cBusy, setCBusy] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Conversaciones REALES: se guardan aquí y cada consulta trae SOLO lo que cambió
  // (?since=…). Antes se bajaba todo cada 20 s y eso agotó la base de datos.
  const rawRef = useRef<Map<string, Record<string, unknown>>>(new Map());
  const sinceRef = useRef<string>("");
  const mergeRaw = useCallback((list: Array<Record<string, unknown>>, full = false) => {
    if (full) rawRef.current = new Map();
    for (const c of list) rawRef.current.set(String(c.id), c);
    const todos = [...rawRef.current.values()].sort((a, b) => +new Date(String(b.lastAt)) - +new Date(String(a.lastAt)));
    setReal(mapReal(todos));
  }, []);

  useEffect(() => {
    let on = true;
    async function loadReal() {
      // con la pestaña oculta no se consulta nada (ahorra datos); al volver, se pone al día
      if (document.visibilityState === "hidden") return;
      // cada bandeja carga por su lado: si /api/convos falla, los comentarios igual llegan
      try {
        const q = sinceRef.current ? "?since=" + encodeURIComponent(sinceRef.current) : "";
        const r = await fetch("/api/convos" + q);
        if (r.ok) {
          const d = await r.json();
          if (on) {
            mergeRaw(d.convos || [], !!d.full);
            if (d.now) sinceRef.current = d.now;
          }
        }
      } catch {}
      try {
        const r = await fetch("/api/comments");
        if (r.ok) {
          const d = await r.json();
          if (on) setComments(d.comments || []);
        }
      } catch {}
    }
    loadReal();
    const t = setInterval(loadReal, 20000);
    const alVolver = () => { if (document.visibilityState === "visible") loadReal(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { on = false; clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, [mergeRaw]);

  const all: Item[] = [...real, ...(convos as Item[])];
  const bandejaDe = (c: Item): Bandeja => (c.real ? c.bandeja || "activo" : "activo");
  const selected = all.find((c) => c.id === selectedId) ?? all.find((c) => bandejaDe(c) === vista);

  const TABS: { id: Channel | "all"; label: string }[] = [
    { id: "all", label: "Todos" },
    { id: "whatsapp", label: "WhatsApp" },
    { id: "instagram", label: "Instagram" },
    { id: "facebook", label: "Facebook" },
  ];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selected?.messages.length, selectedId]);

  const cuenta = (b: Bandeja) => all.filter((c) => bandejaDe(c) === b).length;
  const list = all
    .filter((c) => bandejaDe(c) === vista)
    .filter((c) => (tempFiltro ? c.temperatura === tempFiltro : true))
    .filter((c) => (chFilter === "all" ? true : c.channel === chFilter))
    .filter((c) =>
      query
        ? c.contact.name.toLowerCase().includes(query.toLowerCase())
        : true,
    )
    .sort((a, b) => +new Date(b.lastAt) - +new Date(a.lastAt));

  function pick(c: Item) {
    setSelectedId(c.id);
    setMobileChat(true);
    setFichaOpen(false);
    setDescOpen(false);
    setMotivo("");
    if (c.real && c.unread) {
      setReal((prev) => prev.map((x) => (x.id === c.id ? { ...x, unread: false } : x)));
      fetch("/api/convos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read", id: c.id.slice(2) }) }).catch(() => {});
    }
  }

  function send(text: string) {
    if (!text.trim() || !selected) return;
    const now = new Date().toISOString();

    if (selected.real) {
      // Envío REAL por WhatsApp (optimista: si falla, se retira el mensaje y se restaura el borrador)
      const contacto = selected.id.slice(2);
      const enviado = text.trim();
      const msg: Message = { id: `m_${Date.now()}`, sender: "maestro", text: enviado, at: now };
      const deshacer = () =>
        setReal((prev) => prev.map((c) => (c.id === selected.id ? { ...c, messages: c.messages.filter((m) => m.id !== msg.id) } : c)));
      setReal((prev) => prev.map((c) => (c.id === selected.id ? { ...c, messages: [...c.messages, msg], lastAt: now } : c)));
      setDraft("");
      setSending(true);
      fetch("/api/convos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "send", contacto, text: enviado }) })
        .then(async (r) => {
          const d = await r.json().catch(() => ({} as { error?: string; convos?: unknown[] }));
          if (!r.ok) {
            deshacer();
            setDraft(enviado);
            alert(d.error || "No se pudo enviar por WhatsApp");
          } else if (d.convos) {
            mergeRaw(d.convos as Array<Record<string, unknown>>); // el estado del servidor manda
          }
        })
        .catch(() => { deshacer(); setDraft(enviado); alert("Error de conexión"); })
        .finally(() => setSending(false));
      return;
    }

    const msg: Message = { id: `m_${Date.now()}`, sender: "lana", text: text.trim(), at: now };
    setConvos((prev) =>
      prev.map((c) =>
        c.id === selectedId
          ? { ...c, messages: [...c.messages, msg], unread: false, lastAt: now }
          : c,
      ),
    );
    setDraft("");
  }

  function commentAction(id: string, action: "reply" | "like" | "hide", extra?: { text?: string; hide?: boolean }) {
    if (cBusy) return;
    setCBusy(id + action);
    fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id, ...extra }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) alert(d.error || "No se pudo");
        else {
          if (d.comments) setComments(d.comments);
          if (action === "reply") setReplyDrafts((p) => ({ ...p, [id]: "" }));
        }
      })
      .catch(() => alert("Error de conexión"))
      .finally(() => setCBusy(""));
  }

  // Tomar o soltar el chat seleccionado (queda a nombre de quien lo atiende)
  function asignar(accion: "tomar" | "soltar") {
    if (!selected?.real) return;
    const a = selected.asignado;
    if (accion === "tomar" && a && a.email !== yo?.email && !confirm(`${a.nombre} está atendiendo este chat. ¿Quieres tomarlo tú?`)) return;
    fetch("/api/convos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: accion, contacto: selected.id.slice(2) }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) alert(d.error || "No se pudo");
        else if (d.convos) mergeRaw(d.convos);
      })
      .catch(() => alert("Error de conexión"));
  }

  // Etapa, temperatura, archivar / descartar y ficha del chat seleccionado
  function actualizar(patch: Record<string, unknown>, despues?: () => void) {
    if (!selected?.real) return;
    fetch("/api/convos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ficha", contacto: selected.id.slice(2), ...patch }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) alert(d.error || "No se pudo guardar");
        else {
          if (d.convos) mergeRaw(d.convos);
          despues?.();
        }
      })
      .catch(() => alert("Error de conexión"));
  }
  function abrirFicha() {
    setFichaDraft(selected?.ficha || {});
    setFichaOpen(true);
  }
  // Al archivar o descartar, el chat sale de la cola: en celular se vuelve a la lista
  function sacarDeLaCola(patch: Record<string, unknown>) {
    actualizar(patch, () => {
      setDescOpen(false);
      setMotivo("");
      setFichaOpen(false);
      setSelectedId("");
      setMobileChat(false);
    });
  }

  function cargarPlantillas() {
    fetch("/api/plantillas")
      .then((r) => r.json())
      .then((d) => {
        if (!d.plantillas) return;
        setTplAdmin(!!d.admin);
        setTplEstados(Object.fromEntries(d.plantillas.map((p: EstadoTpl & { nombre: string }) => [p.nombre, p])));
        if (d.error) setTplAviso("No se pudo leer el estado en Meta: " + d.error);
      })
      .catch(() => {});
  }

  function enviarPlantillasAMeta() {
    if (!confirm("¿Mandar a revisión de Meta las plantillas que faltan? Meta las aprueba en minutos u horas.")) return;
    setTplAviso("Enviando a Meta…");
    fetch("/api/plantillas", { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        const res: { nombre: string; ok: boolean; detalle: string }[] = d.resultado || [];
        const malas = res.filter((x) => !x.ok);
        setTplAviso(
          d.error ||
            (res.length === 0
              ? "Todas las plantillas ya estaban en Meta."
              : `${res.length - malas.length} enviadas a revisión.` +
                (malas.length ? " Con problema: " + malas.map((x) => `${x.nombre} (${x.detalle})`).join("; ") : "")),
        );
        cargarPlantillas();
      })
      .catch(() => setTplAviso("Error de conexión"));
  }

  function sendTemplate() {
    const tpl = plantillaWa(tplKind);
    if (!selected?.real || !tpl || campoFaltante(tpl, tplTexts) || sending) return;
    const contacto = selected.id.slice(2);
    setSending(true);
    fetch("/api/convos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "template", contacto, template: tplKind, textos: tplTexts.map((t) => t.trim()) }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) alert(d.error || "No se pudo enviar la plantilla");
        else {
          setTplOpen(false);
          if (d.convos) mergeRaw(d.convos);
        }
      })
      .catch(() => alert("Error de conexión"))
      .finally(() => setSending(false));
  }

  function pickFile() {
    if (!selected?.real) {
      alert("Los adjuntos funcionan en los chats REALES de WhatsApp 🖤 (este es de demostración)");
      return;
    }
    fileRef.current?.click();
  }

  // Envía un archivo ya preparado (foto, audio, video o PDF) por el chat abierto
  async function enviarArchivo(blob: Blob, nombre: string, extra: Record<string, string> = {}) {
    if (!selected?.real) return;
    setSending(true);
    try {
      const fd = new FormData();
      fd.append("file", blob, nombre);
      fd.append("contacto", selected.id.slice(2));
      for (const [k, v] of Object.entries(extra)) fd.append(k, v);
      if (draft.trim() && !blob.type.startsWith("audio/")) fd.append("caption", draft.trim());
      const r = await fetch("/api/convos", { method: "POST", body: fd });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { mergeRaw(d.convos || []); if (!blob.type.startsWith("audio/")) setDraft(""); }
      else alert(d.error || (r.status === 413 ? "El archivo es muy pesado (máximo 4 MB)" : "No se pudo enviar el archivo"));
    } catch {
      alert("No se pudo enviar el archivo. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setSending(false);
    }
  }

  // Nota de voz: graba con el micrófono y envía al soltar. Formatos que aceptan WhatsApp e Instagram (m4a / ogg).
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const grabador = useRef<{ rec: MediaRecorder; trozos: Blob[]; stream: MediaStream; cancelar: boolean; timer: ReturnType<typeof setInterval> } | null>(null);
  async function grabarVoz() {
    if (!selected?.real) {
      alert("Las notas de voz funcionan en los chats REALES (este es de demostración)");
      return;
    }
    if (grabador.current) return;
    const tipos = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/ogg;codecs=opus"];
    const mime = typeof MediaRecorder !== "undefined" ? tipos.find((m) => MediaRecorder.isTypeSupported(m)) : undefined;
    if (!mime) {
      alert("Este navegador no graba en un formato que acepte WhatsApp. Usa Chrome o Safari actualizado, o adjunta un audio con el clip 📎.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      alert("No hay permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones y vuelve a intentar.");
      return;
    }
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const trozos: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
    const timer = setInterval(() => setSegundos((s) => s + 1), 1000);
    const g = { rec, trozos, stream, cancelar: false, timer };
    grabador.current = g;
    rec.onstop = () => {
      clearInterval(g.timer);
      g.stream.getTracks().forEach((tr) => tr.stop());
      grabador.current = null;
      setGrabando(false);
      setSegundos(0);
      if (g.cancelar || !g.trozos.length) return;
      const base = mime.split(";")[0];
      enviarArchivo(new Blob(g.trozos, { type: base }), base === "audio/mp4" ? "nota.m4a" : "nota.ogg");
    };
    setSegundos(0);
    setGrabando(true);
    rec.start();
  }
  function pararVoz(cancelar = false) {
    const g = grabador.current;
    if (!g) return;
    g.cancelar = cancelar;
    if (g.rec.state !== "inactive") g.rec.stop();
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f || !selected?.real) return;
    if (!f.type.startsWith("image/")) {
      e.target.value = "";
      if (f.size > 4 * 1024 * 1024) { alert("El archivo es muy pesado: máximo 4 MB. Para un video más largo, envíalo desde la app."); return; }
      await enviarArchivo(f, f.name);
      return;
    }
    setSending(true);
    try {
      const blob = await resizeImage(f);
      // miniatura para verla en el chat del panel
      const thumbBlob = await resizeImage(f, 340, 0.6);
      const thumb: string = await new Promise((res) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result || ""));
        fr.readAsDataURL(thumbBlob);
      });
      const fd = new FormData();
      fd.append("file", blob, "foto.jpg");
      fd.append("contacto", selected.id.slice(2));
      fd.append("thumb", thumb);
      if (draft.trim()) fd.append("caption", draft.trim());
      const r = await fetch("/api/convos", { method: "POST", body: fd });
      const d = await r.json();
      if (r.ok) { mergeRaw(d.convos || []); setDraft(""); }
      else alert(d.error || "No se pudo enviar la imagen");
    } finally {
      setSending(false);
      e.target.value = "";
    }
  }

  async function suggest() {
    if (!selected) return;
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: selected.messages.map((m) => ({
            role: m.sender === "coleccionista" ? "user" : "assistant",
            content: m.text,
          })),
          context: { name: selected.contact.name, idea: selected.idea, stage: selected.stage },
        }),
      });
      const data = await res.json();
      if (res.ok && data.reply) setDraft(data.reply);
      else setDraft(data.error ? `⚠️ ${data.error}` : "");
    } catch {
      setDraft("⚠️ Error de conexión");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-full bg-[#0b141a]">
      {/* Lista de chats (estilo WhatsApp) */}
      <div className={`w-full shrink-0 flex-col border-r border-black/40 sm:w-[320px] ${mobileChat ? "hidden sm:flex" : "flex"}`}>
        <div className="bg-[#202c33] px-3 py-2.5">
          <div className="flex items-center gap-2 rounded-lg bg-[#111b21] px-3 py-1.5">
            <Search size={15} className="text-[#8696a0]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar conversación"
              className="w-full bg-transparent text-base sm:text-sm text-[#e9edef] outline-none placeholder:text-[#8696a0]"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const enVista = all.filter((c) => bandejaDe(c) === vista);
              const n = t.id === "all" ? enVista.length : enVista.filter((c) => c.channel === t.id).length;
              const active = !showComments && chFilter === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => { setChFilter(t.id); setShowComments(false); setMobileChat(false); }}
                  className={`rounded-full px-2.5 py-1 text-[11px] transition ${
                    active
                      ? "bg-[#00a884] text-[#0b141a]"
                      : "bg-[#111b21] text-[#8696a0] hover:text-[#e9edef]"
                  }`}
                >
                  {t.label} {n > 0 && <span className="opacity-70">{n}</span>}
                </button>
              );
            })}
            {(() => {
              const pend = comments.filter((c) => !c.replied && !c.hidden).length;
              return (
                <button
                  onClick={() => { const next = !showComments; setShowComments(next); setMobileChat(next); }}
                  className={`rounded-full px-2.5 py-1 text-[11px] transition ${
                    showComments
                      ? "bg-gold text-navy"
                      : "bg-[#111b21] text-[#8696a0] hover:text-[#e9edef]"
                  }`}
                >
                  Comentarios {pend > 0 && <span className={showComments ? "opacity-70" : "text-gold"}>{pend}</span>}
                </button>
              );
            })()}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {([
              ["activo", "Chats"],
              ["archivado", "Archivados"],
              ["descartado", "Descartados"],
            ] as [Bandeja, string][]).map(([b, label]) => (
              <button
                key={b}
                onClick={() => { setVista(b); setShowComments(false); setMobileChat(false); }}
                className={`rounded-md px-2 py-1 text-[11px] transition ${vista === b ? "bg-[#2a3942] text-[#e9edef]" : "text-[#8696a0] hover:text-[#e9edef]"}`}
              >
                {label} <span className="opacity-60">{cuenta(b)}</span>
              </button>
            ))}
            <span className="ml-auto flex gap-0.5">
              {TEMPERATURAS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTempFiltro((v) => (v === t.id ? "" : t.id))}
                  title={"Ver solo " + t.label.toLowerCase()}
                  className={`rounded-md px-1 py-0.5 text-sm transition ${tempFiltro === t.id ? "bg-[#2a3942]" : tempFiltro ? "opacity-40" : ""}`}
                >
                  {t.emoji}
                </button>
              ))}
            </span>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {list.length === 0 && (
            <div className="px-6 py-10 text-center text-xs text-[#8696a0]">
              {vista === "archivado"
                ? "No hay chats archivados. Un chat archivado vuelve solo a la cola si el cliente escribe."
                : vista === "descartado"
                ? "No hay descartados. Los que descartes (no aplica, spam…) quedan aquí y no vuelven a la cola."
                : tempFiltro ? "Ningún chat con esa temperatura." : "Sin chats en la cola 🖤"}
            </div>
          )}
          {list.map((c) => {
            const last = c.messages[c.messages.length - 1];
            const active = c.id === selectedId;
            return (
              <button
                key={c.id}
                onClick={() => pick(c)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition ${
                  active ? "bg-[#2a3942]" : "hover:bg-[#202c33]"
                }`}
              >
                <div
                  className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-[#0b141a]"
                  style={{ background: `hsl(${c.contact.avatarHue ?? 40} 50% 62%)` }}
                >
                  {c.contact.name.replace("@", "").slice(0, 2).toUpperCase()}
                  <span
                    className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#0b141a]"
                    style={{ background: CHANNEL_COLOR[c.channel], color: "#fff" }}
                  >
                    {chIcon(c.channel, 8)}
                  </span>
                </div>
                <div className="min-w-0 flex-1 border-b border-white/5 pb-2.5">
                  <div className="flex items-center justify-between">
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-[#e9edef]">
                      <span className="truncate">{c.contact.name}</span>
                      {(c as Item).real && (
                        <span className="shrink-0 rounded bg-[#00a884]/20 px-1 py-0.5 text-[8px] font-bold tracking-wide text-[#00a884]">EN VIVO</span>
                      )}
                    </span>
                    <span className="text-[10px] text-[#8696a0]">
                      {timeOf(c.lastAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-[#8696a0]">
                      {temperaturaDe(c.temperatura) && <span className="mr-1">{temperaturaDe(c.temperatura)!.emoji}</span>}
                      {last?.sender !== "coleccionista" && "✓ "}
                      {last?.text}
                    </span>
                    {c.real && c.stage !== "nuevo" && etapaDe(c.stage) && (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px]"
                        style={{ background: etapaDe(c.stage)!.color + "26", color: etapaDe(c.stage)!.color }}
                      >
                        {etapaDe(c.stage)!.corto || etapaDe(c.stage)!.label.split(" ")[0]}
                      </span>
                    )}
                    {vista === "descartado" && c.motivoDescarte && (
                      <span className="max-w-[90px] shrink-0 truncate rounded-full bg-[#ef6a6a]/15 px-1.5 py-0.5 text-[9px] text-[#ef6a6a]">
                        {c.motivoDescarte}
                      </span>
                    )}
                    {c.asignado && (
                      <span
                        title={"Lo atiende " + c.asignado.nombre}
                        className={`max-w-[80px] shrink-0 truncate rounded-full px-1.5 py-0.5 text-[9px] ${c.asignado.email === yo?.email ? "bg-[#00a884]/20 text-[#00a884]" : "bg-[#f5a623]/15 text-[#f5a623]"}`}
                      >
                        👤 {c.asignado.email === yo?.email ? "Tú" : c.asignado.nombre.split(" ")[0]}
                      </span>
                    )}
                    {c.unread && (
                      <span className="h-4 min-w-4 rounded-full bg-[#00a884] px-1 text-center text-[10px] font-bold text-[#0b141a]">
                        1
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversación (estilo WhatsApp) */}
      <div
        className={`min-w-0 flex-1 flex-col ${mobileChat ? "flex" : "hidden sm:flex"}`}
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.015) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      >
        {showComments ? (
          <>
            <div className="flex items-center gap-3 bg-[#202c33] px-4 py-3">
              <button onClick={() => { setShowComments(false); setMobileChat(false); }} className="-ml-1 text-[#8696a0] hover:text-[#e9edef] sm:hidden" aria-label="Volver">
                <ArrowLeft size={20} />
              </button>
              <div className="flex-1">
                <div className="text-sm font-medium text-[#e9edef]">Comentarios · Instagram y Facebook</div>
                <div className="text-[11px] text-[#8696a0]">
                  Con NOVA encendida, Ana responde sola en público y envía DM automático 💬 si el comentario muestra
                  interés. El like solo existe en Facebook y &ldquo;Ocultar&rdquo; lo esconde para todos menos para el autor.
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="mx-auto w-full max-w-2xl space-y-3">
                {comments.length === 0 && (
                  <div className="py-12 text-center text-sm text-[#8696a0]">
                    Aún no hay comentarios. Cuando comenten una publicación aparecerán aquí con su notificación 🖤
                  </div>
                )}
                {comments.map((c) => (
                  <div key={c.id} className={`rounded-xl bg-[#202c33] p-3.5 ${c.hidden ? "opacity-60" : ""}`}>
                    <div className="mb-1.5 flex items-center gap-2 text-xs" style={{ color: CHANNEL_COLOR[c.platform] }}>
                      {chIcon(c.platform, 13)}
                      <span className="text-[13px] font-medium text-[#e9edef]">{c.from || "(sin nombre)"}</span>
                      <span className="text-[#8696a0]">{CHANNEL_LABELS[c.platform]}</span>
                      <span className="ml-auto text-[11px] text-[#8696a0]">{timeOf(c.at)}</span>
                    </div>
                    <div className="text-[15px] leading-snug text-[#e9edef]">{c.text}</div>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#8696a0]">
                      {c.liked && <span className="text-[#1877f2]">👍 con like</span>}
                      {c.dmSent && <span className="text-[#00a884]">💬 DM enviado</span>}
                      {c.hidden && <span>🙈 oculto para el público</span>}
                    </div>
                    {c.replied ? (
                      <div className="mt-2 rounded-lg border-l-2 border-[#00a884] bg-[#0b141a] px-3 py-2 text-[13px] text-[#8696a0]">
                        <span className="text-[#00a884]">Respondido en público:</span> {c.replied.text}
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          value={replyDrafts[c.id] || ""}
                          onChange={(e) => setReplyDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === "Enter") commentAction(c.id, "reply", { text: (replyDrafts[c.id] || "").trim() }); }}
                          placeholder={c.hidden ? "Para responder primero dale Mostrar…" : "Responder en público…"}
                          disabled={c.hidden}
                          className="min-w-0 flex-1 rounded-lg bg-[#2a3942] px-3 py-2 text-base text-[#e9edef] outline-none placeholder:text-[#8696a0] disabled:opacity-50 sm:text-sm"
                        />
                        <button
                          onClick={() => commentAction(c.id, "reply", { text: (replyDrafts[c.id] || "").trim() })}
                          disabled={!(replyDrafts[c.id] || "").trim() || !!cBusy || c.hidden}
                          title="Responder en público"
                          className="rounded-lg bg-[#00a884] p-2 text-[#0b141a] disabled:opacity-40"
                        >
                          <Send size={15} />
                        </button>
                      </div>
                    )}
                    <div className="mt-2 flex gap-2">
                      {c.platform === "facebook" && !c.liked && (
                        <button onClick={() => commentAction(c.id, "like")} disabled={!!cBusy} className="rounded-lg bg-[#111b21] px-2.5 py-1 text-[11px] text-[#8696a0] transition hover:text-[#e9edef]">
                          👍 Me gusta
                        </button>
                      )}
                      <button onClick={() => commentAction(c.id, "hide", { hide: !c.hidden })} disabled={!!cBusy} className="rounded-lg bg-[#111b21] px-2.5 py-1 text-[11px] text-[#8696a0] transition hover:text-[#e9edef]">
                        {c.hidden ? "Mostrar" : "🙈 Ocultar"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : !selected ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <span className="text-3xl">🖤</span>
            <span className="text-sm text-[#8696a0]">Aún no hay conversaciones.</span>
            <span className="text-xs text-[#8696a0]/70">Cuando escriban por WhatsApp, Instagram o Messenger aparecerán aquí en vivo.</span>
          </div>
        ) : (<>
        {/* Header */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-[#202c33] px-4 py-2">
          <button onClick={() => setMobileChat(false)} className="-ml-1 text-[#8696a0] hover:text-[#e9edef] sm:hidden" aria-label="Volver">
            <ArrowLeft size={20} />
          </button>
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-[#0b141a]"
            style={{ background: `hsl(${selected.contact.avatarHue ?? 40} 50% 62%)` }}
          >
            {selected.contact.name.replace("@", "").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-[#e9edef]">
              {selected.contact.name}
              {selected.fuente && (
                <span
                  title={"De dónde llegó este chat: " + selected.fuente}
                  className="ml-2 inline-block max-w-[60%] truncate rounded-full bg-[#C5A059]/15 px-2 py-0.5 align-middle text-[10px] font-normal text-[#C5A059]"
                >
                  📍 {selected.fuente.replace(/ · https?:\/\/\S+/, "")}
                </span>
              )}
            </div>
            <div
              className="flex flex-wrap items-center gap-x-1 text-[11px]"
              style={{ color: CHANNEL_COLOR[selected.channel] }}
            >
              {chIcon(selected.channel, 11)} {CHANNEL_LABELS[selected.channel]}
              {selected.real && <span className="text-[#00a884]"> · en vivo</span>}
              {(() => {
                const v = ventanaDe(selected);
                if (!v) return null;
                return v.abierta ? (
                  <span className={v.horas <= 6 ? "text-[#f5a623]" : "text-[#8696a0]"}>
                    {" "}· ventana {Math.floor(v.horas)}h{v.horas <= 6 ? " ⏳" : ""}
                  </span>
                ) : (
                  <span className="text-[#ef6a6a]">
                    {selected.channel === "whatsapp"
                      ? " · ventana cerrada — usa Plantillas"
                      : v.horasDesde <= 24 * 7
                        ? " · ventana de 24 h cerrada — se envía como agente humano (hasta 7 días)"
                        : " · plazo de Meta vencido (más de 7 días) — respóndele desde la app de Instagram"}
                  </span>
                );
              })()}
              {selected.contact.city && (
                <span className="text-[#8696a0]"> · {selected.contact.city}</span>
              )}
            </div>
          </div>
          {selected.real && (() => {
            const a = selected.asignado;
            const mio = !!a && a.email === yo?.email;
            return (
              <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
                {a ? (
                  <span
                    title={`Lo atiende ${a.nombre} desde ${new Date(a.at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}`}
                    className={`max-w-[130px] truncate rounded-full px-2 py-0.5 text-[10px] ${mio ? "bg-[#00a884]/20 text-[#00a884]" : "bg-[#f5a623]/15 text-[#f5a623]"}`}
                  >
                    👤 {mio ? "Lo atiendes tú" : a.nombre}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#8696a0]">Sin asignar</span>
                )}
                {mio || (a && yo?.role === "admin") ? (
                  <button onClick={() => asignar("soltar")} className="rounded-lg border border-[#2a3942] px-2 py-1 text-[11px] text-[#8696a0] hover:text-[#e9edef]">
                    Soltar
                  </button>
                ) : null}
                {!mio && (
                  <button onClick={() => asignar("tomar")} className="rounded-lg bg-[#00a884] px-2.5 py-1 text-[11px] font-medium text-[#0b141a]">
                    Tomar chat
                  </button>
                )}
              </div>
            );
          })()}
          {selected.real && (
            <div className="flex shrink-0 items-center gap-0.5">
              <button onClick={() => setAgendando(true)} title="Agendar cita" aria-label="Agendar cita" className="rounded-lg p-1.5 text-[#00a884] transition hover:bg-white/5">
                <CalendarPlus size={18} />
              </button>
              <button onClick={abrirFicha} title="Ficha del cliente" className="rounded-lg p-1.5 text-[#8696a0] transition hover:bg-white/5 hover:text-[#e9edef]">
                <ClipboardList size={18} />
              </button>
              {selected.bandeja === "archivado" || selected.bandeja === "descartado" ? (
                <button
                  onClick={() => actualizar({ bandeja: "activo" })}
                  title={selected.bandeja === "descartado" ? "Recuperar: vuelve a la cola" : "Desarchivar: vuelve a la cola"}
                  className="rounded-lg p-1.5 text-[#00a884] transition hover:bg-white/5"
                >
                  <ArchiveRestore size={18} />
                </button>
              ) : (
                <>
                  <button onClick={() => sacarDeLaCola({ bandeja: "archivado" })} title="Archivar (vuelve solo si el cliente escribe)" className="rounded-lg p-1.5 text-[#8696a0] transition hover:bg-white/5 hover:text-[#e9edef]">
                    <Archive size={18} />
                  </button>
                  <button onClick={() => setDescOpen((v) => !v)} title="Descartar: no aplica / no califica" className={`rounded-lg p-1.5 transition hover:bg-white/5 ${descOpen ? "text-[#ef6a6a]" : "text-[#8696a0] hover:text-[#ef6a6a]"}`}>
                    <Ban size={18} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Etapa y temperatura del chat (pipeline) */}
        {selected.real && (
          <div className="flex items-center gap-2 overflow-x-auto border-t border-black/30 bg-[#1a252c] px-3 py-1.5 text-[11px] [scrollbar-width:none]">
            <select
              value={selected.stage}
              onChange={(e) => actualizar({ etapa: e.target.value })}
              title="Etapa en el pipeline"
              className="shrink-0 rounded-md bg-[#2a3942] px-2 py-1 text-base text-[#e9edef] outline-none sm:text-[11px]"
              style={{ color: etapaDe(selected.stage)?.color }}
            >
              {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
            </select>
            {TEMPERATURAS.map((t) => (
              <button
                key={t.id}
                onClick={() => actualizar({ temperatura: selected.temperatura === t.id ? null : t.id })}
                title={t.cuando}
                className={`shrink-0 rounded-full px-2 py-1 transition ${selected.temperatura === t.id ? "font-medium" : "opacity-50 hover:opacity-100"}`}
                style={selected.temperatura === t.id ? { background: t.color + "2e", color: t.color } : { color: "#8696a0" }}
              >
                {t.emoji} {t.label}
              </button>
            ))}
            {selected.bandeja === "descartado" && (
              <span className="shrink-0 rounded-full bg-[#ef6a6a]/15 px-2 py-1 text-[#ef6a6a]">Descartado: {selected.motivoDescarte}</span>
            )}
            {selected.bandeja === "archivado" && <span className="shrink-0 text-[#8696a0]">📦 Archivado</span>}
          </div>
        )}
        {selected.real && descOpen && selected.bandeja !== "descartado" && (
          <div className="border-t border-black/30 bg-[#2a1b1f] px-3 py-2.5">
            <div className="mb-1.5 text-xs text-[#e9edef]">¿Por qué se descarta? Sale de la cola y no vuelve aunque escriba (queda en Descartados).</div>
            <div className="flex flex-wrap gap-1.5">
              {MOTIVOS_DESCARTE.map((m) => (
                <button
                  key={m}
                  onClick={() => setMotivo(m)}
                  className={`rounded-full px-2.5 py-1 text-[11px] transition ${motivo === m ? "bg-[#ef6a6a] text-[#0b141a]" : "bg-[#0b141a] text-[#e9edef]"}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => sacarDeLaCola({ bandeja: "descartado", motivo })}
                disabled={!motivo}
                className="rounded-lg bg-[#ef6a6a] px-3 py-1.5 text-xs font-medium text-[#0b141a] disabled:opacity-40"
              >
                Descartar chat
              </button>
              <button onClick={() => { setDescOpen(false); setMotivo(""); }} className="rounded-lg px-3 py-1.5 text-xs text-[#8696a0]">
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Mensajes */}
        <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4 sm:px-6">
          {selected.messages.map((m) => {
            const mine = m.sender !== "coleccionista";
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-lg px-2.5 py-1.5 text-sm leading-snug shadow sm:max-w-[68%] ${
                    mine
                      ? "rounded-tr-none bg-[#005c4b] text-[#e9edef]"
                      : "rounded-tl-none bg-[#202c33] text-[#e9edef]"
                  }`}
                >
                  {m.sender === "maestro" && (
                    <div className="mb-0.5 text-[10px] font-semibold text-[#00a884]">
                      {m.por || "Equipo"}
                    </div>
                  )}
                  {(m as Message & { img?: string }).img && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={(m as Message & { img?: string }).img}
                      alt="foto (no se pudo cargar)"
                      onError={(ev) => { const el = ev.currentTarget; if (!el.dataset.reint) { el.dataset.reint = "1"; el.src = el.src + (el.src.includes("?") ? "&" : "?") + "r=1"; } }}
                      className="mb-1 max-h-56 w-full cursor-pointer rounded-md object-cover"
                      onClick={() => window.open((m as Message & { img?: string }).img, "_blank")}
                    />
                  )}
                  <Descargar url={(m as Message & { img?: string }).img} />
                  <Adjunto adj={(m as Message & { adj?: AdjuntoT }).adj} />
                  <TextoConEnlaces texto={m.text} />
                  <span className="ml-2 align-bottom text-[9px] text-white/40">
                    {timeOf(m.at)}
                  </span>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {/* Input estilo WhatsApp (crece con el texto; en iPhone respeta la barra de inicio) */}
        <div className="bg-[#202c33] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-3">
          {draft && (
            <div className="mb-2 flex justify-end">
              <button
                onClick={suggest}
                disabled={loading}
                className="flex items-center gap-1 rounded-full bg-[#0b141a] px-2.5 py-1 text-xs text-gold-soft"
              >
                <Sparkles size={12} /> regenerar
              </button>
            </div>
          )}
          {emojiOpen && (
            <div className="mb-2 flex gap-1.5">
              {EMOJIS.map((e) => (
                <button key={e} onClick={() => setDraft((d) => d + e)} className="rounded-lg bg-[#0b141a] px-2 py-1 text-lg transition hover:bg-[#2a3942]">
                  {e}
                </button>
              ))}
            </div>
          )}
          {tplOpen && (
            <div className="mb-2 max-h-[45dvh] overflow-y-auto rounded-xl bg-[#0b141a] p-3">
              <div className="mb-1 text-sm font-medium text-[#e9edef]">Plantillas de WhatsApp</div>
              <p className="mb-2 text-xs leading-relaxed text-[#8696a0]">
                WhatsApp solo permite escribir libre durante las <b>24 horas</b> siguientes al último mensaje del
                cliente. Si esa ventana se cierra, la <b>única</b> forma de retomar el chat es con una plantilla
                aprobada por Meta. El sistema avisa con tiempo cuando un chat está por vencerse ⏳.
              </p>
              {!selected?.real || selected.channel !== "whatsapp" ? (
                <p className="text-xs text-[#f5a623]">
                  Este chat no es de WhatsApp: en Instagram y Messenger no existen plantillas — si la ventana se
                  cierra, toca esperar a que el cliente vuelva a escribir.
                </p>
              ) : (
                <>
                  {(() => {
                    const tpl = plantillaWa(tplKind) || PLANTILLAS_WA[0];
                    const est = tplEstados[tpl.nombre]?.status;
                    const lista = est === "APPROVED" || est === "DESCONOCIDA";
                    const grupos = [...new Set(PLANTILLAS_WA.map((p) => p.grupo))];
                    const faltan = PLANTILLAS_WA.some((p) => (tplEstados[p.nombre]?.status || "NO_CREADA") === "NO_CREADA");
                    return (
                      <>
                        {grupos.map((g) => (
                          <div key={g} className="mb-1.5">
                            <div className="mb-1 text-[10px] uppercase tracking-wider text-[#8696a0]">{g}</div>
                            <div className="flex flex-wrap gap-1.5">
                              {PLANTILLAS_WA.filter((p) => p.grupo === g).map((p) => {
                                const st = tplEstados[p.nombre]?.status;
                                return (
                                  <button
                                    key={p.nombre}
                                    onClick={() => { setTplKind(p.nombre); setTplTexts([]); }}
                                    className={`rounded-lg px-2.5 py-1 text-xs transition ${tplKind === p.nombre ? "bg-[#00a884] text-[#0b141a]" : "bg-[#2a3942] text-[#e9edef]"} ${st && st !== "APPROVED" && st !== "DESCONOCIDA" ? "opacity-60" : ""}`}
                                  >
                                    {p.titulo}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                        <div className="mb-2 mt-2 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#8696a0]">{tpl.cuando}</span>
                          {est && <span className={`shrink-0 ${(ESTADO_TPL[est] || [est, "text-[#8696a0]"])[1]}`}>● {(ESTADO_TPL[est] || [est])[0]}</span>}
                        </div>
                        {est === "REJECTED" && tplEstados[tpl.nombre]?.motivo && (
                          <p className="mb-2 text-[11px] text-[#ef6a6a]">Meta la rechazó: {tplEstados[tpl.nombre]?.motivo}</p>
                        )}
                        {(tpl.campos || []).map((c, i) => (
                          <input
                            key={`${tpl.nombre}-${i}`}
                            value={tplTexts[i] || ""}
                            onChange={(e) =>
                              setTplTexts((prev) => {
                                const next = [...prev];
                                next[i] = e.target.value;
                                return next;
                              })
                            }
                            maxLength={c.max}
                            placeholder={`${c.etiqueta} (ej.: ${c.ejemplo})`}
                            className="mb-2 w-full rounded-lg bg-[#2a3942] px-3 py-2 text-base text-[#e9edef] outline-none placeholder:text-[#8696a0] sm:text-sm"
                          />
                        ))}
                        <div className="mb-2 rounded-lg border border-[#2a3942] px-2.5 py-1.5 text-xs italic text-[#8696a0]">
                          {textoPlantilla(
                            tpl,
                            selected.contact.name.split(" ")[0],
                            (tpl.campos || []).map((_, i) => tplTexts[i]?.trim() || "…"),
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={sendTemplate}
                            disabled={sending || !!campoFaltante(tpl, tplTexts) || (!!est && !lista)}
                            title={est && !lista ? "Meta todavía no aprueba esta plantilla" : ""}
                            className="rounded-lg bg-[#00a884] px-3 py-1.5 text-xs font-medium text-[#0b141a] disabled:opacity-40"
                          >
                            {sending ? "Enviando…" : "Enviar plantilla"}
                          </button>
                          {tplAdmin && faltan && (
                            <button onClick={enviarPlantillasAMeta} className="rounded-lg bg-[#2a3942] px-3 py-1.5 text-xs text-[#e9edef]">
                              Mandar plantillas nuevas a Meta
                            </button>
                          )}
                        </div>
                        <p className="mt-2 text-[10px] leading-relaxed text-[#8696a0]">
                          💲 Cada plantilla enviada tiene costo en Meta (se paga en Meta Business Suite). Responder dentro de
                          las 24 h es gratis.
                        </p>
                        {tplAviso && <p className="mt-1 text-[11px] text-[#f5a623]">{tplAviso}</p>}
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          )}
          <div className="flex items-end gap-0.5 sm:gap-2">
            <button
              onClick={suggest}
              disabled={loading}
              title="Ana sugiere la respuesta"
              className="mb-1 shrink-0 rounded-full p-1.5 text-gold transition hover:bg-white/5 disabled:opacity-50"
            >
              <Sparkles size={20} />
            </button>
            <button onClick={() => setEmojiOpen((v) => !v)} title="Emojis" className={`mb-1.5 hidden shrink-0 rounded-full p-1 transition sm:block hover:bg-white/5 ${emojiOpen ? "text-[#00a884]" : "text-[#8696a0]"}`}>
              <Smile size={22} />
            </button>
            <button onClick={pickFile} title="Adjuntar foto, audio, video o PDF" className="mb-1.5 shrink-0 rounded-full p-1 text-[#8696a0] transition hover:bg-white/5 hover:text-[#e9edef]">
              <Paperclip size={20} />
            </button>
            <button
              onClick={() => {
                if (!tplOpen) cargarPlantillas();
                setTplOpen((v) => !v);
              }}
              title="Plantillas: mensajes aprobados para escribir con la ventana de 24h cerrada"
              className={`mb-1.5 shrink-0 rounded-full p-1 transition hover:bg-white/5 ${tplOpen ? "text-[#00a884]" : "text-[#8696a0]"}`}
            >
              <FileText size={20} />
            </button>
            <input ref={fileRef} type="file" accept="image/*,audio/*,video/mp4,application/pdf" onChange={onFile} className="hidden" />
            <textarea
              ref={draftRef}
              rows={1}
              spellCheck
              lang="es"
              autoCorrect="on"
              autoCapitalize="sentences"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // computador: Enter envía y Shift+Enter hace salto de línea.
                // celular/tablet (pantalla táctil): Enter es salto de línea; se envía con la flecha.
                const tactil = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
                if (e.key === "Enter" && !e.shiftKey && !tactil && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send(draft);
                }
              }}
              placeholder={
                sending ? "Enviando…" : loading ? "Ana está escribiendo…"
                : selected?.real ? (selected.channel === "whatsapp" ? "Escribe por WhatsApp" : selected.channel === "instagram" ? "Escribe por Instagram" : "Escribe por Messenger")
                : "Escribe un mensaje"
              }
              className="max-h-40 min-h-[40px] min-w-0 flex-1 resize-none overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-[#2a3942] px-3 py-2 text-base leading-snug text-[#e9edef] outline-none placeholder:text-[#8696a0] sm:text-sm"
            />
            {grabando ? (
              <>
                <span className="mb-2 shrink-0 animate-pulse text-xs text-[#ef6a6a]">● {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}</span>
                <button onClick={() => pararVoz(true)} title="Cancelar" aria-label="Cancelar la nota de voz" className="mb-1.5 shrink-0 rounded-full p-1 text-[#8696a0] hover:text-[#ef6a6a]"><X size={20} /></button>
                <button onClick={() => pararVoz(false)} title="Enviar la nota de voz" aria-label="Enviar la nota de voz" className="mb-0.5 shrink-0 rounded-full bg-[#00a884] p-2.5 text-[#0b141a]"><Square size={18} /></button>
              </>
            ) : !draft.trim() ? (
              <button onClick={grabarVoz} disabled={sending} title="Grabar nota de voz" aria-label="Grabar nota de voz" className="mb-0.5 shrink-0 rounded-full bg-[#00a884] p-2.5 text-[#0b141a] disabled:opacity-40"><Mic size={18} /></button>
            ) : null}
            <button
              onClick={() => send(draft)}
              disabled={!draft.trim() || sending}
              aria-label="Enviar"
              style={{ display: grabando || !draft.trim() ? "none" : undefined }}
              className="mb-0.5 shrink-0 rounded-full bg-[#00a884] p-2.5 text-[#0b141a] disabled:opacity-40"
            >
              <Send size={18} />
            </button>
          </div>
        </div>
        </>)}
      </div>

      {/* Ficha técnica del cliente: panel lateral en computador, pantalla completa en celular */}
      {agendando && selected?.real && (
        <AgendarCita
          cliente={selected.contact.name || selected.id.slice(2)}
          onCerrar={() => setAgendando(false)}
          onAgendada={(resumen) => { setAgendando(false); actualizar({ etapa: "agendando" }); alert("Cita agendada ✓ " + resumen); }}
        />
      )}
      {fichaOpen && selected?.real && (
        <aside className="fixed inset-0 z-50 flex flex-col bg-[#111b21] pt-[env(safe-area-inset-top)] lg:static lg:z-auto lg:w-[360px] lg:shrink-0 lg:border-l lg:border-black/40 lg:pt-0">
          <div className="flex items-center gap-3 bg-[#202c33] px-4 py-3">
            <ClipboardList size={18} className="text-[#C5A059]" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-[#e9edef]">Ficha · {selected.contact.name}</div>
              <div className="text-[11px] text-[#8696a0]">
                {CHANNEL_LABELS[selected.channel]} · {selected.id.slice(2)}
              </div>
            </div>
            <button onClick={() => setFichaOpen(false)} aria-label="Cerrar ficha" className="rounded-lg p-1.5 text-[#8696a0] hover:text-[#e9edef]">
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-3">
            {(() => {
              const msgs = selected.messages;
              const primero = msgs[0]?.at;
              const delCliente = msgs.filter((m) => m.sender === "coleccionista").length;
              const dato = (k: string, v?: string) =>
                v ? (
                  <div className="flex justify-between gap-3 py-0.5">
                    <span className="text-[#8696a0]">{k}</span>
                    <span className="truncate text-right text-[#e9edef]">{v}</span>
                  </div>
                ) : null;
              return (
                <div className="mb-3 rounded-xl bg-[#202c33] p-3 text-xs">
                  {dato("Etapa", etapaDe(selected.stage)?.label)}
                  {dato("Temperatura", temperaturaDe(selected.temperatura) ? temperaturaDe(selected.temperatura)!.emoji + " " + temperaturaDe(selected.temperatura)!.label : "Sin marcar")}
                  {dato("Llegó por", selected.fuente?.replace(/ · https?:\/\/\S+/, ""))}
                  {dato("Lo atiende", selected.asignado?.nombre)}
                  {dato("Primer mensaje", primero ? new Date(primero).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : undefined)}
                  {dato("Último mensaje", new Date(selected.lastAt).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }))}
                  {dato("Mensajes", `${msgs.length} (${delCliente} del cliente)`)}
                  {selected.bandeja === "descartado" && dato("Descartado", selected.motivoDescarte)}
                </div>
              );
            })()}

            <div className="space-y-2.5">
              {CAMPOS_FICHA.map((c) => (
                <label key={c.k} className="block">
                  <span className="mb-0.5 block text-[11px] text-[#8696a0]">{c.label}</span>
                  {c.largo ? (
                    <textarea
                      rows={c.k === "notas" ? 3 : 2}
                      maxLength={c.max}
                      value={fichaDraft[c.k] || ""}
                      placeholder={c.ph}
                      onChange={(e) => setFichaDraft((f) => ({ ...f, [c.k]: e.target.value }))}
                      className="w-full resize-y rounded-lg bg-[#2a3942] px-3 py-2 text-base text-[#e9edef] outline-none placeholder:text-[#8696a0]/60 sm:text-sm"
                    />
                  ) : (
                    <input
                      maxLength={c.max}
                      value={fichaDraft[c.k] || ""}
                      placeholder={c.ph}
                      inputMode={c.k === "telefono" || c.k === "edad" ? "tel" : c.k === "correo" ? "email" : undefined}
                      onChange={(e) => setFichaDraft((f) => ({ ...f, [c.k]: e.target.value }))}
                      className="w-full rounded-lg bg-[#2a3942] px-3 py-2 text-base text-[#e9edef] outline-none placeholder:text-[#8696a0]/60 sm:text-sm"
                    />
                  )}
                </label>
              ))}
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-[#8696a0]">Etiquetas (separadas por coma)</span>
                <input
                  value={(fichaDraft.etiquetas || []).join(", ")}
                  placeholder="VIP, cover-up, referido…"
                  onChange={(e) => setFichaDraft((f) => ({ ...f, etiquetas: e.target.value.split(",").map((x) => x.trimStart()) }))}
                  className="w-full rounded-lg bg-[#2a3942] px-3 py-2 text-base text-[#e9edef] outline-none placeholder:text-[#8696a0]/60 sm:text-sm"
                />
              </label>
            </div>

            {!!selected.historial?.length && (
              <div className="mt-4">
                <div className="mb-1 text-[11px] uppercase tracking-wider text-[#8696a0]">Historial</div>
                <div className="space-y-1 text-[11px]">
                  {[...selected.historial].reverse().slice(0, 12).map((h, i) => (
                    <div key={i} className="flex gap-2 text-[#8696a0]">
                      <span className="shrink-0">{new Date(h.at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</span>
                      <span className="text-[#e9edef]">{h.cambio}</span>
                      <span className="ml-auto shrink-0 truncate">{h.por.split(" ")[0]}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="flex gap-2 bg-[#202c33] px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            <button
              onClick={() => actualizar({ ficha: fichaDraft }, () => setFichaOpen(false))}
              className="flex-1 rounded-lg bg-[#00a884] py-2 text-sm font-medium text-[#0b141a]"
            >
              Guardar ficha
            </button>
            <button onClick={() => setFichaOpen(false)} className="rounded-lg px-4 py-2 text-sm text-[#8696a0]">
              Cerrar
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
