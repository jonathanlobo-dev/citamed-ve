/**
 * doctorSignatureService.js - CitaMed
 * Firma y sello del médico (opcionales)
 */

import api from './api';

const doctorSignatureService = {
  getMine: () => api.get('/doctor-signature').then((res) => res.data),

  /** kind: 'signature' | 'seal' */
  save: (kind, blob) => {
    const form = new FormData();
    form.append('file', blob, `${kind}.png`);
    return api
      .post(`/doctor-signature/${kind}`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((res) => res.data);
  },

  remove: (kind) => api.delete(`/doctor-signature/${kind}`).then((res) => res.data)
};

export default doctorSignatureService;
