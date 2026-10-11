import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore, type Role } from '../stores/useAuthStore.ts'

interface RoleGuardProps {
  allow?: Role[]
  children: ReactNode
}

/**
 * Guard theo vai tro that. Chua "hydrated" (AuthBootstrap con dang thu xoay vong phien
 * qua cookie refresh_token) thi khong render gi va khong redirect - tranh nhap nhay ve
 * /dang-nhap roi bat lai vao trang cu khi phien cookie van con hieu luc.
 *
 * needsPhoneVerification duoc kiem TRUOC ca kiem vai tro: tai khoan chua xac minh so dien
 * thoai bi chan khoi MOI trang boc RoleGuard (khong rieng ngay sau dang nhap nhu truoc) -
 * day la cong bat buoc, khong con nut "Bo qua" o PhoneVerificationGatePage, nen phai chan o
 * day de nguoi dung khong the lach bang cach go thang URL hoac dung lai tab cu dang mo san
 * mot trang khac.
 */
export function RoleGuard({ allow = [], children }: RoleGuardProps) {
  const hydrated = useAuthStore((state) => state.hydrated)
  const session = useAuthStore((state) => state.session)
  const activeRole = useAuthStore((state) => state.activeRole)
  const sessionExpired = useAuthStore((state) => state.sessionExpired)
  const needsPhoneVerification = useAuthStore((state) => state.needsPhoneVerification)
  const location = useLocation()

  if (!hydrated) return null

  if (!session) {
    return <Navigate to="/dang-nhap" replace state={{ from: location.pathname, expired: sessionExpired }} />
  }

  if (needsPhoneVerification) {
    return <Navigate to="/xac-minh-so-dien-thoai" replace />
  }

  const isAllowed = allow.length === 0 || (activeRole !== null && allow.includes(activeRole))
  if (!isAllowed) {
    return <Navigate to="/dang-nhap" replace />
  }

  return children
}
