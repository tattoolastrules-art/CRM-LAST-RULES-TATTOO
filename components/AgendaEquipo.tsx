"use client";

import { useEffect, useState } from "react";

type Ev = { id: string; titulo: string; inicio: string; fin: string; todoElDia: boolean; privado: boolean };
type Persona = { email: string; nombre: string; eventos: Ev[]; error?: string };

const dia = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short" });
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });

// Agenda de todo el equipo, juntas (solo la ve el administrador; si no es admin no muestra nada).
export default function AgendaEquipo() {
  const [personas, setPersonas] = useState<Persona[] | null>(null);
  const [cargando, setCargando] = useState(false);

  function cargar() {
    setCargando(true);
    fetch("/api/google/equipo")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPersonas(d?.personas ?? null))
      .catch(() => setPersonas(null))
      .finally(() => setCargando(false));
  }
  useEffect(cargar, []);

  async function quitar(email: string) {
    if (!confirm("¿Dejar de mostrar la agenda de " + email + "? Esa persona puede volver a conectarla cuando quiera.")) return;
    await fetch("/api/google/equipo?email=" + encodeURIComponent(email), { method: "DELETE" });
    cargar();
  }

  if (personas === null) return null;
  return (
    <details className="mb-4 shrink-0 rounded-2xl border border-line/60 bg-navy-soft/60 p-4" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) cargar(); }}>
      <summary className="cursor-pointer text-sm font-medium text-bone">Agenda del equipo <span className="ml-1 text-xs font-normal text-bone-dim">({personas.length} conectad{personas.length === 1 ? "a" : "as"})</span></summary>
      <div className="mb-1 mt-3 flex items-center justify-between gap-2">
        <span />
        <button onClick={cargar} className="rounded-lg border border-line/60 px-2.5 py-1 text-xs text-bone-dim hover:text-bone">{cargando ? "Actualizando…" : "Actualizar"}</button>
      </div>
      <p className="mb-3 text-xs text-bone-dim">
        Próximas 3 semanas de quienes conectaron su Google Calendar. Lo que cada persona marque como <b>Privado</b> en Google aquí sale solo como «Ocupado».
        Para aparecer en esta lista, cada persona entra a <b>Agenda → Conectar Google Calendar</b> una vez.
      </p>
      {personas.length === 0 ? (
        <p className="text-xs text-bone-dim">Todavía nadie ha conectado su agenda.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {personas.map((p) => (
            <div key={p.email} className="rounded-xl border border-line/50 bg-navy/40 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-gold-soft">{p.nombre || p.email}</div>
                  <div className="truncate text-[11px] text-bone-dim">{p.email}</div>
                </div>
                <button onClick={() => quitar(p.email)} className="shrink-0 text-[11px] text-bone-dim underline-offset-2 hover:text-bone hover:underline">Quitar</button>
              </div>
              {p.error ? (
                <div className="text-xs text-[#ef6a6a]">{p.error}</div>
              ) : p.eventos.length === 0 ? (
                <div className="text-xs text-bone-dim">Sin eventos en estas semanas.</div>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {p.eventos.map((e) => (
                    <li key={e.id} className="flex gap-2 text-xs">
                      <span className="w-[88px] shrink-0 text-bone-dim">{dia(e.inicio)}{e.todoElDia ? "" : " · " + hora(e.inicio)}</span>
                      <span className={e.privado ? "italic text-bone-dim" : "text-bone"}>{e.titulo}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
