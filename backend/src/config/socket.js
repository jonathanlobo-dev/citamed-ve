/**
 * Socket.io Server Configuration - CITAMED.VE
 *
 * Infraestructura base de WebSocket para comunicación real-time:
 * - Namespaces: /waiting-room, /chat, /notifications
 * - Autenticación JWT en handshake
 * - Rooms por doctor para sala de espera
 * - Logging de conexiones/desconexiones
 *
 * @see docs/WEBSOCKET.md para documentación completa
 */

const { Server } = require('socket.io');

let io = null;

/**
 * Obtener instancia de Socket.io
 */
const getIO = () => {
  if (!io) {
    throw new Error('[Socket.io] Not initialized. Call initializeSocket first.');
  }
  return io;
};

module.exports.getIO = getIO;

const { socketAuthMiddleware } = require('../middleware/socketAuth');
const { EVENTS } = require('../socket/events');
const waitingRoomHandler = require('../socket/handlers/waitingRoom');
const { notificationsHandler } = require('../socket/handlers/notifications');

// Configuración desde variables de entorno
const isProduction = process.env.NODE_ENV === 'production';

const { isOwnPreviewOrigin } = require('./cors.config');

const getCorsOrigin = () => {
  const allowed = [
    'https://citamed.ve',
    'https://www.citamed.ve',
    'https://citamedve.netlify.app',
    'https://citamed-ve.pages.dev',
    'https://citamedve.app',
    'https://app.citamedve.app'
  ];
  if (process.env.SOCKET_CORS_ORIGIN) {
    allowed.push(...process.env.SOCKET_CORS_ORIGIN.split(',').map(s => s.trim()));
  }

  return (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowed.includes(origin) || isOwnPreviewOrigin(origin)) {
      return callback(null, true);
    }
    if (!isProduction && (origin.includes('localhost') || origin.includes('127.0.0.1'))) {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS'));
  };
};

const socketConfig = {
  cors: {
    origin: getCorsOrigin(),
    methods: ['GET', 'POST'],
    credentials: true
  },
  pingTimeout: parseInt(process.env.SOCKET_PING_TIMEOUT) || 30000,
  pingInterval: parseInt(process.env.SOCKET_PING_INTERVAL) || 25000,
  maxHttpBufferSize: parseInt(process.env.SOCKET_MAX_HTTP_BUFFER_SIZE) || 1e6,
  transports: ['websocket', 'polling']
};

// Estadísticas de conexión
const stats = {
  totalConnections: 0,
  activeConnections: 0,
  authFailures: 0,
  rooms: new Map()
};

/**
 * Inicializar servidor Socket.io
 * @param {http.Server} httpServer - Servidor HTTP de Express
 * @returns {Server} Instancia de Socket.io
 */
const initializeSocket = (httpServer) => {
  if (io) {
    console.log('[Socket.io] Already initialized');
    return io;
  }

  io = new Server(httpServer, socketConfig);

  console.log('[Socket.io] Initializing server...');
  console.log(`[Socket.io] CORS: ${isProduction ? 'production mode' : 'development mode (all localhost allowed)'}`);

  // ==========================================
  // MAIN NAMESPACE (/)
  // ==========================================
  io.use(socketAuthMiddleware);

  io.on('connection', (socket) => {
    stats.totalConnections++;
    stats.activeConnections++;

    const userId = socket.userId;
    const userRole = socket.userRole;

    console.log(`[Socket.io] Connected: ${socket.id} (user: ${userId}, role: ${userRole})`);

    // Emitir confirmación de autenticación
    socket.emit(EVENTS.AUTHENTICATED, {
      userId,
      role: userRole,
      socketId: socket.id
    });

    // ==========================================
    // JOIN/LEAVE ROOMS
    // ==========================================
    socket.on(EVENTS.JOIN_ROOM, (roomName) => {
      if (!roomName || typeof roomName !== 'string') {
        socket.emit(EVENTS.ERROR, { message: 'Invalid room name' });
        return;
      }

      // Validar formato de room
      if (!isValidRoom(roomName, socket)) {
        socket.emit(EVENTS.ERROR, { message: 'Unauthorized to join room' });
        return;
      }

      socket.join(roomName);
      trackRoomJoin(roomName, socket.id);

      console.log(`[Socket.io] ${socket.id} joined room: ${roomName}`);
      socket.emit(EVENTS.ROOM_JOINED, { room: roomName });
    });

    socket.on(EVENTS.LEAVE_ROOM, (roomName) => {
      socket.leave(roomName);
      trackRoomLeave(roomName, socket.id);

      console.log(`[Socket.io] ${socket.id} left room: ${roomName}`);
      socket.emit(EVENTS.ROOM_LEFT, { room: roomName });
    });

    // ==========================================
    // DISCONNECT
    // ==========================================
    socket.on('disconnect', (reason) => {
      stats.activeConnections--;

      // Limpiar de todas las rooms
      cleanupSocketFromRooms(socket.id);

      console.log(`[Socket.io] Disconnected: ${socket.id} (reason: ${reason})`);
    });

    // ==========================================
    // ERROR HANDLING
    // ==========================================
    socket.on('error', (error) => {
      console.error(`[Socket.io] Error on socket ${socket.id}:`, error.message);
    });
  });

  // ==========================================
  // NAMESPACE: /waiting-room
  // ==========================================
  const waitingRoomNsp = io.of('/waiting-room');
  waitingRoomNsp.use(socketAuthMiddleware);
  waitingRoomNsp.on('connection', (socket) => {
    console.log(`[Socket.io] /waiting-room connected: ${socket.id} (user: ${socket.userId}, role: ${socket.userRole})`);

    // A5: Unir automáticamente cada socket a su room personal user:{userId}
    socket.join(`user:${socket.userId}`);

    // Si es médico, además a doctor:{userId}
    if (socket.userRole === 'doctor') {
      socket.join(`doctor:${socket.userId}`);
    }

    // A3: Si es asistente con actingDoctorId autorizado, unirse a doctor:{actingDoctorId}
    if (socket.userRole === 'assistant' && socket.actingDoctorId) {
      socket.join(`doctor:${socket.actingDoctorId}`);
    }

    socket.emit(EVENTS.AUTHENTICATED, {
      userId: socket.userId,
      role: socket.userRole,
      socketId: socket.id
    });
    waitingRoomHandler(socket, waitingRoomNsp);
  });

  // ==========================================
  // NAMESPACE: /notifications
  // ==========================================
  const notificationsNsp = io.of('/notifications');
  notificationsNsp.use(socketAuthMiddleware);
  notificationsNsp.on('connection', (socket) => {
    console.log(`[Socket.io] /notifications connected: ${socket.id}`);
    socket.emit(EVENTS.AUTHENTICATED, {
      userId: socket.userId,
      role: socket.userRole,
      socketId: socket.id
    });
    notificationsHandler(socket, notificationsNsp);
  });

  console.log('[Socket.io] Server initialized successfully');
  console.log('[Socket.io] Namespaces: /, /waiting-room, /notifications');

  return io;
};

/**
 * Validar si el socket puede unirse a una room
 */
const isValidRoom = (roomName, socket) => {
  const [type, id] = roomName.split(':');

  if (!type || !id) return false;

  // Admins pueden unirse a cualquier room
  if (socket.userRole === 'admin') {
    return true;
  }

  // Su propia sala de usuario
  if (type === 'user' && parseInt(id, 10) === socket.userId) {
    return true;
  }

  // A5 & D3: Médicos solo pueden unirse a su propia room doctor:{su propio id}
  // Los pacientes NO pueden unirse a salas doctor:*
  // A3: Asistente con permiso agenda puede unirse a doctor:{actingDoctorId}
  if (type === 'doctor') {
    if (socket.userRole === 'doctor' && parseInt(id, 10) === socket.userId) {
      return true;
    }
    if (socket.userRole === 'assistant' && socket.actingDoctorId && parseInt(id, 10) === socket.actingDoctorId) {
      return true;
    }
    return false;
  }

  // Pacientes pueden unirse a queue-public:{doctorId}
  if (type === 'queue-public') {
    return true;
  }

  return false;
};

/**
 * Tracking de rooms
 */
const trackRoomJoin = (roomName, socketId) => {
  if (!stats.rooms.has(roomName)) {
    stats.rooms.set(roomName, new Set());
  }
  stats.rooms.get(roomName).add(socketId);
};

const trackRoomLeave = (roomName, socketId) => {
  if (stats.rooms.has(roomName)) {
    stats.rooms.get(roomName).delete(socketId);
    if (stats.rooms.get(roomName).size === 0) {
      stats.rooms.delete(roomName);
    }
  }
};

const cleanupSocketFromRooms = (socketId) => {
  for (const [roomName, sockets] of stats.rooms) {
    sockets.delete(socketId);
    if (sockets.size === 0) {
      stats.rooms.delete(roomName);
    }
  }
};

/**
 * Obtener estadísticas de conexión
 */
const getStats = () => {
  const roomStats = {};
  for (const [roomName, sockets] of stats.rooms) {
    roomStats[roomName] = sockets.size;
  }

  return {
    totalConnections: stats.totalConnections,
    activeConnections: stats.activeConnections,
    authFailures: stats.authFailures,
    rooms: roomStats,
    roomCount: stats.rooms.size
  };
};

/**
 * Incrementar contador de fallos de autenticación
 */
const incrementAuthFailure = () => {
  stats.authFailures++;
};

/**
 * Emitir a room específica
 */
const emitToRoom = (roomName, event, data) => {
  if (!io) return;
  io.to(roomName).emit(event, data);
};

/**
 * Emitir a usuario específico por userId
 */
const emitToUser = (userId, event, data) => {
  if (!io) return;
  // En producción, mantener mapping userId -> socketId
  io.emit(event, { ...data, targetUserId: userId });
};

/**
 * Cerrar servidor Socket.io (graceful shutdown)
 */
const closeSocket = () => {
  if (io) {
    io.close();
    io = null;
    console.log('[Socket.io] Server closed');
  }
};

module.exports = {
  initializeSocket,
  getIO,
  getStats,
  incrementAuthFailure,
  emitToRoom,
  emitToUser,
  closeSocket,
  socketConfig
};
