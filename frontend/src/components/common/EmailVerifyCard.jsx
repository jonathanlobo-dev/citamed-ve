/**
 * EmailVerifyCard - CITAMED.VE
 * Tarjeta "Confirma tu correo" (diseño REV1 de Nacho): va en el inicio y en Mi cuenta,
 * en lugar de la franja amarilla que salía arriba de todas las pantallas.
 */
import { Link } from 'react-router-dom';
import { MailWarning } from 'lucide-react';

export default function EmailVerifyCard({ returnTo = '/cuenta', className = '' }) {
  return (
    <section className={`rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3 ${className}`}>
      <MailWarning className="w-5 h-5 shrink-0 text-amber-700" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="font-bold text-amber-900">Confirma tu correo</p>
        <p className="text-sm text-amber-800">Así puedes recuperar tu clave y recibir avisos.</p>
      </div>
      <Link
        to={`/verificar/email?returnTo=${encodeURIComponent(returnTo)}`}
        className="shrink-0 rounded-xl bg-[#0B2D4A] px-3 py-2 text-sm font-bold text-white hover:bg-[#071C2E]"
      >
        Confirmar
      </Link>
    </section>
  );
}
