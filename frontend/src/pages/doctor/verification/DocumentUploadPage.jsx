/**
 * DocumentUploadPage - CITAMED.VE
 * M02 Sub-Partida 3.3 - Verificación KYC Médicos
 *
 * Página para que los doctores suban documentos de verificación
 */

import { confirmar } from '../../../components/common/confirmar';
import React, { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  CloudUpload,
  CheckCircle,
  XCircle,
  Clock,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  FileUp,
  Check,
  GraduationCap,
  ScrollText,
  IdCard,
  Briefcase,
  ClipboardList
} from 'lucide-react';
import { useKYCVerification } from '../../../hooks/useKYCVerification';
import CedulaCard from '../../../components/doctor/CedulaCard';
import Navbar from '../../../components/common/Navbar/Navbar';
import { effectiveStatus, getVerificationSteps } from '../../../utils/verificationSteps';

// Íconos por tipo de documento
// Íconos de marca en lugar de emojis (diseño REV1 de Nacho)
const documentIcons = {
  medical_degree: GraduationCap,
  mpps_certificate: ScrollText,
  national_id: IdCard,
  professional_id: Briefcase,
  specialty_certificate: ClipboardList,
  other: FileText
};
const DocIcon = ({ type }) => {
  const Icon = documentIcons[type] || FileText;
  return <Icon className="h-6 w-6 shrink-0 text-[#0F766E]" aria-hidden="true" />;
};

// Colores por estado
const statusColors = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  approved: 'bg-green-100 text-green-800 border-green-200',
  rejected: 'bg-red-100 text-red-800 border-red-200',
  expired: 'bg-gray-100 text-gray-800 border-gray-200'
};

const statusLabels = {
  pending: 'Pendiente',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  expired: 'Expirado'
};

const STEP_TONES = {
  done: { icon: Check, bg: 'bg-green-100', fg: 'text-[#0F766E]', text: 'text-green-700' },
  current: { icon: Clock, bg: 'bg-yellow-100', fg: 'text-yellow-600', text: 'text-yellow-700' },
  warning: { icon: AlertTriangle, bg: 'bg-orange-100', fg: 'text-orange-600', text: 'text-orange-700' },
  error: { icon: XCircle, bg: 'bg-red-100', fg: 'text-red-600', text: 'text-red-700' },
  waiting: { icon: Clock, bg: 'bg-gray-100', fg: 'text-gray-500', text: 'text-gray-500' }
};

export default function DocumentUploadPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  // Hook de verificación KYC
  const {
    status,
    documentTypes,
    uploadConfig,
    loading,
    uploading,
    submitting,
    uploadProgress,
    isVerified,
    isPending,
    canSubmit,
    documentsRequired,
    missingDocuments,
    uploadedDocuments,
    uploadDocument,
    deleteDocument,
    submitVerification,
    getStatusName,
    formatFileSize,
    loadStatus
  } = useKYCVerification();

  // Estado local
  const [selectedType, setSelectedType] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [expirationDate, setExpirationDate] = useState('');
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);

  // Manejar selección de archivo
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  // Subir documento
  const handleUpload = async () => {
    if (!selectedFile || !selectedType) return;

    const result = await uploadDocument(selectedFile, selectedType, expirationDate || null);

    if (result.success) {
      setSelectedFile(null);
      setSelectedType('');
      setExpirationDate('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Eliminar documento
  const handleDelete = async (documentId) => {
    if (await confirmar({ mensaje: '¿Seguro que deseas eliminar este documento?', aceptar: 'Eliminar', peligro: true })) {
      await deleteDocument(documentId);
    }
  };

  // Enviar solicitud de verificación
  const handleSubmitVerification = async () => {
    const result = await submitVerification();
    if (result.success) {
      setShowConfirmSubmit(false);
    }
  };

  // Loading state
  if (loading && !status) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />
      {/* Franja azul (diseño REV1 de Nacho, pantalla 29): celebración corta si ya está aprobado */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-4 pb-7">
          <Link to="/medico/dashboard" className="inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Mi consultorio
          </Link>
          {isVerified ? (
            <div className="text-center">
              <span className="mx-auto mt-3 flex h-16 w-16 items-center justify-center rounded-full bg-[#0F766E]/60">
                <Check className="h-8 w-8 text-[#5EEAD4]" />
              </span>
              <h1 className="mt-3 text-3xl font-extrabold">Ya estás verificado</h1>
              <p className="mt-2 text-white/75">Apareces en el directorio con el sello «Médico verificado».</p>
            </div>
          ) : (
            <>
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Verificación</p>
              <h1 className="mt-1 text-3xl font-extrabold">{getStatusName(effectiveStatus(status))}</h1>
              <p className="mt-2 text-white/75">
                Se hace sola al registrarte: consultamos tu MPPS en el SACS y luego nuestro equipo la revisa.
              </p>
            </>
          )}
        </div>
      </section>

      <main className="max-w-3xl mx-auto px-5 py-5">
        {/* Pasos de la verificación, uno por tarjeta */}
        <ol className="mb-6 space-y-2">
          {getVerificationSteps(status).map((step) => {
            const tone = STEP_TONES[step.state];
            const Icon = tone.icon;
            return (
              <li key={step.key} className="flex items-start gap-3 rounded-2xl bg-white shadow-sm px-4 py-3">
                <Icon className={`mt-0.5 h-5 w-5 flex-shrink-0 ${tone.fg}`} />
                <div>
                  <p className="font-bold text-[#0B2D4A]">{step.title}</p>
                  <p className={`text-sm ${step.state === 'done' ? 'text-slate-500' : tone.text}`}>{step.text}</p>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Cédula del médico (privada), se compara con la del SACS */}
        {isVerified && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl bg-white shadow-sm px-4 py-3">
            <Check className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#0F766E]" />
            <div>
              <p className="font-bold text-[#0B2D4A]">Documentos</p>
              <p className="text-sm text-slate-500">
                {uploadedDocuments.some((d) => d.status === 'approved')
                  ? `${uploadedDocuments.filter((d) => d.status === 'approved').map((d) => (documentTypes.find((t) => t.type === d.type)?.name || 'Documento')).join(', ')} aprobados`
                  : 'No hicieron falta: tu MPPS se confirmó en la revisión'}
              </p>
            </div>
          </div>
        )}

        {status && !isVerified && <CedulaCard cedula={status.cedula} editable={status.cedulaEditable} onSaved={loadStatus} />}

        {/* Alerta de verificación pendiente */}
        {isPending && (
          <div className="mb-6 bg-yellow-50 border border-yellow-200 rounded-xl p-6 flex items-start gap-4">
            <Clock className="h-8 w-8 text-yellow-600 flex-shrink-0" />
            <div>
              <h3 className="font-semibold text-yellow-800">Verificación en Proceso</h3>
              <p className="text-yellow-700 mt-1">
                {status?.sacs?.status === 'match'
                  ? 'Tu MPPS coincide con el registro del SACS. No necesitas subir documentos: solo falta que nuestro equipo apruebe tu cuenta.'
                  : 'Estamos revisando tus datos. Te avisaremos cuando el proceso termine.'}
              </p>
            </div>
          </div>
        )}

        {/* Alerta de rechazo */}
        {status?.status === 'rejected' && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-6 flex items-start gap-4">
            <XCircle className="h-8 w-8 text-red-600 flex-shrink-0" />
            <div>
              <h3 className="font-semibold text-red-800">Verificación Rechazada</h3>
              <p className="text-red-700 mt-1">{status?.rejectionReason}</p>
              <p className="text-red-600 mt-2 text-sm">
                Puedes subir nuevos documentos y enviar otra solicitud.
              </p>
            </div>
          </div>
        )}

        {/* El SACS no confirmó el MPPS: ahí sí hacen falta los documentos */}
        {documentsRequired && (
          <div className="mb-6 bg-orange-50 border border-orange-200 rounded-xl p-6 flex items-start gap-4">
            <AlertTriangle className="h-8 w-8 text-orange-600 flex-shrink-0" />
            <div>
              <h3 className="font-semibold text-orange-800">No pudimos confirmar tu MPPS en el SACS</h3>
              <p className="text-orange-700 mt-1">
                Puede pasar si el número o el nombre no están escritos igual que en el SACS. Sube tu título,
                tu certificado MPPS y tu cédula para que nuestro equipo lo revise a mano.
              </p>
            </div>
          </div>
        )}

        {/* Sección de documentos (solo obligatorios si el SACS no confirmó el MPPS) */}
        {!isVerified && (
        <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
            <FileText className="h-6 w-6 text-teal-600" />
            {documentsRequired ? 'Documentos requeridos' : 'Documentos (opcionales)'}
          </h2>
          {!documentsRequired && (
            <p className="text-sm text-gray-500 mb-4">
              Si tu MPPS coincide con el SACS no hace falta subirlos. Solo te los pediremos si no lo podemos confirmar.
            </p>
          )}
          {documentsRequired && <div className="mb-4" />}

          <div className="grid md:grid-cols-3 gap-4">
            {documentTypes.filter(dt => dt.required).map((docType) => {
              const uploaded = uploadedDocuments.find(d => d.type === docType.type);
              const isMissing = missingDocuments.includes(docType.type);

              return (
                <div
                  key={docType.type}
                  className={`p-4 rounded-lg border-2 ${
                    uploaded?.status === 'approved' ? 'border-green-300 bg-green-50' :
                    uploaded ? 'border-yellow-300 bg-yellow-50' :
                    'border-dashed border-gray-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <DocIcon type={docType.type} />
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900">{docType.name}</h4>
                      <p className="text-xs text-gray-500 mt-1">{docType.description}</p>

                      {uploaded ? (
                        <div className="mt-2">
                          <span className={`text-xs px-2 py-1 rounded-full ${statusColors[uploaded.status]}`}>
                            {statusLabels[uploaded.status]}
                          </span>
                        </div>
                      ) : documentsRequired ? (
                        <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Pendiente de subir
                        </p>
                      ) : (
                        <p className="text-xs text-gray-400 mt-2">Opcional</p>
                      )}
                    </div>

                    {uploaded?.status === 'approved' && (
                      <CheckCircle className="h-6 w-6 text-green-600 flex-shrink-0" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Formulario de subida (solo si no está verificado ni pendiente) */}
        {!isVerified && !isPending && (
          <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <CloudUpload className="h-6 w-6 text-teal-600" />
              Subir Documento
            </h2>

            <div className="grid md:grid-cols-2 gap-4">
              {/* Selector de tipo */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tipo de Documento *
                </label>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                >
                  <option value="">Seleccionar tipo...</option>
                  {documentTypes.map((type) => (
                    <option key={type.type} value={type.type}>
                      {type.name} {type.required ? '(Requerido)' : '(Opcional)'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Fecha de expiración */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Fecha de Expiración (opcional)
                </label>
                <input
                  type="date"
                  value={expirationDate}
                  onChange={(e) => setExpirationDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                />
              </div>
            </div>

            {/* Área de drop/selección */}
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Archivo *
              </label>
              <div
                className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                  selectedFile ? 'border-teal-300 bg-teal-50' : 'border-gray-300 hover:border-teal-400 hover:bg-teal-50'
                }`}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="flex items-center justify-center gap-3">
                    <FileUp className="h-8 w-8 text-teal-600" />
                    <div className="text-left">
                      <p className="font-medium text-gray-900">{selectedFile.name}</p>
                      <p className="text-sm text-gray-500">{formatFileSize(selectedFile.size)}</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <CloudUpload className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-600">
                      Click para seleccionar o arrastra un archivo aquí
                    </p>
                    <p className="text-sm text-gray-500 mt-1">
                      JPG, PNG, WebP o PDF. Máximo {uploadConfig?.maxFileSize || 10}MB
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Barra de progreso */}
            {uploading && (
              <div className="mt-4">
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>Subiendo documento...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-500 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Botón subir */}
            <button
              onClick={handleUpload}
              disabled={!selectedFile || !selectedType || uploading}
              className="mt-4 w-full py-3 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {uploading ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                  Subiendo...
                </>
              ) : (
                <>
                  <CloudUpload className="h-5 w-5" />
                  Subir Documento
                </>
              )}
            </button>
          </div>
        )}

        {/* Lista de documentos subidos (verificado: ya va resumida arriba) */}
        {uploadedDocuments.length > 0 && !isVerified && (
          <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Documentos Subidos</h2>

            <div className="space-y-3">
              {uploadedDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className={`flex items-center justify-between p-4 rounded-lg border ${statusColors[doc.status]}`}
                >
                  <div className="flex items-center gap-3">
                    <DocIcon type={doc.type} />
                    <div>
                      <h4 className="font-medium text-gray-900">{doc.typeName}</h4>
                      <p className="text-sm text-gray-500">{doc.fileName}</p>
                      <p className="text-xs text-gray-400">
                        Subido: {new Date(doc.uploadedAt).toLocaleDateString('es-VE')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColors[doc.status]}`}>
                      {statusLabels[doc.status]}
                    </span>

                    {doc.status === 'pending' && !isPending && (
                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Eliminar documento"
                      >
                        <Trash2 className="h-5 w-5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Botón enviar solicitud */}
        {canSubmit && !isVerified && !isPending && (
          <div className="bg-gradient-to-r from-teal-600 to-teal-700 rounded-xl p-6 text-white">
            <div className="flex items-start gap-4">
              <ShieldCheck className="h-10 w-10 flex-shrink-0" />
              <div className="flex-1">
                <h3 className="text-lg font-semibold">Solicita tu verificación</h3>
                <p className="text-teal-100 mt-1">
                  Consultaremos tu MPPS en el SACS. Si coincide, no necesitas documentos; si no, te pediremos
                  el título, el certificado MPPS y la cédula.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowConfirmSubmit(true)}
              disabled={submitting}
              className="mt-4 w-full py-3 bg-white text-teal-700 rounded-lg font-semibold hover:bg-teal-50 transition-colors flex items-center justify-center gap-2"
            >
              <ShieldCheck className="h-5 w-5" />
              Enviar Solicitud de Verificación
            </button>
          </div>
        )}

        {/* Modal de confirmación */}
        {showConfirmSubmit && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Confirmar Envío de Solicitud
              </h3>
              <p className="text-gray-600 mb-6">
                Consultaremos tu MPPS en el SACS y nuestro equipo revisará tu solicitud. ¿Deseas continuar?
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowConfirmSubmit(false)}
                  className="flex-1 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSubmitVerification}
                  disabled={submitting}
                  className="flex-1 py-2 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                      Enviando...
                    </>
                  ) : (
                    <>Confirmar Envío</>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
