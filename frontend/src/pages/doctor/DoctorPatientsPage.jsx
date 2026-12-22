import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Users,
  Search,
  Plus,
  Calendar,
  Clock,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  User,
  AlertCircle,
  RefreshCw,
  FileText,
  FileSpreadsheet
} from 'lucide-react';
import { formatTime12 } from '../../utils/appointmentLabels';
import Navbar from '../../components/common/Navbar/Navbar';
import clinicalRecordService from '../../services/clinicalRecordService';
import { FEATURES } from '../../config/features';
import ExcelImportDrawer from '../../components/clinical/ExcelImportDrawer';
import './DoctorPatientsPage.css';

export default function DoctorPatientsPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState(location.state?.buscar || '');
  const [debouncedSearch, setDebouncedSearch] = useState(location.state?.buscar || '');
  const [drawerImportOpen, setDrawerImportOpen] = useState(false);

  const debounceTimerRef = useRef(null);

  // Búsqueda que llega desde la barra de arriba, también si ya se está en esta pantalla
  useEffect(() => {
    if (typeof location.state?.buscar === 'string') setSearch(location.state.buscar);
  }, [location.key, location.state]);

  // Debounce de 300 ms al escribir en el buscador
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [search]);

  // Carga de pacientes
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    clinicalRecordService
      .getDoctorPatients({
        search: debouncedSearch,
        page: pagination.page,
        limit: pagination.limit
      })
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.data) {
          setPatients(res.data.patients || []);
          setPagination((prev) => ({
            ...prev,
            total: res.data.pagination?.total || 0,
            page: res.data.pagination?.page || 1,
            totalPages: res.data.pagination?.totalPages || 1
          }));
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Error al cargar pacientes del médico:', err);
        setError(
          err.response?.data?.message || 'Error al conectar con el servidor para consultar pacientes.'
        );
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [debouncedSearch, pagination.page, pagination.limit]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      setPagination((prev) => ({ ...prev, page: newPage }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const [year, month, day] = dateStr.split('-');
      return `${day}/${month}/${year}`;
    } catch {
      return dateStr;
    }
  };

  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
  // «próxima: hoy 1:15 pm», «última: 14/12» o «sin consultas» (diseño REV1)
  const visitLabel = (patient) => {
    const next = patient.nextAppointment;
    if (next?.date) {
      const when = next.date === todayStr ? 'hoy' : formatDate(next.date).slice(0, 5);
      return `próxima: ${when}${next.time ? ` ${formatTime12(next.time)}` : ''}`;
    }
    if (patient.lastConsultation?.date) return `última: ${formatDate(patient.lastConsultation.date).slice(0, 5)}`;
    return 'sin consultas';
  };

  return (
    <div className="doctor-patients-page">
      <Navbar />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 23) */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Mis pacientes</p>
          <h1 className="mt-1 text-3xl font-extrabold leading-tight">
            {loading ? 'Mis pacientes' : `${pagination.total} ${pagination.total === 1 ? 'paciente' : 'pacientes'}`}
          </h1>
          <div className="relative mt-4">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="w-full rounded-2xl bg-white py-3.5 pl-12 pr-10 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00BFA6]"
              placeholder="Nombre, apellido o cédula"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar pacientes"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} aria-label="Limpiar búsqueda" className="absolute right-3 top-1/2 -translate-y-1/2 px-2 text-xl text-slate-400">&times;</button>
            )}
          </div>
          <div className={`mt-3 grid gap-2 ${FEATURES.excelImport ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Link to="/medico/consulta/nueva" className="rounded-2xl bg-[#0F766E] py-3 text-center font-bold hover:bg-[#0B5F59]">
              + Nueva consulta
            </Link>
            {FEATURES.excelImport && (
              <button type="button" onClick={() => setDrawerImportOpen(true)} className="rounded-2xl border border-white/30 py-3 font-bold hover:bg-white/10">
                Importar Excel
              </button>
            )}
          </div>
        </div>
      </section>

      <main className="max-w-3xl mx-auto px-5 py-4">
        {/* Mensaje de error */}
        {error && (
          <div className="doctor-patients-error">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p>{error}</p>
            <button
              type="button"
              className="doctor-patients-retry-btn"
              onClick={() => setPagination((prev) => ({ ...prev }))}
            >
              <RefreshCw className="w-4 h-4 mr-1" /> Reintentar
            </button>
          </div>
        )}

        {/* Estado cargando */}
        {loading && (
          <div className="doctor-patients-loading">
            <div className="doctor-patients-spinner"></div>
            <p>Cargando lista de pacientes...</p>
          </div>
        )}

        {/* Lista de pacientes */}
        {!loading && !error && patients.length > 0 && (
          <>
            <div className="space-y-2">
              {patients.map((patient) => {
                const initials = `${patient.firstName?.[0] || ''}${patient.lastName?.[0] || ''}`.toUpperCase() || 'P';

                return (
                  <button
                    key={patient.id}
                    type="button"
                    onClick={() => navigate(`/medico/pacientes/${patient.id}`)}
                    className="w-full text-left bg-white rounded-2xl shadow-sm px-4 py-3 flex items-center gap-3"
                  >
                    <span className="w-11 h-11 shrink-0 rounded-full bg-[#E6F4F1] text-[#0F766E] font-extrabold flex items-center justify-center">{initials}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-[#0B2D4A] truncate">{patient.fullName}</span>
                      <span className="block text-sm text-slate-500">
                        {[patient.identificationNumber, patient.age, visitLabel(patient)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* Paginación */}
            {pagination.totalPages > 1 && (
              <div className="doctor-patients-pagination">
                <button
                  type="button"
                  className="doctor-patients-page-btn"
                  disabled={pagination.page <= 1}
                  onClick={() => handlePageChange(pagination.page - 1)}
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4 mr-1" /> Anterior
                </button>
                <span className="doctor-patients-page-indicator">
                  Página {pagination.page} de {pagination.totalPages}
                </span>
                <button
                  type="button"
                  className="doctor-patients-page-btn"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => handlePageChange(pagination.page + 1)}
                  aria-label="Página siguiente"
                >
                  Siguiente <ChevronRight className="w-4 h-4 ml-1" />
                </button>
              </div>
            )}
          </>
        )}

        {/* Estado vacío por búsqueda */}
        {!loading && !error && patients.length === 0 && debouncedSearch && (
          <div className="doctor-patients-empty">
            <User className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-700 mb-1">
              No se encontraron pacientes
            </h3>
            <p className="text-slate-500 text-sm max-w-md mx-auto mb-4">
              No hay ningún paciente atendido que coincida con "{debouncedSearch}".
            </p>
            <button
              type="button"
              className="doctor-patients-clear-search-btn"
              onClick={() => setSearch('')}
            >
              Borrar filtro
            </button>
          </div>
        )}

        {/* Estado vacío sin pacientes */}
        {!loading && !error && patients.length === 0 && !debouncedSearch && (
          <div className="doctor-patients-empty">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
              <Users className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">
              Aún no has atendido pacientes
            </h3>
            <p className="text-slate-500 text-sm max-w-md mx-auto mb-6">
              Cuando atiendas tus primeras consultas en la Sala de Espera o completes citas en tu
              Agenda, los pacientes aparecerán aquí con su historial y expediente clínico.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                type="button"
                className="doctor-patients-btn-primary"
                onClick={() => navigate('/medico/sala-espera')}
              >
                <Clock className="w-4 h-4 mr-2" />
                Ir a la sala de espera
              </button>
              <button
                type="button"
                className="doctor-patients-btn-secondary"
                onClick={() => navigate('/medico/agenda')}
              >
                <Calendar className="w-4 h-4 mr-2" />
                Ver mi agenda
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Panel lateral para importar pacientes desde Excel / CSV (Bloque E) */}
      <ExcelImportDrawer
        open={drawerImportOpen}
        onClose={() => setDrawerImportOpen(false)}
        onSuccess={() => {
          setPagination((prev) => ({ ...prev, page: 1 }));
        }}
      />
    </div>
  );
}
