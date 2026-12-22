/**
 * DoctorShell - CitaMed
 * Barra superior y menú lateral del espacio del médico. Es la misma en todas sus pantallas
 * (panel, agenda, perfil, cobros...), para que no parezca que se cambia de sistema.
 * En computadora el menú queda fijo a la izquierda y se puede recoger a solo iconos (se recuerda en el
 * navegador); en el teléfono se abre como panel lateral.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutGrid, CalendarDays, Wallet, User, Search, LogOut, Plus, Armchair, Users,
  BarChart3, UserCheck, Menu, X, Settings, BadgeCheck,
  PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FEATURES } from '../../config/features';
import BrandLogo from '../common/BrandLogo';
import useDoctorProfile from '../../hooks/useDoctorProfile';
import { doctorTitle, genderOf } from '../../utils/doctorTitle';
import NotificationsBell from '../common/NotificationsBell';
import usePlanLimits from '../../hooks/usePlanLimits';

const NAVY = '#0D304B';
const TEAL = '#00B9A5';

const COLLAPSED_KEY = 'citamed_menu_recogido';
const readCollapsed = () => {
  try { return localStorage.getItem(COLLAPSED_KEY) === 'true'; } catch { return false; }
};

// Reportes y Mi asistente son del plan Pro: en Básico (con los límites encendidos) no aparecen
const buildMySpace = (can) => [
  { to: '/medico/dashboard', label: 'Mi consultorio', icon: LayoutGrid },
  { to: '/medico/consulta/nueva', label: 'Nueva consulta', icon: Plus },
  { to: '/medico/agenda', label: 'Mi agenda', icon: CalendarDays },
  { to: '/medico/sala-espera', label: 'Sala de espera', icon: Armchair },
  { to: '/medico/pacientes', label: 'Mis pacientes', icon: Users },
  { to: '/medico/cobros', label: 'Cobros', icon: Wallet },
  ...(FEATURES.doctorReports && can('reports') ? [{ to: '/medico/reportes', label: 'Reportes', icon: BarChart3 }] : [])
];

const buildMyAccount = (can) => [
  { to: '/medico/perfil/editar', label: 'Perfil médico', icon: User },
  ...(FEATURES.assistant && can('assistant') ? [{ to: '/medico/asistentes', label: 'Mi asistente', icon: UserCheck }] : []),
  ...(FEATURES.subscriptions ? [{ to: '/medico/plan', label: 'Mi plan', icon: BadgeCheck }] : []),
  { to: '/cuenta', label: 'Mi cuenta', icon: Settings }
];

function SideLink({ item, onClick, collapsed }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/medico/dashboard'}
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) => `flex items-center ${collapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-lg text-sm transition-colors ${isActive ? 'bg-white/10 text-white font-semibold' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}
    >
      {({ isActive }) => (
        <>
          <Icon className="w-[18px] h-[18px] shrink-0" style={{ color: isActive ? TEAL : undefined }} />
          {!collapsed && item.label}
        </>
      )}
    </NavLink>
  );
}

function Sidebar({ onNavigate, onLogout, collapsed = false }) {
  const { can } = usePlanLimits();
  const MY_SPACE = buildMySpace(can);
  const MY_ACCOUNT = buildMyAccount(can);
  return (
    <div className="doctor-sidebar flex flex-col h-full px-3 py-6 overflow-y-auto" style={{ backgroundColor: NAVY }}>
      {!collapsed && <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">MI ESPACIO</p>}
      <nav className="space-y-1">{MY_SPACE.map((i) => <SideLink key={i.to} item={i} onClick={onNavigate} collapsed={collapsed} />)}</nav>
      <div className="my-5 mx-3 border-t border-white/10" />
      {!collapsed && <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">MI CUENTA</p>}
      <nav className="space-y-1">{MY_ACCOUNT.map((i) => <SideLink key={i.to} item={i} onClick={onNavigate} collapsed={collapsed} />)}</nav>
      <div className="mt-auto pt-6 space-y-1">
        <button type="button" onClick={onLogout} title={collapsed ? 'Salir' : undefined} aria-label="Salir" className={`w-full flex items-center ${collapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-lg text-sm text-slate-300 hover:bg-white/5 hover:text-white`}>
          <LogOut className="w-[18px] h-[18px]" /> {!collapsed && 'Salir'}
        </button>
      </div>
    </div>
  );
}

/**
 * Va en lugar de la barra de navegación general. En computadora deja el contenido corrido a la
 * derecha del menú (clase doctor-shell en el body, ver index.css).
 */
export default function DoctorShell({ profile }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [query, setQuery] = useState('');

  // La sesión guardada no trae la especialidad ni la foto: si la pantalla no pasó el perfil, se pide
  const { profile: ownProfile, fetchMyProfile } = useDoctorProfile();
  useEffect(() => {
    if (!profile) fetchMyProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.body.classList.add('doctor-shell');
    return () => document.body.classList.remove('doctor-shell', 'doctor-shell-mini');
  }, []);

  useEffect(() => {
    document.body.classList.toggle('doctor-shell-mini', collapsed);
    try { localStorage.setItem(COLLAPSED_KEY, String(collapsed)); } catch { /* sin almacenamiento: solo no se recuerda */ }
  }, [collapsed]);

  const p = profile || ownProfile || user?.profile || {};
  const firstName = p.firstName || user?.firstName || '';
  const lastName = p.lastName || user?.lastName || '';
  const fullName = `${firstName} ${lastName}`.trim() || 'Doctor';
  const initials = `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase() || 'DR';
  const specialtyOf = (s) => (s && typeof s === 'object' ? s.name : s);
  const specialty = specialtyOf(p.specialty) || 'Medicina general';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // El menú fijo empieza donde termina la barra superior: si arriba hay un aviso
  // (por ejemplo, el de verificación), la barra baja y el menú no debe quedar tapado (QA 13/12).
  const headerRef = useRef(null);
  const [sidebarTop, setSidebarTop] = useState(64);
  useEffect(() => {
    const update = () => {
      const bottom = headerRef.current?.getBoundingClientRect().bottom;
      if (bottom) setSidebarTop(Math.max(0, Math.round(bottom)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    // El nombre va en el estado y no en la dirección: es un dato de paciente
    navigate('/medico/pacientes', { state: { buscar: query.trim() } });
    setQuery('');
  };

  return (
    <>
      <header ref={headerRef} className="doctor-topbar sticky top-0 z-30 bg-[#0B2D4A] text-white border-b border-white/10">
        <div className="flex items-center gap-4 px-4 lg:px-6 h-16">
          <button type="button" className="lg:hidden p-2 -ml-2 text-white" onClick={() => setMenuOpen(true)} aria-label="Abrir menú">
            <Menu className="w-6 h-6" />
          </button>
          <button
            type="button"
            className="hidden lg:inline-flex p-2 -ml-2 rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mostrar menú' : 'Ocultar menú'}
            title={collapsed ? 'Mostrar menú' : 'Ocultar menú'}
          >
            {collapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
          </button>
          <Link to="/medico/dashboard"><BrandLogo variant="negativo" /></Link>
          <span className="hidden md:block h-7 w-px bg-white/20" />
          <span className="hidden md:block text-sm font-medium text-white/75">Espacio médico</span>

          <form onSubmit={handleSearch} className="hidden md:flex items-center gap-2 ml-auto w-64 px-3 h-10 rounded-lg bg-white/10 border border-white/15">
            <Search className="w-4 h-4 text-white/60" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar paciente" aria-label="Buscar paciente" className="flex-1 bg-transparent text-sm outline-none text-white placeholder-white/60" />
          </form>

          <div className="ml-auto md:ml-4"><NotificationsBell tone="dark" /></div>
          <Link to="/cuenta" className="flex items-center gap-3 min-w-0">
            {p.profilePhoto
              ? <img src={p.profilePhoto} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
              : <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-xs font-bold" style={{ backgroundColor: '#E0F5F2', color: NAVY }}>{initials}</span>}
            <span className="hidden sm:block leading-tight min-w-0">
              <span className="block text-sm font-semibold truncate text-white">{doctorTitle(genderOf(p) || user?.gender)} {fullName}</span>
              <span className="block text-xs text-white/70 truncate">{specialty}</span>
            </span>
          </Link>
        </div>
      </header>

      {/* Menú fijo en computadora */}
      <aside className={`hidden lg:block fixed left-0 bottom-0 z-20 ${collapsed ? 'w-[4.5rem]' : 'w-56'}`} style={{ top: sidebarTop }}>
        <Sidebar onLogout={handleLogout} collapsed={collapsed} />
      </aside>

      {/* Menú en el teléfono (panel que se desliza) */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-xl">
            <button type="button" className="absolute top-3 right-3 p-2 text-white/80 z-10" onClick={() => setMenuOpen(false)} aria-label="Cerrar menú">
              <X className="w-5 h-5" />
            </button>
            <Sidebar onNavigate={() => setMenuOpen(false)} onLogout={handleLogout} />
          </div>
        </div>
      )}
    </>
  );
}
