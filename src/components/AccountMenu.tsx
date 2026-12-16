import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@ds/components/core/Avatar'
import { Icon } from '@ds/components/core/Icon'

interface AccountMenuProps {
  name: string
  email: string | null
  avatarUrl: string | null
  /** Vai tro dang xem - hien nho duoi ten de nguoi dung biet dang o che do nao. */
  roleLabel: string
  onLogout: () => void
}

const ITEM_STYLE: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', width: '100%', minHeight: 44,
  padding: '0 var(--sp-4)', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left',
  font: 'inherit', fontSize: 'var(--fs-body)', color: 'var(--text-body)', borderRadius: 'var(--r-md)',
}

/**
 * Menu tai khoan mo khi bam avatar goc tren ben phai (yeu cau nguoi dung 2026-11-09, thay cho nut Dang xuat dung
 * rieng truoc day): gom loi vao Ho so, Cai dat (Thong tin ca nhan / Tai khoan & bao mat) va Dang xuat. Dong khi bam
 * ra ngoai, bam Esc hoac chon 1 muc.
 */
export function AccountMenu({ name, email, avatarUrl, roleLabel, onLogout }: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const links: { to: string, icon: string, label: string }[] = [
    { to: '/ho-so', icon: 'user-round', label: 'Hồ sơ của tôi' },
    { to: '/cai-dat', icon: 'id-card', label: 'Thông tin cá nhân' },
    { to: '/cai-dat/bao-mat', icon: 'shield-check', label: 'Tài khoản & bảo mật' },
  ]

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Mở menu tài khoản"
        onClick={() => setOpen((value) => !value)}
        className="tc-press inline-flex items-center gap-1"
        style={{ background: 'transparent', border: 0, padding: 2, cursor: 'pointer', color: 'var(--on-deep)', borderRadius: 'var(--r-pill)' }}
      >
        <Avatar name={name} src={avatarUrl ?? undefined} size={36} />
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 50, width: 288,
            background: 'var(--surface-card)', border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-lg)',
            boxShadow: 'var(--shadow-lg, 0 12px 32px rgba(0,0,0,.18))', padding: 'var(--sp-2)',
          }}
        >
          <div className="flex items-center gap-3" style={{ padding: 'var(--sp-3) var(--sp-3) var(--sp-4)' }}>
            <Avatar name={name} src={avatarUrl ?? undefined} size={44} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: 'block', fontSize: 'var(--fs-body)', color: 'var(--text-title)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</strong>
              {email && (
                <span style={{ display: 'block', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{email}</span>
              )}
              <span style={{ display: 'inline-block', marginTop: 6, padding: '2px 8px', borderRadius: 'var(--r-pill)', background: 'var(--brand-tint-strong)', color: 'var(--teal-700)', fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)' }}>{roleLabel}</span>
            </div>
          </div>

          <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', margin: '0 var(--sp-2) var(--sp-2)' }} />

          <div className="tc-label" style={{ padding: 'var(--sp-1) var(--sp-4)' }}>Tài khoản</div>
          {links.slice(0, 1).map((item) => (
            <Link key={item.to} role="menuitem" to={item.to} className="tc-menu-item" style={ITEM_STYLE} onClick={() => setOpen(false)}>
              <Icon name={item.icon} size={18} />{item.label}
            </Link>
          ))}
          <div className="tc-label" style={{ padding: 'var(--sp-2) var(--sp-4) var(--sp-1)' }}>Cài đặt</div>
          {links.slice(1).map((item) => (
            <Link key={item.to} role="menuitem" to={item.to} className="tc-menu-item" style={ITEM_STYLE} onClick={() => setOpen(false)}>
              <Icon name={item.icon} size={18} />{item.label}
            </Link>
          ))}

          <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', margin: 'var(--sp-2)' }} />

          <button
            type="button"
            role="menuitem"
            className="tc-menu-item"
            style={{ ...ITEM_STYLE, color: 'var(--danger)' }}
            onClick={() => { setOpen(false); onLogout() }}
          >
            <Icon name="log-out" size={18} />Đăng xuất
          </button>
        </div>
      )}
    </div>
  )
}
