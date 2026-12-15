import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../../../components/AppShell.tsx'
import { PersonalInfoTab } from '../../../features/settings/PersonalInfoTab.tsx'
import { SecurityTab } from '../../../features/settings/SecurityTab.tsx'
import { getSecuritySettings } from '../../../api/auth.ts'
import type { SecuritySettingsResponse } from '../../../api/auth.ts'
import { ApiError } from '../../../api/client.ts'

const SECURITY_PATH = '/cai-dat/bao-mat'

/**
 * Cai dat tai khoan (2026-11-09, mo tu menu avatar goc tren ben phai - AccountMenu.tsx): 2 tab gan voi URL de link
 * thang duoc - "/cai-dat" = Thong tin ca nhan (anh, ho ten, SDT, dia chi), "/cai-dat/bao-mat" = Tai khoan & bao mat
 * (email, mat khau, xac thuc hai lop, thiet bi dang dang nhap). Trang thai bao mat tai 1 lan o day vi ca 2 tab deu
 * hien (tab ca nhan dung cho khoi "Trang thai xac minh"). location.state.focusField: truong can highlight khi den tu
 * trang khac (vd Ho so bam "Cap nhat dia chi").
 */
export function SettingsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const tab = location.pathname.startsWith(SECURITY_PATH) ? 'security' : 'personal'
  const focusField = (location.state as { focusField?: string } | null)?.focusField ?? null

  const [security, setSecurity] = useState<SecuritySettingsResponse | null>(null)
  const [securityError, setSecurityError] = useState('')

  useEffect(() => {
    let cancelled = false
    getSecuritySettings()
      .then((response) => { if (!cancelled) setSecurity(response) })
      .catch((error) => {
        if (!cancelled) setSecurityError(error instanceof ApiError ? error.message : 'Không tải được thông tin bảo mật.')
      })
    return () => { cancelled = true }
  }, [])

  return (
    <AppShell
      navValue="settings"
      title="Cài đặt tài khoản"
      subtitle="Thông tin cá nhân, đăng nhập và thiết bị — dùng chung cho cả vai trò Đăng việc và Nhận việc"
    >
      <div className="flex flex-col gap-6">
        <Tabs
          value={tab}
          onChange={(value) => navigate(value === 'security' ? SECURITY_PATH : '/cai-dat')}
          tabs={[
            { value: 'personal', label: 'Thông tin cá nhân' },
            { value: 'security', label: 'Tài khoản & bảo mật' },
          ]}
        />
        {tab === 'personal'
          ? <PersonalInfoTab security={security} focusField={focusField} />
          : <SecurityTab security={security} loadError={securityError} onSecurityChange={setSecurity} />}
      </div>
    </AppShell>
  )
}
