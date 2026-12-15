import { Navigate } from 'react-router-dom'

/**
 * Duong dan cu "/ho-so/bao-mat" - tu 2026-11-09 Tai khoan & bao mat la 1 tab cua trang Cai dat (SettingsPage.tsx,
 * "/cai-dat/bao-mat", mo tu menu avatar). Giu route nay chuyen huong de link/bookmark cu khong bi 404.
 */
export function AccountSecurityPage() {
  return <Navigate to="/cai-dat/bao-mat" replace />
}
