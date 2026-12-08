import { PublicShell } from "@/components/PublicShell";

export const metadata = { title: "Política de privacidad · Last Rules Tattoo" };

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section className="mt-8">
    <h2 className="font-display text-xl text-bone">{t}</h2>
    <div className="mt-2 space-y-2 text-sm leading-relaxed text-bone-dim">{children}</div>
  </section>
);

export default function Privacidad() {
  return (
    <PublicShell>
      <article className="mx-auto max-w-3xl px-5 py-12 md:px-10">
        <h1 className="font-display text-3xl text-bone md:text-4xl">Política de privacidad</h1>
        <p className="mt-2 text-xs text-gold-soft">Última actualización: 8 de diciembre de 2026</p>
        <S t="Quiénes somos">
          <p>Last Rules Tattoo es un estudio de tatuajes en Colombia. Esta política explica cómo tratamos los datos de las personas que nos escriben, agendan citas o usan nuestro sistema interno (Last Rules OS), conforme a la Ley 1581 de 2012 de protección de datos personales.</p>
        </S>
        <S t="Qué datos recogemos">
          <p>Nombre, número de teléfono o usuario de Instagram y Facebook, los mensajes, fotos y archivos que nos envías por WhatsApp, Instagram o Messenger, y los datos de tus citas (fecha, artista, diseño y abonos).</p>
        </S>
        <S t="Para qué los usamos">
          <p>Para responderte, cotizar y diseñar tu tatuaje, agendar y recordarte tus citas, hacer seguimiento a tu cicatrización y, si lo aceptas, avisarte de fechas disponibles o novedades del estudio. No vendemos ni cedemos tus datos a terceros.</p>
        </S>
        <S t="Google (Calendario y Drive)">
          <p>Nuestro sistema se conecta con la cuenta de Google del estudio para manejar la agenda (Google Calendar) y guardar copias de seguridad de la información del estudio (Google Drive). Solo accede a los archivos que el propio sistema crea en esa cuenta; no lee otros archivos. El uso de la información recibida de las APIs de Google se ajusta a la Política de Datos de Usuario de los Servicios de API de Google, incluidos los requisitos de uso limitado.</p>
        </S>
        <S t="Dónde se guardan">
          <p>En proveedores de nube con acceso restringido al equipo del estudio (base de datos y almacenamiento cifrados, y copias en Google Drive del estudio). Las conversaciones llegan a través de las plataformas de Meta (WhatsApp, Instagram y Messenger), que tienen sus propias políticas.</p>
        </S>
        <S t="Tus derechos">
          <p>Puedes pedir en cualquier momento conocer, corregir o borrar tus datos, o que dejemos de escribirte, respondiendo «no más mensajes» en el chat o escribiendo a tattoolastrules@gmail.com.</p>
        </S>
      </article>
    </PublicShell>
  );
}
