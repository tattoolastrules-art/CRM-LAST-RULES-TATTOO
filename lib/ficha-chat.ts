// Ficha del cliente y estados de cada chat de la bandeja (parte PURA: la usan el
// servidor y la bandeja). Ideas traídas del CRM de Urbania (NEXO): embudo por
// etapas con motivo obligatorio al perder/descartar, temperatura del lead
// (caliente → súper frío), historial de cambios y bandeja limpia (archivar).

import type { Stage } from "./types";

// corto = lo que se ve en la etiqueta de la lista de chats (si falta, la primera palabra).
export const ETAPAS: { id: Stage; label: string; color: string; corto?: string }[] = [
  { id: "nuevo", label: "Nuevo", color: "#8696a0" },
  { id: "calificando", label: "Calificando", color: "#53bdeb" },
  { id: "cotizado", label: "Cotizado", color: "#a78bfa" },
  { id: "seguimiento_interes", label: "Seguimiento de interés", color: "#f472b6", corto: "Interés" },
  { id: "asesoria", label: "Asesoría", color: "#22d3ee" },
  { id: "agendando", label: "Agendando", color: "#f5a623" },
  { id: "abono", label: "Abono", color: "#C5A059" },
  { id: "cerrado", label: "Cerrado (tatuado)", color: "#00a884" },
  { id: "seguimiento_post", label: "Seguimiento post tattoo", color: "#34d399", corto: "Post tattoo" },
  { id: "perdido", label: "Perdido", color: "#ef6a6a" },
];

export type Temperatura = "caliente" | "tibio" | "frio" | "super_frio";
export const TEMPERATURAS: { id: Temperatura; label: string; emoji: string; color: string; cuando: string }[] = [
  { id: "caliente", label: "Caliente", emoji: "🔥", color: "#ef6a6a", cuando: "Quiere agendar ya: tiene idea, zona y presupuesto." },
  { id: "tibio", label: "Tibio", emoji: "🌤️", color: "#f5a623", cuando: "Interesado, pero aún sin fecha o comparando." },
  { id: "frio", label: "Frío", emoji: "❄️", color: "#53bdeb", cuando: "Preguntó y dejó de responder unos días." },
  { id: "super_frio", label: "Súper frío", emoji: "🧊", color: "#8696a0", cuando: "Semanas sin respuesta: solo plantillas de retomar." },
];

// En qué bandeja está el chat. «activo» = la cola de trabajo de siempre.
export type Bandeja = "activo" | "archivado" | "descartado";

export const MOTIVOS_DESCARTE = [
  "No aplica / no califica",
  "Menor de edad",
  "Solo preguntaba precio",
  "Fuera de Bogotá",
  "Presupuesto muy bajo",
  "Spam o publicidad",
  "Número equivocado",
  "Otro",
] as const;

// Ficha técnica del cliente (todo opcional; se llena desde el chat).
export interface FichaCliente {
  telefono?: string;
  correo?: string;
  ciudad?: string;
  edad?: string;
  idea?: string;
  estilo?: string;
  zona?: string; // zona del cuerpo
  tamano?: string;
  color?: string; // color o blanco y negro
  presupuesto?: string;
  maestro?: string; // tatuador asignado
  fechaCita?: string;
  alergias?: string; // salud: alergias, piel, medicamentos
  notas?: string;
  etiquetas?: string[];
}

export const CAMPOS_FICHA: { k: Exclude<keyof FichaCliente, "etiquetas">; label: string; ph: string; largo?: boolean; max: number }[] = [
  { k: "telefono", label: "Teléfono", ph: "300 123 4567", max: 40 },
  { k: "correo", label: "Correo", ph: "cliente@correo.com", max: 120 },
  { k: "ciudad", label: "Ciudad / barrio", ph: "Bogotá · Chapinero", max: 80 },
  { k: "edad", label: "Edad", ph: "25", max: 10 },
  { k: "idea", label: "Idea del tatuaje", ph: "León realista con corona", largo: true, max: 500 },
  { k: "estilo", label: "Estilo", ph: "Realismo, línea fina, blackwork…", max: 80 },
  { k: "zona", label: "Zona del cuerpo", ph: "Antebrazo derecho", max: 80 },
  { k: "tamano", label: "Tamaño", ph: "15 cm", max: 40 },
  { k: "color", label: "Color", ph: "Blanco y negro / a color", max: 40 },
  { k: "presupuesto", label: "Presupuesto", ph: "$600.000", max: 60 },
  { k: "maestro", label: "Tatuador", ph: "Quién lo hace", max: 60 },
  { k: "fechaCita", label: "Fecha de cita", ph: "Viernes 19 dic, 3 p. m.", max: 80 },
  { k: "alergias", label: "Salud / alergias", ph: "Alergias, piel sensible, medicamentos", max: 200 },
  { k: "notas", label: "Notas internas", ph: "Lo que el equipo debe saber", largo: true, max: 1000 },
];

export interface CambioChat { at: string; por: string; cambio: string }

export const etapaDe = (id?: string) => ETAPAS.find((e) => e.id === id);
export const temperaturaDe = (id?: string) => TEMPERATURAS.find((t) => t.id === id);

// Limpia lo que manda el navegador: solo campos conocidos y con su largo máximo.
export function limpiarFicha(raw: unknown): FichaCliente {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const f: FichaCliente = {};
  for (const c of CAMPOS_FICHA) {
    const v = String(r[c.k] ?? "").trim().slice(0, c.max);
    if (v) f[c.k] = v;
  }
  if (Array.isArray(r.etiquetas)) {
    const et = r.etiquetas.map((x) => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, 12);
    if (et.length) f.etiquetas = [...new Set(et)];
  }
  return f;
}
