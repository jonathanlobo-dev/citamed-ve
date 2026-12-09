// El canal /notifications tumbaba el servidor: socket.js recibía un objeto en vez de la función (08/12).
const { notificationsHandler } = require('../../../src/socket/handlers/notifications');
const waitingRoomHandler = require('../../../src/socket/handlers/waitingRoom');
const fs = require('fs');
const path = require('path');

describe('manejadores de Socket.io', () => {
  test('son funciones', () => {
    expect(typeof notificationsHandler).toBe('function');
    expect(typeof (waitingRoomHandler.waitingRoomHandler || waitingRoomHandler)).toBe('function');
  });
  test('socket.js importa la función del canal de avisos, no el módulo', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../../src/config/socket.js'), 'utf8');
    expect(src).toMatch(/const \{ notificationsHandler \} = require\('\.\.\/socket\/handlers\/notifications'\)/);
  });
  test('el manejador acepta una conexión sin fallar', () => {
    const socket = { userId: 1, userRole: 'patient', join: jest.fn(), on: jest.fn(), emit: jest.fn() };
    expect(() => notificationsHandler(socket, {})).not.toThrow();
    expect(socket.join).toHaveBeenCalledWith('user:1');
  });
});
