/**
 * RegistroPage - CitaMed
 * M01.3 Registro Multi-Paso
 *
 * Página de selección de tipo de cuenta y wizards de registro:
 * - Paciente: 4 pasos
 * - Médico: 6 pasos
 * - Proveedor: 5 pasos
 */

import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { goToHome } from '../config/appUrl';
import { motion } from 'framer-motion';
import { User, Award, ArrowLeft, ChevronRight } from 'lucide-react';
import { PatientWizard } from '../components/auth/PatientWizard';
import { DoctorWizard } from '../components/auth/DoctorWizard';
import { FEATURES } from '../config/features';

// Diseño REV1 de Nacho (pantalla 03): dos tarjetas, la del médico resaltada.
// El precio solo se dice cuando la portada con precios está publicada.
const ROLES = [
  {
    id: 'patient',
    name: 'Soy paciente',
    icon: User,
    tagline: 'Gratis, siempre',
    description: 'Busca médicos, agenda en minutos y sigue tu turno en vivo.'
  },
  {
    id: 'doctor',
    name: 'Soy médico',
    icon: Award,
    tagline: FEATURES.subscriptions ? '15 días gratis, sin pagar nada' : 'Regístrate gratis',
    description: 'Agenda, sala de espera, historia clínica y récipes con QR.',
    highlight: true
  }
];

/**
 * Componente de selección de rol
 */
function RoleSelector({ onSelect }) {
  return (
    <div className="max-w-3xl mx-auto px-5 py-5 space-y-3">
      {ROLES.map((role) => {
        const IconComponent = role.icon;
        return (
          <button
            key={role.id}
            type="button"
            onClick={() => onSelect(role.id)}
            className={`w-full text-left bg-white rounded-2xl p-5 shadow-sm border-2 transition hover:shadow-md ${role.highlight ? 'border-[#0F766E]' : 'border-transparent'}`}
          >
            <span className="flex items-center gap-4">
              <span className="w-12 h-12 shrink-0 rounded-xl bg-[#E6F4F1] flex items-center justify-center">
                <IconComponent className="w-6 h-6 text-[#0F766E]" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-lg font-extrabold text-[#0B2D4A]">{role.name}</span>
                <span className="block text-sm text-slate-500">{role.tagline}</span>
              </span>
              <ChevronRight className="w-5 h-5 text-[#0F766E] shrink-0" />
            </span>
            <span className="block mt-3 text-sm text-slate-600">{role.description}</span>
          </button>
        );
      })}

      <p className="text-center text-sm text-slate-600 pt-1">
        ¿Ya tienes cuenta?{' '}
        <a href="/login" className="font-bold text-[#0B2D4A] hover:underline">Inicia sesión</a>
      </p>
    </div>
  );
}

/**
 * Página principal de registro
 */
function RegistroPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [selectedRole, setSelectedRole] = useState(null);

  // Verificar si viene con rol predefinido en URL
  useEffect(() => {
    const roleFromURL = searchParams.get('role');
    if (roleFromURL && ['patient', 'doctor'].includes(roleFromURL)) {
      setSelectedRole(roleFromURL);
    }
  }, [searchParams]);

  // Manejar selección de rol
  const handleRoleSelect = (roleId) => {
    setSelectedRole(roleId);
    // Actualizar URL sin recargar
    window.history.pushState({}, '', `/registro?role=${roleId}`);
  };

  // Volver a selección de rol
  const handleBack = () => {
    setSelectedRole(null);
    window.history.pushState({}, '', '/registro');
  };

  // Renderizar wizard según rol
  const renderWizard = () => {
    switch (selectedRole) {
      case 'patient':
        return <PatientWizard />;
      case 'doctor':
        return <DoctorWizard />;
      default:
        return null;
    }
  };

  if (!selectedRole) {
    return (
      <div className="min-h-screen bg-[#F2F6F8]">
        <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
          <div className="max-w-3xl mx-auto px-5 pt-6 pb-7">
            <button
              type="button"
              onClick={() => goToHome(navigate)}
              className="flex items-center gap-2 text-sm text-white/75 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver al inicio
            </button>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Crea tu cuenta</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight">¿Cómo vas a usar CitaMed?</h1>
            <p className="mt-2 text-white/80">Elige una opción. Toma menos de un minuto.</p>
          </div>
        </section>
        <RoleSelector onSelect={handleRoleSelect} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-white to-secondary/5 py-8 px-4">
      {/* Back button */}
      <div className="max-w-4xl mx-auto mb-6">
        <button
          onClick={handleBack}
          className="flex items-center gap-2 text-gray-600 hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Cambiar tipo de cuenta
        </button>
      </div>

      {/* Content */}
      <motion.div
        key={selectedRole || 'selector'}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.2 }}
      >
        {renderWizard()}
      </motion.div>
    </div>
  );
}

export default RegistroPage;
