// Catálogo de plantillas de WhatsApp de Last Rules (parte PURA: la usan el
// servidor y la bandeja). Cada una se crea en Meta con el mismo nombre y
// cuerpo; Meta la revisa y solo después se puede enviar.
//
// Reglas de Meta que cumplen todas: {{1}} es el primer nombre del cliente,
// ninguna empieza ni termina con una variable y {{2}}, {{3}}… (si existen) son
// textos cortos que escribe el equipo, sin saltos de línea.

export type CategoriaWa = "MARKETING" | "UTILITY";

export type CampoWa = { etiqueta: string; ejemplo: string; max: number };

export type PlantillaWa = {
  nombre: string; // nombre en Meta (minúsculas y guiones bajos)
  titulo: string; // como se ve en el CRM
  grupo: "Seguimiento" | "Retomar en frío" | "Fidelización" | "Citas";
  categoria: CategoriaWa;
  cuando: string; // cuándo usarla
  cuerpo: string; // texto con {{1}} y, si aplica, {{2}}, {{3}}…
  campos?: CampoWa[]; // en orden: el primero llena {{2}}, el segundo {{3}}…
};

export const PLANTILLAS_WA: PlantillaWa[] = [
  // ── Seguimiento ─────────────────────────────────────────────
  {
    nombre: "lr_seguimiento",
    titulo: "Mensaje libre",
    grupo: "Seguimiento",
    categoria: "MARKETING",
    cuando: "Para decir algo puntual cuando la ventana de 24 h ya se cerró.",
    cuerpo: "¡Hola {{1}}! Te escribo de Last Rules Tattoo 🖤 {{2}} Cualquier duda me escribes por aquí.",
    campos: [{ etiqueta: "Tu mensaje", ejemplo: "¿Cómo vas con tu tatuaje? ¿Todo bien con la cicatrización?", max: 400 }],
  },
  {
    nombre: "lr_cotizacion_pendiente",
    titulo: "Cotización pendiente",
    grupo: "Seguimiento",
    categoria: "MARKETING",
    cuando: "2 o 3 días después de enviar una cotización sin respuesta.",
    cuerpo:
      "¡Hola {{1}}! 🖤 Te escribe el equipo de Last Rules Tattoo. Hace unos días hablamos de tu idea de tatuaje y queremos saber si te quedó alguna duda con la propuesta. Podemos ajustar el diseño, el tamaño o la fecha a lo que necesites. ¿Seguimos con tu proyecto?",
  },
  {
    nombre: "lr_diseno_listo",
    titulo: "Diseño listo",
    grupo: "Seguimiento",
    categoria: "MARKETING",
    cuando: "Cuando el boceto o diseño del cliente ya está listo para mostrar.",
    cuerpo:
      "¡Hola {{1}}! 🖤 Tenemos noticias de tu tatuaje en Last Rules Tattoo: tu diseño ya está listo para que lo veas. Respóndenos este mensaje y te lo mostramos por aquí para hacer los ajustes que quieras.",
  },
  {
    nombre: "lr_cuidado_tatuaje",
    titulo: "Cómo va la cicatrización",
    grupo: "Seguimiento",
    categoria: "MARKETING",
    cuando: "3 a 7 días después de tatuar.",
    cuerpo:
      "¡Hola {{1}}! Te escribe Last Rules Tattoo 🖤 ¿Cómo va la cicatrización de tu tatuaje? Recuerda hidratarlo, no rascarlo y protegerlo del sol. Si notas algo raro o quieres que lo revisemos, escríbenos por aquí.",
  },
  // ── Retomar en frío ────────────────────────────────────────
  {
    nombre: "lr_retomar_idea",
    titulo: "Retomar la idea",
    grupo: "Retomar en frío",
    categoria: "MARKETING",
    cuando: "Cliente que preguntó hace 1 o 2 semanas y no volvió a escribir.",
    cuerpo:
      "¡Hola {{1}}! Hace unos días nos escribiste a Last Rules Tattoo 🖤 y no queremos dejar tu idea en el aire. Seguimos con agenda abierta y nos encantaría ayudarte a hacerla realidad. ¿Todavía tienes en mente ese tatuaje?",
  },
  {
    nombre: "lr_agenda_abierta",
    titulo: "Agenda abierta",
    grupo: "Retomar en frío",
    categoria: "MARKETING",
    cuando: "Cliente frío de hace un mes o más; sirve para avisar fechas libres.",
    cuerpo:
      "¡Hola {{1}}! 🖤 En Last Rules Tattoo abrimos espacios en la agenda {{2}}. Como en algún momento nos hablaste de tu tatuaje, quisimos avisarte primero a ti. Si quieres separar tu fecha, respóndenos este mensaje.",
    campos: [{ etiqueta: "Cuándo hay espacios", ejemplo: "para la segunda quincena de enero", max: 80 }],
  },
  {
    nombre: "lr_promo_temporada",
    titulo: "Promo de temporada",
    grupo: "Retomar en frío",
    categoria: "MARKETING",
    cuando: "Promos por fecha especial (Navidad, Black Friday, Amor y Amistad…): llenas la temporada, el descuento y hasta cuándo va.",
    cuerpo:
      "¡Hola {{1}}! 🖤 En Last Rules Tattoo llegó la promo de {{2}}: tienes {{3}} de descuento en tu tatuaje si agendas antes del {{4}}. Los cupos por artista son limitados. Si quieres aprovecharla, respóndenos este mensaje y te ayudamos a separar tu fecha.",
    campos: [
      { etiqueta: "Temporada", ejemplo: "Navidad", max: 40 },
      { etiqueta: "Descuento", ejemplo: "15 %", max: 20 },
      { etiqueta: "Hasta cuándo", ejemplo: "24 de diciembre", max: 40 },
    ],
  },
  {
    nombre: "lr_ultimo_contacto",
    titulo: "Último intento",
    grupo: "Retomar en frío",
    categoria: "MARKETING",
    cuando: "Después de 2 intentos sin respuesta. Cierra con respeto.",
    cuerpo:
      "¡Hola {{1}}! Es el equipo de Last Rules Tattoo 🖤 No queremos insistir de más, así que este es nuestro último mensaje sobre tu idea de tatuaje. Si más adelante quieres retomarla, aquí estaremos para ayudarte. ¡Un abrazo!",
  },
  // ── Fidelización ───────────────────────────────────────────
  {
    nombre: "lr_gracias_cliente",
    titulo: "Gracias por confiar",
    grupo: "Fidelización",
    categoria: "MARKETING",
    cuando: "1 o 2 días después de tatuar a alguien.",
    cuerpo:
      "¡Hola {{1}}! 🖤 Gracias por confiar en Last Rules Tattoo para tu tatuaje. Fue un gusto tenerte en el Templo. Si te gustó la experiencia, nos ayudaría mucho que nos etiquetes en tus fotos o nos dejes una reseña. ¡Te esperamos para el próximo!",
  },
  {
    nombre: "lr_proximo_tatuaje",
    titulo: "El próximo tatuaje",
    grupo: "Fidelización",
    categoria: "MARKETING",
    cuando: "Clientes de hace 2 meses o más: invitarlos a su siguiente pieza.",
    cuerpo:
      "¡Hola {{1}}! 🖤 Ha pasado un tiempo desde tu tatuaje en Last Rules Tattoo y nos encantaría saber cómo lo llevas. Si ya estás pensando en el próximo, cuéntanos tu idea: queremos seguir siendo parte de tu historia.",
  },
  {
    nombre: "lr_retoque",
    titulo: "Revisión y retoque",
    grupo: "Fidelización",
    categoria: "MARKETING",
    cuando: "4 a 6 semanas después de tatuar.",
    cuerpo:
      "¡Hola {{1}}! Ya pasó un mes desde tu tatuaje en Last Rules Tattoo 🖤 Es buen momento para revisar cómo cicatrizó y, si hace falta, agendar tu retoque. ¿Quieres que te reservemos un espacio?",
  },
  // ── Citas ──────────────────────────────────────────────────
  {
    nombre: "lr_confirmacion_cita",
    titulo: "Confirmar cita",
    grupo: "Citas",
    categoria: "UTILITY",
    cuando: "1 o 2 días antes de la cita.",
    cuerpo:
      "¡Hola {{1}}! Te escribo de Last Rules Tattoo 🖤 Tienes tu cita {{2}}. Llega con buena comida, bien hidratado(a) y ropa cómoda. ¿Nos confirmas que asistes?",
    campos: [{ etiqueta: "Fecha y hora de la cita", ejemplo: "el viernes a las 3:00 p. m.", max: 200 }],
  },
];

export const plantillaWa = (nombre: string) => PLANTILLAS_WA.find((p) => p.nombre === nombre);

const limpio = (t: string) => t.replace(/\s+/g, " ").trim();

// Texto final tal como lo recibe el cliente. extras[0] llena {{2}}, extras[1] {{3}}…
export function textoPlantilla(p: PlantillaWa, nombre: string, extras: string[] = []): string {
  let t = p.cuerpo.replaceAll("{{1}}", nombre);
  (p.campos || []).forEach((_, i) => {
    t = t.replaceAll(`{{${i + 2}}}`, extras[i] ?? "");
  });
  return t;
}

// Parámetros para la API de Meta (sin saltos ni espacios repetidos).
export function paramsPlantilla(p: PlantillaWa, nombre: string, extras: string[] = []): string[] {
  return [limpio(nombre), ...(p.campos || []).map((c, i) => limpio(extras[i] || "").slice(0, c.max))];
}

// El primer campo obligatorio que quedó vacío (o undefined si están todos).
export function campoFaltante(p: PlantillaWa, extras: string[] = []): CampoWa | undefined {
  return (p.campos || []).find((_, i) => !limpio(extras[i] || ""));
}
