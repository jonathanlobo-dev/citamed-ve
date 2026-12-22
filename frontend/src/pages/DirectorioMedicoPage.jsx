import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { normalizeText, lowestPrice } from '../utils/directorySearch';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { canBookAsPatient, isNotBooking, NOT_BOOKING_TEXT } from '../utils/bookingAccess';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Loader, Star, MapPin, Calendar, Award, Users, X, Video,
  Building2, CheckCircle, Check, SlidersHorizontal, Phone, Clock, Heart,
  Shield, Stethoscope, ChevronRight, Sparkles
} from 'lucide-react';
import Navbar from '../components/common/Navbar/Navbar';
import searchService from '../services/searchService';
import toast from 'react-hot-toast';
import { doctorTitle } from '../utils/doctorTitle';

// Tarjeta compacta (diseño REV1 de Nacho, pantalla 04): foto, nombre, especialidad,
// sellos, ciudad, precio y un solo botón. Tocar la tarjeta abre el perfil.
const DoctorCard = ({ doctor, onViewProfile, onSchedule, canBook }) => {
  const hasRating = parseFloat(doctor.average_rating) > 0;
  const primarySpecialty = doctor.specialties_text?.[0] || 'Medicina general';
  const price = parseFloat(doctor.consultation_price_in_person) || parseFloat(doctor.consultation_price_online) || 0;
  const initials = (doctor.full_name || 'D').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const id = doctor.doctor_profile_id || doctor.doctor_id;
  const waUrl = doctor.hasSchedule === false
    ? buildWhatsAppUrl(doctor.whatsappNumber, `Hola ${doctor.full_name}, te escribo desde CitaMed.`)
    : null;

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4">
      <button type="button" onClick={() => onViewProfile(id)} className="w-full flex items-start gap-3 text-left">
        {doctor.profile_photo ? (
          <img src={doctor.profile_photo} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
        ) : (
          <span className="w-14 h-14 rounded-xl bg-[#0F766E] text-white text-lg font-extrabold flex items-center justify-center shrink-0">{initials}</span>
        )}
        <span className="flex-1 min-w-0">
          <span className="block font-extrabold text-[#0B2D4A] leading-tight">{doctorTitle(doctor.gender)} {doctor.full_name}</span>
          <span className="block text-sm font-semibold text-[#0F766E]">{primarySpecialty}</span>
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {doctor.is_verified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <Check className="w-3 h-3" /> Verificado
              </span>
            )}
            {hasRating ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {parseFloat(doctor.average_rating).toFixed(1).replace('.', ',')} · {doctor.total_reviews} reseña{doctor.total_reviews !== 1 ? 's' : ''}
              </span>
            ) : (
              <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-700">Nuevo en CitaMed</span>
            )}
          </span>
        </span>
      </button>
      <div className="mt-3 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm text-slate-500">
          <MapPin className="w-4 h-4" />
          {doctor.city || 'Venezuela'}
        </span>
        {price > 0 && <span className="text-lg font-extrabold text-[#0B2D4A]">${price.toFixed(0)}</span>}
      </div>
      {isNotBooking(doctor) ? (
        <p className="mt-3 rounded-2xl bg-slate-100 py-3 text-center text-sm font-semibold text-slate-500">{NOT_BOOKING_TEXT}</p>
      ) : doctor.hasSchedule === false ? (
        waUrl ? (
          <a href={waUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block w-full rounded-2xl bg-[#0F766E] py-3 text-center font-bold text-white hover:bg-[#0B5F59]">
            Escribir al consultorio
          </a>
        ) : (
          <p className="mt-3 rounded-2xl bg-slate-100 py-3 text-center text-sm font-semibold text-slate-500">Aún no tiene agenda abierta</p>
        )
      ) : canBook && (
        <button type="button" onClick={() => onSchedule(id)} className="mt-3 w-full rounded-2xl bg-[#0F766E] py-3 font-bold text-white hover:bg-[#0B5F59]">
          Agendar
        </button>
      )}
    </div>
  );
};

// Componente de estado vacío
const EmptyState = ({ hasFilters, onClearFilters, totalDoctors }) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.95 }}
    animate={{ opacity: 1, scale: 1 }}
    className="text-center py-20 px-4"
  >
    <div className="w-32 h-32 mx-auto mb-6 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center">
      <Users className="w-16 h-16 text-gray-400" />
    </div>
    <h3 className="text-2xl font-bold text-gray-800 mb-3">
      {totalDoctors === 0
        ? '¡Pronto tendremos médicos disponibles!'
        : 'No encontramos médicos con estos criterios'}
    </h3>
    <p className="text-gray-600 max-w-md mx-auto mb-8">
      {totalDoctors === 0
        ? 'Estamos incorporando los mejores especialistas de Venezuela. Regresa pronto.'
        : 'Intenta ajustar los filtros para ver más opciones.'}
    </p>
    {hasFilters && (
      <button
        onClick={onClearFilters}
        className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D304B] hover:bg-[#123F62] text-white font-semibold rounded-xl transition-all"
      >
        <X className="w-5 h-5" />
        Limpiar filtros
      </button>
    )}
  </motion.div>
);

function DirectorioMedicoPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [specialties, setSpecialties] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filteredDoctors, setFilteredDoctors] = useState([]);
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [priceRange, setPriceRange] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [cities, setCities] = useState([]);
  const [sortBy, setSortBy] = useState('rating');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const specialtyFromURL = searchParams.get('specialty');
    const queryFromURL = searchParams.get('q');
    const cityFromURL = searchParams.get('city');
    const priceFromURL = searchParams.get('price');

    if (specialtyFromURL) setSelectedSpecialty(specialtyFromURL);
    if (queryFromURL) setSearchQuery(queryFromURL);
    if (cityFromURL) setSelectedCity(cityFromURL);
    if (priceFromURL) setPriceRange(priceFromURL);

    fetchInitialData();
    // Solo al abrir la página: después la URL se actualiza desde los filtros
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La búsqueda queda en la dirección: al volver de un perfil con Atrás se recupera
  useEffect(() => {
    const next = {};
    if (searchQuery.trim()) next.q = searchQuery.trim();
    if (selectedSpecialty) next.specialty = selectedSpecialty;
    if (selectedCity) next.city = selectedCity;
    if (priceRange !== 'all') next.price = priceRange;
    setSearchParams(next, { replace: true });
  }, [searchQuery, selectedSpecialty, selectedCity, priceRange, setSearchParams]);

  useEffect(() => {
    filterDoctors();
  }, [selectedSpecialty, selectedCity, priceRange, searchQuery, doctors]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const [specialtiesRes, searchRes] = await Promise.all([
        searchService.getSpecialties(),
        searchService.searchDoctors({ limit: 100 })
      ]);

      if (specialtiesRes.success) setSpecialties(specialtiesRes.data);

      if (searchRes.success) {
        const doctorData = searchRes.data.doctors;
        setDoctors(doctorData);
        setFilteredDoctors(doctorData);
        const uniqueCities = [...new Set(doctorData.map(d => d.city).filter(Boolean))];
        setCities(uniqueCities.sort());
      }
    } catch (err) {
      console.error('Error fetching data:', err);
      toast.error('Error conectando con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const filterDoctors = () => {
    let filtered = [...doctors];

    if (selectedSpecialty) {
      filtered = filtered.filter(doctor =>
        doctor.specialties_text?.some(s =>
          normalizeText(s).includes(normalizeText(selectedSpecialty))
        )
      );
    }

    if (selectedCity) {
      filtered = filtered.filter(doctor =>
        doctor.city?.toLowerCase() === selectedCity.toLowerCase()
      );
    }

    if (priceRange !== 'all') {
      filtered = filtered.filter(doctor => {
        const fee = lowestPrice(doctor);
        switch(priceRange) {
          case 'low': return fee > 0 && fee < 30;
          case 'medium': return fee >= 30 && fee < 60;
          case 'high': return fee >= 60;
          default: return true;
        }
      });
    }

    const query = normalizeText(searchQuery);
    if (query) {
      // Cada palabra debe aparecer en el nombre, una especialidad o la ciudad
      const words = query.split(/\s+/);
      filtered = filtered.filter(doctor => {
        const haystack = normalizeText([
          doctor.full_name,
          ...(doctor.specialties_text || []),
          doctor.city,
          doctor.state
        ].join(' '));
        return words.every(w => haystack.includes(w));
      });
    }

    setFilteredDoctors(filtered);
  };

  const clearFilters = () => {
    setSelectedSpecialty('');
    setSelectedCity('');
    setPriceRange('all');
    setSearchQuery('');
  };

  const activeFiltersCount = [selectedSpecialty, selectedCity, priceRange !== 'all'].filter(Boolean).length;

  const handleViewProfile = (doctorId) => navigate(`/doctor/${doctorId}`);
  const handleSchedule = (doctorId) => navigate(`/agendar/${doctorId}`);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8F9]">
        <Navbar />
        <div className="flex items-center justify-center min-h-[70vh]">
          <div className="text-center">
            <div className="relative w-20 h-20 mx-auto mb-6">
              <div className="absolute inset-0 bg-[#00A38F] rounded-full animate-ping opacity-20" />
              <div className="relative w-full h-full bg-[#0D304B] rounded-full flex items-center justify-center">
                <Stethoscope className="w-10 h-10 text-white animate-pulse" />
              </div>
            </div>
            <p className="text-gray-600 text-lg font-medium">Cargando directorio médico...</p>
          </div>
        </div>
      </div>
    );
  }

  const priceOf = (d) => parseFloat(d.consultation_price_in_person) || parseFloat(d.consultation_price_online) || Infinity;
  const sortedDoctors = [...filteredDoctors].sort((a, b) => {
    if (sortBy === 'price') return priceOf(a) - priceOf(b);
    if (sortBy === 'name') return String(a.full_name).localeCompare(String(b.full_name), 'es');
    return (parseFloat(b.average_rating) || 0) - (parseFloat(a.average_rating) || 0)
      || (b.total_reviews || 0) - (a.total_reviews || 0);
  });

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 04) */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Directorio</p>
          <h1 className="mt-1 text-3xl font-extrabold leading-tight">Encuentra a tu médico</h1>
          <div className="relative mt-4">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Especialidad, nombre o ciudad"
              className="w-full pl-12 pr-4 py-3.5 rounded-2xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00BFA6]"
            />
          </div>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-5 py-4">
        <div className="flex items-center justify-between gap-2 text-sm">
          <p className="text-slate-600">
            <strong className="text-[#0B2D4A]">{filteredDoctors.length} médico{filteredDoctors.length !== 1 ? 's' : ''}</strong>
            {' · '}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Ordenar"
              className="bg-transparent text-slate-600 font-medium focus:outline-none cursor-pointer"
            >
              <option value="rating">Mejor valorados</option>
              <option value="price">Menor precio</option>
              <option value="name">Por nombre</option>
            </select>
          </p>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E]"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={selectedSpecialty} onChange={(e) => setSelectedSpecialty(e.target.value)} className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm">
              <option value="">Todas las especialidades</option>
              {specialties.map((s) => (<option key={s.id} value={s.name}>{s.name}</option>))}
            </select>
            <select value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)} className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm">
              <option value="">Todas las ciudades</option>
              {cities.map((city) => (<option key={city} value={city}>{city}</option>))}
            </select>
            <select value={priceRange} onChange={(e) => setPriceRange(e.target.value)} className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm">
              <option value="all">Todos los precios</option>
              <option value="low">Menos de $30</option>
              <option value="medium">$30 a $60</option>
              <option value="high">Más de $60</option>
            </select>
            {activeFiltersCount > 0 && (
              <button type="button" onClick={clearFilters} className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 py-2 text-sm font-semibold text-slate-600">
                <X className="w-4 h-4" /> Limpiar filtros
              </button>
            )}
          </div>
        )}

        <div className="mt-3">
          {filteredDoctors.length === 0 ? (
            <EmptyState
              hasFilters={activeFiltersCount > 0}
              onClearFilters={clearFilters}
              totalDoctors={doctors.length}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sortedDoctors.map((doctor) => (
                <DoctorCard
                  key={doctor.doctor_id}
                  doctor={doctor}
                  onViewProfile={handleViewProfile}
                  onSchedule={handleSchedule}
                  canBook={canBookAsPatient(user)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Footer CTA */}
      {!user && filteredDoctors.length > 0 && (
        <section className="py-10 bg-[#0B2D4A]">
          <div className="container mx-auto px-4 text-center">
            <h2 className="text-3xl font-bold text-white mb-4">
              ¿Eres profesional de la salud?
            </h2>
            <p className="text-white/90 mb-8 max-w-xl mx-auto">
              Únete a CitaMed y conecta con miles de pacientes que buscan atención médica de calidad.
            </p>
            <button
              onClick={() => navigate('/registro?role=doctor')}
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-[#0D304B] font-bold rounded-xl hover:bg-gray-100 transition-all shadow-xl"
            >
              Registrarme como médico
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default DirectorioMedicoPage;
