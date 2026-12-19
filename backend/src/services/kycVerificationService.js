/**
 * KYC Verification Service - CITAMED.VE
 * M02 Sub-Partida 3.3 - Verificación KYC Médicos
 *
 * Servicio completo para gestión de verificación de doctores
 */

const { Op } = require('sequelize');
const { parseCedula } = require('../utils/cedula');
const storageService = require('./storageService');
const db = require('../models');
const auditService = require('./auditService');
const sacsService = require('./sacsService');
const { effectiveVerificationStatus } = require('../utils/verificationView');

const { DoctorProfile, DoctorDocument, VerificationRequest, User } = db;

/**
 * Configuración de documentos requeridos
 */
const REQUIRED_DOCUMENTS = ['medical_degree', 'mpps_certificate', 'national_id'];

const DOCUMENT_TYPES = {
  medical_degree: { name: 'Título Universitario', required: true },
  mpps_certificate: { name: 'Certificado MPPS', required: true },
  national_id: { name: 'Cédula de Identidad', required: true },
  professional_id: { name: 'Cédula Profesional', required: false },
  specialty_certificate: { name: 'Certificado de Especialidad', required: false },
  other: { name: 'Otro Documento', required: false }
};

// ═══════════════════════════════════════════════════════════════
// 1. getVerificationStatus - Estado de verificación del doctor
// ═══════════════════════════════════════════════════════════════

async function getVerificationStatus(doctorProfileId) {
  const doctorProfile = await DoctorProfile.scope('withCedula').findByPk(doctorProfileId, {
    attributes: [
      'id', 'firstName', 'lastName', 'verificationStatus', 'cedulaType', 'cedulaNumber',
      'verificationRequestedAt', 'verifiedAt', 'rejectionReason', 'isVerified'
    ]
  });

  if (!doctorProfile) {
    throw new Error('Perfil de doctor no encontrado');
  }

  // Obtener documentos
  const documents = await DoctorDocument.findAll({
    where: {
      doctorProfileId,
      status: { [Op.ne]: 'rejected' }
    },
    attributes: ['id', 'documentType', 'status', 'uploadedAt', 'fileName', 'reviewedAt'],
    order: [['uploadedAt', 'DESC']]
  });

  // Verificar completitud
  const uploadedTypes = documents.map(d => d.documentType);
  const missingDocs = REQUIRED_DOCUMENTS.filter(r => !uploadedTypes.includes(r));
  const approvedDocs = documents.filter(d => d.status === 'approved');

  // Obtener solicitud activa
  const activeRequest = await VerificationRequest.findOne({
    where: {
      doctorProfileId,
      status: { [Op.in]: ['submitted', 'in_review', 'on_hold'] }
    },
    order: [['requestDate', 'DESC']]
  });

  const effectiveStatus = effectiveVerificationStatus(doctorProfile.verificationStatus, !!activeRequest);

  return {
    status: effectiveStatus,
    isVerified: doctorProfile.isVerified,
    // Cédula del propio médico (privada). Si falta, se le pide una vez, también a los ya verificados
    cedula: doctorProfile.cedulaNumber ? `${doctorProfile.cedulaType || 'V'}-${doctorProfile.cedulaNumber}` : null,
    cedulaEditable: !doctorProfile.cedulaNumber || !doctorProfile.isVerified,
    requestedAt: doctorProfile.verificationRequestedAt,
    verifiedAt: doctorProfile.verifiedAt,
    rejectionReason: doctorProfile.rejectionReason,
    documents: {
      total: REQUIRED_DOCUMENTS.length,
      uploaded: uploadedTypes.filter(t => REQUIRED_DOCUMENTS.includes(t)).length,
      approved: approvedDocs.filter(d => REQUIRED_DOCUMENTS.includes(d.documentType)).length,
      missing: missingDocs,
      list: documents.map(d => ({
        id: d.id,
        type: d.documentType,
        typeName: DOCUMENT_TYPES[d.documentType]?.name || d.documentType,
        status: d.status,
        fileName: d.fileName,
        uploadedAt: d.uploadedAt,
        reviewedAt: d.reviewedAt
      }))
    },
    activeRequest: activeRequest ? {
      id: activeRequest.id,
      status: activeRequest.status,
      requestDate: activeRequest.requestDate,
      waitingDays: activeRequest.getWaitingDays()
    } : null,
    // Los documentos solo hacen falta si el SACS no confirmó el MPPS
    sacs: activeRequest?.sacsCheck ? { status: activeRequest.sacsCheck.status, checkedAt: activeRequest.sacsCheck.checkedAt } : null,
    documentsRequired: effectiveStatus === 'documents_incomplete',
    canSubmitVerification: !activeRequest && ['unverified', 'rejected', 'documents_incomplete'].includes(doctorProfile.verificationStatus)
  };
}

// ═══════════════════════════════════════════════════════════════
// 2. uploadDocument - Subir documento de verificación
// ═══════════════════════════════════════════════════════════════

async function uploadDocument(doctorProfileId, documentData) {
  const {
    documentType,
    fileName,
    fileUrl,
    fileSize,
    mimeType,
    expirationDate,
    metadata = {}
  } = documentData;

  // Validar tipo de documento
  if (!Object.keys(DOCUMENT_TYPES).includes(documentType)) {
    throw new Error('Tipo de documento no válido');
  }

  // Verificar si ya existe un documento del mismo tipo pendiente o aprobado
  const existing = await DoctorDocument.findOne({
    where: {
      doctorProfileId,
      documentType,
      status: { [Op.in]: ['pending', 'approved'] }
    }
  });

  if (existing) {
    throw new Error(`Ya existe un documento de tipo ${DOCUMENT_TYPES[documentType].name} pendiente o aprobado`);
  }

  // Crear documento
  const document = await DoctorDocument.create({
    doctorProfileId,
    documentType,
    fileName,
    fileUrl,
    fileSize,
    mimeType,
    expirationDate: expirationDate || null,
    metadata,
    status: 'pending'
  });

  // Actualizar estado del doctor si estaba incompleto
  const doctorProfile = await DoctorProfile.findByPk(doctorProfileId);
  if (doctorProfile.verificationStatus === 'documents_incomplete') {
    const completeness = await checkDocumentCompleteness(doctorProfileId);
    if (completeness.isComplete) {
      // Si ya tiene una solicitud abierta, vuelve a "en revisión" para que el admin revise los documentos
      const active = await VerificationRequest.getActiveByDoctor(doctorProfileId);
      await doctorProfile.update({ verificationStatus: active ? 'pending' : 'unverified' });
    }
  }

  return document;
}

// ═══════════════════════════════════════════════════════════════
// 3. deleteDocument - Eliminar documento
// ═══════════════════════════════════════════════════════════════

async function deleteDocument(documentId, doctorProfileId) {
  const document = await DoctorDocument.findOne({
    where: {
      id: documentId,
      doctorProfileId
    }
  });

  if (!document) {
    throw new Error('Documento no encontrado');
  }

  // No permitir eliminar documentos ya aprobados
  if (document.status === 'approved') {
    throw new Error('No se puede eliminar un documento aprobado');
  }

  await document.destroy();

  return { success: true, message: 'Documento eliminado' };
}

// ═══════════════════════════════════════════════════════════════
// 4. submitVerificationRequest - Enviar solicitud de verificación
// ═══════════════════════════════════════════════════════════════

async function submitVerificationRequest(doctorProfileId, userId) {
  // Primero el SACS: si confirma el MPPS no hacen falta documentos
  const sacs = await checkSacsForProfile(doctorProfileId);
  const completeness = await checkDocumentCompleteness(doctorProfileId);

  if (sacsService.sacsDecision(sacs.status).documentsRequired && !completeness.isComplete) {
    await DoctorProfile.update({ verificationStatus: 'documents_incomplete' }, { where: { id: doctorProfileId } });
    throw new Error(`No pudimos confirmar tu MPPS en el SACS. Sube estos documentos para revisarlo a mano: ${completeness.missing.map(m => DOCUMENT_TYPES[m].name).join(', ')}`);
  }

  // Verificar que no haya solicitud activa
  const existingRequest = await VerificationRequest.getActiveByDoctor(doctorProfileId);
  if (existingRequest) {
    throw new Error('Ya existe una solicitud de verificación activa');
  }

  // Verificar estado del doctor
  const doctorProfile = await DoctorProfile.findByPk(doctorProfileId);
  if (!doctorProfile.canRequestVerification()) {
    throw new Error('El doctor no puede solicitar verificación en este momento');
  }

  // Crear solicitud
  const request = await VerificationRequest.create({
    doctorProfileId,
    status: 'submitted',
    priority: sacs.status === 'match' ? 1 : 0,
    sacsCheck: sacs
  });

  // Actualizar estado del doctor
  await doctorProfile.update({
    verificationStatus: 'pending',
    verificationRequestedAt: new Date()
  });

  // Registrar en auditoría
  await auditService.log({
    userId,
    action: 'verification.request_submitted',
    entityType: 'doctor_profile',
    entityId: doctorProfileId,
    details: { requestId: request.id }
  });

  return request;
}

// ═══════════════════════════════════════════════════════════════
// 5. getVerificationQueue - Cola de verificaciones para admin
// ═══════════════════════════════════════════════════════════════

async function getVerificationQueue(options = {}) {
  const {
    page = 1,
    limit = 20,
    status = null,
    assignedTo = null,
    search = null,
    userId = null,
    sortBy = 'priority',
    sortOrder = 'DESC'
  } = options;

  const offset = (page - 1) * limit;

  const where = {};
  if (status) {
    where.status = status;
  } else {
    where.status = { [Op.in]: ['submitted', 'in_review', 'on_hold'] };
  }
  if (assignedTo) {
    where.assignedTo = assignedTo;
  }
  // Un médico concreto (acceso directo desde el panel del admin)
  if (userId) {
    where['$doctorProfile.userId$'] = userId;
  }
  // Buscador: nombre, correo o MPPS
  if (search && String(search).trim()) {
    const term = `%${String(search).trim().slice(0, 80)}%`;
    where[Op.or] = [
      { '$doctorProfile.firstName$': { [Op.iLike]: term } },
      { '$doctorProfile.lastName$': { [Op.iLike]: term } },
      // Nombre completo ("Prueba Aviso"): nombre y apellido juntos
      db.sequelize.where(
        db.sequelize.fn('concat_ws', ' ', db.sequelize.col('doctorProfile.firstName'), db.sequelize.col('doctorProfile.lastName')),
        { [Op.iLike]: term }
      ),
      // En esta sintaxis ($tabla.columna$) va el nombre real de la columna, no el del modelo
      { '$doctorProfile.mpps_number$': { [Op.iLike]: term } },
      { '$doctorProfile.user.email$': { [Op.iLike]: term } }
    ];
  }

  // Solo se permite ordenar por columnas conocidas
  const sortable = ['requestDate', 'createdAt', 'status'];
  const direction = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const order = sortBy === 'priority'
    ? [['priority', 'DESC'], ['requestDate', 'ASC']]
    : [[sortable.includes(sortBy) ? sortBy : 'requestDate', direction], ['id', direction]];

  const { count, rows } = await VerificationRequest.findAndCountAll({
    where,
    order,
    limit,
    offset,
    distinct: true,
    include: [
      {
        model: DoctorProfile,
        as: 'doctorProfile',
        attributes: ['id', 'firstName', 'lastName', 'mppsNumber', 'licenseNumber', 'profilePhoto'],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'email']
          }
        ]
      },
      {
        model: User,
        as: 'assignedAdmin',
        attributes: ['id', 'email', 'firstName', 'lastName']
      }
    ]
  });

  // Agregar conteo de documentos para cada solicitud
  const requestsWithDocs = await Promise.all(rows.map(async (request) => {
    const docCount = await DoctorDocument.count({
      where: {
        doctorProfileId: request.doctorProfileId,
        status: { [Op.ne]: 'rejected' }
      }
    });

    return {
      ...request.toJSON(),
      documentsCount: docCount,
      waitingDays: request.getWaitingDays()
    };
  }));

  return {
    requests: requestsWithDocs,
    pagination: {
      total: count,
      page,
      limit,
      pages: Math.ceil(count / limit)
    }
  };
}

// ═══════════════════════════════════════════════════════════════
// 6. getRequestDetails - Detalles de solicitud para revisión
// ═══════════════════════════════════════════════════════════════

async function getRequestDetails(requestId) {
  const request = await VerificationRequest.findByPk(requestId, {
    include: [
      {
        model: DoctorProfile,
        as: 'doctorProfile',
        include: [
          { model: User, as: 'user', attributes: ['id', 'email', 'phone', 'firstName', 'lastName'] }
        ]
      },
      {
        model: User,
        as: 'assignedAdmin',
        attributes: ['id', 'email', 'firstName', 'lastName']
      }
    ]
  });

  if (!request) {
    throw new Error('Solicitud no encontrada');
  }

  // Obtener documentos
  const documents = await DoctorDocument.findAll({
    where: {
      doctorProfileId: request.doctorProfileId
    },
    include: [
      {
        model: User,
        as: 'reviewer',
        attributes: ['id', 'email', 'firstName', 'lastName']
      }
    ],
    order: [['uploadedAt', 'DESC']]
  });

  // Historial de solicitudes anteriores
  const previousRequests = await VerificationRequest.findAll({
    where: {
      doctorProfileId: request.doctorProfileId,
      id: { [Op.ne]: requestId }
    },
    order: [['requestDate', 'DESC']],
    limit: 5
  });

  // La cédula es privada: solo la ve el admin aquí, para compararla con la del SACS
  const withCedula = await DoctorProfile.scope('withCedula').findByPk(request.doctorProfileId, { attributes: ['cedulaType', 'cedulaNumber'] });
  const cedula = withCedula?.cedulaNumber ? `${withCedula.cedulaType || 'V'}-${withCedula.cedulaNumber}` : null;

  return {
    request: {
      ...request.toJSON(),
      waitingDays: request.getWaitingDays()
    },
    doctorCedula: cedula,
    // Los documentos están en un espacio privado: se entrega un enlace temporal (10 min)
    documents: await Promise.all(documents.map(async doc => ({
      ...doc.toJSON(),
      fileUrl: await storageService.resolveFileUrl(doc.fileUrl),
      typeName: DOCUMENT_TYPES[doc.documentType]?.name || doc.documentType,
      isRequired: REQUIRED_DOCUMENTS.includes(doc.documentType)
    }))),
    previousRequests,
    requiredDocuments: REQUIRED_DOCUMENTS.map(type => ({
      type,
      name: DOCUMENT_TYPES[type].name,
      uploaded: documents.some(d => d.documentType === type && d.status !== 'rejected'),
      approved: documents.some(d => d.documentType === type && d.status === 'approved')
    }))
  };
}

// ═══════════════════════════════════════════════════════════════
// 7. assignRequest - Asignar solicitud a admin
// ═══════════════════════════════════════════════════════════════

async function assignRequest(requestId, adminId, currentUserId) {
  const request = await VerificationRequest.findByPk(requestId);

  if (!request) {
    throw new Error('Solicitud no encontrada');
  }

  if (request.status === 'approved' || request.status === 'rejected') {
    throw new Error('No se puede asignar una solicitud ya completada');
  }

  const previousAssigned = request.assignedTo;

  await request.update({
    assignedTo: adminId,
    status: 'in_review'
  });

  // Registrar en auditoría
  await auditService.log({
    userId: currentUserId,
    action: 'verification.request_assigned',
    entityType: 'verification_request',
    entityId: requestId,
    details: {
      previousAssigned,
      newAssigned: adminId
    }
  });

  return request;
}

// ═══════════════════════════════════════════════════════════════
// 8. approveDocument - Aprobar documento individual
// ═══════════════════════════════════════════════════════════════

async function approveDocument(documentId, adminId, notes = null) {
  const document = await DoctorDocument.findByPk(documentId);

  if (!document) {
    throw new Error('Documento no encontrado');
  }

  if (document.status === 'approved') {
    throw new Error('El documento ya está aprobado');
  }

  await document.update({
    status: 'approved',
    reviewedAt: new Date(),
    reviewedBy: adminId,
    reviewNotes: notes
  });

  // Registrar en auditoría
  await auditService.log({
    userId: adminId,
    action: 'verification.document_approved',
    entityType: 'doctor_document',
    entityId: documentId,
    details: { documentType: document.documentType }
  });

  return document;
}

// ═══════════════════════════════════════════════════════════════
// 9. rejectDocument - Rechazar documento individual
// ═══════════════════════════════════════════════════════════════

async function rejectDocument(documentId, adminId, reason) {
  if (!reason || reason.trim().length === 0) {
    throw new Error('Se requiere una razón para rechazar el documento');
  }

  const document = await DoctorDocument.findByPk(documentId);

  if (!document) {
    throw new Error('Documento no encontrado');
  }

  await document.update({
    status: 'rejected',
    reviewedAt: new Date(),
    reviewedBy: adminId,
    reviewNotes: reason
  });

  // Registrar en auditoría
  await auditService.log({
    userId: adminId,
    action: 'verification.document_rejected',
    entityType: 'doctor_document',
    entityId: documentId,
    details: { documentType: document.documentType, reason }
  });

  return document;
}

// ═══════════════════════════════════════════════════════════════
// 10. approveVerification - Aprobar verificación completa
// ═══════════════════════════════════════════════════════════════

async function approveVerification(requestId, adminId, notes = null) {
  const request = await VerificationRequest.findByPk(requestId);

  if (!request) {
    throw new Error('Solicitud no encontrada');
  }

  if (request.status === 'approved') {
    throw new Error('La solicitud ya fue aprobada');
  }

  // Los documentos son opcionales (el SACS confirma el MPPS). Pero si el médico subió alguno,
  // el admin debe revisarlo (aprobarlo o rechazarlo) antes de aprobar al médico.
  const pendingDocs = await DoctorDocument.count({
    where: { doctorProfileId: request.doctorProfileId, status: 'pending' }
  });
  if (pendingDocs > 0) {
    throw new Error('Revisa primero los documentos que subió el médico (aprobar o rechazar cada uno)');
  }

  // Actualizar solicitud
  await request.update({
    status: 'approved',
    completedAt: new Date(),
    notes
  });

  // Actualizar perfil del doctor
  const doctorProfile = await DoctorProfile.findByPk(request.doctorProfileId);
  const wasApprovedBefore = doctorProfile.isVerified === true || !!doctorProfile.verifiedAt;
  await doctorProfile.update({
    verificationStatus: 'approved',
    isVerified: true,
    profileStatus: 'active',
    verifiedAt: new Date(),
    verifiedBy: adminId,
    verificationNotes: notes,
    rejectionReason: null
  });

  // La prueba de 15 días empieza al aprobar (no hace nada con SUBSCRIPTIONS_ENABLED apagado; nunca lanza)
  await require('./subscriptionService').startTrialIfNeeded(doctorProfile.userId, { wasApprovedBefore });

  // Registrar en auditoría
  await auditService.log({
    userId: adminId,
    action: 'verification.approved',
    entityType: 'doctor_profile',
    entityId: request.doctorProfileId,
    details: { requestId }
  });

  return { request, doctorProfile };
}

// ═══════════════════════════════════════════════════════════════
// 11. rejectVerification - Rechazar verificación
// ═══════════════════════════════════════════════════════════════

async function rejectVerification(requestId, adminId, reason) {
  if (!reason || reason.trim().length === 0) {
    throw new Error('Se requiere una razón para rechazar la verificación');
  }

  const request = await VerificationRequest.findByPk(requestId);

  if (!request) {
    throw new Error('Solicitud no encontrada');
  }

  if (request.status === 'rejected') {
    throw new Error('La solicitud ya fue rechazada');
  }

  // Actualizar solicitud
  await request.update({
    status: 'rejected',
    completedAt: new Date(),
    notes: reason
  });

  // Actualizar perfil del doctor
  const doctorProfile = await DoctorProfile.findByPk(request.doctorProfileId);
  await doctorProfile.update({
    verificationStatus: 'rejected',
    isVerified: false,
    rejectionReason: reason,
    verificationNotes: `Rechazado el ${new Date().toLocaleDateString('es-VE')}: ${reason}`
  });

  // Registrar en auditoría
  await auditService.log({
    userId: adminId,
    action: 'verification.rejected',
    entityType: 'doctor_profile',
    entityId: request.doctorProfileId,
    details: { requestId, reason }
  });

  return { request, doctorProfile };
}

// ═══════════════════════════════════════════════════════════════
// 12. getVerificationStats - Estadísticas de verificación
// ═══════════════════════════════════════════════════════════════

async function getVerificationStats() {
  // Estadísticas de solicitudes
  const requestStats = await VerificationRequest.getStats();

  // Estadísticas de doctores por estado de verificación
  const [doctorStats] = await db.sequelize.query(`
    SELECT
      verification_status,
      COUNT(*) as count
    FROM doctor_profiles
    GROUP BY verification_status
  `);

  // Documentos pendientes de revisión
  const pendingDocuments = await DoctorDocument.count({
    where: { status: 'pending' }
  });

  // Solicitudes sin asignar
  const unassignedRequests = await VerificationRequest.count({
    where: {
      assignedTo: null,
      status: 'submitted'
    }
  });

  // Verificaciones completadas hoy
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const completedToday = await VerificationRequest.count({
    where: {
      status: { [Op.in]: ['approved', 'rejected'] },
      completedAt: { [Op.gte]: today }
    }
  });

  return {
    requests: requestStats,
    doctors: doctorStats.reduce((acc, row) => {
      acc[row.verification_status] = parseInt(row.count);
      return acc;
    }, {}),
    pendingDocuments,
    unassignedRequests,
    completedToday
  };
}

// ═══════════════════════════════════════════════════════════════
// 13. checkDocumentCompleteness - Verificar documentos completos
// ═══════════════════════════════════════════════════════════════

async function checkDocumentCompleteness(doctorProfileId) {
  const documents = await DoctorDocument.findAll({
    where: {
      doctorProfileId,
      documentType: { [Op.in]: REQUIRED_DOCUMENTS },
      status: { [Op.ne]: 'rejected' }
    }
  });

  const uploadedTypes = documents.map(d => d.documentType);
  const approvedTypes = documents.filter(d => d.status === 'approved').map(d => d.documentType);
  const missing = REQUIRED_DOCUMENTS.filter(r => !uploadedTypes.includes(r));

  return {
    isComplete: missing.length === 0,
    isFullyApproved: approvedTypes.length === REQUIRED_DOCUMENTS.length,
    total: REQUIRED_DOCUMENTS.length,
    uploaded: uploadedTypes.length,
    approved: approvedTypes.length,
    missing,
    documents: documents.map(d => ({
      type: d.documentType,
      typeName: DOCUMENT_TYPES[d.documentType]?.name,
      status: d.status,
      uploadedAt: d.uploadedAt
    }))
  };
}

// ═══════════════════════════════════════════════════════════════
// FUNCIONES AUXILIARES
// ═══════════════════════════════════════════════════════════════

/**
 * Obtiene los tipos de documentos configurados
 */
function getDocumentTypes() {
  return Object.entries(DOCUMENT_TYPES).map(([type, config]) => ({
    type,
    ...config
  }));
}

/**
 * Marca documentos expirados automáticamente
 */
async function markExpiredDocuments() {
  return await DoctorDocument.markExpiredDocuments();
}

/**
 * Actualiza prioridad de una solicitud
 */
async function updateRequestPriority(requestId, priority, adminId) {
  const request = await VerificationRequest.findByPk(requestId);

  if (!request) {
    throw new Error('Solicitud no encontrada');
  }

  const oldPriority = request.priority;
  await request.update({ priority });

  await auditService.log({
    userId: adminId,
    action: 'verification.priority_updated',
    entityType: 'verification_request',
    entityId: requestId,
    details: { oldPriority, newPriority: priority }
  });

  return request;
}

/**
 * Pone una solicitud en espera
 */
async function holdRequest(requestId, adminId, reason) {
  const request = await VerificationRequest.findByPk(requestId);

  if (!request) {
    throw new Error('Solicitud no encontrada');
  }

  await request.update({
    status: 'on_hold',
    notes: reason
  });

  await auditService.log({
    userId: adminId,
    action: 'verification.request_on_hold',
    entityType: 'verification_request',
    entityId: requestId,
    details: { reason }
  });

  return request;
}

// ═══════════════════════════════════════════════════════════════
// SACS: consulta y guarda el resultado
// ═══════════════════════════════════════════════════════════════

/** Consulta el SACS con los datos del médico. Nunca lanza (si falla devuelve "unavailable"). */
async function checkSacsForProfile(doctorProfileId) {
  const profile = await DoctorProfile.scope('withCedula').findByPk(doctorProfileId, {
    include: [{ model: User, as: 'user', attributes: ['firstName', 'lastName'] }]
  });
  if (!profile) return { status: 'invalid', checkedAt: new Date().toISOString() };
  const result = await sacsService.checkDoctor({
    mpps: profile.mppsNumber || profile.licenseNumber,
    firstName: profile.user?.firstName || profile.firstName,
    lastName: profile.user?.lastName || profile.lastName,
    cedula: profile.cedulaNumber || null
  });
  return { ...result, checkedAt: new Date().toISOString() };
}

/**
 * Consulta el SACS para una solicitud, guarda el resultado y decide si hacen falta documentos.
 * La usan el registro (en segundo plano) y el admin al abrir la solicitud.
 * No cambia el estado de un médico ya aprobado o rechazado.
 */
async function applySacsCheck(requestId) {
  const request = await VerificationRequest.findByPk(requestId);
  if (!request) throw new Error('Solicitud no encontrada');
  const sacs = await checkSacsForProfile(request.doctorProfileId);
  await request.update({
    sacsCheck: sacs,
    priority: sacs.status === 'match' ? Math.max(request.priority || 0, 1) : request.priority
  });

  const isOpen = ['submitted', 'in_review', 'on_hold'].includes(request.status);
  const profile = await DoctorProfile.findByPk(request.doctorProfileId);
  if (isOpen && profile && ['unverified', 'pending', 'documents_incomplete'].includes(profile.verificationStatus)) {
    let next = sacsService.sacsDecision(sacs.status).verificationStatus;
    // Si el SACS no coincide pero ya subió los tres documentos, queda en revisión
    if (next === 'documents_incomplete' && (await checkDocumentCompleteness(profile.id)).isComplete) next = 'pending';
    // Si el SACS no respondió, no se le quita el aviso de documentos a quien ya se le pidieron
    if (sacs.status === 'unavailable' && profile.verificationStatus === 'documents_incomplete') next = 'documents_incomplete';
    if (next !== profile.verificationStatus) await profile.update({ verificationStatus: next });
  }
  return sacs;
}

/**
 * El médico guarda su cédula. Se puede mientras no esté verificado, o una vez si nunca la dio.
 * Después de verificado solo la cambia el admin. Si tiene una solicitud abierta, se vuelve a consultar el SACS.
 */
async function setDoctorCedula(doctorProfileId, { cedula, cedulaType }) {
  const parsed = parseCedula(cedula, cedulaType);
  if (!parsed) throw new Error('CEDULA_INVALID');
  const profile = await DoctorProfile.scope('withCedula').findByPk(doctorProfileId);
  if (!profile) throw new Error('Perfil de doctor no encontrado');
  if (profile.cedulaNumber && profile.isVerified) throw new Error('CEDULA_LOCKED');
  const taken = await DoctorProfile.scope('withCedula').findOne({
    where: { cedulaType: parsed.type, cedulaNumber: parsed.number, id: { [Op.ne]: profile.id } },
    attributes: ['id']
  });
  if (taken) throw new Error('CEDULA_EXISTS');
  await profile.update({ cedulaType: parsed.type, cedulaNumber: parsed.number });

  const open = await VerificationRequest.findOne({
    where: { doctorProfileId, status: { [Op.in]: ['submitted', 'in_review', 'on_hold'] } },
    order: [['requestDate', 'DESC']]
  });
  if (open) applySacsCheck(open.id).catch(() => {});
  return { cedula: `${parsed.type}-${parsed.number}` };
}

module.exports = {
  setDoctorCedula,
  checkSacsForProfile,
  applySacsCheck,
  // Funciones principales (13)
  getVerificationStatus,
  uploadDocument,
  deleteDocument,
  submitVerificationRequest,
  getVerificationQueue,
  getRequestDetails,
  assignRequest,
  approveDocument,
  rejectDocument,
  approveVerification,
  rejectVerification,
  getVerificationStats,
  checkDocumentCompleteness,

  // Funciones auxiliares
  getDocumentTypes,
  markExpiredDocuments,
  updateRequestPriority,
  holdRequest,

  // Constantes exportadas
  REQUIRED_DOCUMENTS,
  DOCUMENT_TYPES
};
