/**
 * PatientNavBar.jsx - CitaMed
 * Barra de navegación del paciente, visible en todas sus páginas:
 *  - Arriba y fija, solo en computadora y única barra: logo, las cinco secciones, buscador, campanita y Salir.
 *    En el teléfono no hay barra oscura arriba (diseño REV1, UX-10): la campanita va en el Navbar.
 *  - Abajo, solo en el teléfono: las mismas cinco opciones como pestañas.
 * La sección activa siempre queda marcada. "Inicio" pasa por goToHome: con sesión abierta lleva al panel.
 */

import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, CalendarDays, FileText, Search, User, LogOut, Download } from 'lucide-react';
import usePwaInstall from '../../hooks/usePwaInstall';
import BrandLogo from '../common/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { goToHome } from '../../config/appUrl';
import { PATIENT_SECTIONS, patientSectionFor, showPatientNav } from '../../config/patientNav';
import NotificationsBell from '../common/NotificationsBell';

const ICONS = {
  inicio: Home,
  citas: CalendarDays,
  historia: FileText,
  directorio: Search,
  cuenta: User
};

export default function PatientNavBar() {
  const { user, logout } = useAuth();
  const { canInstall, install } = usePwaInstall();
  const [query, setQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const visible = showPatientNav(user, location.pathname);
  const active = visible ? patientSectionFor(location.pathname) : null;

  // El resto de la app (Navbar, banners fijos) lee estas medidas desde el CSS global
  useEffect(() => {
    if (!visible) return undefined;
    document.body.classList.add('has-patient-nav');
    return () => document.body.classList.remove('has-patient-nav');
  }, [visible]);

  if (!visible) return null;

  const go = (section) => {
    if (section.key === 'inicio') goToHome(navigate);
    else navigate(section.path);
  };

  const ActiveIcon = ICONS[active.key];

  const search = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/directorio?q=${encodeURIComponent(query.trim())}`);
    setQuery('');
  };

  const salir = () => {
    logout();
    navigate('/login');
  };

  return (
    <>
      <header className="hidden md:block sticky top-0 z-[60] h-12 bg-[#0B2D4A] text-white shadow-sm" data-testid="patient-nav-top">
        <nav aria-label="Navegación del paciente" className="container mx-auto h-full px-4 lg:px-8 flex items-center">
          {/* Teléfono: dónde estás */}
          <div className="md:hidden flex items-center gap-2 font-semibold text-sm" aria-live="polite">
            <ActiveIcon className="w-4 h-4 text-slate-300" aria-hidden="true" />
            <span>{active.label}</span>
          </div>

          <button type="button" onClick={() => goToHome(navigate)} aria-label="CitaMed, inicio" className="hidden md:block mr-2 lg:mr-4 shrink-0">
            <BrandLogo variant="negativo" textClassName="text-lg" />
          </button>

          {/* Escritorio: las cinco secciones */}
          <ul className="hidden md:flex items-center gap-1 h-full">
            {PATIENT_SECTIONS.map((section) => {
              const Icon = ICONS[section.key];
              const isActive = section.key === active.key;
              return (
                <li key={section.key} className="h-full">
                  <button
                    type="button"
                    onClick={() => go(section)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`h-full px-2 lg:px-3 flex items-center gap-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                      isActive
                        ? 'border-[#00BFA6] text-white font-bold'
                        : 'border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="hidden lg:block w-4 h-4" aria-hidden="true" />
                    {section.label}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="ml-auto flex items-center gap-1 lg:gap-2">
            {/* En el directorio ya está su propio buscador */}
            {!location.pathname.startsWith('/directorio') && (
              <form onSubmit={search} role="search" className="relative hidden xl:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Buscar médicos, especialidades o ciudades"
                  placeholder="Buscar médicos..."
                  className="w-52 pl-9 pr-3 py-1.5 rounded-full bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00BFA6]/60"
                />
              </form>
            )}
            <NotificationsBell tone="dark" />
            {canInstall && (
              <button type="button" onClick={install} title="Instalar app" aria-label="Instalar app" className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10">
                <Download className="w-4 h-4" />
              </button>
            )}
            <button type="button" onClick={salir} className="flex items-center gap-2 px-2 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10">
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        </nav>
      </header>

      <nav
        aria-label="Navegación del paciente (teléfono)"
        data-testid="patient-nav-bottom"
        className="md:hidden fixed bottom-0 left-0 right-0 z-[60] bg-white border-t border-slate-200 shadow-[0_-2px_8px_rgba(15,23,42,0.08)] flex"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {PATIENT_SECTIONS.map((section) => {
          const Icon = ICONS[section.key];
          const isActive = section.key === active.key;
          return (
            <button
              key={section.key}
              type="button"
              onClick={() => go(section)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] leading-tight transition-colors ${
                isActive ? 'text-[#0F766E] font-bold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className="px-3 py-1">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              {section.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}
