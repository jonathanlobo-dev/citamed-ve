/**
 * DoctorReputationPage - CITAMED.VE
 * M02 Sub-Partida 3.4 - Sistema de Reputacion con Estrellas
 *
 * Dashboard de reputacion para medicos
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import useDoctorReputation from '../../hooks/useDoctorReputation';
import {
  ReputationBadge,
  StarRating,
  RatingBreakdown,
  ReviewCard,
  ReviewsList,
  ReputationProgress,
  DoctorReputationCard
} from '../../components/reviews';
import {
  Star,
  TrendingUp,
  Users,
  MessageSquare,
  Award,
  Target,
  ChevronRight,
  RefreshCw,
  Filter,
  ThumbsUp
} from 'lucide-react';
import toast from 'react-hot-toast';
import Navbar from '../../components/common/Navbar/Navbar';

const DoctorReputationPage = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [reviewsFilter, setReviewsFilter] = useState({
    rating: null,
    sortBy: 'recent'
  });

  const {
    reputation,
    stats,
    reviews,
    progress,
    loading,
    loadingReviews,
    submitting,
    levelName,
    fetchMyReviews,
    replyToReview,
    reviewsPagination,
    refreshAll
  } = useDoctorReputation({
    isDoctor: true,
    autoFetch: true
  });

  // Cargar reviews cuando cambian filtros
  useEffect(() => {
    fetchMyReviews(reviewsFilter, { page: 1, limit: 10 });
  }, [reviewsFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handler para responder a review
  const handleReplyToReview = async (reviewId, reply) => {
    const result = await replyToReview(reviewId, reply);
    return result;
  };

  // Handler para cambiar pagina de reviews
  const handlePageChange = (newPage) => {
    fetchMyReviews(reviewsFilter, { page: newPage, limit: 10 });
  };

  // Handler para refrescar datos
  const handleRefresh = async () => {
    toast.loading('Actualizando datos...', { id: 'refresh' });
    await refreshAll();
    toast.success('Datos actualizados', { id: 'refresh' });
  };

  // Nota con coma decimal
  const es1 = (n) => (Number(n) || 0).toFixed(1).replace('.', ',');
  // Consultas atendidas: el mayor entre el total guardado y el del progreso (DEF-44)
  // El servidor manda el nivel dentro de insights.progress (antes se leía un nivel más afuera y la barra salía vacía)
  const lv = progress?.insights?.progress || progress?.progress || null;
  const apt = lv?.progress?.appointments;
  const attended = Math.max(Number(reputation?.totalAppointments) || 0, Number(apt?.current) || 0);
  const levelBar = lv
    ? (lv.isMaxLevel
      ? { pct: 100, nextName: null }
      : { pct: Math.min(100, Math.round((attended / (apt?.required || 51)) * 100)), required: apt?.required || 51, nextName: lv.nextLevelName || null })
    : { pct: Math.min(100, Math.round((attended / 51) * 100)), required: 51, nextName: 'Bronce' };

  if (loading && !stats) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Cargando tu reputación...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />
      {/* Franja azul (diseño REV1 de Nacho, pantalla 27): nota grande y barra al siguiente nivel */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Mi reputación</p>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={submitting}
              className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-50"
              aria-label="Actualizar"
              title="Actualizar"
            >
              <RefreshCw className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <span className="text-6xl font-extrabold leading-none">{es1(stats?.average)}</span>
            <span className="text-2xl tracking-wide text-[#FF8A00]" aria-hidden="true">
              {'★'.repeat(Math.round(stats?.average || 0))}<span className="text-white/20">{'★'.repeat(5 - Math.round(stats?.average || 0))}</span>
            </span>
          </div>
          <p className="mt-2 text-white/80">
            {(stats?.total || 0) === 1 ? '1 reseña' : `${stats?.total || 0} reseñas`}
            {stats?.total > 0 && ` · el ${stats?.wouldRecommendPercent || 0} % te recomienda`}
          </p>
          {levelBar && (
            <>
              <div className="mt-4 flex items-center justify-between text-sm text-white/75">
                <span>Nivel <strong className="text-white">{levelName}</strong></span>
                {levelBar.nextName && <span>{levelBar.nextName} a las {levelBar.required} consultas</span>}
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full rounded-full bg-[#00BFA6]" style={{ width: `${levelBar.pct}%` }} />
              </div>
            </>
          )}
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-5 py-5">
        <div className="grid grid-cols-2 gap-2 mb-5">
          {[
            ['Consultas atendidas', String(attended), false],
            ['Puntualidad', es1(stats?.dimensions?.punctuality), true],
            ['Trato al paciente', es1(stats?.dimensions?.treatment), true],
            ['Últimos 30 días', progress?.insights?.trend?.recentAverage ? es1(progress.insights.trend.recentAverage) : '—', false]
          ].map(([label, value, star]) => (
            <div key={label} className="rounded-2xl bg-white shadow-sm p-4">
              <p className="text-sm text-slate-500">{label}</p>
              <p className={`text-2xl font-extrabold ${star ? 'text-[#0F766E]' : 'text-[#0B2D4A]'}`}>
                {value}{star && value !== '0,0' ? ' ★' : ''}
              </p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
          <div className="border-b border-gray-200">
            <nav className="grid grid-cols-3 -mb-px">
              {[
                { id: 'overview', label: 'Resumen', icon: TrendingUp },
                { id: 'reviews', label: 'Reseñas', icon: MessageSquare },
                { id: 'breakdown', label: 'Desglose', icon: Target }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    flex items-center justify-center gap-1.5 px-2 py-4 text-sm font-medium border-b-2 transition-colors
                    ${activeTab === tab.id
                      ? 'border-teal-500 text-teal-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
                  `}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {/* Tab: Overview */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Insights y recomendaciones */}
                {progress?.insights && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      Recomendaciones para mejorar
                    </h3>
                    <div className="grid gap-4 md:grid-cols-2">
                      {progress.insights.recommendations?.map((rec, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 p-4 bg-blue-50 rounded-lg"
                        >
                          <Target className="w-5 h-5 text-blue-600 mt-0.5" />
                          <div>
                            <p className="text-sm text-blue-800">{rec.message}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Fortalezas */}
                {progress?.insights?.strengths?.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      Tus Fortalezas
                    </h3>
                    <div className="flex flex-wrap gap-3">
                      {progress.insights.strengths.map((strength, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 px-4 py-2 bg-green-50 text-green-700 rounded-full"
                        >
                          <Star className="w-4 h-4 fill-green-500" />
                          <span className="text-sm font-medium">{strength.name}</span>
                          <span className="text-sm">({strength.rating})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tendencia reciente */}
                {progress?.insights?.trend && (
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-gray-700 mb-2">
                      Tendencia de los últimos 30 días
                    </h3>
                    <div className="flex items-center gap-4">
                      <div className={`
                        flex items-center gap-1 text-lg font-semibold
                        ${progress.insights.trend.direction === 'improving' ? 'text-green-600' :
                          progress.insights.trend.direction === 'declining' ? 'text-red-600' :
                          'text-gray-600'}
                      `}>
                        <TrendingUp className={`w-5 h-5 ${
                          progress.insights.trend.direction === 'declining' ? 'rotate-180' : ''
                        }`} />
                        {progress.insights.trend.recentAverage ? es1(progress.insights.trend.recentAverage) : '—'}
                      </div>
                      <span className="text-sm text-gray-500">
                        basado en {progress.insights.trend.recentCount} reseñas
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab: Reviews */}
            {activeTab === 'reviews' && (
              <div>
                {/* Filtros */}
                <div className="flex flex-wrap gap-4 mb-6">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <select
                      value={reviewsFilter.rating || ''}
                      onChange={(e) => setReviewsFilter(prev => ({
                        ...prev,
                        rating: e.target.value ? parseInt(e.target.value) : null
                      }))}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="">Todas las estrellas</option>
                      <option value="5">5 estrellas</option>
                      <option value="4">4 estrellas</option>
                      <option value="3">3 estrellas</option>
                      <option value="2">2 estrellas</option>
                      <option value="1">1 estrella</option>
                    </select>
                  </div>

                  <select
                    value={reviewsFilter.sortBy}
                    onChange={(e) => setReviewsFilter(prev => ({
                      ...prev,
                      sortBy: e.target.value
                    }))}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="recent">Más recientes</option>
                    <option value="rating_high">Mejor calificación</option>
                    <option value="rating_low">Peor calificación</option>
                  </select>
                </div>

                {/* Lista de Reviews */}
                {loadingReviews ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mx-auto"></div>
                  </div>
                ) : reviews.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-lg">
                    <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">
                      Aún no tienes reseñas. Aparecerán aquí después de tus consultas.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {reviews.map(review => (
                      <ReviewCard
                        key={review.id}
                        review={review}
                        canReply={true}
                        canVote={false}
                        canFlag={false}
                        onReply={handleReplyToReview}
                      />
                    ))}

                    {/* Paginacion */}
                    {reviewsPagination.totalPages > 1 && (
                      <div className="flex justify-center gap-2 mt-6">
                        <button
                          onClick={() => handlePageChange(reviewsPagination.page - 1)}
                          disabled={reviewsPagination.page <= 1}
                          className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-50"
                        >
                          Anterior
                        </button>
                        <span className="px-4 py-2 text-sm text-gray-600">
                          Pagina {reviewsPagination.page} de {reviewsPagination.totalPages}
                        </span>
                        <button
                          onClick={() => handlePageChange(reviewsPagination.page + 1)}
                          disabled={reviewsPagination.page >= reviewsPagination.totalPages}
                          className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-50"
                        >
                          Siguiente
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab: Breakdown */}
            {activeTab === 'breakdown' && (
              <div className="grid gap-6 md:grid-cols-2">
                {/* Distribucion de estrellas */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Distribución de calificaciones
                  </h3>
                  <RatingBreakdown breakdown={stats?.breakdown} total={stats?.total} />
                </div>

                {/* Rating por dimension */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Calificación por aspecto
                  </h3>
                  <div className="space-y-4">
                    {[
                      { key: 'punctuality', label: 'Puntualidad' },
                      { key: 'treatment', label: 'Trato al Paciente' },
                      { key: 'clarity', label: 'Claridad en Explicaciones' },
                      { key: 'facilities', label: 'Instalaciones' }
                    ].map(dim => (
                      <div key={dim.key} className="flex items-center justify-between">
                        <span className="text-sm text-gray-600">{dim.label}</span>
                        <div className="flex items-center gap-2">
                          <StarRating
                            readonly
                            value={stats?.dimensions?.[dim.key] || 0}
                            size="sm"
                          />
                          <span className="text-sm font-medium text-gray-700 w-8">
                            {stats?.dimensions?.[dim.key]?.toFixed(1) || '0.0'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Requisitos de Niveles */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Niveles de reputación
          </h3>
          <div className="grid gap-4 md:grid-cols-5">
            {[
              { level: 'new', name: 'Nuevo', appointments: '0-50', rating: '-', color: 'gray' },
              { level: 'bronze', name: 'Bronce', appointments: '51-200', rating: '4.0+', color: 'amber' },
              { level: 'silver', name: 'Plata', appointments: '201-500', rating: '4.3+', color: 'slate' },
              { level: 'gold', name: 'Oro', appointments: '501-1000', rating: '4.5+', color: 'yellow' },
              { level: 'platinum', name: 'Platino', appointments: '1000+', rating: '4.7+', color: 'purple' }
            ].map(lvl => (
              <div
                key={lvl.level}
                className={`
                  p-4 rounded-lg border-2 transition-all
                  ${reputation?.reputationLevel === lvl.level
                    ? `border-${lvl.color}-500 bg-${lvl.color}-50`
                    : 'border-gray-200 bg-gray-50'}
                `}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Award className={`w-5 h-5 text-${lvl.color}-600`} />
                  <span className="font-semibold text-gray-900">{lvl.name}</span>
                </div>
                <div className="text-xs text-gray-500 space-y-1">
                  <p>Citas: {lvl.appointments}</p>
                  <p>Calificación: {lvl.rating}</p>
                </div>
                {reputation?.reputationLevel === lvl.level && (
                  <div className="mt-2 text-xs font-medium text-teal-600">
                    Nivel Actual
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DoctorReputationPage;
