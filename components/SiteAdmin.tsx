"use client";

import { useEffect, useRef, useState } from "react";
import {
  Plus, Pencil, Trash2, Save, X, Upload, Eye, EyeOff, ImagePlus, Brain, ExternalLink,
  Images, Users, Trophy, Home, Newspaper, ArrowRightLeft, CheckCircle2, AlertTriangle, Loader2,
} from "lucide-react";
import ImageEditor from "./ImageEditor";

type Coleccion = "tatuadores" | "publicaciones" | "noticias" | "premios";
type Seccion = Coleccion | "info";
type Item = Record<string, unknown>;

const SITIO = "https://lastrulestattoo.com";
// Las fotos subidas viven en el sitio (assets/...); se muestran desde allá.
const src = (u: unknown) => {
  const s = String(u || "");
  if (!s) return "";
  return /^(https?:|data:|blob:)/.test(s) ? s : `${SITIO}/${s.replace(/^\/+/, "")}`;
};

// Cada sección dice qué es y dónde se ve en lastrulestattoo.com
const SECCIONES: { id: Seccion; label: string; icon: typeof Images; donde: string; nota: string }[] = [
  { id: "publicaciones", label: "Galería de trabajos", icon: Images, donde: "Sección «Galería» de la web", nota: "Fotos de tatuajes terminados. Cada foto puede llevar el nombre del tatuador." },
  { id: "tatuadores", label: "Tatuadores", icon: Users, donde: "Sección «Artistas» de la web", nota: "Foto de perfil, estilos y bio de cada artista. Aquí también se entrena a Ana con sus trabajos (eso NO sale en la web)." },
  { id: "premios", label: "Premios", icon: Trophy, donde: "Sección «Premios» de la web", nota: "Galardones y convenciones, con foto opcional." },
  { id: "info", label: "Portada e info", icon: Home, donde: "Foto grande del inicio de la web", nota: "La foto de portada y los datos del estudio." },
  { id: "noticias", label: "Noticias", icon: Newspaper, donde: "Hoy NO se muestran en lastrulestattoo.com", nota: "Solo se ven en la página interna de la app. Para mostrarlas en la web hay que agregar esa sección." },
];

type Field = [key: string, label: string, type?: "area" | "bool" | "date" | "tatuador"];
const FIELDS: Record<Coleccion, Field[]> = {
  tatuadores: [["nombre", "Nombre"], ["estilos", "Estilos (separa con coma)"], ["bio", "Bio", "area"], ["instagram", "Instagram"], ["activo", "Visible en la web", "bool"]],
  publicaciones: [["tatuador", "Tatuador", "tatuador"], ["titulo", "Título (opcional)"], ["descripcion", "Descripción (opcional)", "area"], ["destacado", "Visible en la galería de la web", "bool"]],
  noticias: [["titulo", "Título"], ["cuerpo", "Texto", "area"], ["fecha", "Fecha", "date"], ["publicada", "Publicada", "bool"]],
  premios: [["titulo", "Título / Galardón"], ["evento", "Evento / Lugar"], ["anio", "Año"], ["activo", "Visible en la web", "bool"]],
};
const INFO_FIELDS: Field[] = [["nombre", "Nombre"], ["lema", "Lema"], ["ciudad", "Ciudad"], ["direccion", "Dirección"], ["horario", "Horario"], ["whatsapp", "WhatsApp"], ["instagram", "Instagram"]];
const FLAG: Record<Coleccion, string> = { tatuadores: "activo", publicaciones: "destacado", noticias: "publicada", premios: "activo" };
const IMG: Record<Coleccion, string> = { tatuadores: "fotoUrl", publicaciones: "imagenUrl", noticias: "imagenUrl", premios: "imagenUrl" };
const FOTO_LABEL: Record<Coleccion, string> = {
  tatuadores: "Foto de perfil (sale en «Artistas»)",
  publicaciones: "Foto del trabajo",
  noticias: "Imagen de la noticia",
  premios: "Foto del premio (opcional)",
};
const PROP_SUGERIDA: Record<Seccion, string> = { tatuadores: "3:4", publicaciones: "4:5", noticias: "16:9", premios: "1:1", info: "16:9" };

// Reduce la foto en el navegador (para "Subir sin editar": evita fotos de 10 MB)
async function reducir(file: File, maxDim = 1600, quality = 0.82): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, maxDim / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.width * r);
      cv.height = Math.round(img.height * r);
      cv.getContext("2d")?.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => resolve(b || file), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

function Miniatura({ url, alto = "h-14 w-14" }: { url: unknown; alto?: string }) {
  const [rota, setRota] = useState("");
  if (src(url) && rota === src(url)) {
    return <div className={`${alto} flex shrink-0 items-center justify-center rounded-lg border border-dashed border-red-400/40 p-1 text-center text-[9px] leading-tight text-red-300`}>Foto no encontrada</div>;
  }
  return src(url) ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src(url)} alt="" loading="lazy" onError={() => setRota(src(url))} className={`${alto} shrink-0 rounded-lg border border-line/60 object-cover`} />
  ) : (
    <div className={`${alto} flex shrink-0 items-center justify-center rounded-lg border border-dashed border-line text-bone-dim`}><ImagePlus size={16} /></div>
  );
}

type Estado = { tipo: "ok" | "error" | "trabajando"; texto: string } | null;
// Cola de fotos esperando el editor
type Cola = { files: File[]; i: number; prop: string; maxDim: number; blobs: Blob[]; fin: (b: Blob[]) => void };

export default function SiteAdmin() {
  const [content, setContent] = useState<Record<string, Item[] | Item> | null>(null);
  const [info, setInfo] = useState<Item>({});
  const [tab, setTab] = useState<Seccion>("publicaciones");
  const [editing, setEditing] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [estado, setEstado] = useState<Estado>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [training, setTraining] = useState(false);
  const [cola, setCola] = useState<Cola | null>(null);
  const [tatGaleria, setTatGaleria] = useState(""); // tatuador elegido para subir a la galería
  const [filtroTat, setFiltroTat] = useState("");
  const inputGaleria = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const r = await fetch("/api/content");
      if (!r.ok) return;
      const c = await r.json();
      setContent(c);
      setInfo(c.info);
    } catch { /* sin conexión */ }
  }
  useEffect(() => { load(); }, []);

  // Publica en lastrulestattoo.com (se llama solo después de cada cambio)
  async function publicar(): Promise<boolean> {
    setEstado({ tipo: "trabajando", texto: "Publicando en la web…" });
    try {
      const r = await fetch("/api/publish", { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { setEstado({ tipo: "ok", texto: "Guardado y publicado en lastrulestattoo.com" }); return true; }
      setEstado({ tipo: "error", texto: "Se guardó en el CRM pero no se publicó: " + (d.error || "error") + ". Dale «Publicar en la web»." });
    } catch {
      setEstado({ tipo: "error", texto: "Se guardó en el CRM pero no se publicó (sin conexión). Dale «Publicar en la web»." });
    }
    return false;
  }

  async function post(body: unknown, publicarDespues = true): Promise<boolean> {
    setBusy(true);
    try {
      const r = await fetch("/api/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const c = await r.json();
      if (!r.ok) { setEstado({ tipo: "error", texto: c.error || "No se pudo guardar" }); return false; }
      setContent(c);
      setInfo(c.info);
      if (publicarDespues) await publicar();
      return true;
    } catch {
      setEstado({ tipo: "error", texto: "Error de conexión" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Abre el editor para cada foto, en orden, y devuelve las fotos editadas
  function editarFotos(files: File[], prop: string, maxDim = 1600): Promise<Blob[]> {
    return new Promise((fin) => setCola({ files, i: 0, prop, maxDim, blobs: [], fin }));
  }
  function avanzarCola(b: Blob | null) {
    setCola((c) => {
      if (!c) return c;
      const blobs = b ? [...c.blobs, b] : c.blobs;
      if (c.i + 1 >= c.files.length) { c.fin(blobs); return null; }
      return { ...c, i: c.i + 1, blobs };
    });
  }
  function cancelarCola() {
    setCola((c) => { c?.fin(c.blobs); return null; });
  }

  async function subir(blob: Blob, nombre: string, tipo: Seccion | "tatuadores"): Promise<string | null> {
    const fd = new FormData();
    fd.append("file", blob, (nombre.replace(/\.[^.]+$/, "") || "foto") + ".jpg");
    fd.append("type", tipo);
    const r = await fetch("/api/upload", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.path) return d.path as string;
    setEstado({ tipo: "error", texto: d.error || "Error subiendo la foto" });
    return null;
  }

  // ── Galería de la web: varias fotos de una vez, cada una como un trabajo ──
  async function subirAGaleria(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 10);
    e.target.value = "";
    if (!files.length) return;
    const blobs = await editarFotos(files, PROP_SUGERIDA.publicaciones);
    if (!blobs.length) return;
    let n = 0;
    for (const [i, b] of blobs.entries()) {
      setUploading(`Subiendo foto ${i + 1} de ${blobs.length}…`);
      const path = await subir(b, files[i]?.name || "obra", "publicaciones");
      if (!path) continue;
      const ok = await post({ action: "upsert", type: "publicaciones", item: { titulo: "", descripcion: "", imagenUrl: path, tatuador: tatGaleria, fecha: new Date().toISOString().slice(0, 10), destacado: true } }, false);
      if (ok) n++;
    }
    setUploading(null);
    if (n) await publicar();
  }

  // Una sola foto para el elemento que se está editando (perfil, premio, noticia, trabajo)
  async function cambiarFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || tab === "info" || !editing) return;
    const [b] = await editarFotos([file], PROP_SUGERIDA[tab]);
    if (!b) return;
    setUploading("Subiendo foto…");
    const path = await subir(b, file.name, tab);
    setUploading(null);
    if (path) setEditing((prev) => (prev ? { ...prev, [IMG[tab as Coleccion]]: path } : prev));
  }

  async function cambiarPortada(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const [b] = await editarFotos([file], PROP_SUGERIDA.info, 1920);
    if (!b) return;
    setUploading("Subiendo portada…");
    const path = await subir(b, "portada", "info");
    setUploading(null);
    if (path) { const nueva = { ...info, portada: path }; setInfo(nueva); await post({ action: "info", info: nueva }); }
  }

  // Trabajos del tatuador para entrenar a Ana (no salen en la web)
  async function subirEntrenamiento(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 6);
    e.target.value = "";
    if (!files.length || !editing) return;
    const blobs = await editarFotos(files, "orig");
    const nuevas: string[] = [];
    for (const [i, b] of blobs.entries()) {
      setUploading(`Subiendo foto ${i + 1} de ${blobs.length}…`);
      const p = await subir(b, files[i]?.name || "obra", "tatuadores");
      if (p) nuevas.push(p);
    }
    setUploading(null);
    if (nuevas.length) setEditing((prev) => (prev ? { ...prev, galeria: [...((prev.galeria as string[]) || []), ...nuevas].slice(0, 12) } : prev));
  }

  // Pasa una foto de entrenamiento a la galería pública, con el nombre del tatuador
  async function pasarAGaleria(url: string) {
    if (!editing) return;
    const nombre = String(editing.alias || editing.nombre || "");
    const ok = await post({ action: "upsert", type: "publicaciones", item: { titulo: "", descripcion: "", imagenUrl: url, tatuador: nombre, fecha: new Date().toISOString().slice(0, 10), destacado: true } });
    if (ok) setEstado({ tipo: "ok", texto: `Listo: la foto quedó en la Galería de la web a nombre de ${nombre}.` });
  }

  async function entrenarIA() {
    if (!editing?.id || training) return;
    setTraining(true);
    try {
      const item: Item = { ...editing };
      item.estilos = String(item.estilos || "").split(",").map((s) => s.trim()).filter(Boolean);
      if (!(await post({ action: "upsert", type: "tatuadores", item }, false))) return;
      const r = await fetch("/api/tatuadores/entrenar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editing.id }) });
      const d = await r.json();
      if (!r.ok) setEstado({ tipo: "error", texto: d.error || "No se pudo entrenar a la IA" });
      else {
        setEditing((prev) => (prev ? { ...prev, estiloIA: d.estiloIA } : prev));
        if (d.content) { setContent(d.content); setInfo(d.content.info); }
        setEstado({ tipo: "ok", texto: `🧠 Ana aprendió el estilo con ${d.fotosAnalizadas} fotos.` });
      }
    } catch {
      setEstado({ tipo: "error", texto: "Error de conexión al entrenar" });
    } finally {
      setTraining(false);
    }
  }

  function nuevo() {
    if (tab === "info") return;
    const blank: Item = {};
    FIELDS[tab].forEach(([k, , t]) => (blank[k] = t === "bool" ? true : ""));
    setEditing(blank);
  }
  function editar(it: Item) {
    const copy: Item = { ...it };
    if (Array.isArray(copy.estilos)) copy.estilos = (copy.estilos as string[]).join(", ");
    setEditing(copy);
  }
  async function guardar() {
    if (!editing || tab === "info") return;
    const item: Item = { ...editing };
    if (tab === "tatuadores") item.estilos = String(item.estilos || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (await post({ action: "upsert", type: tab, item })) setEditing(null);
  }

  if (!content) return <div className="p-6 text-bone-dim">Cargando…</div>;

  const sec = SECCIONES.find((s) => s.id === tab)!;
  const tatuadores = ((content.tatuadores as Item[]) || []);
  const nombresTat = tatuadores.map((t) => String(t.alias || t.nombre || "")).filter(Boolean);
  let list = (tab === "info" ? [] : (content[tab] as Item[])) ?? [];
  if (tab === "publicaciones" && filtroTat) list = list.filter((p) => String(p.tatuador || "") === filtroTat);
  const visible = (it: Item) => (tab === "info" ? true : it[FLAG[tab]] !== false);
  const editorAbierto = !!editing && tab !== "info";


  return (
    <div className="flex h-full flex-col overflow-auto p-4 sm:p-5">
      {/* Encabezado */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-display text-lg text-bone">Página web · lastrulestattoo.com</div>
          <div className="text-[11.5px] text-bone-dim">Cada cambio se guarda y se publica solo en la web.</div>
        </div>
        <div className="flex items-center gap-2">
          <a href={SITIO} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-bone-dim hover:text-bone"><ExternalLink size={14} /> Ver la web</a>
          <button onClick={publicar} className="flex items-center gap-1.5 rounded-lg border border-[#3FB37F]/40 bg-[#3FB37F]/10 px-3 py-1.5 text-sm text-[#3FB37F] hover:bg-[#3FB37F]/20"><Upload size={14} /> Publicar en la web</button>
        </div>
      </div>

      {(estado || uploading) && (
        <div className={`mb-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px] ${
          uploading || estado?.tipo === "trabajando" ? "border-gold/30 bg-gold/5 text-gold-soft"
            : estado?.tipo === "ok" ? "border-[#3FB37F]/40 bg-[#3FB37F]/10 text-[#3FB37F]" : "border-red-400/40 bg-red-400/10 text-red-300"}`}>
          {uploading || estado?.tipo === "trabajando" ? <Loader2 size={14} className="mt-0.5 animate-spin" /> : estado?.tipo === "ok" ? <CheckCircle2 size={14} className="mt-0.5" /> : <AlertTriangle size={14} className="mt-0.5" />}
          <span className="flex-1">{uploading || estado?.texto}</span>
          {!uploading && <button onClick={() => setEstado(null)} aria-label="Cerrar"><X size={13} /></button>}
        </div>
      )}

      {/* Secciones */}
      <div className="mb-3 flex shrink-0 gap-2 overflow-x-auto pb-1">
        {SECCIONES.map((s) => {
          const Icon = s.icon;
          return (
            <button key={s.id} onClick={() => { setTab(s.id); setEditing(null); setFiltroTat(""); }}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${tab === s.id ? "border-gold/60 bg-gold/15 text-gold" : "border-line text-bone-dim hover:text-bone"}`}>
              <Icon size={13} /> {s.label}
            </button>
          );
        })}
      </div>

      {/* Dónde sale */}
      <div className={`mb-3 rounded-lg border px-3 py-2 text-[12px] leading-relaxed ${tab === "noticias" ? "border-[#f5a623]/40 bg-[#f5a623]/10 text-[#f5a623]" : "border-line/60 bg-navy-soft text-bone-dim"}`}>
        <b className={tab === "noticias" ? "" : "text-gold-soft"}>📍 {sec.donde}.</b> {sec.nota}
      </div>

      <div className={`grid flex-1 gap-4 ${editorAbierto ? "lg:grid-cols-[1fr_380px]" : ""}`}>
        {/* Contenido de la sección */}
        <div className={`glass min-w-0 rounded-xl p-3 ${editorAbierto ? "hidden lg:block" : ""}`}>
          {tab === "info" ? (
            <div className="space-y-4">
              <div>
                <span className="text-[11px] text-bone-dim">Foto de portada (la grande del inicio de la web)</span>
                <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Miniatura url={info.portada} alto="h-28 w-full sm:w-52" />
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-gold/40 bg-gold/5 px-3 py-2 text-sm text-gold-soft hover:bg-gold/10">
                    <ImagePlus size={15} /> Cambiar portada
                    <input type="file" accept="image/*" onChange={cambiarPortada} className="hidden" />
                  </label>
                </div>
              </div>
              {INFO_FIELDS.map(([k, label]) => (
                <label key={k} className="block">
                  <span className="text-[11px] text-bone-dim">{label}</span>
                  <input value={(info[k] as string) || ""} onChange={(e) => setInfo({ ...info, [k]: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line bg-navy-soft px-3 py-2 text-base text-bone outline-none focus:border-gold/50 sm:text-sm" />
                </label>
              ))}
              <button onClick={() => post({ action: "info", info })} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy hover:bg-gold-soft disabled:opacity-50">
                <Save size={15} /> Guardar y publicar
              </button>
            </div>
          ) : (
            <>
              {/* Acciones de la sección */}
              {tab === "publicaciones" ? (
                <div className="mb-3 rounded-lg border border-gold/30 bg-gold/5 p-3">
                  <div className="mb-2 text-[12.5px] font-semibold text-gold-soft">Subir fotos a la galería de la web</div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select value={tatGaleria} onChange={(e) => setTatGaleria(e.target.value)}
                      className="rounded-lg border border-line bg-navy-soft px-3 py-2 text-base text-bone outline-none sm:text-sm">
                      <option value="">¿De qué tatuador? (opcional)</option>
                      {nombresTat.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <button onClick={() => inputGaleria.current?.click()} disabled={!!uploading}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gold px-3 py-2 text-sm font-semibold text-navy hover:bg-gold-soft disabled:opacity-50">
                      <ImagePlus size={15} /> Elegir fotos (hasta 10)
                    </button>
                    <input ref={inputGaleria} type="file" accept="image/*" multiple onChange={subirAGaleria} className="hidden" />
                  </div>
                  <p className="mt-1.5 text-[11px] text-bone-dim">Antes de subir puedes recortar, girar y ajustar cada foto.</p>
                </div>
              ) : (
                <div className="mb-3 flex justify-end">
                  <button onClick={nuevo} className="flex items-center gap-1.5 rounded-lg border border-gold/30 bg-gold/10 px-3 py-1.5 text-sm text-gold-soft hover:bg-gold/20">
                    <Plus size={15} /> {tab === "tatuadores" ? "Nuevo tatuador" : tab === "premios" ? "Nuevo premio" : "Nueva noticia"}
                  </button>
                </div>
              )}

              {tab === "publicaciones" && nombresTat.length > 0 && (
                <div className="mb-3 flex shrink-0 gap-1.5 overflow-x-auto pb-1">
                  {["", ...nombresTat].map((n) => (
                    <button key={n || "todos"} onClick={() => setFiltroTat(n)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${filtroTat === n ? "border-gold/60 bg-gold/15 text-gold" : "border-line text-bone-dim"}`}>
                      {n || "Todas"}
                    </button>
                  ))}
                </div>
              )}

              {list.length === 0 ? (
                <p className="p-4 text-sm text-bone-dim">Todavía no hay nada aquí.</p>
              ) : tab === "publicaciones" ? (
                // Galería: cuadrícula de fotos
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                  {list.map((it) => (
                    <div key={it.id as string} className={`overflow-hidden rounded-xl border bg-navy-soft ${visible(it) ? "border-line/60" : "border-dashed border-line opacity-55"}`}>
                      <button onClick={() => editar(it)} className="block w-full">
                        <Miniatura url={it.imagenUrl} alto="aspect-[4/5] w-full rounded-none border-0" />
                      </button>
                      <div className="flex items-center gap-1 px-2 py-1.5">
                        <span className="min-w-0 flex-1 truncate text-[11px] text-bone-dim">{String(it.tatuador || "Sin tatuador")}</span>
                        <button onClick={() => post({ action: "upsert", type: tab, item: { ...it, destacado: !visible(it) } })} title={visible(it) ? "Ocultar de la web" : "Mostrar en la web"} className="p-1 text-bone-dim hover:text-bone">
                          {visible(it) ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button onClick={() => { if (confirm("¿Quitar esta foto de la galería? Se borra de la web.")) post({ action: "delete", type: tab, id: it.id }); }} className="p-1 text-bone-dim hover:text-red-400" aria-label="Borrar"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {list.map((it) => (
                    <div key={it.id as string} className={`flex items-center gap-3 rounded-xl border bg-navy-soft px-2.5 py-2 ${visible(it) ? "border-line/60" : "border-dashed border-line opacity-60"}`}>
                      {tab !== "noticias" && <Miniatura url={it[IMG[tab]]} />}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-sm font-medium text-bone">
                          <span className="truncate">{String(it.nombre || it.titulo || "—")}</span>
                          {tab === "tatuadores" && !!it.estiloIA && <span title="Ana ya aprendió su estilo" className="shrink-0 rounded bg-[#37C7C0]/15 px-1 py-0.5 text-[9px] font-bold text-[#37C7C0]">🧠 IA</span>}
                        </div>
                        <div className="truncate text-[11px] text-bone-dim">
                          {tab === "tatuadores" ? (it.estilos as string[])?.join(", ") : tab === "premios" ? [it.evento, it.anio].filter(Boolean).join(" · ") : String(it.fecha || "")}
                        </div>
                        <div className={`mt-0.5 text-[10px] ${visible(it) ? "text-[#3FB37F]" : "text-bone-dim"}`}>{visible(it) ? "● Se ve en la web" : "○ Oculto"}</div>
                      </div>
                      <button onClick={() => post({ action: "upsert", type: tab, item: { ...it, [FLAG[tab]]: !visible(it) } })} title={visible(it) ? "Ocultar de la web" : "Mostrar en la web"} className="p-1.5 text-bone-dim hover:text-bone">{visible(it) ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                      <button onClick={() => editar(it)} className="p-1.5 text-bone-dim hover:text-gold-soft" aria-label="Editar"><Pencil size={16} /></button>
                      <button onClick={() => { if (confirm("¿Eliminar definitivamente?")) post({ action: "delete", type: tab, id: it.id }); }} className="p-1.5 text-bone-dim hover:text-red-400" aria-label="Borrar"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Editor del elemento */}
        {editorAbierto && editing && (
          <div className="glass min-w-0 rounded-xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-sm text-bone">
                {editing.id ? "Editar" : "Nuevo"} · {sec.label}
              </span>
              <button onClick={() => setEditing(null)} className="text-bone-dim hover:text-bone" aria-label="Cerrar"><X size={17} /></button>
            </div>
            <div className="space-y-3">
              {tab !== "noticias" && (
                <div>
                  <span className="text-[11px] text-bone-dim">{FOTO_LABEL[tab as Coleccion]}</span>
                  <div className="mt-1 flex items-center gap-3">
                    <Miniatura url={editing[IMG[tab as Coleccion]]} alto={tab === "publicaciones" ? "h-28 w-24" : "h-20 w-20"} />
                    <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-gold/40 bg-gold/5 px-3 py-2 text-sm text-gold-soft hover:bg-gold/10">
                      <ImagePlus size={15} /> {editing[IMG[tab as Coleccion]] ? "Cambiar foto" : "Subir foto"}
                      <input type="file" accept="image/*" onChange={cambiarFoto} className="hidden" />
                    </label>
                  </div>
                </div>
              )}

              {FIELDS[tab as Coleccion].map(([k, label, type]) => (
                <label key={k} className="block">
                  <span className="text-[11px] text-bone-dim">{label}</span>
                  {type === "area" ? (
                    <textarea value={(editing[k] as string) || ""} onChange={(e) => setEditing({ ...editing, [k]: e.target.value })} rows={3}
                      className="mt-1 w-full rounded-lg border border-line bg-navy-soft px-3 py-2 text-base text-bone outline-none focus:border-gold/50 sm:text-sm" />
                  ) : type === "bool" ? (
                    <button type="button" onClick={() => setEditing({ ...editing, [k]: !(editing[k] !== false) })}
                      className={`mt-1 flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm ${editing[k] !== false ? "border-[#3FB37F]/50 text-[#3FB37F]" : "border-line text-bone-dim"}`}>
                      {editing[k] !== false ? "Sí" : "No"}
                      <span className={`h-3 w-3 rounded-full ${editing[k] !== false ? "bg-[#3FB37F]" : "bg-line"}`} />
                    </button>
                  ) : type === "tatuador" ? (
                    <select value={(editing[k] as string) || ""} onChange={(e) => setEditing({ ...editing, [k]: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-line bg-navy-soft px-3 py-2 text-base text-bone outline-none sm:text-sm">
                      <option value="">Sin tatuador</option>
                      {nombresTat.map((n) => <option key={n} value={n}>{n}</option>)}
                      {!!editing[k] && !nombresTat.includes(String(editing[k])) && <option value={String(editing[k])}>{String(editing[k])}</option>}
                    </select>
                  ) : (
                    <input type={type === "date" ? "date" : "text"} value={(editing[k] as string) || ""} onChange={(e) => setEditing({ ...editing, [k]: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-line bg-navy-soft px-3 py-2 text-base text-bone outline-none focus:border-gold/50 sm:text-sm" />
                  )}
                </label>
              ))}

              <button onClick={guardar} disabled={busy || !!uploading} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy hover:bg-gold-soft disabled:opacity-50">
                <Save size={15} /> Guardar y publicar
              </button>

              {/* Entrenamiento de Ana: separado y claro que NO sale en la web */}
              {tab === "tatuadores" && (
                <div className="mt-2 rounded-xl border border-[#37C7C0]/30 bg-[#37C7C0]/5 p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#37C7C0]">
                    <Brain size={14} /> Trabajos para entrenar a Ana
                  </div>
                  <p className="mb-2 text-[11px] leading-relaxed text-bone-dim">
                    <b className="text-[#f5a623]">Estas fotos NO salen en la web.</b> Solo sirven para que Ana aprenda el estilo de
                    {" "}{String(editing.alias || editing.nombre || "este tatuador")} y lo recomiende en los chats. Si quieres que una
                    se vea en la web, usa <b>«→ Galería»</b>.
                  </p>
                  {((editing.galeria as string[]) || []).length > 0 && (
                    <div className="mb-2 grid grid-cols-3 gap-2">
                      {((editing.galeria as string[]) || []).map((g, i) => (
                        <div key={g + i} className="overflow-hidden rounded-lg border border-line/60 bg-navy">
                          <Miniatura url={g} alto="aspect-square w-full rounded-none border-0" />
                          <div className="flex">
                            <button onClick={() => pasarAGaleria(g)} title="Mostrar esta foto en la Galería de la web" className="flex flex-1 items-center justify-center gap-0.5 py-1 text-[10px] text-gold-soft hover:bg-gold/10">
                              <ArrowRightLeft size={10} /> Galería
                            </button>
                            <button onClick={() => setEditing((prev) => (prev ? { ...prev, galeria: ((prev.galeria as string[]) || []).filter((_, j) => j !== i) } : prev))}
                              className="px-1.5 text-bone-dim hover:text-red-400" aria-label="Quitar foto"><X size={11} /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#37C7C0]/40 px-3 py-2 text-sm text-[#37C7C0] hover:bg-[#37C7C0]/10">
                    <ImagePlus size={15} /> Subir trabajos para Ana
                    <input type="file" accept="image/*" multiple onChange={subirEntrenamiento} className="hidden" />
                  </label>
                  <button onClick={entrenarIA} disabled={training || !editing.id || ((editing.galeria as string[]) || []).length < 2}
                    title={!editing.id ? "Guarda primero el tatuador" : ((editing.galeria as string[]) || []).length < 2 ? "Sube al menos 2 fotos" : "Analizar sus fotos y aprender su estilo"}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#37C7C0] px-3 py-2 text-sm font-semibold text-navy transition hover:brightness-110 disabled:opacity-40">
                    <Brain size={15} /> {training ? "Ana está mirando las fotos…" : editing.estiloIA ? "Reentrenar a Ana" : "Entrenar a Ana"}
                  </button>
                  {!!editing.estiloIA && (
                    <div className="mt-2 rounded-lg border border-line/60 bg-navy px-2.5 py-2 text-[11px] leading-relaxed text-bone-dim">
                      <span className="font-semibold text-[#37C7C0]">Lo que Ana aprendió:</span> {String(editing.estiloIA)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {cola && (
        <ImageEditor
          key={cola.i + ":" + cola.files[cola.i]?.name}
          file={cola.files[cola.i]}
          titulo={cola.files.length > 1 ? `Foto ${cola.i + 1} de ${cola.files.length}` : undefined}
          proporcion={cola.prop}
          maxDim={cola.maxDim}
          onListo={(b) => avanzarCola(b)}
          onSinEditar={() => { const c = cola; reducir(c.files[c.i], c.maxDim).then(avanzarCola); }}
          onCancelar={cancelarCola}
        />
      )}
    </div>
  );
}
