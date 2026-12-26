// Pretend biometrics for tests.
export const AuthenticationType = { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 };
export const state = { hardware: true, enrolled: true, types: [2], success: true };
export const hasHardwareAsync = async () => state.hardware;
export const isEnrolledAsync = async () => state.enrolled;
export const supportedAuthenticationTypesAsync = async () => state.types;
export const authenticateAsync = async () => ({ success: state.success });
