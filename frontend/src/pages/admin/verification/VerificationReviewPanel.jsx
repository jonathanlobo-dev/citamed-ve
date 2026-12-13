/**
 * VerificationReviewPanel - CitaMed
 * Panel lateral único para revisar y aprobar a un médico: datos, resultado del SACS,
 * documentos (aprobar o rechazar cada uno) y la aprobación o rechazo final, todo en el mismo lugar.
 * Lo usan la cola de verificación y la pestaña Médicos del panel del admin.
 */
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { XCircle, User, ShieldCheck, AlertTriangle } from 'lucide-react';
import SacsCheck from './SacsCheck';
import { confirmar } from '../../../components/common/confirmar';
import * as kycService from '../../../services/kycVerificationService';
import { doctorTitle, genderOf } from '../../../utils/doctorTitle';

export const requestStatusColors = {
  submitted: 'bg-blue-100 text-blue-800',
  in_review: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  on_hold: 'bg-gray-100 text-gray-800'
};

export const requestStatusLabels = {
  submitted: 'Enviada',
  in_review: 'En Revisión',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  on_hold: 'En Espera'
};

const errorOf = (err, fallback) => err?.response?.data?.error || err?.message || fallback;

/**
 * Cuántos documentos quedan por revisar (el servidor exige cero para aprobar al médico).
 */
export const pendingDocumentsCount = (documents) =>
  (documents || []).filter((d) => d.status === 'pending').length;

export default function VerificationReviewPanel({ requestId, onClose, onChanged }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  // Rechazo en línea (sin ventana emergente): { type: 'document' | 'verification', id }
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await kycService.getRequestDetails(requestId);
      if (res.success) {
        setDetails(res.data);
        setLoadError(false);
      } else {
        setLoadError(true);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    setLoading(true);
    setDetails(null);
    setRejecting(null);
    load();
  }, [load]);

  const request = details?.request;
  const documents = details?.documents || [];
  const pending = pendingDocumentsCount(documents);
  const isOpen = request && request.status !== 'approved' && request.status !== 'rejected';

  const run = async (fn, okMessage, errMessage) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res?.success === false) throw new Error(res.error);
      if (okMessage) toast.success(okMessage);
      return true;
    } catch (err) {
      toast.error(errorOf(err, errMessage));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async () => {
    if (await run(() => kycService.assignRequest(request.id), 'Solicitud asignada', 'Error al asignar')) {
      await load();
      onChanged?.();
    }
  };

  const handleApproveDocument = async (docId) => {
    if (await run(() => kycService.approveDocument(docId), 'Documento aprobado', 'Error al aprobar')) {
      await load();
      onChanged?.();
    }
  };

  const startReject = (type, id) => {
    setRejecting({ type, id });
    setReason('');
  };

  const handleConfirmReject = async () => {
    if (!reason.trim() || !rejecting) return;
    const isDoc = rejecting.type === 'document';
    const ok = await run(
      () => (isDoc
        ? kycService.rejectDocument(rejecting.id, reason.trim())
        : kycService.rejectVerification(rejecting.id, reason.trim())),
      isDoc ? 'Documento rechazado' : 'Verificación rechazada',
      'Error al rechazar'
    );
    if (!ok) return;
    setRejecting(null);
    setReason('');
    onChanged?.();
    if (isDoc) await load();
    else onClose();
  };

  const handleApproveVerification = async () => {
    // Si el SACS no confirmó el MPPS y no hay documentos, se advierte antes de aprobar (riesgo de suplantación)
    const sacs = request?.sacsCheck?.status;
    const sinRespaldo = sacs && sacs !== 'match' && documents.length === 0;
    const mensaje = sinRespaldo
      ? 'Atención: el SACS no confirmó este MPPS y el médico no ha subido documentos. Apruébalo solo si confirmaste su identidad por otra vía. Quedará verificado y podrá atender, emitir documentos y cobrar.'
      : 'El médico quedará verificado y podrá atender, emitir documentos y cobrar.';
    if (!(await confirmar({ titulo: sinRespaldo ? 'Aprobar sin respaldo' : 'Aprobar médico', mensaje, aceptar: 'Aprobar' }))) return;
    if (await run(() => kycService.approveVerification(request.id), 'Médico verificado', 'Error al aprobar')) {
      onChanged?.();
      onClose();
    }
  };

  const doctor = request?.doctorProfile;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white border-b px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Revisión del médico</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Cerrar">
            <XCircle className="h-6 w-6" />
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600 mx-auto"></div>
          </div>
        ) : loadError || !request ? (
          <p className="p-6 text-sm text-red-600">No se pudo cargar esta solicitud. Cierra el panel y vuelve a intentarlo.</p>
        ) : (
          <div className="p-6 space-y-6">
            {/* Datos del médico */}
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="flex items-center gap-4">
                {doctor?.profilePhoto ? (
                  <img src={doctor.profilePhoto} alt="" className="h-16 w-16 rounded-full object-cover" />
                ) : (
                  <div className="h-16 w-16 rounded-full bg-teal-100 flex items-center justify-center">
                    <User className="h-8 w-8 text-teal-600" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-xl font-semibold text-gray-900">
                    {doctorTitle(genderOf(doctor))} {doctor?.firstName} {doctor?.lastName}
                  </h3>
                  {doctor?.user?.email && <p className="text-gray-500 text-sm break-all">{doctor.user.email}</p>}
                  <p className="text-gray-500">MPPS: {doctor?.mppsNumber || 'N/A'}</p>
                  <p className="text-gray-500">Licencia: {doctor?.licenseNumber || 'N/A'}</p>
                </div>
              </div>
            </div>

            {/* Estado */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className={`px-4 py-2 rounded-full font-medium ${requestStatusColors[request.status]}`}>
                {requestStatusLabels[request.status]}
              </span>
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <span>
                  {request.waitingDays} {request.waitingDays === 1 ? 'día' : 'días'} en espera
                </span>
                {isOpen && !request.assignedTo && (
                  <button
                    onClick={handleAssign}
                    disabled={busy}
                    className="text-blue-700 font-medium hover:underline disabled:opacity-50 min-h-[44px]"
                  >
                    Asignármela
                  </button>
                )}
              </div>
            </div>

            {/* Resultado del SACS */}
            <SacsCheck requestId={request.id} />

            {/* Documentos */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Documentos ({documents.length})</h4>
              {documents.length === 0 && (
                <p className="text-sm text-gray-500">El médico no ha subido documentos.</p>
              )}
              <div className="space-y-3">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className={`p-4 rounded-lg border ${
                      doc.status === 'approved' ? 'border-green-200 bg-green-50' :
                      doc.status === 'rejected' ? 'border-red-200 bg-red-50' :
                      'border-gray-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900">
                          {doc.typeName}
                          {doc.isRequired && <span className="ml-2 text-xs text-red-500">(Requerido)</span>}
                        </p>
                        <p className="text-sm text-gray-500 break-all">{doc.fileName}</p>
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-teal-600 hover:underline"
                        >
                          Ver documento
                        </a>
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          doc.status === 'approved' ? 'bg-green-100 text-green-800' :
                          doc.status === 'rejected' ? 'bg-red-100 text-red-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {doc.status === 'approved' ? 'Aprobado' : doc.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                        </span>

                        {doc.status === 'pending' && isOpen && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleApproveDocument(doc.id)}
                              disabled={busy}
                              className="px-3 py-2 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:opacity-50 min-h-[44px]"
                            >
                              Aprobar
                            </button>
                            <button
                              onClick={() => startReject('document', doc.id)}
                              disabled={busy}
                              className="px-3 py-2 bg-red-600 text-white text-sm rounded hover:bg-red-700 disabled:opacity-50 min-h-[44px]"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {doc.reviewNotes && (
                      <p className="mt-2 text-sm text-gray-600 bg-gray-100 p-2 rounded">Nota: {doc.reviewNotes}</p>
                    )}

                    {rejecting?.type === 'document' && rejecting.id === doc.id && (
                      <RejectForm
                        label="Razón del rechazo del documento"
                        reason={reason}
                        setReason={setReason}
                        busy={busy}
                        onCancel={() => setRejecting(null)}
                        onConfirm={handleConfirmReject}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Documentos faltantes: solo importan si el SACS no confirmó el MPPS */}
            {details.requiredDocuments?.some((d) => !d.uploaded) && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <p className="font-medium text-yellow-800 flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  Documentos no subidos
                </p>
                <p className="text-xs text-yellow-700 mt-1">
                  Son opcionales si el SACS coincide. Si no coincide, pídelos o confirma la identidad del médico antes de aprobar.
                </p>
                <ul className="mt-2 space-y-1">
                  {details.requiredDocuments.filter((d) => !d.uploaded).map((d) => (
                    <li key={d.type} className="text-sm text-yellow-700">- {d.name}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Decisión final */}
            {isOpen && (
              <div className="border-t pt-4 space-y-3">
                {pending > 0 && (
                  <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    {pending === 1
                      ? 'Falta revisar 1 documento (aprobarlo o rechazarlo) para poder aprobar al médico.'
                      : `Faltan ${pending} documentos por revisar (aprobar o rechazar cada uno) para poder aprobar al médico.`}
                  </p>
                )}
                <button
                  onClick={handleApproveVerification}
                  disabled={busy || pending > 0}
                  className="w-full py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <ShieldCheck className="h-5 w-5" />
                  Aprobar médico
                </button>

                {rejecting?.type === 'verification' ? (
                  <RejectForm
                    label="Razón del rechazo de la verificación"
                    reason={reason}
                    setReason={setReason}
                    busy={busy}
                    onCancel={() => setRejecting(null)}
                    onConfirm={handleConfirmReject}
                  />
                ) : (
                  <button
                    onClick={() => startReject('verification', request.id)}
                    disabled={busy}
                    className="w-full py-3 border border-red-300 text-red-600 rounded-lg font-medium hover:bg-red-50 disabled:opacity-50 min-h-[44px]"
                  >
                    Rechazar verificación
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function RejectForm({ label, reason, setReason, busy, onCancel, onConfirm }) {
  return (
    <div className="mt-3 space-y-2">
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Explica la razón del rechazo..."
        rows={3}
        autoFocus
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500"
      />
      <div className="flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 min-h-[44px]"
        >
          Cancelar
        </button>
        <button
          onClick={onConfirm}
          disabled={!reason.trim() || busy}
          className="flex-1 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 min-h-[44px]"
        >
          Confirmar rechazo
        </button>
      </div>
    </div>
  );
}
