/**
 * AccountBanners - CITAMED.VE
 * Avisos fijos arriba: correo sin verificar y verificación profesional del médico.
 */
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MailWarning, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getAccountBanners } from '../../config/accountBanners';

const TONES = {
  warning: 'bg-amber-50 border-amber-200 text-amber-900',
  info: 'bg-slate-50 border-slate-200 text-slate-900',
  danger: 'bg-red-50 border-red-200 text-red-900'
};

export default function AccountBanners() {
  const { user, refreshUser } = useAuth();
  const { pathname } = useLocation();
  const userId = user?.id;

  // Se trae el estado real (la copia guardada puede estar vieja). Al médico sin verificar se le
  // vuelve a consultar al cambiar de pantalla: si acaba de enviar sus documentos, el aviso se
  // actualiza sin tener que cerrar sesión (QA: decía "falta enviar" con los documentos ya enviados)
  const pendingDoctor = user?.role === 'doctor' && user?.profile?.isVerified !== true;
  useEffect(() => {
    if (userId) refreshUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, pendingDoctor ? pathname : null]);

  const banners = getAccountBanners(user, pathname);
  if (banners.length === 0) return null;

  return (
    <div role="region" aria-label="Avisos de tu cuenta">
      {banners.map((b) => {
        const Icon = b.key === 'email' ? MailWarning : ShieldAlert;
        return (
          <div key={b.key} className={`border-b px-4 py-2.5 ${TONES[b.tone]}`} data-testid={`banner-${b.key}`}>
            <div className="container mx-auto flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="flex items-start gap-2 min-w-0">
                <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                {/* El texto va en su propio span: el iPhone convierte el correo en enlace y, suelto
                    dentro del flex, lo partía en tres columnas */}
                <span className="min-w-0 break-words">{b.text}</span>
              </span>
              <Link to={b.to} className="inline-flex items-center min-h-[40px] px-2 -mx-2 font-semibold underline underline-offset-2 whitespace-nowrap">
                {b.actionLabel}
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
