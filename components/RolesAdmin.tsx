"use client";

import { useEffect, useState } from "react";
import { Plus, Save, Trash2, X, Lock } from "lucide-react";

type Permiso = { id: string; label: string; ayuda: string };
type Rol = { id: string; nombre: string; permisos: Record<string, boolean>; fijo?: boolean };
type Borrador = { id?: string; nombre: string; permisos: Record<string, boolean> };

// Pestaña «Roles»: el administrador crea roles y enciende/apaga lo que cada uno puede ver y hacer.
export default function RolesAdmin({ onVolver }: { onVolver: () => void }) {
  const [roles, setRoles] = useState<Rol[]>([]);
  const [permisos, setPermisos] = useState<Permiso[]>([]);
  const [edit, setEdit] = useState<Borrador | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function post(body: unknown) {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) { setError(d.error || "No se pudo guardar"); return false; }
      setRoles(d.roles); setPermisos(d.permisos);
      return true;
    } finally { setBusy(false); }
  }
  useEffect(() => {
    fetch("/api/roles").then((r) => r.json()).then((d) => { setRoles(d.roles || []); setPermisos(d.permisos || []); }).catch(() => {});
  }, []);

  async function guardar() {
    if (!edit) return;
    if (await post({ action: "upsert", rol: edit })) setEdit(null);
  }
  async function borrar(r: Rol) {
    if (!confirm(`¿Borrar el rol «${r.nombre}»?`)) return;
    await post({ action: "delete", id: r.id });
  }
  const resumen = (r: Rol) => permisos.filter((p) => r.permisos[p.id]).map((p) => p.label).join(" · ") || "Sin permisos";

  return (
    <div className="flex h-full flex-col p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <div className="font-display text-lg text-bone">Roles y permisos</div>
          <div className="text-[11px] text-bone-dim">Crea un rol y enciende o apaga lo que puede ver y hacer. Luego se lo asignas a cada usuario.</div>
        </div>
        <div className="flex gap-2">
          <button onClick={onVolver} className="rounded-lg border border-line px-3 py-1.5 text-sm text-bone-dim hover:text-bone">← Usuarios</button>
          <button onClick={() => { setError(""); setEdit({ nombre: "", permisos: {} }); }} className="flex items-center gap-1.5 rounded-lg border border-gold/30 bg-gold/10 px-3 py-1.5 text-sm text-gold-soft hover:bg-gold/20"><Plus size={15} /> Nuevo rol</button>
        </div>
      </div>
      {error && <div className="mb-3 rounded-lg border border-[#ef6a6a]/40 bg-[#ef6a6a]/10 px-3 py-2 text-xs text-[#ef6a6a]">{error}</div>}
      <div className="grid flex-1 gap-4 overflow-hidden lg:grid-cols-[1fr_380px]">
        <div className="glass space-y-2 overflow-auto rounded-xl p-3">
          {roles.map((r) => (
            <div key={r.id} className="flex items-start gap-3 rounded-lg border border-line/60 bg-navy-soft px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-medium text-bone">{r.nombre}{r.fijo && <Lock size={12} className="text-gold" />}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-bone-dim">{r.fijo ? "Puede todo y administra usuarios y roles (no se edita)" : resumen(r)}</div>
              </div>
              {!r.fijo && (
                <div className="flex shrink-0 gap-2 text-bone-dim">
                  <button onClick={() => { setError(""); setEdit({ id: r.id, nombre: r.nombre, permisos: { ...r.permisos } }); }} className="text-xs underline-offset-2 hover:text-gold-soft hover:underline">Editar</button>
                  {!["artista", "tatuador"].includes(r.id) && <button onClick={() => borrar(r)} aria-label="Borrar rol" className="hover:text-[#ef6a6a]"><Trash2 size={15} /></button>}
                </div>
              )}
            </div>
          ))}
        </div>
        {edit && (
          <div className="glass overflow-auto rounded-xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-sm text-bone">{edit.id ? "Editar rol" : "Nuevo rol"}</span>
              <button onClick={() => setEdit(null)} className="text-bone-dim hover:text-bone"><X size={16} /></button>
            </div>
            <label className="block">
              <span className="text-[11px] text-bone-dim">Nombre del rol</span>
              <input value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} placeholder="Ej: Recepción"
                className="mt-1 w-full rounded-lg border border-line bg-navy-soft px-3 py-2 text-sm text-bone outline-none focus:border-gold/50" />
            </label>
            <div className="mt-4 space-y-2">
              {permisos.map((p) => {
                const on = !!edit.permisos[p.id];
                return (
                  <button key={p.id} type="button" onClick={() => setEdit({ ...edit, permisos: { ...edit.permisos, [p.id]: !on } })}
                    className="flex w-full items-center gap-3 rounded-lg border border-line/60 bg-navy-soft px-3 py-2 text-left">
                    <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-[#3FB37F]" : "bg-white/15"}`} aria-hidden>
                      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm text-bone">{p.label}</span>
                      <span className="block text-[11px] leading-snug text-bone-dim">{p.ayuda}</span>
                    </span>
                    <span className="sr-only">{on ? "encendido" : "apagado"}</span>
                  </button>
                );
              })}
            </div>
            <button onClick={guardar} disabled={busy || !edit.nombre.trim()} className="mt-4 flex items-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy hover:bg-gold-soft disabled:opacity-50"><Save size={15} /> Guardar</button>
          </div>
        )}
      </div>
    </div>
  );
}
