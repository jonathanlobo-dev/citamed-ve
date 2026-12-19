require("dotenv").config();
const express = require("express");
const http = require("http");
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const { initializeSocket } = require('./config/socket');
const app = express();
const PORT = process.env.PORT || 5000;

// Logging & Monitoring
const { logger, logServerStart, logDatabaseConnection } = require('./config/logger');
const { morganLogger } = require('./middleware/morganLogger');
const { serverErrorAlerts } = require('./middleware/errorAlerts');
const { performanceMiddleware, memoryTracker } = require('./middleware/performanceMetrics');
const { errorLoggerMiddleware, uncaughtErrorLogger, setupProcessErrorHandlers } = require('./middleware/errorLogger');

// Security Middleware
const { securityHeaders } = require('./config/helmet.config');
const { corsOptions } = require('./config/cors.config');
const cors = require('cors');
const { sanitizerStack } = require('./middleware/sanitizer');
const { secureErrorHandler } = require('./middleware/security');

// Rate Limiting
const {
  generalLimiter,
  authLimiter,
  searchLimiter
} = require('./middleware/rateLimiter');

// Session Cleanup Job
const { setupSessionCleanup } = require('./jobs/sessionCleanup');
const { setupExchangeRateSync } = require('./jobs/exchangeRateSync');
const { setupAppointmentReminders } = require('./jobs/appointmentReminders');
const { setupPendingExpiry } = require('./jobs/expirePendingAppointments');
const { setupSubscriptionReminders } = require('./jobs/subscriptionReminders');

// Setup process error handlers
setupProcessErrorHandlers();

// ==================== SECURITY MIDDLEWARE (ORDEN IMPORTANTE) ====================
// 1. Deshabilitar X-Powered-By
app.disable('x-powered-by');

// Render pone un proxy delante: sin esto todas las peticiones parecen venir de la misma IP
// y los límites de intentos se comparten entre todos los usuarios
app.set('trust proxy', 1);

// 2. Security Headers (Helmet)
securityHeaders.forEach(middleware => app.use(middleware));

// 3. CORS
app.use(cors(corsOptions));

// 4. Body parsing con límites
app.use(express.json({ limit: '10mb' }));
app.use(require('./middleware/hideServerErrors').hideServerErrors);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 4.5 Servir archivos estáticos (uploads)
const path = require('path');
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 5. Sanitización de inputs
sanitizerStack.forEach(middleware => app.use(middleware));

// ==================== LOGGING & MONITORING MIDDLEWARE ====================
// 6. HTTP Request logging (Morgan + Winston)
app.use(morganLogger);
app.use(serverErrorAlerts);

// 7. Performance metrics tracking
app.use(performanceMiddleware);

// 8. Memory usage tracking (cada 1000 requests)
app.use(memoryTracker);

logger.info('Security and monitoring middleware stack applied');

// ==================== SWAGGER DOCUMENTATION ====================
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'CitaMed - API Documentation',
  swaggerOptions: {
    persistAuthorization: true,
    docExpansion: 'none',
    filter: true,
    showRequestDuration: true
  }
}));

// Importar modelos
const { sequelize, Specialty, User, DoctorProfile, PatientProfile, Appointment } = require("./models/index");

// ==================== IMPORTAR RUTAS ====================
const authRoutes = require("./routes/auth");
const verificationRoutes = require("./routes/identityVerification");
const accountRoutes = require("./routes/account");
const metricsRoutes = require("./routes/metrics");
const auditRoutes = require("./routes/audit");
const sessionRoutes = require("./routes/sessions");
const twoFactorRoutes = require("./routes/twoFactor");
const rbacRoutes = require("./routes/rbac");
const passwordRecoveryRoutes = require("./routes/passwordRecovery");
const profileRoutes = require("./routes/profiles");
const doctorRoutes = require("./routes/doctors");
const patientRoutes = require("./routes/patients");
const kycVerificationRoutes = require("./routes/kycVerification");
const reviewsRoutes = require("./routes/reviews");
const searchRoutes = require("./routes/search");
const appointmentRoutes = require("./routes/appointments");
const waitingRoomRoutes = require("./routes/waitingRoom");
const pushRoutes = require("./routes/push");
const notificationRoutes = require("./routes/notifications");
const subscriptionRoutes = require("./routes/subscription");
const clinicRoutes = require("./routes/clinics");
const prescriptionRoutes = require("./routes/prescriptions");
const medicalDocumentRoutes = require("./routes/medicalDocuments");
const doctorPatientsRoutes = require("./routes/doctorPatients");
const myClinicalRecordRoutes = require("./routes/myClinicalRecord");
const adminRoutes = require("./routes/admin");
const aiRoutes = require("./routes/ai");
const exchangeRateRoutes = require("./routes/exchangeRates");
const paymentRoutes = require("./routes/payments");
const doctorSignatureRoutes = require("./routes/doctorSignature");
const doctorFinanceRoutes = require("./routes/doctorFinance");
const guestBookingRoutes = require("./routes/guestBooking");
const assistantRoutes = require("./routes/assistants");
const publicRoutes = require("./routes/public");

// ==================== USAR RUTAS ====================
// Auth routes con rate limiting estricto (5 req/15min)
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/verification", verificationRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/metrics", metricsRoutes);

// Security & Admin routes
app.use("/api/audit", auditRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/2fa", twoFactorRoutes);
app.use("/api/rbac", rbacRoutes);
app.use("/api/password", passwordRecoveryRoutes);
// La pantalla de recuperar clave llama a /api/password-recovery: ambas direcciones llegan a lo mismo
app.use("/api/password-recovery", passwordRecoveryRoutes);

// Profile & Resource routes
app.use("/api/profiles", profileRoutes);
app.use("/api/doctor-profile", doctorRoutes);
app.use("/api/doctors", doctorRoutes);  // Also mount at /api/doctors for frontend compatibility
app.use("/api/patient-profile", patientRoutes);
app.use("/api/kyc", kycVerificationRoutes);
app.use("/api/reviews", reviewsRoutes);

// Search routes con rate limiting moderado
app.use("/api/search", searchLimiter, searchRoutes);

// M03: Citas, Sala de Espera y Clínicas
app.use("/api/appointments", appointmentRoutes);
app.use("/api/waiting-room", waitingRoomRoutes);
app.use("/api/push", pushRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/subscription", subscriptionRoutes);
app.use("/api/clinics", clinicRoutes);
app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/medical-documents", medicalDocumentRoutes);
app.use("/api/doctor/patients", doctorPatientsRoutes);
app.use("/api/patients", myClinicalRecordRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/exchange-rate", exchangeRateRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/doctor-signature", doctorSignatureRoutes);
app.use("/api/doctor-finance", doctorFinanceRoutes);
app.use("/api/guest-booking", guestBookingRoutes);
app.use("/api/assistants", assistantRoutes);

// ==================== RUTAS BÁSICAS ====================
app.get("/", (req, res) => {
  res.json({
    message: '?? CitaMed - API REST',
    version: '2.0',
    module: 'M�dulo 2.5 - Primera Vista Frontend',
    endpoints: {
      health: 'GET /api/health',
      register: 'POST /api/auth/register',
      login: 'POST /api/auth/login',
      profile: 'GET /api/auth/profile',
      specialties: 'GET /api/specialties',
      search: 'GET /api/specialties/search?q=cardio',
      stats: 'GET /api/stats'
    }
  });
});

// Health endpoint mejorado - usa /api/metrics/health para versión completa
app.get("/api/health", async (req, res) => {
  const startTime = Date.now();
  try {
    // Quick DB check
    await sequelize.authenticate();
    res.json({
      status: "healthy",
      message: "CitaMed - Servidor funcionando",
      timestamp: new Date().toISOString(),
      responseTime: `${Date.now() - startTime}ms`,
      uptime: Math.floor(process.uptime()),
      version: process.env.npm_package_version || '1.0.0'
    });
  } catch (error) {
    res.status(503).json({
      status: "unhealthy",
      message: "Database connection failed",
      timestamp: new Date().toISOString()
    });
  }
});

app.get("/api/db-test", async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({
      success: true,
      message: "? Conexi�n a PostgreSQL exitosa"
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error en base de datos"
    });
  }
});

// ==================== ESPECIALIDADES ====================
/**
 * @swagger
 * /api/specialties:
 *   get:
 *     tags: [Specialties]
 *     summary: Obtener todas las especialidades médicas
 *     description: Retorna listado de especialidades activas ordenadas alfabéticamente
 *     responses:
 *       200:
 *         description: Lista de especialidades
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 total:
 *                   type: integer
 *                   example: 102
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Specialty'
 */
app.get("/api/specialties", searchLimiter, async (req, res) => {
  try {
    const specialties = await Specialty.findAll({
      attributes: ['id', 'name', 'description', 'category', 'isActive'],
      where: { isActive: true },
      order: [['name', 'ASC']]
    });

    res.json({
      success: true,
      total: specialties.length,
      data: specialties
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({
      success: false,
      message: "Error obteniendo especialidades",
      error: error.message
    });
  }
});

/**
 * @swagger
 * /api/specialties/search:
 *   get:
 *     tags: [Specialties]
 *     summary: Buscar especialidades por nombre o descripción
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Término de búsqueda (ej. cardio, pediatr)
 *         example: cardio
 *     responses:
 *       200:
 *         description: Resultados de búsqueda
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 total:
 *                   type: integer
 *                 query:
 *                   type: string
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Specialty'
 */
app.get("/api/specialties/search", searchLimiter, async (req, res) => {
  try {
    const { q } = req.query;
    const { Op } = require('sequelize');

    let whereClause = { isActive: true };

    if (q) {
      whereClause = {
        ...whereClause,
        [Op.or]: [
          { name: { [Op.iLike]: `%${q}%` } },
          { description: { [Op.iLike]: `%${q}%` } }
        ]
      };
    }

    const specialties = await Specialty.findAll({
      attributes: ['id', 'name', 'description', 'category'],
      where: whereClause,
      order: [['name', 'ASC']]
    });

    res.json({
      success: true,
      total: specialties.length,
      query: q || 'todas',
      data: specialties
    });
  } catch (error) {
    console.error('Error en b�squeda:', error);
    res.status(500).json({
      success: false,
      message: "Error en la b�squeda",
      error: error.message
    });
  }
});

// NOTA: Las rutas de /api/doctors han sido movidas a routes/doctors.js
// para evitar conflictos con rutas como /api/doctors/me

/**
 * @swagger
 * /api/stats:
 *   get:
 *     tags: [Statistics]
 *     summary: Obtener estadísticas generales del sistema
 *     description: Retorna contadores de especialidades, usuarios, médicos, pacientes y citas
 *     responses:
 *       200:
 *         description: Estadísticas del sistema
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     total_specialties:
 *                       type: integer
 *                       example: 102
 *                     total_users:
 *                       type: integer
 *                     total_doctors:
 *                       type: integer
 *                     total_patients:
 *                       type: integer
 *                     total_appointments:
 *                       type: integer
 */
app.get("/api/stats", generalLimiter, async (req, res) => {
  try {
    const [
      totalSpecialties,
      totalUsers,
      totalDoctors,
      totalPatients,
      totalAppointments
    ] = await Promise.all([
      Specialty.count({ where: { isActive: true } }),
      User.count(),
      DoctorProfile.count(),
      PatientProfile.count(),
      Appointment.count()
    ]);

    res.json({
      success: true,
      data: {
        total_specialties: totalSpecialties,
        total_users: totalUsers,
        total_doctors: totalDoctors,
        total_patients: totalPatients,
        total_appointments: totalAppointments
      }
    });
  } catch (error) {
    console.error('Error obteniendo stats:', error);
    res.status(500).json({
      success: false,
      message: "Error al obtener estad�sticas",
      error: error.message
    });
  }
});

// ==================== ERROR HANDLING MIDDLEWARE ====================
// Error logger (debe estar después de todas las rutas)
app.use(errorLoggerMiddleware);

// Final error handler
app.use(uncaughtErrorLogger);

// ==================== INICIALIZACION ====================
async function startServer() {
  logger.info('Starting CitaMed server...');

  try {
    logger.info('Connecting to PostgreSQL...');
    await sequelize.authenticate();
    logDatabaseConnection('connected', { database: process.env.DB_NAME });

    // Count active specialties
    const count = await Specialty.count({ where: { isActive: true } });
    logger.info(`Database ready: ${count} active specialties`);

    // Servidor HTTP + WebSocket (Sala de Espera en tiempo real)
    const httpServer = http.createServer(app);
    initializeSocket(httpServer);
    logger.info('Socket.io initialized (namespaces: /, /waiting-room, /notifications)');

    httpServer.listen(PORT, () => {
      logServerStart(PORT, process.env.NODE_ENV || 'development');

      // Initialize scheduled jobs
      setupSessionCleanup();
      setupExchangeRateSync();
      setupAppointmentReminders();
      setupPendingExpiry();
      setupSubscriptionReminders();
      logger.info('Scheduled jobs initialized');

      // Console output for development visibility
      console.log('');
      console.log('========================================');
      console.log('CitaMed - BACKEND FUNCIONANDO');
      console.log('========================================');
      console.log(`Servidor: http://localhost:${PORT}`);
      console.log(`Base de datos: ${process.env.DB_NAME}`);
      console.log(`Entorno: ${process.env.NODE_ENV || 'development'}`);
      console.log('');
      console.log('Endpoints:');
      console.log(`  Health: GET http://localhost:${PORT}/api/health`);
      console.log(`  Metrics: GET http://localhost:${PORT}/api/metrics/health`);
      console.log(`  Docs: http://localhost:${PORT}/api-docs`);
      console.log('');
      console.log('Logs: backend/logs/');
      console.log('========================================');
      console.log('');
    });
  } catch (error) {
    logger.error('Failed to start server', {
      message: error.message,
      stack: error.stack
    });
    logDatabaseConnection('failed', { error: error.message });
    process.exit(1);
  }
}

// Exportar app para testing
module.exports = app;

// Solo iniciar servidor si NO estamos en tests
if (require.main === module) {
  startServer();
}