import { describe, it, expect } from 'vitest';
import { documentMeta, appointmentMeta, isBot } from '../../../functions/_lib/og.js';

const API = 'https://api.test/api';
const ORIGIN = 'https://app.test';
const request = (ua) => ({ headers: { get: () => ua } });

describe('vista previa de enlaces', () => {
  const doc = {
    type: 'prescription', valid: true, doctorName: 'Dra. Ana Pérez', specialty: 'Pediatría',
    clinicName: 'Clínica Sol', logoPath: '/public/logos/7', patientInitials: 'M. G.', diagnosis: 'Asma'
  };

  it('muestra documento, médico, consultorio y logo, sin datos del paciente', () => {
    const meta = documentMeta(doc, API, ORIGIN);
    expect(meta.title).toBe('Récipe médico | Dra. Ana Pérez');
    expect(meta.description).toContain('Clínica Sol');
    expect(meta.image).toBe('https://api.test/api/public/logos/7');
    expect(JSON.stringify(meta)).not.toMatch(/M\. G\.|Asma/);
  });

  it('avisa si está anulado y usa el ícono de CitaMed si no hay logo', () => {
    const meta = documentMeta({ ...doc, valid: false, logoPath: null }, API, ORIGIN);
    expect(meta.description).toMatch(/^ANULADO/);
    expect(meta.image).toBe('https://app.test/icons/icon-512.png');
  });

  it('la cita usa la foto del médico solo si es https y no lleva el nombre del paciente', () => {
    const meta = appointmentMeta({ doctorName: 'Dr. Luis', specialty: 'Cardiología', clinicName: 'Sol', patientFirstName: 'María', doctorPhoto: 'https://f.test/a.jpg' }, API, ORIGIN);
    expect(meta.image).toBe('https://f.test/a.jpg');
    expect(JSON.stringify(meta)).not.toContain('María');
  });

  it('reconoce a WhatsApp y no toca a las personas', () => {
    expect(isBot(request('WhatsApp/2.23.20.0'))).toBe(true);
    expect(isBot(request('Mozilla/5.0 (iPhone) Safari/604.1'))).toBe(false);
  });
});
