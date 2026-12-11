/**
 * Authentication Service - CITAMED.VE
 * M01.3 Registro Multi-Paso
 *
 * Servicio con lógica de negocio para:
 * - Registro de pacientes (4 pasos)
 * - Registro de médicos (6 pasos)
 * - Registro de proveedores (5 pasos)
 */

const jwt = require('jsonwebtoken');
const { parseCedula } = require('../utils/cedula');
const { tokenPayload } = require('../utils/tokenFingerprint');
const {
  User,
  PatientProfile,
  PatientAllergy,
  DoctorProfile,
  ProviderProfile,
  VerificationRequest,
  Clinic,
  ClinicLocation,
  ClinicDoctor,
  DoctorSpecialty,
  sequelize
} = require('../models');
const { uniquePublicSlug } = require('../utils/publicSlug');
const { todayCaracas } = require('../utils/dateCaracas');
const { parseAllergens } = require('../utils/allergyText');
const { doctorTitle } = require('../utils/doctorTitle');

/**
 * Genera token JWT para un usuario
 * @param {Object} user - Usuario de la base de datos
 * @returns {string} Token JWT
 */
const generateToken = (user) => {
  return jwt.sign(
    tokenPayload(user),
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d', algorithm: 'HS256' }
  );
};

/**
 * Verifica si un email ya está registrado
 * @param {string} email - Email a verificar
 * @returns {Promise<boolean>} true si existe, false si no
 */
const emailExists = async (email) => {
  const user = await User.findOne({ where: { email: email.toLowerCase() } });
  return !!user;
};

/**
 * Verifica si una cédula ya está registrada
 * @param {string} identificationNumber - Cédula a verificar
 * @returns {Promise<boolean>} true si existe, false si no
 */
const cedulaExists = async (identificationNumber) => {
  const profile = await PatientProfile.findOne({
    where: { identificationNumber: identificationNumber.toUpperCase() }
  });
  return !!profile;
};

/**
 * Verifica si un número MPPS ya está registrado
 * @param {string} mppsNumber - Número MPPS a verificar
 * @returns {Promise<boolean>} true si existe, false si no
 */
const mppsExists = async (mppsNumber) => {
  const profile = await DoctorProfile.findOne({
    where: { mppsNumber: mppsNumber.toUpperCase() }
  });
  return !!profile;
};

/**
 * Verifica si un RIF ya está registrado
 * @param {string} rif - RIF a verificar
 * @returns {Promise<boolean>} true si existe, false si no
 */
const rifExists = async (rif) => {
  const profile = await ProviderProfile.findOne({
    where: { rif: rif.toUpperCase() }
  });
  return !!profile;
};

/**
 * Crea un nuevo paciente con su perfil
 * Usado para el registro multi-paso de pacientes
 *
 * @param {Object} data - Datos del paciente
 * @param {string} data.email - Email del paciente
 * @param {string} data.password - Contraseña
 * @param {string} data.firstName - Nombre
 * @param {string} data.lastName - Apellido
 * @param {string} data.identificationNumber - Cédula
 * @param {string} data.dateOfBirth - Fecha de nacimiento
 * @param {string} data.gender - Género
 * @param {string} data.phone - Teléfono
 * @param {string} data.allergies - Alergias (opcional)
 * @param {string} data.chronicConditions - Condiciones crónicas (opcional)
 * @param {string} data.bloodType - Tipo de sangre
 * @param {string} data.emergencyContactName - Nombre contacto emergencia
 * @param {string} data.emergencyContactPhone - Teléfono contacto emergencia
 * @returns {Promise<Object>} Usuario, perfil y token
 */
const createPatient = async (data) => {
  const transaction = await sequelize.transaction();

  try {
    // Verificar email único
    if (await emailExists(data.email)) {
      throw new Error('EMAIL_EXISTS');
    }

    // Verificar cédula única
    if (data.identificationNumber && await cedulaExists(data.identificationNumber)) {
      throw new Error('CEDULA_EXISTS');
    }

    // Crear usuario
    const user = await User.create({
      email: data.email.toLowerCase(),
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone || null,
      dateOfBirth: data.dateOfBirth || null,
      gender: mapGender(data.gender),
      role: 'patient',
      isActive: true,
      isVerified: false // Pendiente verificación email
    }, { transaction });

    // Convertir allergies y chronicConditions a arrays
    const allergiesArray = data.allergies
      ? data.allergies.split(',').map(a => a.trim()).filter(a => a)
      : [];
    const chronicConditionsArray = data.chronicConditions
      ? data.chronicConditions.split(',').map(c => c.trim()).filter(c => c)
      : [];

    // Crear perfil de paciente
    const profile = await PatientProfile.create({
      userId: user.id,
      firstName: data.firstName,
      lastName: data.lastName,
      phoneNumber: data.phone || null,
      dateOfBirth: data.dateOfBirth || null,
      gender: mapGenderProfile(data.gender),
      identificationNumber: data.identificationNumber ? data.identificationNumber.toUpperCase() : null,
      identificationType: 'CI',
      bloodType: data.bloodType || 'unknown',
      allergies: allergiesArray,
      chronicConditions: chronicConditionsArray,
      emergencyContactName: data.emergencyContactName || null,
      emergencyContactPhone: data.emergencyContactPhone || null,
      emergencyContactRelationship: data.emergencyContactRelationship || null,
      profileStatus: 'active',
      consentForDataSharing: true
    }, { transaction });

    // Las alergias declaradas al registrarse van también a la tabla que leen la consulta, el récipe
    // (alerta de alergia) y Mi historia. Antes solo quedaban en el perfil y el médico no las veía.
    for (const allergen of parseAllergens(allergiesArray)) {
      await PatientAllergy.create({
        patientProfileId: profile.id,
        allergyType: 'other',
        allergen,
        severity: 'moderate',
        diagnosedDate: todayCaracas(),
        notes: 'Declarada por el paciente al registrarse'
      }, { transaction });
    }

    await transaction.commit();

    // Generar token
    const token = generateToken(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        name: `${user.firstName} ${user.lastName}`,
        phone: user.phone,
        role: user.role
      },
      profile,
      token
    };

  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Crea un nuevo médico con su perfil
 * Usado para el registro multi-paso de médicos
 *
 * @param {Object} data - Datos del médico
 * @returns {Promise<Object>} Usuario, perfil y token
 */
const createDoctor = async (data) => {
  const transaction = await sequelize.transaction();

  try {
    // Verificar email único
    if (await emailExists(data.email)) {
      throw new Error('EMAIL_EXISTS');
    }

    // Verificar MPPS único
    if (data.mppsNumber && await mppsExists(data.mppsNumber)) {
      throw new Error('MPPS_EXISTS');
    }

    // Cédula del médico: única entre médicos
    const cedula = parseCedula(data.cedula, data.cedulaType);
    if (cedula && await DoctorProfile.findOne({ where: { cedulaType: cedula.type, cedulaNumber: cedula.number } })) {
      throw new Error('CEDULA_EXISTS');
    }

    // Crear usuario
    const user = await User.create({
      email: data.email.toLowerCase(),
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone || null,
      dateOfBirth: data.dateOfBirth || null,
      gender: mapGender(data.gender),
      role: 'doctor',
      isActive: true,
      isVerified: false
    }, { transaction });

    // Crear perfil de médico
    const clinicName = data.clinicName || `Consultorio ${doctorTitle(mapGender(data.gender))} ${data.firstName} ${data.lastName}`;
    const profile = await DoctorProfile.create({
      userId: user.id,
      firstName: data.firstName,
      lastName: data.lastName,
      phoneNumber: data.phone || null,
      licenseNumber: data.mppsNumber || `TEMP-${Date.now()}`,
      mppsNumber: data.mppsNumber ? data.mppsNumber.toUpperCase() : null,
      cedulaType: cedula ? cedula.type : null,
      cedulaNumber: cedula ? cedula.number : null,
      medicalSchool: data.university || null,
      graduationYear: data.graduationYear ? parseInt(data.graduationYear) : null,
      specialtyId: data.specialtyId ? parseInt(data.specialtyId) : null,
      experienceYears: data.experienceYears ? parseInt(data.experienceYears) : 0,
      clinicName: clinicName,
      clinicAddress: data.consultationAddress || null,
      city: data.city || null,
      state: data.state || null,
      coordinates: data.latitude && data.longitude ? { lat: data.latitude, lng: data.longitude } : null,
      availableDays: data.availableDays || [],
      startTime: data.startTime || null,
      endTime: data.endTime || null,
      consultationDuration: data.consultationDuration ? parseInt(data.consultationDuration) : 30,
      consultationFee: data.priceConsultation ? parseFloat(data.priceConsultation) : 0,
      priceTeleconsultation: data.priceTeleconsultation ? parseFloat(data.priceTeleconsultation) : null,
      priceHomeVisit: data.priceHomeVisit ? parseFloat(data.priceHomeVisit) : null,
      homeVisitsEnabled: data.acceptsHomeVisits || false,
      telemedicineEnabled: !!data.priceTeleconsultation,
      acceptsInsurance: data.acceptsInsurance || false,
      acceptedInsurances: data.acceptedInsurances || null,
      profileStatus: 'pending_review', // Médicos requieren aprobación
      isVerified: false,
      // Enlace propio desde el registro, para que el médico pueda compartirlo de inmediato
      publicSlug: await uniquePublicSlug(DoctorProfile, data.firstName, data.lastName, { transaction })
    }, { transaction });

    // La especialidad elegida al registrarse queda como principal (la usan el perfil, el directorio y la página pública)
    if (profile.specialtyId) {
      await DoctorSpecialty.create({
        doctorProfileId: profile.id,
        specialtyId: profile.specialtyId,
        isPrimary: true
      }, { transaction });
    }

    // Auto-crear Consultorio Privado del Médico
    try {
      const clinic = await Clinic.create({
        legalName: clinicName,
        commercialName: clinicName,
        taxId: data.mppsNumber ? `MPPS-${data.mppsNumber.toUpperCase()}` : `TEMP-RIF-${user.id}-${Date.now()}`,
        organizationType: 'consultorio_multiple',
        email: data.email.toLowerCase(),
        phone: null, // el teléfono del registro es personal: no se publica
        adminUserId: user.id,
        description: `Consultorio privado de ${doctorTitle(mapGender(data.gender))} ${data.firstName} ${data.lastName}`,
        isActive: true,
        isVerified: false
      }, { transaction });

      const location = await ClinicLocation.create({
        clinicId: clinic.id,
        name: 'Sede Principal',
        isMain: true,
        addressLine1: data.consultationAddress || 'Consultorio Principal',
        city: data.city || 'Caracas',
        state: data.state || 'Distrito Capital',
        country: 'Venezuela',
        phone: null,
        email: data.email.toLowerCase(),
        isActive: true
      }, { transaction });

      await ClinicDoctor.create({
        clinicId: clinic.id,
        locationId: location.id,
        doctorId: user.id,
        employmentType: 'partner',
        schedule: {
          days: data.availableDays || [],
          startTime: data.startTime || null,
          endTime: data.endTime || null
        },
        consultationRoom: 'Principal',
        isActive: true
      }, { transaction });

      await clinic.update({ totalDoctors: 1, totalLocations: 1 }, { transaction });
    } catch (clinicErr) {
      console.warn('⚠️ No se pudo auto-crear la clínica para el médico:', clinicErr.message);
    }

    // Crear solicitud de verificación KYC automáticamente para que el admin
    // la vea en la cola (/admin/verificacion) y pueda aprobar o rechazar
    const verificationRequest = await VerificationRequest.create({
      doctorProfileId: profile.id,
      status: 'submitted'
    }, { transaction });
    await profile.update({ verificationStatus: 'pending', verificationRequestedAt: new Date() }, { transaction });

    await transaction.commit();

    // Consulta el MPPS en el SACS en segundo plano (puede tardar hasta 12 s): si coincide, no se le
    // piden documentos; si no, se le piden título, MPPS y cédula. No retrasa ni rompe el registro.
    setImmediate(() => {
      require('./kycVerificationService').applySacsCheck(verificationRequest.id)
        .catch((err) => console.warn('No se pudo consultar el SACS tras el registro:', err.message));
    });

    // Aviso por correo al equipo para que lo apruebe (no retrasa ni rompe el registro)
    setImmediate(() => {
      require('./newDoctorAlertService').notifyNewDoctor({
        firstName: user.firstName, lastName: user.lastName, email: user.email, mppsNumber: profile.mppsNumber
      }).catch((err) => console.warn('No se pudo avisar del médico nuevo:', err.message));
    });

    // Generar token
    const token = generateToken(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        name: `${doctorTitle(user.gender)} ${user.firstName} ${user.lastName}`,
        phone: user.phone,
        role: user.role
      },
      profile,
      token,
      requiresApproval: true // Médicos requieren aprobación
    };

  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Crea un nuevo proveedor con su perfil
 * Usado para el registro multi-paso de proveedores
 *
 * @param {Object} data - Datos del proveedor
 * @returns {Promise<Object>} Usuario, perfil y token
 */
const createProvider = async (data) => {
  const transaction = await sequelize.transaction();

  try {
    // Verificar email único
    if (await emailExists(data.email)) {
      throw new Error('EMAIL_EXISTS');
    }

    // Verificar RIF único
    if (data.rif && await rifExists(data.rif)) {
      throw new Error('RIF_EXISTS');
    }

    // Crear usuario
    const user = await User.create({
      email: data.email.toLowerCase(),
      password: data.password,
      firstName: data.legalRepresentative || data.companyName,
      lastName: '',
      phone: data.commercialPhone || null,
      role: 'provider',
      isActive: true,
      isVerified: false
    }, { transaction });

    // Mapear tipo de proveedor
    const providerTypeMap = {
      'Farmacia': 'pharmacy',
      'Laboratorio clínico': 'laboratory',
      'Laboratorio': 'laboratory',
      'Insumos médicos': 'supplies',
      'Servicios de salud': 'services',
      'Clínica': 'clinic',
      'Hospital': 'hospital',
      'Centro de Diagnóstico': 'diagnostic_center',
      'Otro': 'other'
    };

    // Crear perfil de proveedor
    const profile = await ProviderProfile.create({
      userId: user.id,
      companyName: data.companyName,
      rif: data.rif ? data.rif.toUpperCase() : null,
      legalName: data.legalName || data.companyName,
      commercialPhone: data.commercialPhone || null,
      contactEmail: data.contactEmail || data.email,
      legalRepresentative: data.legalRepresentative || null,
      providerType: providerTypeMap[data.providerType] || 'other',
      description: data.description || null,
      mainProducts: data.mainProducts || null,
      mainAddress: data.mainAddress || null,
      city: data.city || null,
      state: data.state || null,
      coverageZones: data.coverageZones || null,
      hasMultipleLocations: data.hasMultipleLocations || false,
      locationCount: data.locationCount ? parseInt(data.locationCount) : 1,
      verificationStatus: 'pending' // Proveedores requieren aprobación
    }, { transaction });

    await transaction.commit();

    // Generar token
    const token = generateToken(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        name: data.companyName,
        phone: user.phone,
        role: user.role
      },
      profile,
      token,
      requiresApproval: true // Proveedores requieren aprobación
    };

  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Mapea género del frontend al formato del modelo User
 */
const mapGender = (gender) => {
  const map = {
    'male': 'masculino',
    'female': 'femenino',
    'other': 'otro',
    'prefer_not_to_say': 'prefiero_no_decir'
  };
  return map[gender] || 'prefiero_no_decir';
};

/**
 * Mapea género del frontend al formato del modelo PatientProfile
 */
const mapGenderProfile = (gender) => {
  const validGenders = ['male', 'female', 'other', 'prefer_not_to_say'];
  return validGenders.includes(gender) ? gender : 'prefer_not_to_say';
};

module.exports = {
  generateToken,
  emailExists,
  cedulaExists,
  mppsExists,
  rifExists,
  createPatient,
  createDoctor,
  createProvider
};
