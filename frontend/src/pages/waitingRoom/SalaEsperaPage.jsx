/**
 * SalaEsperaPage - CITAMED.VE
 * M03 - Sala de Espera Virtual
 *
 * LA JOYA DE LA CORONA
 * Muestra las citas del dia con opcion de entrar a la sala de espera
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Clock,
  Users,
  Calendar,
  ChevronRight,
  AlertCircle,
  CheckCircle,
  User,
  MapPin,
  Armchair,
  Search
} from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import appointmentService from '../../services/appointmentService';
import { todayCaracas } from '../../utils/financeLabels';
import { formatTime12 } from '../../utils/appointmentLabels';
import { doctorTitle } from '../../utils/doctorTitle';

const SalaEsperaPage = () => {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchTodayAppointments();
  }, []);

  const fetchTodayAppointments = async () => {
    try {
      setLoading(true);
      const response = await appointmentService.getMyAppointments();

      // Filtrar solo citas de hoy
      // "Hoy" en hora de Venezuela (con UTC, después de las 8 p. m. ya era mañana).
      // Las pendientes también se muestran, con aviso, para que no parezca que no hay cita.
      const today = todayCaracas();
      const todayAppointments = (response.data || []).filter(apt => {
        const aptDate = String(apt.appointmentDate || '').slice(0, 10);
        return aptDate === today && ['pending', 'scheduled', 'confirmed', 'in_progress'].includes(apt.status);
      });

      setAppointments(todayAppointments);
    } catch (err) {
      console.error('Error fetching appointments:', err);
      setError('No pudimos cargar tus citas');
    } finally {
      setLoading(false);
    }
  };

  const handleEnterWaitingRoom = (appointmentId) => {
    navigate(`/sala-espera/${appointmentId}`);
  };

  const getStatusBadge = (status) => {
    const configs = {
      pending: { label: 'Por confirmar', color: 'bg-amber-100 text-amber-800', icon: AlertCircle },
      scheduled: { label: 'Confirmada', color: 'bg-[#E6F4F1] text-[#0F766E]', icon: Calendar },
      confirmed: { label: 'Confirmada', color: 'bg-[#E6F4F1] text-[#0F766E]', icon: CheckCircle },
      in_progress: { label: 'En consulta', color: 'bg-teal-100 text-teal-800', icon: Clock }
    };
    return configs[status] || configs.scheduled;
  };

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 12) */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-7 pb-7 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0F766E]/60 flex items-center justify-center">
            <Armchair className="w-7 h-7 text-[#5EEAD4]" />
          </div>
          <h1 className="mt-4 text-3xl font-extrabold">Sala de espera</h1>
          <p className="mt-1 text-white/75">Sigue tu turno en vivo desde el teléfono.</p>
        </div>
      </section>

      {/* Contenido Principal */}
      <section className="py-5">
        <div className="max-w-3xl mx-auto px-5">

          {/* Loading */}
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-teal-600 mx-auto mb-4"></div>
                <p className="text-gray-600">Cargando tus citas de hoy...</p>
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
              <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
              <p className="text-red-800">{error}</p>
              <button
                onClick={fetchTodayAppointments}
                className="mt-4 text-red-600 underline"
              >
                Reintentar
              </button>
            </div>
          )}

          {/* Sin citas hoy */}
          {!loading && !error && appointments.length === 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-2xl shadow-sm p-6 text-center"
            >
              <div className="w-12 h-12 bg-[#E6F4F1] rounded-xl flex items-center justify-center mx-auto mb-4">
                <Calendar className="w-6 h-6 text-[#0F766E]" />
              </div>
              <h2 className="text-xl font-extrabold text-[#0B2D4A] mb-2">
                No tienes citas hoy
              </h2>
              <p className="text-sm text-slate-600 mb-5 max-w-md mx-auto">
                Cuando tengas una cita para hoy, aquí verás tu turno y cuántas personas tienes delante.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() => navigate('/directorio')}
                  className="w-full py-3.5 bg-[#0F766E] text-white rounded-2xl font-bold hover:bg-[#0B5F59] transition flex items-center justify-center gap-2"
                >
                  <Search className="w-5 h-5" />
                  Buscar médico
                </button>
                <button
                  onClick={() => navigate('/paciente/mis-citas')}
                  className="w-full py-3.5 border border-slate-300 text-[#0B2D4A] rounded-2xl font-bold hover:bg-slate-50 transition flex items-center justify-center gap-2"
                >
                  Ver mis citas
                </button>
              </div>
            </motion.div>
          )}

          {/* Citas de hoy */}
          {!loading && !error && appointments.length > 0 && (
            <div className="space-y-3">
              <div className="mb-2">
                <h2 className="text-xl font-extrabold text-[#0B2D4A]">
                  Tus citas de hoy
                </h2>
                <p className="text-gray-600">
                  Selecciona una cita para entrar a la sala de espera
                </p>
              </div>

              {appointments.map((appointment, index) => {
                const status = getStatusBadge(appointment.status);
                const StatusIcon = status.icon;

                return (
                  <motion.div
                    key={appointment.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="bg-white rounded-2xl shadow-sm overflow-hidden"
                  >
                    <div className="p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                        {/* Info del Doctor */}
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 bg-[#0B2D4A] rounded-full flex items-center justify-center text-white text-xl font-bold">
                            {appointment.doctor?.firstName?.[0] || 'D'}
                            {appointment.doctor?.lastName?.[0] || 'R'}
                          </div>
                          <div>
                            <h3 className="text-lg font-bold text-gray-800">
                              {doctorTitle(appointment.doctor?.gender)} {appointment.doctor?.firstName} {appointment.doctor?.lastName}
                            </h3>
                            <p className="text-gray-500">
                              {appointment.doctorProfile?.specialty?.name || 'Medicina general'}
                            </p>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${status.color}`}>
                          <StatusIcon className="w-4 h-4" />
                          {status.label}
                        </div>
                      </div>

                      {/* Detalles */}
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                        <div className="flex items-center gap-2 text-gray-600">
                          <Clock className="w-5 h-5 text-teal-500" />
                          <span className="font-medium">{formatTime12(appointment.appointmentTime)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-gray-600">
                          <Users className="w-5 h-5 text-teal-500" />
                          <span>Consulta #{appointment.appointmentNumber?.slice(-4) || '---'}</span>
                        </div>
                        {appointment.locationAddress && (
                          <div className="flex items-center gap-2 text-gray-600 col-span-2 md:col-span-1">
                            <MapPin className="w-5 h-5 text-teal-500" />
                            <span className="truncate">{appointment.locationAddress}</span>
                          </div>
                        )}
                      </div>

                      {/* Boton de entrar (solo si el médico ya confirmó) */}
                      {/* Pendiente: entra a la sala en vista previa (QA Nacho 08/12) */}
                      {appointment.status === 'pending' ? (
                        <button
                          onClick={() => handleEnterWaitingRoom(appointment.id)}
                          className="w-full py-4 px-4 bg-amber-50 border-2 border-amber-300 text-amber-900 rounded-xl font-bold hover:bg-amber-100 transition-all flex flex-col items-center gap-1"
                        >
                          <span className="flex items-center gap-2 text-lg"><Armchair className="w-6 h-6" /> Ver la sala de espera</span>
                          <span className="text-sm font-normal">Vista previa: tu médico aún no confirma la cita</span>
                        </button>
                      ) : (
                      <button
                        onClick={() => handleEnterWaitingRoom(appointment.id)}
                        className="w-full py-4 bg-[#0F766E] text-white rounded-xl font-bold text-lg hover:bg-[#0B5F59] transition-all flex items-center justify-center gap-3 shadow-lg"
                      >
                        <Armchair className="w-6 h-6" />
                        Entrar a la sala
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {/* Info adicional */}
              <div className="rounded-2xl bg-[#E6F4F1] p-4 text-center">
                <p className="text-sm text-[#0B5F59]">
                  <strong>Consejo:</strong> Entra a la sala de espera 15 minutos antes de tu cita
                  para asegurar tu lugar en la cola virtual.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default SalaEsperaPage;
