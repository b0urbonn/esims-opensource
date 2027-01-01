import { createContext, useContext } from 'react';

const AuthContext = createContext(null);

export const LOCAL_DESKTOP_USER = Object.freeze({
  id: 'local-desktop-user',
  email: 'local@esims.mac',
  name: 'Local Workspace',
  avatar: null,
  role: 'admin',
  isMasterAdmin: true,
  isLocalMode: true,
});

const DESKTOP_LICENSE = Object.freeze({
  status: 'local_offline',
  plan: 'lifetime',
  code: null,
  licenseKeyId: null,
  activatedAt: null,
  expiresAt: null,
  hasActiveLicense: true,
  isMasterAdmin: true,
});

const DESKTOP_LICENSE_STATUS = Object.freeze({
  active: true,
  expired: false,
  daysRemaining: null,
  plan: 'lifetime',
  isLifetime: true,
  isMasterAdmin: true,
});

const AUTH_VALUE = Object.freeze({
  user: LOCAL_DESKTOP_USER,
  loading: false,
  error: null,
  unauthorizedEmail: null,
  isAuthenticated: true,
  isLocalMode: true,
  isCloudConnected: false,
  isMasterAdmin: true,
  isAdmin: true,
  adminEmail: LOCAL_DESKTOP_USER.email,
  isSupabaseConfigured: false,
  license: DESKTOP_LICENSE,
  licenseStatus: DESKTOP_LICENSE_STATUS,
  hasActiveLicense: true,
  needsLicenseActivation: false,
  licenseTableMissing: false,
  checkingLicense: false,
  redeemLicenseKey: async () => ({ success: true }),
  refreshLicenseStatus: async () => DESKTOP_LICENSE,
  logout: async () => {},
  clearAuthError: () => {},
  allowedUsersList: [],
  loadingAllowedUsers: false,
  fetchAllowedUsers: async () => [],
  getAuthHeader: () => ({}),
  token: 'local-desktop',
  checkRegistrationStatus: async () => ({ registrationAllowed: false }),
  getSettings: async () => ({ studentPortalEnabled: true }),
  updateSettings: async () => ({ success: true }),
});

export function AuthProvider({ children }) {
  return <AuthContext.Provider value={AUTH_VALUE}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
