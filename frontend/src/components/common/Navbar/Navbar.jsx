/* global __APP_VERSION__, __COMMIT_HASH__ */
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { FEATURES, SHOW_UNBUILT_SECTIONS } from '../../../config/features';
import Button from '../Button/button';
import { LogOut, User, Calendar, Menu, X, Home, Grid, Stethoscope, Building2, Shield, HelpCircle, Search, MapPin, Star, Download, UserCog } from 'lucide-react';
import usePwaInstall from '../../../hooks/usePwaInstall';
import searchService from '../../../services/searchService';
import { goToApp, goToHome } from '../../../config/appUrl';
import { ArrowLeft } from 'lucide-react';
import DoctorShell from '../../doctor/DoctorShell';
import { usesDoctorShell } from '../../../utils/doctorShell';
import BrandLogo from '../BrandLogo';
import { showBackButton, homePathFor, hasPreviousScreen } from '../../../utils/backNavigation';
import { doctorTitle } from '../../../utils/doctorTitle';
import NotificationsBell from '../NotificationsBell';
import { showPatientNav } from '../../../config/patientNav';

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const isDoctor = user?.role === 'doctor'; // el médico busca pacientes, no médicos
  // Admin y asistente no agendan: sin buscador de médicos
  const hideSearch = user?.role === 'admin' || user?.role === 'assistant';
  // Paciente en computadora: la barra única es PatientNavBar; aquí solo queda "Volver"
  const mergedPatientNav = showPatientNav(user, location.pathname);
  const { canInstall, install } = usePwaInstall();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchRef = useRef(null);

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Búsqueda con debounce
  useEffect(() => {
    if (isDoctor || searchQuery.length < 2) {
      setSearchResults(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const result = await searchService.quickSearch(searchQuery, 5);
        if (result.success) {
          setSearchResults(result.data);
          setShowSearchDropdown(true);
        }
      } catch (error) {
        console.error('Search error:', error);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, isDoctor]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      if (isDoctor) navigate('/medico/pacientes', { state: { buscar: searchQuery.trim() } });
      else navigate(`/directorio?q=${encodeURIComponent(searchQuery.trim())}`);
      setShowSearchDropdown(false);
      setSearchQuery('');
      setMobileMenuOpen(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileMenuOpen(false);
  };

  const scrollToSection = (sectionId) => {
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        const element = document.getElementById(sectionId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    } else {
      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
    setMobileMenuOpen(false);
  };

  const navItems = [
    { label: 'Inicio', action: () => goToHome(navigate), icon: <Home className="w-4 h-4" />, type: 'navigate' },
    { label: 'Módulos', action: () => scrollToSection('modulos'), icon: <Grid className="w-4 h-4" />, type: 'scroll', unbuilt: true },
    { label: 'Directorio Médico', action: () => navigate('/directorio'), icon: <Stethoscope className="w-4 h-4" />, type: 'navigate', hidden: isDoctor },
    { label: 'Clínicas', action: () => navigate('/clinicas'), icon: <Building2 className="w-4 h-4" />, type: 'navigate', unbuilt: true },
    { label: 'Seguros', action: () => navigate('/seguros'), icon: <Shield className="w-4 h-4" />, type: 'navigate', unbuilt: true },
    { label: 'Beneficios', action: () => scrollToSection('beneficios'), icon: null, type: 'scroll', unbuilt: true },
    { label: 'FAQ', action: () => scrollToSection('faq'), icon: <HelpCircle className="w-4 h-4" />, type: 'scroll', unbuilt: true },
  ].filter((item) => !item.hidden && (SHOW_UNBUILT_SECTIONS || !item.unbuilt));

  // El médico ve el mismo marco (menú lateral) en todas sus pantallas
  if (usesDoctorShell(location.pathname, user?.role)) return <DoctorShell />;

  // El usuario puede traer el nombre en `name` o en firstName/lastName
  const fullName = user ? (user.name || [user.firstName, user.lastName].filter(Boolean).join(' ')) : '';

  const isPatient = user?.role === 'patient';

  return (
    <>
    {/* Paciente en el teléfono (diseño REV1): barra azul con el logo blanco y la campanita; el menú va abajo */}
    {isPatient && (
      <header className="md:hidden sticky top-0 z-50 bg-[#0B2D4A] text-white">
        <div className="flex items-center justify-between h-14 px-4">
          <button type="button" onClick={() => goToHome(navigate)} aria-label="CitaMed, inicio">
            <BrandLogo variant="negativo" textClassName="text-lg" />
          </button>
          <NotificationsBell tone="dark" />
        </div>
      </header>
    )}
    <nav className={`${isPatient ? 'hidden md:block ' : ''}bg-[#0B2D4A] text-white sticky z-50`} style={{ top: 'var(--patient-top-h, 0px)' }}>
      <div className="container mx-auto px-4 lg:px-8">
        {!mergedPatientNav && (
        <div className="flex items-center justify-between h-16">
          {/* LOGO */}
          <div
            onClick={() => goToHome(navigate)}
            className="flex items-center cursor-pointer hover:opacity-80 transition-opacity"
          >
<h1 className="flex items-baseline">
              <BrandLogo variant="negativo" />
              {/* Versión solo como dato (data-version), sin texto: ni se ve ni la leen los lectores (QA Nacho 17/12) */}
              <span hidden data-version={`v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.4.0'}#${typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : 'f7ab5f4'}`} />
            </h1>
          </div>

          {/* SEARCH BAR - CENTRO */}
          {!hideSearch && <div className="hidden md:flex flex-1 max-w-xl mx-8" ref={searchRef}>
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults && setShowSearchDropdown(true)}
                  placeholder={isDoctor ? 'Buscar paciente' : 'Buscar médicos, especialidades, ciudades...'}
                  className="w-full pl-12 pr-4 py-2.5 bg-white border border-white rounded-full text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00BFA6]/60 transition-all"
                />
                {searchLoading && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                )}
              </div>

              {/* Dropdown de resultados */}
              {showSearchDropdown && searchResults && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50">
                  {/* Médicos */}
                  {searchResults.doctors?.length > 0 && (
                    <div className="p-3">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 px-2">Médicos</p>
                      {searchResults.doctors.map((doctor) => (
                        <button
                          key={doctor.doctor_id}
                          onClick={() => {
                            navigate(`/doctor/${doctor.doctor_profile_id || doctor.doctor_id}`);
                            setShowSearchDropdown(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-3 p-2 hover:bg-gray-50 rounded-lg transition-colors text-left"
                        >
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-bold text-sm">
                            {doctor.full_name?.charAt(0) || 'D'}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 truncate">{doctorTitle(doctor.gender)} {doctor.full_name}</p>
                            <p className="text-xs text-gray-500 truncate">
                              {doctor.specialties_text?.[0] || 'Medicina General'}
                              {doctor.city && ` • ${doctor.city}`}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Especialidades */}
                  {searchResults.specialties?.length > 0 && (
                    <div className="p-3 border-t border-gray-100">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 px-2">Especialidades</p>
                      <div className="flex flex-wrap gap-2 px-2">
                        {searchResults.specialties.map((spec) => (
                          <button
                            key={spec.id}
                            onClick={() => {
                              navigate(`/directorio?specialty=${encodeURIComponent(spec.name)}`);
                              setShowSearchDropdown(false);
                              setSearchQuery('');
                            }}
                            className="px-3 py-1.5 bg-primary/10 text-primary rounded-full text-sm font-medium hover:bg-primary/20 transition-colors"
                          >
                            {spec.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Ciudades */}
                  {searchResults.cities?.length > 0 && (
                    <div className="p-3 border-t border-gray-100">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 px-2">Ubicaciones</p>
                      {searchResults.cities.map((city, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            navigate(`/directorio?city=${encodeURIComponent(city.city)}`);
                            setShowSearchDropdown(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-3 p-2 hover:bg-gray-50 rounded-lg transition-colors text-left"
                        >
                          <MapPin className="w-4 h-4 text-gray-400" />
                          <span className="text-gray-700">{city.city}, {city.state}</span>
                          <span className="text-xs text-gray-400 ml-auto">{city.doctor_count} médicos</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Sin resultados */}
                  {!searchResults.doctors?.length && !searchResults.specialties?.length && !searchResults.cities?.length && (
                    <div className="p-6 text-center text-gray-500">
                      <Search className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                      <p>No se encontraron resultados</p>
                    </div>
                  )}

                  {/* Ver todos */}
                  <div className="p-3 bg-gray-50 border-t border-gray-100">
                    <button
                      onClick={handleSearchSubmit}
                      className="w-full py-2 text-center text-primary font-medium hover:underline"
                    >
                      Ver todos los resultados →
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>}

          {/* DESKTOP NAV ITEMS */}
          <div className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.label}
                onClick={item.action}
                title={item.label}
                className="flex items-center gap-2 px-3 py-2 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors font-medium text-sm"
              >
                {item.icon}
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            ))}
          </div>

          {/* DESKTOP AUTH BUTTONS */}
          <div className="hidden lg:flex items-center gap-3">
            {user ? (
              <>
                <div className="flex items-center gap-2 px-4 py-2 bg-white/10 rounded-full">
                  <User className="w-5 h-5 text-[#00BFA6]" />
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-white">
                      {user.role === 'doctor' ? `${doctorTitle(user.gender)} ` : ''}
                      {fullName.split(' ')[0]}
                    </span>
                    <span className="text-xs text-white/60 capitalize">
                      {user.role === 'doctor'
                        ? 'Médico'
                        : user.role === 'patient'
                        ? 'Paciente'
                        : user.role === 'admin'
                        ? 'Administrador'
                        : user.role === 'assistant'
                        ? 'Asistente'
                        : 'Proveedor'}
                    </span>
                  </div>
                </div>
                {user.role === 'admin' && FEATURES.superadmin ? (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Shield className="w-4 h-4" />}
                    onClick={() => navigate('/admin')}
                  >
                    <span className="hidden xl:inline">Panel</span>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="!text-white !border-white/30 hover:!bg-white/10"
                    size="sm"
                    icon={<Calendar className="w-4 h-4" />}
                    onClick={() => navigate(user.role === 'assistant' ? '/asistente' : user.role === 'doctor' ? '/medico/dashboard' : '/dashboard')}
                  >
                    <span className="hidden xl:inline">Inicio</span>
                  </Button>
                )}
                {canInstall && (
                  <Button
                    variant="outline"
                    className="!text-white !border-white/30 hover:!bg-white/10"
                    size="sm"
                    icon={<Download className="w-4 h-4" />}
                    onClick={install}
                  >
                    <span className="hidden xl:inline">Instalar app</span>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="!text-white/85 hover:!bg-white/10"
                  size="sm"
                  icon={<UserCog className="w-4 h-4" />}
                  onClick={() => navigate('/cuenta')}
                >
                  <span className="hidden xl:inline">Mi cuenta</span>
                </Button>
                <Button
                  variant="ghost"
                  className="!text-white/85 hover:!bg-white/10"
                  size="sm"
                  icon={<LogOut className="w-4 h-4" />}
                  onClick={handleLogout}
                >
                  <span className="hidden xl:inline">Salir</span>
                </Button>
              </>
            ) : (
              <>
                {/* Mismo estilo que la portada, para que no parezcan dos sitios distintos */}
                <button
                  type="button"
                  onClick={() => goToApp(navigate, '/login')}
                  className="text-sm font-semibold px-4 py-2 rounded-xl border border-white/30 text-white hover:border-white"
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => goToApp(navigate, '/registro')}
                  className="text-sm font-semibold px-4 py-2 rounded-xl bg-[#0F766E] text-white hover:bg-[#0B5F59]"
                >
                  Crear cuenta
                </button>
              </>
            )}
          </div>

          {/* MOBILE MENU BUTTON */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6 text-white" />
            ) : (
              <Menu className="w-6 h-6 text-white" />
            )}
          </button>
        </div>
        )}

        {/* MOBILE MENU */}
        {mobileMenuOpen && (
          <>
          {/* Cubre la página detrás del menú, como en el del médico */}
          <div
            className="lg:hidden absolute left-0 right-0 top-full h-screen bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="lg:hidden pb-4 -mx-4 px-4 text-slate-900 bg-white max-h-[calc(100dvh-5rem)] overflow-y-auto">
            <div className="flex flex-col gap-2 pt-4">
              {/* MOBILE SEARCH BAR */}
              {!hideSearch && <div className="px-4 pb-4">
                <form onSubmit={handleSearchSubmit} className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isDoctor ? 'Buscar paciente' : 'Buscar médicos, especialidades...'}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary focus:bg-white transition-all"
                  />
                </form>
              </div>}

              {navItems.map((item) => (
                <button
                  key={item.label}
                  onClick={item.action}
                  className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors font-medium text-left"
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}

              <div className="border-t border-gray-200 my-2"></div>

              {user ? (
                <>
                  <div className="px-4 py-3 bg-gradient-to-r from-primary/10 to-secondary/10 rounded-lg border border-primary/20">
                    <div className="flex items-center gap-2 mb-1">
                      <User className="w-5 h-5 text-primary" />
                      <span className="text-sm font-bold text-gray-900">
                        {user.role === 'doctor' ? `${doctorTitle(user.gender)} ` : ''}
                        {fullName.split(' ')[0]} {fullName.split(' ')[1]}
                      </span>
                    </div>
                    <span className="text-xs text-gray-600 capitalize">
                      {user.role === 'doctor'
                        ? 'Médico'
                        : user.role === 'patient'
                        ? 'Paciente'
                        : user.role === 'admin'
                        ? 'Administrador'
                        : user.role === 'assistant'
                        ? 'Asistente'
                        : 'Proveedor'}
                    </span>
                  </div>
                  {user.role === 'admin' && FEATURES.superadmin ? (
                    <Button
                      variant="primary"
                      size="md"
                      icon={<Shield className="w-4 h-4" />}
                      onClick={() => {
                        navigate('/admin');
                        setMobileMenuOpen(false);
                      }}
                      className="w-full"
                    >
                      Panel Superadmin
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="md"
                      icon={<Calendar className="w-4 h-4" />}
                      onClick={() => {
                        navigate(user.role === 'assistant' ? '/asistente' : user.role === 'doctor' ? '/medico/dashboard' : '/dashboard');
                        setMobileMenuOpen(false);
                      }}
                      className="w-full"
                    >
                      Dashboard
                    </Button>
                  )}
                  {canInstall && (
                    <Button
                      variant="outline"
                      size="md"
                      icon={<Download className="w-4 h-4" />}
                      onClick={install}
                      className="w-full"
                    >
                      Instalar app
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="md"
                    icon={<UserCog className="w-4 h-4" />}
                    onClick={() => {
                      navigate('/cuenta');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full"
                  >
                    Mi cuenta
                  </Button>
                  <Button
                    variant="ghost"
                    size="md"
                    icon={<LogOut className="w-4 h-4" />}
                    onClick={handleLogout}
                    className="w-full"
                  >
                    Cerrar Sesión
                  </Button>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => { goToApp(navigate, '/login'); setMobileMenuOpen(false); }}
                      className="text-center text-sm font-semibold px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900"
                    >
                      Iniciar sesión
                    </button>
                    <button
                      type="button"
                      onClick={() => { goToApp(navigate, '/registro'); setMobileMenuOpen(false); }}
                      className="text-center text-sm font-semibold px-4 py-2.5 rounded-xl bg-primary text-white"
                    >
                      Crear cuenta
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          </>
        )}
      </div>

      {/* Volver: en el celular no hay otra forma visible de regresar a la pantalla anterior */}
      {showBackButton(location.pathname, user) && (
        <div className="border-t border-gray-100 bg-white">
          <div className="container mx-auto px-4 lg:px-8">
            <button
              type="button"
              onClick={() => {
                if (hasPreviousScreen(window.history.state)) navigate(-1);
                else navigate(homePathFor(user.role));
              }}
              className="inline-flex items-center gap-1.5 py-2 text-sm font-medium text-gray-600 hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver
            </button>
          </div>
        </div>
      )}
    </nav>
    </>
  );
}

export default Navbar;
