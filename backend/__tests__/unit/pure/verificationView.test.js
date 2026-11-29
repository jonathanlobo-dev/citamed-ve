const { effectiveVerificationStatus } = require('../../../src/utils/verificationView');

describe('effectiveVerificationStatus', () => {
  test('unverified con solicitud activa se reporta como pending', () => {
    expect(effectiveVerificationStatus('unverified', true)).toBe('pending');
  });
  test('unverified sin solicitud sigue unverified', () => {
    expect(effectiveVerificationStatus('unverified', false)).toBe('unverified');
  });
  test('los demás estados no cambian', () => {
    for (const s of ['pending', 'approved', 'rejected', 'documents_incomplete']) {
      expect(effectiveVerificationStatus(s, true)).toBe(s);
      expect(effectiveVerificationStatus(s, false)).toBe(s);
    }
  });
});
