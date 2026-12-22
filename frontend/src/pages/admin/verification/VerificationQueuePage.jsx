/**
 * VerificationQueuePage - CitaMed
 * Cola de solicitudes de verificación de médicos: lo más nuevo primero, buscador
 * por nombre, correo o MPPS y "Cargar más". La revisión y aprobación se hacen en el
 * panel lateral (VerificationReviewPanel), sin salir de esta pantalla.
 */
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  User,
  FileText,
  Filter,
  RefreshCw,
  Eye,
  Search
} from 'lucide-react';
import { useVerificationQueue } from '../../../hooks/useKYCVerification';
import { doctorTitle, genderOf } from '../../../utils/doctorTitle';
import VerificationReviewPanel, { requestStatusColors, requestStatusLabels } from './VerificationReviewPanel';
import '../AdminPanelPage.css';

export default function VerificationQueuePage() {
  const { queue, pagination, stats, loading, loadQueue, loadStats } = useVerificationQueue();

  const [selectedId, setSelectedId] = useState(null);
  const [status, setStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  // El buscador espera un instante a que termines de escribir
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    loadQueue({ status, search, page: 1 });
  }, [status, search, loadQueue]);

  const refresh = () => {
    loadQueue({ status, search, page: 1 });
    loadStats();
  };

  const loadMore = () => {
    loadQueue({ status, search, page: (pagination.page || 1) + 1 }, { append: true });
  };

  const hasMore = (pagination.page || 1) < (pagination.pages || 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/admin" className="p-2 hover:bg-gray-100 rounded-full transition-colors">
              <ArrowLeft className="h-5 w-5 text-gray-600" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Cola de verificación de médicos</h1>
              <p className="text-sm text-gray-500">Revisa y aprueba solicitudes de médicos</p>
            </div>
          </div>

          <button
            onClick={refresh}
            className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="h-5 w-5" />
            Actualizar
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
            <div className="bg-white rounded-xl p-4 shadow-sm border">
              <p className="text-sm text-gray-500">Pendientes</p>
              <p className="text-2xl font-bold text-blue-600">{Number(stats.requests?.pending) || 0}</p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border">
              <p className="text-sm text-gray-500">En Revisión</p>
              <p className="text-2xl font-bold text-yellow-600">{Number(stats.requests?.in_review) || 0}</p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border">
              <p className="text-sm text-gray-500">Sin Asignar</p>
              <p className="text-2xl font-bold text-orange-600">{Number(stats.unassignedRequests) || 0}</p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border">
              <p className="text-sm text-gray-500">Hoy Completadas</p>
              <p className="text-2xl font-bold text-green-600">{stats.completedToday || 0}</p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border">
              <p className="text-sm text-gray-500">Docs Pendientes</p>
              <p className="text-2xl font-bold text-purple-600">{stats.pendingDocuments || 0}</p>
            </div>
          </div>
        )}

        {/* Buscador y filtro */}
        <div className="bg-white rounded-xl p-4 shadow-sm border mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="h-5 w-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por nombre, correo o MPPS..."
                className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2 min-h-[44px] focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div className="flex items-center gap-3">
              <Filter className="h-5 w-5 text-gray-500" />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="border border-gray-300 rounded-lg px-4 py-2 min-h-[44px] focus:ring-2 focus:ring-teal-500"
              >
                <option value="">Todos los estados</option>
                <option value="submitted">Enviadas</option>
                <option value="in_review">En Revisión</option>
                <option value="on_hold">En Espera</option>
              </select>
            </div>
          </div>
        </div>

        {/* Lista de solicitudes */}
        <div className="bg-white rounded-xl shadow-sm border overflow-x-auto">
          {loading && queue.length === 0 ? (
            <div className="p-8 text-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600 mx-auto"></div>
              <p className="mt-4 text-gray-500">Cargando solicitudes...</p>
            </div>
          ) : queue.length === 0 ? (
            <div className="p-8 text-center">
              <ShieldCheck className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">
                {search ? 'Ninguna solicitud coincide con tu búsqueda.' : 'No hay solicitudes pendientes'}
              </p>
            </div>
          ) : (
            <table className="admin-table-cards w-full min-w-[760px]">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Médico</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Estado</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Documentos</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Días Espera</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Asignado a</th>
                  <th className="px-6 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {queue.map((request) => (
                  <tr key={request.id} className="hover:bg-gray-50">
                    <td data-label="Médico" className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-teal-100 flex items-center justify-center">
                          <User className="h-5 w-5 text-teal-600" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {doctorTitle(genderOf(request.doctorProfile))} {request.doctorProfile?.firstName} {request.doctorProfile?.lastName}
                          </p>
                          <p className="text-sm text-gray-500">
                            MPPS: {request.doctorProfile?.mppsNumber || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Estado" className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${requestStatusColors[request.status]}`}>
                        {requestStatusLabels[request.status]}
                      </span>
                      {request.sacsCheck?.status && (
                        <span className={`block mt-1 text-xs font-semibold ${
                          request.sacsCheck.status === 'match' ? 'text-green-700' :
                          request.sacsCheck.status === 'unavailable' ? 'text-amber-700' : 'text-red-700'
                        }`}>
                          {request.sacsCheck.status === 'match' ? 'SACS: coincide' :
                            request.sacsCheck.status === 'unavailable' ? 'SACS: sin respuesta' : 'SACS: no coincide'}
                        </span>
                      )}
                    </td>
                    <td data-label="Documentos" className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <FileText className="h-5 w-5 text-gray-400" />
                        <span className="text-gray-600">{request.documentsCount || 0}</span>
                      </div>
                    </td>
                    <td data-label="Días de espera" className="px-6 py-4">
                      <span className={`font-medium ${request.waitingDays > 3 ? 'text-red-600' : 'text-gray-600'}`}>
                        {request.waitingDays} {request.waitingDays === 1 ? 'día' : 'días'}
                      </span>
                    </td>
                    <td data-label="Asignado a" className="px-6 py-4">
                      {request.assignedAdmin ? (
                        <span className="text-gray-600">
                          {request.assignedAdmin.firstName || request.assignedAdmin.email}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Sin asignar</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => setSelectedId(request.id)}
                        className="text-teal-600 hover:text-teal-700 font-medium flex items-center gap-1 min-h-[44px] px-2"
                      >
                        <Eye className="h-4 w-4" />
                        Revisar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Cargar más */}
          {queue.length > 0 && (
            <div className="px-6 py-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-sm text-gray-500">
                Mostrando {queue.length} de {pagination.total ?? queue.length} solicitudes
              </p>
              {hasMore && (
                <button
                  onClick={loadMore}
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50 min-h-[44px]"
                >
                  {loading ? 'Cargando...' : 'Cargar más'}
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {selectedId && (
        <VerificationReviewPanel
          requestId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
