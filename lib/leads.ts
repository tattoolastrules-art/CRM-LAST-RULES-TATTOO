// Reservas / leads que llegan del formulario de la web pública.
// Almacén en Neon (o JSON local) bajo la clave "leads".

import { randomUUID } from "crypto";
import { loadJSON, saveJSON } from "./store";

export interface Lead {
  id: string; nombre: string; contacto: string; servicio: string;
  presupuesto: string; idea: string; fecha: string; estado: string; origen: string;
  notas: string; maestro: string; fechaCita: string;
  seguimientos?: Record<string, string>; // pasos de seguimiento ya enviados
  fuente?: string; // de dónde llegó: anuncio de Meta, web · Google Ads, Instagram…
  cerradoEn?: string; // ISO: cuándo pasó a «cerrado» (base de los mensajes post tatuaje)
}

const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);

export async function getLeads(): Promise<Lead[]> {
  return loadJSON<Lead[]>("leads", []);
}

export async function addLead(item: Record<string, unknown>): Promise<Lead> {
  const leads = await getLeads();
  const lead: Lead = {
    id: randomUUID().slice(0, 8),
    nombre: s(item.nombre, 120),
    contacto: s(item.contacto, 120),
    servicio: s(item.servicio, 160),
    presupuesto: s(item.presupuesto, 160),
    idea: s(item.idea, 1200),
    fecha: new Date().toISOString(),
    estado: "nuevo",
    origen: s(item.origen || "web", 40),
    notas: "",
    maestro: "",
    fechaCita: "",
    ...(item.fuente ? { fuente: s(item.fuente, 200) } : {}),
  };
  leads.unshift(lead);
  await saveJSON("leads", leads.slice(0, 500));
  return lead;
}

// Crea o actualiza el lead por contacto (evita duplicados del mismo número/canal).
export async function upsertLeadByContact(item: Record<string, unknown>): Promise<Lead> {
  const leads = await getLeads();
  const contacto = s(item.contacto, 120);
  const origen = s(item.origen || "web", 40);
  const found = contacto ? leads.find((l) => l.contacto === contacto && l.origen === origen) : undefined;
  if (found) {
    const nuevaIdea = s(item.idea, 500);
    if (nuevaIdea) found.idea = s(found.idea ? found.idea + " | " + nuevaIdea : nuevaIdea, 1200);
    found.fecha = new Date().toISOString();
    if (item.fuente && (!found.fuente || /^Anuncio/.test(String(item.fuente)))) found.fuente = s(item.fuente, 200);
    if (found.estado === "descartado") found.estado = "nuevo";
    await saveJSON("leads", leads);
    return found;
  }
  return addLead(item);
}

export async function updateLead(id: string, patch: Partial<Lead>) {
  const leads = await getLeads();
  const i = leads.findIndex((l) => l.id === id);
  if (i >= 0) {
    const antes = leads[i].estado;
    leads[i] = { ...leads[i], ...patch, id };
    // Al pasar a «cerrado» se anota la fecha: los mensajes de cuidados cuentan desde ahí
    // cuando la fecha de la cita no es una fecha válida (en el chat se escribe a mano).
    if (leads[i].estado === "cerrado" && antes !== "cerrado") leads[i].cerradoEn = new Date().toISOString();
    await saveJSON("leads", leads);
  }
  return leads;
}

export async function removeLead(id: string) {
  const leads = (await getLeads()).filter((l) => l.id !== id);
  await saveJSON("leads", leads);
  return leads;
}
