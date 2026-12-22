// Quién puede pedir una cita desde el directorio y los perfiles: el paciente o el visitante.
export const canBookAsPatient = (user) => !user || user.role === 'patient';

export const NOT_BOOKING_TEXT = 'No está recibiendo citas nuevas';

// Solo un false explícito del servidor cierra las citas (si no lo manda, no se esconde nada)
export const isNotBooking = (doctor) => doctor?.acceptsBookings === false;
