import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link, useLocation, useSearchParams } from 'react-router-dom';
import { goToHome } from '../config/appUrl';
import { useAuth } from '../context/AuthContext';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { ArrowLeft, Eye, EyeOff, AlertCircle } from 'lucide-react';
import TwoFactorLoginDrawer from '../components/auth/TwoFactorLoginDrawer';
import toast from 'react-hot-toast';
import TurnstileWidget from '../components/common/TurnstileWidget';

import { turnstilePending, TURNSTILE_PENDING_MESSAGE } from '../utils/turnstile';
import BrandLogo from '../components/common/BrandLogo';
function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login, loginWith2FA, getDashboardPath } = useAuth();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});

  // Detectar si el usuario llega tras ser expulsado por cuenta suspendida
  useEffect(() => {
    const isSuspended = searchParams.get('suspended') === '1';
    const storedMsg = sessionStorage.getItem('citamed_suspended_message');
    if (isSuspended || storedMsg) {
      const msg =
        storedMsg ||
        'Tu cuenta está suspendida. Escríbenos a soporte si crees que es un error.';
      sessionStorage.removeItem('citamed_suspended_message');
      setErrors((prev) => ({ ...prev, general: msg }));
    }
  }, [searchParams]);

  const getRedirectTarget = (userRole) => {
    const fromState = location.state?.from;
    const fromPath = typeof fromState === 'string' ? fromState : fromState?.pathname;
    const returnToParam = searchParams.get('returnTo');
    return fromPath || returnToParam || getDashboardPath(userRole);
  };

  // Estado para 2FA
  const [requires2FA, setRequires2FA] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState(null);

  // Devuelve el error del campo (o null). Se actualiza el estado con la forma funcional para que
  // validar correo y clave seguidos no se pisen entre sí (QA PAC-UX-010).
  const fieldError = (name, value) => {
    if (name === 'email') {
      if (!value) return 'El correo es obligatorio';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Ingresa un correo válido';
    }
    if (name === 'password') {
      if (!value) return 'La contraseña es obligatoria';
      if (value.length < 6) return 'Mínimo 6 caracteres';
    }
    return null;
  };

  const validateField = (name, value) => {
    const message = fieldError(name, value);
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
    return !message;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (errors[name]) {
      validateField(name, value);
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    validateField(name, value);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const emailValid = validateField('email', formData.email);
    const passwordValid = validateField('password', formData.password);

    if (!emailValid || !passwordValid) {
      toast.error('Por favor corrige los errores en el formulario');
      return;
    }

    if (turnstilePending()) {
      setErrors({ general: TURNSTILE_PENDING_MESSAGE });
      return;
    }

    setLoading(true);
    setErrors({});

    try {
      const result = await login({
        email: formData.email,
        password: formData.password
      });

      if (result.success) {
        // Verificar si requiere 2FA
        if (result.requires2FA) {
          setChallenge(result.challenge);
          setRequires2FA(true);
          setLoading(false);
          return;
        }

        const userRole = result.user.role;
        const targetPath = getRedirectTarget(userRole);
        toast.success('¡Bienvenido de vuelta!');
        setTimeout(() => {
          navigate(targetPath, { replace: true });
        }, 1000);
      } else {
        const isSuspended = result.code === 'ACCOUNT_SUSPENDED';
        const errorMessage = isSuspended
          ? 'Tu cuenta está suspendida. Escríbenos a soporte si crees que es un error.'
          : result.message || 'Error al iniciar sesión';
        setErrors({ general: errorMessage });
        toast.error(errorMessage);
      }
    } catch (error) {
      console.error('Error en login:', error);
      const isSuspended =
        error.response?.status === 403 &&
        error.response?.data?.code === 'ACCOUNT_SUSPENDED';
      const errorMessage = isSuspended
        ? 'Tu cuenta está suspendida. Escríbenos a soporte si crees que es un error.'
        : error.response?.data?.message || 'Error de conexión con el servidor';
      setErrors({ general: errorMessage });
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Manejar verificación 2FA
  const handle2FAVerify = useCallback(async (code) => {
    setTwoFactorLoading(true);
    setTwoFactorError(null);

    try {
      const result = await loginWith2FA(challenge, code);

      if (result.success) {
        setRequires2FA(false);
        setChallenge(null);
        const userRole = result.user.role;
        const targetPath = getRedirectTarget(userRole);
        toast.success('¡Bienvenido de vuelta!');
        setTimeout(() => {
          navigate(targetPath, { replace: true });
        }, 1000);
      } else {
        // Pasaron los 10 minutos (o cambió la contraseña): hay que empezar de nuevo
        if (result.code === 'CHALLENGE_EXPIRED') {
          setRequires2FA(false);
          setChallenge(null);
          setErrors({ general: result.message });
          return;
        }
        setTwoFactorError(result.message || 'Código incorrecto');
      }
    } catch (error) {
      console.error('Error en 2FA:', error);
      setTwoFactorError('Error al verificar código');
    } finally {
      setTwoFactorLoading(false);
    }
  }, [challenge, loginWith2FA, location, searchParams, navigate]);

  // Cerrar el panel del código
  const handle2FAClose = useCallback(() => {
    setRequires2FA(false);
    setChallenge(null);
    setTwoFactorError(null);
  }, []);

  const inputCls = (bad) => `w-full px-4 py-3.5 rounded-xl border text-[#0B2D4A] placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors ${bad ? 'border-red-300 focus:ring-red-200 bg-red-50' : 'border-slate-300 focus:ring-[#0F766E]/40 focus:border-[#0F766E]'}`;

  // Diseño REV1 de Nacho (15/12): fondo azul de marca, «Bienvenido de vuelta», tarjeta blanca y logo negativo abajo
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] px-5 py-8 flex justify-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md md:my-auto"
      >
        <button
          onClick={() => goToHome(navigate)}
          className="mb-8 flex items-center gap-2 text-white/80 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al inicio
        </button>

        <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#00BFA6]">Bienvenido de vuelta</p>
        <h1 className="mt-1 mb-6 text-4xl font-extrabold text-white">Inicia sesión</h1>

        <div className="bg-white rounded-3xl shadow-2xl p-6">
          {errors.general && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-5 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-red-700 font-medium">No pudimos iniciar sesión</p>
                <p className="text-red-600 text-sm">{errors.general}</p>
              </div>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-bold text-[#0B2D4A] mb-2">
                Correo electrónico
              </label>
              <input
                id="login-email"
                type="email"
                name="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                onBlur={handleBlur}
                className={inputCls(errors.email)}
                placeholder="tu@correo.com"
              />
              {errors.email && (
                <p className="mt-1 text-sm text-red-600 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-bold text-[#0B2D4A] mb-2">
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  value={formData.password}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  className={`${inputCls(errors.password)} pr-12`}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-500 transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-sm text-red-600 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.password}
                </p>
              )}
              <div className="mt-3 text-right">
                <Link to="/forgot-password" className="text-sm font-bold text-[#0F766E] hover:underline">
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
            </div>

            <TurnstileWidget />

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-[#0F766E] hover:bg-[#0B5F59] active:bg-[#0A4F4A] disabled:opacity-60 py-4 text-lg font-bold text-white transition-colors"
            >
              {loading ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-600">
            ¿No tienes cuenta?{' '}
            <button onClick={() => navigate('/registro')} className="font-bold text-[#0B2D4A] hover:underline">
              Regístrate
            </button>
          </p>
        </div>

        <div className="mt-8 flex justify-center">
          <BrandLogo variant="negativo" textClassName="text-lg" />
        </div>
      </motion.div>

      {/* Código de la verificación en dos pasos */}
      <TwoFactorLoginDrawer
        isOpen={requires2FA}
        onClose={handle2FAClose}
        onVerify={handle2FAVerify}
        loading={twoFactorLoading}
        error={twoFactorError}
      />
    </div>
  );
}

export default LoginPage;
