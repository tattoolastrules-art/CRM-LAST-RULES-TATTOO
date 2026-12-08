import { PublicShell } from "@/components/PublicShell";

export const metadata = { title: "Condiciones del servicio · Last Rules Tattoo" };

export default function Terminos() {
  return (
    <PublicShell>
      <article className="mx-auto max-w-3xl px-5 py-12 text-sm leading-relaxed text-bone-dim md:px-10">
        <h1 className="font-display text-3xl text-bone md:text-4xl">Condiciones del servicio</h1>
        <p className="mt-2 text-xs text-gold-soft">Última actualización: 8 de diciembre de 2026</p>
        <p className="mt-8">Last Rules OS es el sistema interno de Last Rules Tattoo para atender clientes, agendar citas y organizar el trabajo del estudio. Solo pueden entrar las personas del equipo con usuario y contraseña asignados.</p>
        <p className="mt-4">Las citas, abonos, diseños y reprogramaciones se rigen por lo acordado con el estudio en cada caso. Los mensajes que recibes de nosotros por WhatsApp, Instagram o Messenger están relacionados con tu proceso de tatuaje; puedes pedir que no te escribamos más en cualquier momento.</p>
        <p className="mt-4">El tratamiento de tus datos se explica en la <a href="/privacidad" className="text-gold-soft underline">política de privacidad</a>. Dudas: tattoolastrules@gmail.com.</p>
      </article>
    </PublicShell>
  );
}
