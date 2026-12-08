"use client";

import { useEffect, useState } from "react";
import { Power, ShieldCheck, Sparkles, HardDriveUpload } from "lucide-react";

const MODULOS = [
  { id: "flujos", label: "Flujos", desc: "Constructor de conversaciones" },
  { id: "omni", label: "Omnicanal", desc: "Inbox estilo WhatsApp" },
  { id: "crm", label: "CRM", desc: "Dashboard de clientes" },
  { id: "reservas", label: "Reservas", desc: "Leads de la web y WhatsApp" },
  { id: "planner", label: "Planner", desc: "Planificador de marketing" },
  { id: "agenda", label: "Agenda", desc: "Calendario de los tatuadores" },
  { id: "sitio", label: "Sitio", desc: "Contenido de la web pública" },
];

// Ideas de evolución del sistema (requieren desarrollo de PRODY-G)
const IDEAS = [
  "Ana podría entender las fotos de referencia que envían los clientes y describirlas al tatuador.",
  "Recordatorios automáticos de cita por WhatsApp 24h y 2h antes — menos inasistencias.",
  "Reporte semanal automático de leads y cierres directo al WhatsApp del equipo.",
  "El Planner podría sugerir ideas de contenido con IA según tendencias de tatuaje.",
  "Catálogo Flash Day con reserva y abono en línea desde la web.",
  "Panel de métricas de Ana: cuántas conversaciones cierra sola por semana.",
  "Encuesta post-sesión automática y reseñas de Google con un clic.",
];

type EstadoDrive = { conectado: boolean; cuenta: string; ultimoJson: string; ultimoArchivos: string; archivos: number; ultimoError: string; carpeta: string };
const fechaCorta = (iso: string) => (iso ? new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" }) : "nunca");

// Copias de seguridad en Google Drive: completo cada semana + archivos de los chats cada día.
function RespaldoDrive() {
  const [e, setE] = useState<EstadoDrive | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState(() => {
    if (typeof window === "undefined") return "";
    const q = new URLSearchParams(window.location.search).get("drive");
    return q === "ok" ? "✅ Drive conectado. Ya puedes respaldar." : q ? "⚠️ No se pudo conectar Drive. Inténtalo de nuevo." : "";
  });

  useEffect(() => {
    fetch("/api/respaldo").then((r) => (r.ok ? r.json() : null)).then(setE).catch(() => {});
  }, []);

  async function ahora() {
    setTrabajando(true);
    setMsg("Respaldando… (la primera vez puede tardar unos minutos)");
    try {
      const r = await fetch("/api/respaldo", { method: "POST" });
      const j = await r.json();
      if (j.estado) setE(j.estado);
      setMsg(j.ok ? `✅ Listo: respaldo completo${j.archivos ? ` + ${j.archivos} archivos` : ""}.` : "⚠️ " + (j.error || "Falló el respaldo"));
    } catch {
      setMsg("⚠️ Se cortó la conexión. El respaldo automático sigue mañana.");
    } finally {
      setTrabajando(false);
    }
  }

  if (!e) return null;
  return (
    <div className="glass mb-6 rounded-xl p-4">
      <div className="mb-2 flex items-center gap-2">
        <HardDriveUpload size={16} className="text-gold" />
        <div className="text-sm font-semibold text-bone">Copias de seguridad en Google Drive</div>
      </div>
      {!e.conectado ? (
        <div className="text-[12px] text-bone-dim">
          Todavía no hay una cuenta de Drive conectada. El CRM solo podrá ver los archivos que él mismo cree.
          <div className="mt-3">
            <a href="/api/respaldo/conectar" className="rounded-lg bg-gold px-3 py-1.5 text-[12px] font-semibold text-navy">Conectar Google Drive</a>
          </div>
        </div>
      ) : (
        <div className="space-y-1 text-[12px] text-bone-dim">
          <div>
            Cuenta: <span className="text-bone">{e.cuenta || "conectada"}</span>
            {e.carpeta && <> · <a href={e.carpeta} target="_blank" rel="noopener noreferrer" className="text-gold underline">Abrir carpeta</a></>}
          </div>
          <div>
            Último respaldo completo: <span className="text-bone">{fechaCorta(e.ultimoJson)}</span> · Archivos de chats copiados: <span className="text-bone">{e.archivos}</span>
          </div>
          <div className="text-[11px]">Automático: completo cada semana y archivos nuevos cada día.</div>
          {e.ultimoError && <div className="text-[11px] text-red-400">Último error: {e.ultimoError}</div>}
          <div className="flex gap-2 pt-2">
            <button onClick={ahora} disabled={trabajando} className="rounded-lg bg-gold px-3 py-1.5 text-[12px] font-semibold text-navy disabled:opacity-50">
              {trabajando ? "Respaldando…" : "Respaldar ahora"}
            </button>
            <a href="/api/respaldo/conectar" className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-bone-dim">Cambiar cuenta</a>
          </div>
        </div>
      )}
      {msg && <div className="mt-2 text-[12px] text-bone">{msg}</div>}
    </div>
  );
}

export default function SistemaAdmin() {
  const [mods, setMods] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => (r.ok ? r.json() : null)).then((s) => s && setMods(s.modules || {})).catch(() => {});
  }, []);

  async function toggle(id: string) {
    if (!mods) return;
    const next = { ...mods, [id]: !(mods[id] ?? true) };
    setMods(next);
    setBusy(true);
    try {
      const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modules: next }) });
      if (!r.ok) { setMods(mods); alert("Solo PRODY-G puede administrar módulos."); }
    } finally { setBusy(false); }
  }

  if (!mods) return <div className="p-6 text-bone-dim">Cargando…</div>;

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mb-4 flex items-center gap-2">
        <ShieldCheck size={18} className="text-gold" />
        <div>
          <div className="font-display text-lg text-bone">Sistema · Control PRODY-G</div>
          <div className="text-[11px] text-bone-dim">Enciende o apaga módulos del OS. Los cambios aplican para todos los usuarios al recargar.</div>
        </div>
      </div>

      <RespaldoDrive />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULOS.map((m) => {
          const on = mods[m.id] ?? true;
          return (
            <button
              key={m.id}
              onClick={() => toggle(m.id)}
              disabled={busy}
              className={`glass flex items-center justify-between rounded-xl p-4 text-left transition hover:-translate-y-0.5 ${on ? "" : "opacity-60"}`}
            >
              <div>
                <div className="text-sm font-semibold text-bone">{m.label}</div>
                <div className="text-[11px] text-bone-dim">{m.desc}</div>
              </div>
              <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${on ? "bg-[#3FB37F]/15 text-[#3FB37F]" : "bg-line/40 text-bone-dim"}`}>
                <Power size={12} /> {on ? "ON" : "OFF"}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-8">
        <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-widest text-bone-dim">
          <Sparkles size={13} className="text-gold" /> Evoluciones posibles del sistema
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {IDEAS.map((idea, i) => (
            <div key={i} className="rounded-lg border border-gold/15 bg-navy-soft px-3 py-2 text-[12px] text-bone-dim">
              💡 {idea} <span className="text-[10px] text-gold-soft/70">— desarrollo PRODY-G</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
