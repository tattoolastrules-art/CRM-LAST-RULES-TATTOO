"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

type Tat = { id: string; nombre: string };

// Agendar una cita sin salir del chat: queda en la Agenda y, si el calendario del estudio está conectado,
// también en Google (con invitación al tatuador).
export default function AgendarCita({ cliente, onCerrar, onAgendada }: { cliente: string; onCerrar: () => void; onAgendada: (resumen: string) => void }) {
  const [tats, setTats] = useState<Tat[]>([]);
  const [f, setF] = useState({ maestroId: "", fecha: "", start: 14, durHours: 2, tipo: "sesion" as "sesion" | "asesoria", abono: false, pieza: "", estilo: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/content").then((r) => (r.ok ? r.json() : null)).then((c) => {
      const l = ((c?.tatuadores || []) as { id: string; nombre: string; activo?: boolean }[]).filter((t) => t.activo !== false);
      setTats(l);
      if (l[0]) setF((x) => ({ ...x, maestroId: x.maestroId || l[0].id }));
    }).catch(() => {});
  }, []);

  async function guardar() {
    if (!f.maestroId || !f.fecha) { setError("Elige el tatuador y la fecha"); return; }
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/citas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "upsert", item: { ...f, coleccionista: cliente } }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || "No se pudo agendar"); return; }
      const t = tats.find((x) => x.id === f.maestroId)?.nombre || "";
      onAgendada(`${f.fecha} ${f.start}:00 · ${t}`);
    } finally { setBusy(false); }
  }

  const campo = "mt-1 w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3 py-2 text-sm text-[#e9edef] outline-none";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onCerrar}>
      <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#111b21] p-4 text-[#e9edef]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-medium">Agendar cita · {cliente}</span>
          <button onClick={onCerrar} aria-label="Cerrar" className="text-[#8696a0]"><X size={18} /></button>
        </div>
        <div className="space-y-3">
          <label className="block text-[11px] text-[#8696a0]">Tatuador
            <select value={f.maestroId} onChange={(e) => setF({ ...f, maestroId: e.target.value })} className={campo}>
              {tats.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="col-span-3 block text-[11px] text-[#8696a0] sm:col-span-1">Fecha
              <input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} className={campo} />
            </label>
            <label className="col-span-2 block text-[11px] text-[#8696a0] sm:col-span-1">Hora
              <select value={f.start} onChange={(e) => setF({ ...f, start: +e.target.value })} className={campo}>
                {Array.from({ length: 13 }, (_, i) => 8 + i).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </label>
            <label className="col-span-1 block text-[11px] text-[#8696a0]">Duración
              <select value={f.durHours} onChange={(e) => setF({ ...f, durHours: +e.target.value })} className={campo}>
                {[1, 2, 3, 4, 5, 6, 8].map((h) => <option key={h} value={h}>{h} h</option>)}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#8696a0]">
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.tipo === "sesion"} onChange={() => setF({ ...f, tipo: "sesion" })} /> Sesión</label>
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.tipo === "asesoria"} onChange={() => setF({ ...f, tipo: "asesoria" })} /> Asesoría</label>
            {f.tipo === "sesion" && <label className="ml-auto flex items-center gap-1.5"><input type="checkbox" checked={f.abono} onChange={(e) => setF({ ...f, abono: e.target.checked })} /> Abono</label>}
          </div>
          <label className="block text-[11px] text-[#8696a0]">Pieza o idea
            <input value={f.pieza} onChange={(e) => setF({ ...f, pieza: e.target.value })} placeholder="Ej: león en el antebrazo" className={campo} />
          </label>
          {error && <div className="text-xs text-[#ef6a6a]">{error}</div>}
          <button onClick={guardar} disabled={busy} className="w-full rounded-lg bg-[#00a884] py-2 text-sm font-medium text-[#0b141a] disabled:opacity-50">{busy ? "Agendando…" : "Agendar"}</button>
        </div>
      </div>
    </div>
  );
}
