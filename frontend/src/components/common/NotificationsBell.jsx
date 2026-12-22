import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Inbox, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getSocket } from '../../utils/socket';
import { timeAgo } from '../../utils/timeAgo';
import { getNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification } from '../../services/notificationService';
import PushOptIn from './PushOptIn';
import { agendaUrlOf, syncPush } from '../../services/pushService';
import { isWatchingRoom } from '../../utils/turnAlert';

/**
 * Campanita de avisos para paciente y médico (idea tomada de NeosVet, 08/12).
 * - Número rojo con los no leídos y lista de los últimos 40.
 * - Se actualiza en vivo por Socket.io (/notifications) y al volver a la pestaña.
 * - "¡Es tu turno!" sale además como aviso grande en cualquier pantalla de CitaMed.
 */
export default function NotificationsBell({ tone = 'light' }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [turnAlert, setTurnAlert] = useState(null);
  const ref = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await getNotifications();
      setItems(data.items || []);
      setUnread(data.unread || 0);
    } catch { /* sin conexión: se reintenta al volver a la pestaña */ }
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    load();
    syncPush(); // repara los avisos push al abrir la app (si el navegador renovó la suscripción)
    const socket = getSocket('/notifications');
    const onNew = (n) => {
      setItems((prev) => [n, ...prev.filter((x) => x.id !== n.id)].slice(0, 40));
      setUnread((u) => u + 1);
      if (n.type === 'turn') {
        // Si ya está viendo la sala de esa cita, la propia sala le dice que es su turno con el botón
        // "Voy entrando": el aviso grande lo taparía
        if (!isWatchingRoom(n.url, window.location.pathname)) setTurnAlert(n);
        try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch { /* iPhone no vibra desde la web */ }
      }
    };
    if (socket) {
      socket.on('notif:new', onNew);
      if (!socket.connected) socket.connect();
    }
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      socket?.off('notif:new', onNew);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!user?.id) return null;

  const go = (url) => {
    if (!url) return;
    if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener');
    else navigate(url);
  };

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      markNotificationRead(n.id).catch(() => {});
    }
    go(agendaUrlOf(n));
  };

  const readAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
    setUnread(0);
    markAllNotificationsRead().catch(() => {});
  };

  const remove = (e, n) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    if (!n.read) setUnread((u) => Math.max(0, u - 1));
    deleteNotification(n.id).catch(() => {});
  };

  const closeTurn = (goToRoom) => {
    const n = turnAlert;
    setTurnAlert(null);
    if (n && !n.read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      markNotificationRead(n.id).catch(() => {});
    }
    if (goToRoom && n) go(n.url);
  };

  const iconTone = tone === 'dark' ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-[#00B9A5] hover:bg-teal-50';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          // Al abrirla se dan por vistos (QA Nacho 17/12: el número se quedaba en 99). La lista
          // conserva el resaltado de los nuevos mientras está abierta.
          if (!open && unread > 0) {
            setUnread(0);
            markAllNotificationsRead().catch(() => {});
          }
          setOpen(!open);
        }}
        className={`relative p-2 rounded-lg transition-colors ${iconTone}`}
        aria-label={unread ? `Avisos, ${unread} sin leer` : 'Avisos'}
        aria-expanded={open}
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none flex items-center justify-center">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="z-[80] fixed left-2 right-2 top-14 sm:absolute sm:top-full sm:mt-2 sm:left-auto sm:right-0 sm:w-96 rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="text-sm font-bold text-[#0D304B]">Avisos</span>
            <div className="flex items-center gap-3">
              {unread > 0 && (
                <button type="button" onClick={readAll} className="text-xs font-semibold text-[#00B9A5] hover:underline flex items-center gap-1">
                  <CheckCheck className="w-4 h-4" /> Marcar leídos
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Cerrar avisos">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-3 pt-3"><PushOptIn /></div>

          <ul className="max-h-[60vh] sm:max-h-96 overflow-y-auto divide-y divide-slate-100 mt-2">
            {items.length === 0 ? (
              <li className="py-10 text-center text-slate-400">
                <Inbox className="w-8 h-8 mx-auto opacity-50" />
                <p className="text-sm mt-2">No tienes avisos.</p>
              </li>
            ) : items.map((n) => (
              <li key={n.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openItem(n)}
                  onKeyDown={(e) => { if (e.key === 'Enter') openItem(n); }}
                  className={`px-4 py-3 flex items-start gap-3 cursor-pointer hover:bg-slate-50 ${n.read ? '' : 'bg-teal-50/60'}`}
                >
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-[#00B9A5]'}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#0D304B]">{n.title}{n.read ? '' : <span className="sr-only"> (sin leer)</span>}</p>
                    {n.body && <p className="text-xs text-slate-600 line-clamp-2">{n.body}</p>}
                    <p className="text-[11px] text-slate-400 mt-0.5">{timeAgo(n.createdAt)}</p>
                  </div>
                  <button type="button" onClick={(e) => remove(e, n)} className="p-1 text-slate-300 hover:text-red-500 shrink-0" aria-label={`Borrar aviso ${n.title}`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {turnAlert && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-6" role="alertdialog" aria-modal="true" aria-labelledby="turn-alert-title">
          <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
            <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center animate-pulse">
              <Bell className="w-8 h-8 text-emerald-600" />
            </div>
            <p id="turn-alert-title" className="mt-4 text-2xl font-extrabold text-[#0D304B]">{turnAlert.title}</p>
            <p className="mt-2 text-slate-600">{turnAlert.body}</p>
            <button type="button" onClick={() => closeTurn(true)} className="mt-6 w-full rounded-xl bg-[#0F766E] py-3 font-bold text-white">Ir a la sala</button>
            <button type="button" onClick={() => closeTurn(false)} className="mt-2 w-full rounded-xl py-2 text-sm font-semibold text-slate-500">Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
}
