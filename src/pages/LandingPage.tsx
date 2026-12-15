import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { listPublicTasks } from '../api/publicTasks.ts'
import type { PublicTaskItem } from '../api/publicTasks.ts'
import { RevealSection } from '../components/RevealSection.tsx'
import { BackToTopButton } from '../features/public/BackToTopButton.tsx'
import { LandingFooter } from '../features/public/LandingFooter.tsx'
import { LandingHeader } from '../features/public/LandingHeader.tsx'
import type { LandingNavItem } from '../features/public/LandingHeader.tsx'
import { scrollToSection } from '../features/public/useScrollState.ts'
import { useAuthStore } from '../stores/useAuthStore.ts'
import { CATEGORY_ICON_BY_NAME, formatWeekdayTime } from '../features/tasks/pages/MyTasksPage.tsx'

// ---------------------------------------------------------------------------------------------------------------
// NOI DUNG - moi cau duoi day da doi chieu voi code/du lieu that ngay 2026-11-12 (yeu cau nguoi dung: "mo ta chinh xac
// nhung thu he thong dang co"). Nguon: bang admin_system_parameters (phi 8%, han thanh toan 15 phut, toi da 5 loi moi,
// nhac lich 20:00, trung lich 180 phut, danh gia 14 ngay, gioi han chat), user_service_categories (mo ta 5 nhom),
// user_category_certificate_requirements (moi nhom deu co chung chi bat buoc), PaymentFacade (hoan 100% vao vi khi huy
// truoc khi lam, tu chi tra ve ngan hang dung ten KYC), AiFacade + TaskPriceSuggestionService (cac goi y AI).
// CO CHU Y KHONG noi: tu giai ngan sau 48 gio va quy trinh khieu nai - backend chua co, du TermsPage.tsx van nhac toi.
// Sua tham so he thong thi phai sua lai cac con so o day.
// ---------------------------------------------------------------------------------------------------------------

/** 5 nhom dich vu - ten va mo ta lay nguyen van tu bang user_service_categories. */
const CATEGORIES = [
  { name: 'Điện dân dụng', body: 'Ổ cắm, công tắc, đường dây, aptomat, đèn chiếu sáng, quạt trần trong nhà ở.' },
  { name: 'Điện lạnh', body: 'Lắp đặt, vệ sinh, bảo trì và sửa máy lạnh, điều hoà, tủ lạnh, tủ đông.' },
  { name: 'Điện công nghiệp quy mô nhỏ', body: 'Tủ điện, động cơ, máy bơm công nghiệp, điện xưởng nhỏ và cửa hàng.' },
  { name: 'Cấp thoát nước', body: 'Đường ống, bồn cầu, bồn rửa, máy bơm nước, chống thấm, thông tắc cống.' },
  { name: 'Lắp đặt và bảo trì thiết bị nước', body: 'Máy nước nóng, bình nóng lạnh, máy lọc nước, vòi sen, thiết bị vệ sinh.' },
]

const POSTER_POINTS = [
  { icon: 'camera', text: 'Đăng việc kèm ảnh. AI gợi ý danh mục, tiêu đề và mô tả từ ảnh, bạn sửa lại tuỳ ý.' },
  { icon: 'tags', text: 'Xem mức giá tham khảo từ giá đã chốt của các việc tương tự cùng nhóm dịch vụ.' },
  { icon: 'radar', text: 'Nhận gợi ý Tasker kèm lý do và độ khớp, mời tối đa 5 người cùng lúc.' },
  { icon: 'messages-square', text: 'Trao đổi, đề xuất giá và đổi giờ ngay trong khung chat.' },
  { icon: 'clipboard-check', text: 'Xác nhận hoàn tất khi hài lòng, rồi đánh giá người đã làm.' },
]

const TASKER_POINTS = [
  { icon: 'search', text: 'Tìm việc theo nhóm dịch vụ, từ khoá và bán kính tính từ địa chỉ của bạn.' },
  { icon: 'hand-coins', text: 'Ứng tuyển theo ngân sách người đăng, hoặc đề nghị mức giá khác kèm lý do.' },
  { icon: 'mail-check', text: 'Nhận lời mời trực tiếp từ người đăng việc, mỗi lời mời có hạn 24 giờ.' },
  { icon: 'calendar-clock', text: 'Được báo trước khi nhận hai việc có giờ hẹn cách nhau dưới 3 giờ.' },
  { icon: 'landmark', text: 'Nhận tiền tự động về tài khoản ngân hàng đúng tên ngay khi người đăng xác nhận hoàn tất.' },
]

/** 6 buoc - ten khop dung JobLifecycleTracker.tsx de nguoi dung thay lai dung chu nay sau khi dang nhap. */
const LIFECYCLE = [
  { icon: 'file-plus-2', title: 'Đăng việc', body: 'Mô tả việc, thêm ảnh, chọn địa chỉ trên bản đồ và thời gian mong muốn.' },
  { icon: 'radar', title: 'Ghép việc', body: 'Tasker ứng tuyển hoặc được mời. Hai bên trao đổi và chốt giá trong khung chat.' },
  { icon: 'hard-hat', title: 'Đang thực hiện', body: 'Bạn chọn Tasker và cách thanh toán. Hệ thống nhắc lịch lúc 20:00 hôm trước.' },
  { icon: 'clipboard-check', title: 'Chờ xác nhận', body: 'Tasker báo đã xong, kèm chi phí phát sinh có ảnh nếu có để bạn duyệt.' },
  { icon: 'hand-coins', title: 'Thanh toán', body: 'Bạn xác nhận hoàn tất. Tiền giữ trên hệ thống chuyển cho Tasker, trừ 8% phí.', money: true },
  { icon: 'star', title: 'Đánh giá', body: 'Hai bên đánh giá nhau trong 14 ngày, công khai khi cả hai đã gửi hoặc hết hạn.' },
]

const AI_FEATURES = [
  { title: 'Gợi ý từ ảnh', body: 'Chụp chỗ cần sửa, AI đề xuất nhóm dịch vụ, tiêu đề và mô tả để bạn chỉnh lại.' },
  { title: 'Câu hỏi làm rõ', body: 'AI hỏi thêm vài câu ngắn rồi viết lại mô tả cho đủ ý, Tasker đọc là hiểu.' },
  { title: 'Gợi ý giá', body: 'Mức tham khảo lấy từ giá đã thực sự chốt của các việc tương tự trước đó.' },
  { title: 'Gợi ý Tasker', body: 'Xếp hạng theo kỹ năng, khoảng cách và uy tín, kèm lý do, điểm cần lưu ý và độ tin cậy.' },
]

const SAFETY = [
  { icon: 'shield-check', title: 'CCCD được duyệt', body: 'Tasker gửi ảnh CCCD, quản trị viên đối chiếu trước khi cho phép nhận việc.' },
  { icon: 'badge-check', title: 'Chứng chỉ nghề theo nhóm', body: 'Mỗi nhóm dịch vụ yêu cầu chứng chỉ phù hợp, như chứng chỉ nghề điện dân dụng hay bằng kỹ thuật máy lạnh.' },
  { icon: 'landmark', title: 'Ngân hàng đúng tên', body: 'Tiền chỉ chuyển về tài khoản ngân hàng trùng tên với CCCD đã xác minh.' },
  { icon: 'key-round', title: 'Bảo vệ tài khoản', body: 'Xác minh số điện thoại cho mọi tài khoản, có thể bật mã xác nhận qua email khi đăng nhập.' },
  { icon: 'star', title: 'Đánh giá hai chiều', body: 'Không bên nào thấy đánh giá của bên kia trước khi tự gửi, nên không ai đánh giá theo kiểu trả đũa.' },
  { icon: 'scan-search', title: 'Rà soát tin đăng', body: 'AI đánh dấu tin đăng có dấu hiệu bất thường để quản trị viên xem lại.' },
]

const CHAT_FEATURES = [
  { icon: 'image', text: 'Tối đa 10 ảnh mỗi lần gửi' },
  { icon: 'video', text: 'Video và tin nhắn thoại đến 5 phút' },
  { icon: 'file-text', text: 'Gửi tài liệu, báo giá' },
  { icon: 'hand-coins', text: 'Đề xuất và chốt giá' },
  { icon: 'calendar-clock', text: 'Đề xuất đổi giờ hẹn' },
  { icon: 'pin', text: 'Ghim tin quan trọng' },
  { icon: 'undo-2', text: 'Thu hồi tin trong 15 phút' },
  { icon: 'notebook-pen', text: 'Ghi chú riêng chỉ bạn thấy' },
]

/** Menu header + cot "Kham pha" o footer - sectionId phai khop id cac section ben duoi (scroll-spy to sang theo id nay). */
const NAV_ITEMS: LandingNavItem[] = [
  { sectionId: 'dich-vu', label: 'Dịch vụ' },
  { sectionId: 'cach-hoat-dong', label: 'Cách hoạt động' },
  { sectionId: 'thanh-toan', label: 'Thanh toán' },
  { sectionId: 'an-toan', label: 'An toàn' },
  { to: '/viec-dang-mo', label: 'Việc đang mở' },
]

const HERO_FACTS = [
  { icon: 'shield-check', text: 'Tasker đã xác minh CCCD' },
  { icon: 'lock', text: 'Giữ tiền qua PayOS' },
  { icon: 'percent', text: 'Phí 8% chỉ khi hoàn tất' },
]

// ---------------------------------------------------------------------------------------------------------------

/** Tieu de mot section: nhan .tc-label dang vien thuoc (tham khao pingme.click), tieu de lon, doan dan - can giua hoac trai. */
function SectionHeading({ label, title, lead, align = 'center', onDeep = false }: { label: string, title: string, lead?: ReactNode, align?: 'center' | 'left', onDeep?: boolean }) {
  const centered = align === 'center'
  return (
    <div className="flex flex-col gap-3" style={{ maxWidth: 'var(--content-max)', margin: centered ? '0 auto' : undefined, textAlign: centered ? 'center' : 'left', alignItems: centered ? 'center' : 'flex-start' }}>
      <span
        className="tc-label"
        style={{
          padding: 'var(--sp-1) var(--sp-3)', borderRadius: 'var(--r-pill)',
          border: `var(--bw-hair) solid ${onDeep ? 'var(--teal-700)' : 'var(--border-brand)'}`,
          background: onDeep ? 'transparent' : 'var(--brand-tint)',
          color: onDeep ? 'var(--on-deep-muted)' : 'var(--teal-700)',
        }}
      >
        {label}
      </span>
      <h2 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', letterSpacing: 'var(--ls-h1)', fontWeight: 'var(--fw-black)', color: onDeep ? 'var(--on-deep)' : 'var(--text-title)' }}>
        {title}
      </h2>
      {lead && <p className="m-0" style={{ fontSize: 'var(--fs-body-lg)', lineHeight: 'var(--lh-body-lg)', color: onDeep ? 'var(--on-deep-muted)' : 'var(--text-muted)' }}>{lead}</p>}
    </div>
  )
}

/** O vuong bo goc chua icon - nen tint nhat (hoac tint tien voi buoc "Thanh toan"). */
function IconTile({ name, money = false, size = 'md' }: { name: string, money?: boolean, size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'var(--sp-12)' : 'var(--sp-10)'
  return (
    <span
      className="flex-none flex items-center justify-center"
      style={{
        width: box, height: box, borderRadius: 'var(--r-md)',
        background: money ? 'var(--money-tint)' : 'var(--brand-tint)',
        color: money ? 'var(--amber-700)' : 'var(--teal-700)',
      }}
    >
      <Icon name={name} size={size === 'lg' ? 22 : 20} />
    </span>
  )
}

/** Danh sach gach dau dong co icon, dung cho hai the vai tro. */
function PointList({ points }: { points: { icon: string, text: string }[] }) {
  return (
    <ul className="m-0 p-0 flex flex-col gap-4" style={{ listStyle: 'none' }}>
      {points.map((point) => (
        <li key={point.text} className="flex items-start gap-3">
          <span className="flex-none" style={{ color: 'var(--teal-600)', marginTop: 'var(--sp-1)' }}><Icon name={point.icon} size={18} /></span>
          <span style={{ color: 'var(--text-body)', lineHeight: 'var(--lh-body)' }}>{point.text}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Bang "Viec vua dang" o hero - DU LIEU THAT tu GET /public/tasks (che do khach), khong phai so lieu minh hoa. Chi hien
 * tieu de, nhom, gio hen, ngan sach (BE da an dia chi/Poster). Dang tai / rong / loi deu co trang thai rieng; bam 1 hang
 * sang /viec-dang-mo/:id.
 */
function LatestJobsPanel() {
  const [jobs, setJobs] = useState<PublicTaskItem[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    listPublicTasks()
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co viec nao dang mo); neu
      // khong guard, "jobs === null" o duoi khong bao gio dung, ket o "Đang tải việc mới…" mai (2026-12-01).
      .then((list) => { if (!cancelled) setJobs(list ?? []) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [])

  const latest = (jobs ?? []).slice(0, 4)

  return (
    <div className="tc-laptop">
      {/* The noi de len mep may (tham khao cach pingme.click dat the chi so chong len man hinh) - noi dung la tinh nang that,
          khong phai so lieu; TINH, khong troi noi (DS cam animation lap). Chi hien tu 1024px de khong tran ngang man hep. */}
      <div className="tc-laptop__chip tc-laptop__chip--top">
        <span className="flex-none flex items-center justify-center" style={{ width: 'var(--sp-8)', height: 'var(--sp-8)', borderRadius: 'var(--r-sm)', background: 'var(--brand-tint)', color: 'var(--teal-700)' }}>
          <Icon name="sparkles" size={16} />
        </span>
        <span className="flex flex-col">
          <strong style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-title)' }}>Gợi ý Tasker từ AI</strong>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Kèm lý do và độ khớp</span>
        </span>
      </div>
      <div className="tc-laptop__chip tc-laptop__chip--bottom">
        <span className="flex-none flex items-center justify-center" style={{ width: 'var(--sp-8)', height: 'var(--sp-8)', borderRadius: 'var(--r-sm)', background: 'var(--money-tint)', color: 'var(--amber-700)' }}>
          <Icon name="lock" size={16} />
        </span>
        <span className="flex flex-col">
          <strong style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-title)' }}>Tiền giữ qua PayOS</strong>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Chỉ chuyển khi bạn xác nhận</span>
        </span>
      </div>

      <div className="tc-laptop__lid">
        <span className="tc-laptop__camera" aria-hidden="true" />
        <div className="tc-laptop__screen">
          {/* Thanh trinh duyet: 3 cham trung tinh (khong do/vang/xanh - amber chi cho tien, do khong dat canh xanh) + o dia chi. */}
          <div className="tc-laptop__browserbar" aria-hidden="true">
            <span className="flex gap-1">
              <span className="tc-laptop__dot" /><span className="tc-laptop__dot" /><span className="tc-laptop__dot" />
            </span>
            <span className="tc-laptop__address"><Icon name="lock" size={12} />TaskConnect · Việc đang mở</span>
          </div>
      <div className="flex items-center justify-between gap-3" style={{ padding: 'var(--sp-4) var(--sp-5) var(--sp-3)', borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}>
        <div className="flex flex-col gap-1">
          <strong style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)' }}>Việc vừa đăng</strong>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Lấy trực tiếp từ hệ thống, ẩn địa chỉ và người đăng</span>
        </div>
        <Badge tone="brand" icon="activity">Đang mở</Badge>
      </div>

      {jobs === null && !failed && (
        <div style={{ padding: 'var(--sp-6) var(--sp-5)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải việc mới…</div>
      )}
      {failed && (
        <div style={{ padding: 'var(--sp-6) var(--sp-5)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
          Chưa tải được danh sách việc lúc này. Bạn vẫn có thể mở trang việc đang mở bên dưới.
        </div>
      )}
      {jobs !== null && latest.length === 0 && (
        <div style={{ padding: 'var(--sp-6) var(--sp-5)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
          Hiện chưa có việc nào đang mở. Việc mới sẽ hiện ở đây ngay khi được đăng.
        </div>
      )}
      {/* Danh sach mo dan MOT lan khi du lieu ve (thay doi trang thai dang tai -> co du lieu), khong stagger tung hang. */}
      <div className={`tc-laptop__list${jobs !== null ? ' is-loaded' : ''}`}>
      {latest.map((job) => (
        <Link
          key={job.id}
          to={`/viec-dang-mo/${job.id}`}
          className="tc-row-link items-center gap-4"
          style={{ padding: 'var(--sp-4) var(--sp-5)', borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}
        >
          <IconTile name={CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'wrench'} />
          <div className="flex-1 flex flex-col gap-1" style={{ minWidth: 0 }}>
            <strong title={job.title} style={{ color: 'var(--text-title)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.title}</strong>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {job.categoryName} · {job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thời gian thoả thuận'}
            </span>
          </div>
          <div className="flex-none" style={{ textAlign: 'right' }}>
            {job.budgetAmount != null
              ? <MoneyAmount value={job.budgetAmount} size="sm" />
              : <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Thoả thuận</span>}
          </div>
        </Link>
      ))}
      </div>

      <Link to="/viec-dang-mo" className="tc-row-link items-center justify-between gap-3" style={{ padding: 'var(--sp-4) var(--sp-5)', color: 'var(--text-link)', fontWeight: 'var(--fw-bold)', fontSize: 'var(--fs-sm)' }}>
        <span>{jobs && jobs.length > latest.length ? `Xem tất cả ${jobs.length} việc đang mở` : 'Xem tất cả việc đang mở'}</span>
        <Icon name="arrow-right" size={18} />
      </Link>
        </div>
      </div>
      <div className="tc-laptop__base" aria-hidden="true"><span className="tc-laptop__notch" /></div>
    </div>
  )
}

/**
 * Trang chu cong khai tai "/" (thiet ke lai 2026-11-12, yeu cau nguoi dung: "hoanh trang", nhin vao la muon dung, mo ta
 * chinh xac tinh nang dang co). Bam DS: nen teal dam cho hero va dai CTA cuoi, khong anh/gradient/bong tu che, amber chi
 * cho tien. Moi section boc RevealSection (bat buoc theo 20-design-system.md). Khong boc GuestGuard - nguoi da dang nhap
 * van xem duoc, CTA doi sang "Vao Tong quan". Goi 1 API cong khai duy nhat (GET /public/tasks) cho bang "Viec vua dang".
 */
export function LandingPage() {
  const hasSession = useAuthStore((state) => state.session !== null)

  return (
    <div style={{ background: 'var(--bg-app)' }}>
      <BackToTopButton />

      {/* Header dinh tren cung khi cuon (sticky, thanh ngang + vien duoi) - phai la con truc tiep cua khung trang, khong nam
          trong khoi hero, de sticky giu duoc suot chieu dai trang. */}
      <LandingHeader items={NAV_ITEMS} hasSession={hasSession} />

      {/* ===== Hero nen teal dam ===== */}
      <div style={{ background: 'var(--teal-900)' }}>
        <RevealSection className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-12)', paddingBottom: 'var(--sp-12)' }}>
          <div className="tc-landing-hero">
            <div className="flex flex-col gap-6">
              <span
                className="inline-flex items-center gap-2 self-start"
                style={{ padding: 'var(--sp-1) var(--sp-4)', borderRadius: 'var(--r-pill)', border: 'var(--bw) solid var(--teal-700)', color: 'var(--on-deep-muted)', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}
              >
                <Icon name="zap" size={15} />Nền tảng sửa chữa điện và nước
              </span>
              <h1
                className="m-0"
                style={{
                  // Tran calc(display * 1.1) ~ 48px: o man rong (vd 1536px) cot chu co dinh ~640px, lon hon se rot "xong." xuong dong 3.
                  fontSize: 'clamp(var(--fs-h1), 3.6vw, calc(var(--fs-display) * 1.1))', lineHeight: 'var(--lh-display)',
                  letterSpacing: 'var(--ls-display)', fontWeight: 'var(--fw-black)', color: 'var(--on-deep)',
                }}
              >
                Thợ đã xác minh.
                <br />
                Tiền giữ đến khi việc xong.
              </h1>
              <p className="m-0" style={{ fontSize: 'var(--fs-body-lg)', lineHeight: 'var(--lh-body-lg)', color: 'var(--on-deep-muted)', maxWidth: 'var(--content-max)' }}>
                Đăng việc điện, nước trong vài phút, nhận gợi ý Tasker phù hợp quanh bạn và chốt giá ngay trong khung chat.
                Chọn thanh toán qua hệ thống thì tiền công được giữ qua PayOS và chỉ chuyển cho Tasker khi bạn xác nhận hoàn tất.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {hasSession
                  ? <Link to="/tong-quan"><Button variant="primary" size="lg" icon="gauge">Vào Tổng quan</Button></Link>
                  : <Link to="/dang-ky"><Button variant="primary" size="lg" icon="file-plus-2">Đăng việc miễn phí</Button></Link>}
                <Link to="/viec-dang-mo" className="tc-deep-outline-btn"><Icon name="search" size={20} />Tìm việc để làm</Link>
              </div>
              {!hasSession && (
                <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--on-deep-muted)' }}>
                  Đã có tài khoản? <Link to="/dang-nhap" className="tc-deep-link" style={{ color: 'var(--on-deep)' }}>Đăng nhập</Link>
                </span>
              )}
              <div className="flex flex-wrap gap-x-6 gap-y-3" style={{ paddingTop: 'var(--sp-5)', borderTop: 'var(--bw) solid var(--teal-800)' }}>
                {HERO_FACTS.map((fact) => (
                  <span key={fact.text} className="inline-flex items-center gap-2" style={{ color: 'var(--on-deep)', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)' }}>
                    <span style={{ color: 'var(--teal-300)' }}><Icon name={fact.icon} size={18} /></span>{fact.text}
                  </span>
                ))}
              </div>
            </div>
            <LatestJobsPanel />
          </div>
          {/* Goi y keo xuong (tham khao pingme.click) - nut tinh, khong nhun lap (DS cam animation lap vo han). */}
          <div className="flex flex-col items-center gap-2" style={{ marginTop: 'var(--sp-12)' }}>
            <span className="tc-label" style={{ color: 'var(--on-deep-muted)' }}>Kéo xuống khám phá</span>
            <a
              href="#dich-vu"
              className="tc-scroll-cue"
              aria-label="Kéo xuống phần dịch vụ"
              onClick={(event) => { event.preventDefault(); scrollToSection('dich-vu') }}
            >
              <Icon name="chevron-down" size={20} />
            </a>
          </div>
        </RevealSection>
      </div>

      {/* ===== 5 nhom dich vu ===== */}
      <RevealSection id="dich-vu" className="tc-anchor max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-16)' }}>
        <SectionHeading
          label="Phạm vi dịch vụ"
          title="Chuyên về điện và nước, không dàn trải"
          lead="Năm nhóm dịch vụ, mỗi nhóm có yêu cầu chứng chỉ nghề riêng cho người nhận việc."
        />
        <div className="tc-landing-grid-5" style={{ marginTop: 'var(--sp-10)' }}>
          {CATEGORIES.map((category) => (
            <Card key={category.name} padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
              <IconTile name={CATEGORY_ICON_BY_NAME[category.name] ?? 'wrench'} size="lg" />
              <strong style={{ fontSize: 'var(--fs-body-lg)', lineHeight: 'var(--lh-h3)', color: 'var(--text-title)' }}>{category.name}</strong>
              <p className="m-0 flex-1" style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--text-muted)' }}>{category.body}</p>
              <span className="inline-flex items-center gap-1" style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-semibold)', color: 'var(--teal-600)' }}>
                <Icon name="badge-check" size={14} />Yêu cầu chứng chỉ nghề
              </span>
            </Card>
          ))}
        </div>
      </RevealSection>

      {/* ===== Hai vai tro ===== */}
      <RevealSection style={{ background: 'var(--bg-sunken)', borderTop: 'var(--bw) solid var(--border-subtle)', borderBottom: 'var(--bw) solid var(--border-subtle)' }}>
        <div className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-20)' }}>
          <SectionHeading
            label="Một tài khoản, hai vai trò"
            title="Cần sửa chữa hay nhận việc sửa, đều ở đây"
            lead="Mỗi tài khoản dùng được cả hai vai trò. Chuyển vai trò bằng một lần bấm trên thanh trên sau khi đăng nhập."
          />
          <div className="tc-landing-grid-2" style={{ marginTop: 'var(--sp-10)' }}>
            <Card padding="var(--sp-8)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
              <div className="flex items-center gap-4">
                <IconTile name="house" size="lg" />
                <div className="flex flex-col">
                  <span className="tc-label" style={{ color: 'var(--text-muted)' }}>Người đăng việc</span>
                  <strong style={{ fontSize: 'var(--fs-h2)', lineHeight: 'var(--lh-h2)', color: 'var(--text-title)' }}>Bạn cần sửa chữa</strong>
                </div>
              </div>
              <PointList points={POSTER_POINTS} />
              <div className="flex flex-col gap-2" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--brand-tint)' }}>
                <span className="tc-label" style={{ color: 'var(--teal-700)' }}>Chi phí của bạn</span>
                <span style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--text-body)' }}>
                  Tạo tài khoản và đăng việc không mất phí. Bạn chỉ trả đúng số tiền đã chốt với Tasker, cộng chi phí phát sinh nếu bạn duyệt.
                </span>
              </div>
              <div className="mt-auto">
                <Link to={hasSession ? '/tong-quan' : '/dang-ky'}><Button variant="primary" icon="file-plus-2">{hasSession ? 'Vào Tổng quan' : 'Đăng việc miễn phí'}</Button></Link>
              </div>
            </Card>
            <Card padding="var(--sp-8)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
              <div className="flex items-center gap-4">
                <IconTile name="hard-hat" size="lg" />
                <div className="flex flex-col">
                  <span className="tc-label" style={{ color: 'var(--text-muted)' }}>Tasker</span>
                  <strong style={{ fontSize: 'var(--fs-h2)', lineHeight: 'var(--lh-h2)', color: 'var(--text-title)' }}>Bạn là thợ điện, nước</strong>
                </div>
              </div>
              <PointList points={TASKER_POINTS} />
              <div className="flex flex-col gap-2" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--brand-tint)' }}>
                <span className="tc-label" style={{ color: 'var(--teal-700)' }}>Để ứng tuyển, bạn cần</span>
                <span style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--text-body)' }}>
                  CCCD đã được duyệt, tài khoản ngân hàng đứng tên bạn và chứng chỉ nghề của nhóm dịch vụ muốn nhận.
                </span>
              </div>
              <div className="mt-auto">
                <Link to="/viec-dang-mo"><Button variant="secondary" icon="search">Xem việc đang mở</Button></Link>
              </div>
            </Card>
          </div>
        </div>
      </RevealSection>

      {/* ===== Vong doi 6 buoc ===== */}
      <RevealSection id="cach-hoat-dong" className="tc-anchor max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-20)' }}>
        <SectionHeading
          label="Cách hoạt động"
          title="Một công việc, sáu bước rõ ràng"
          lead="Mỗi bên luôn biết công việc đang ở đâu và tiền đang nằm ở đâu."
        />
        {/* Dong thoi gian (tham khao pingme.click): o icon lon + so thu tu gan goc, net dut noi cac buoc cung hang (CSS
            .tc-landing-steps). Buoc "Thanh toan" giu mau tien (amber) - dung quy uoc DS cho buoc giai ngan. */}
        <ol className="tc-landing-grid-3 tc-landing-steps m-0 p-0" style={{ listStyle: 'none', marginTop: 'var(--sp-12)', rowGap: 'var(--sp-12)' }}>
          {LIFECYCLE.map((step, index) => (
            <li key={step.title} className="flex flex-col items-center gap-3" style={{ textAlign: 'center', paddingInline: 'var(--sp-4)' }}>
              <span
                className="flex items-center justify-center"
                style={{
                  position: 'relative', width: 'var(--sp-16)', height: 'var(--sp-16)', borderRadius: 'var(--r-lg)',
                  background: step.money ? 'var(--money-tint)' : 'var(--brand-tint)',
                  border: `var(--bw) solid ${step.money ? 'var(--money)' : 'var(--border-brand)'}`,
                  color: step.money ? 'var(--amber-700)' : 'var(--teal-700)',
                }}
              >
                <Icon name={step.icon} size={26} />
                <span
                  className="tc-num flex items-center justify-center"
                  style={{
                    position: 'absolute', top: 'calc(var(--sp-2) * -1)', right: 'calc(var(--sp-2) * -1)',
                    width: 'var(--sp-6)', height: 'var(--sp-6)', borderRadius: 'var(--r-pill)',
                    background: step.money ? 'var(--money)' : 'var(--teal-900)',
                    color: step.money ? 'var(--money-fg)' : 'var(--on-deep)',
                    fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-black)',
                  }}
                >
                  {index + 1}
                </span>
              </span>
              <strong style={{ fontSize: 'var(--fs-h3)', lineHeight: 'var(--lh-h3)', color: 'var(--text-title)', marginTop: 'var(--sp-2)' }}>{step.title}</strong>
              <p className="m-0" style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--text-muted)', maxWidth: 'calc(var(--sp-20) * 3.5)' }}>{step.body}</p>
            </li>
          ))}
        </ol>
      </RevealSection>

      {/* ===== Thanh toan ===== */}
      <RevealSection id="thanh-toan" className="tc-anchor" style={{ background: 'var(--bg-sunken)', borderTop: 'var(--bw) solid var(--border-subtle)', borderBottom: 'var(--bw) solid var(--border-subtle)' }}>
        <div className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-20)' }}>
          <SectionHeading
            label="Thanh toán"
            title="Biết rõ tiền của bạn đang ở đâu"
            lead="Người đăng việc chọn một trong hai cách khi chọn Tasker. Tạo tài khoản và đăng việc không mất phí."
          />
          <div className="tc-landing-grid-2" style={{ marginTop: 'var(--sp-10)', alignItems: 'stretch' }}>
            <Card tone="money" padding="var(--sp-8)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
              <div className="flex items-center gap-4">
                <IconTile name="lock" money size="lg" />
                <div className="flex flex-col">
                  <span className="tc-label" style={{ color: 'var(--amber-700)' }}>Qua PayOS</span>
                  <strong style={{ fontSize: 'var(--fs-h2)', lineHeight: 'var(--lh-h2)', color: 'var(--text-title)' }}>Giữ tiền qua hệ thống</strong>
                </div>
              </div>
              <ul className="m-0 p-0 flex flex-col gap-3" style={{ listStyle: 'none' }}>
                {[
                  'Thanh toán qua PayOS ngay khi chọn Tasker, trong vòng 15 phút.',
                  'Trong lúc làm, tiền được giữ trên hệ thống, chưa chuyển cho ai.',
                  'Hai bên chốt giá cao hơn trong chat thì bạn nạp thêm phần chênh lệch.',
                  'Huỷ trước khi Tasker bắt đầu di chuyển: hoàn đủ 100% vào ví của bạn.',
                  'Bạn xác nhận hoàn tất: Tasker nhận tiền về ngân hàng, đã trừ 8% phí nền tảng.',
                ].map((text) => (
                  <li key={text} className="flex items-start gap-3">
                    <span className="flex-none" style={{ color: 'var(--amber-700)', marginTop: 'var(--sp-1)' }}><Icon name="circle-check" size={18} /></span>
                    <span style={{ lineHeight: 'var(--lh-body)', color: 'var(--text-body)' }}>{text}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex flex-col gap-2" style={{ padding: 'var(--sp-5)', borderRadius: 'var(--r-md)', background: 'var(--surface-card)', border: 'var(--bw-hair) solid var(--money)' }}>
                <span className="tc-label" style={{ color: 'var(--text-muted)' }}>Ví dụ: việc chốt giá 500.000 ₫, không phát sinh chi phí</span>
                <div className="flex items-center justify-between gap-3" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
                  <span>Bạn thanh toán</span><MoneyAmount value={500000} size="sm" />
                </div>
                <div className="flex items-center justify-between gap-3" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', paddingBottom: 'var(--sp-2)', borderBottom: 'var(--bw-hair) dashed var(--border)' }}>
                  <span>Phí nền tảng 8%, trừ khi thanh toán</span><MoneyAmount value={40000} size="sm" tone="muted" prefix="−" />
                </div>
                <div className="flex items-center justify-between gap-3" style={{ color: 'var(--text-title)', fontWeight: 'var(--fw-bold)' }}>
                  <span>Tasker nhận</span><MoneyAmount value={460000} size="md" tone="money" />
                </div>
              </div>
            </Card>
            <Card padding="var(--sp-8)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
              <div className="flex items-center gap-4">
                <IconTile name="banknote" size="lg" />
                <div className="flex flex-col">
                  <span className="tc-label" style={{ color: 'var(--text-muted)' }}>Tự thanh toán</span>
                  <strong style={{ fontSize: 'var(--fs-h2)', lineHeight: 'var(--lh-h2)', color: 'var(--text-title)' }}>Trả tiền mặt</strong>
                </div>
              </div>
              <ul className="m-0 p-0 flex flex-col gap-3" style={{ listStyle: 'none' }}>
                {[
                  'Hai bên tự thanh toán trực tiếp, hệ thống không giữ khoản tiền này.',
                  'Mọi bước còn lại giữ nguyên: chat, đổi giờ, chi phí phát sinh, xác nhận hoàn tất, đánh giá.',
                  'Sau khi bạn xác nhận hoàn tất, Tasker nộp 8% phí nền tảng qua PayOS trong vòng 3 ngày.',
                ].map((text) => (
                  <li key={text} className="flex items-start gap-3">
                    <span className="flex-none" style={{ color: 'var(--teal-600)', marginTop: 'var(--sp-1)' }}><Icon name="circle-check" size={18} /></span>
                    <span style={{ lineHeight: 'var(--lh-body)', color: 'var(--text-body)' }}>{text}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex flex-col gap-2" style={{ padding: 'var(--sp-5)', borderRadius: 'var(--r-md)', background: 'var(--surface-card-alt)', border: 'var(--bw-hair) solid var(--border)' }}>
                <span className="tc-label" style={{ color: 'var(--text-muted)' }}>Ví dụ: việc chốt giá 500.000 ₫, không phát sinh chi phí</span>
                <div className="flex items-center justify-between gap-3" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
                  <span>Bạn trả trực tiếp cho Tasker</span><MoneyAmount value={500000} size="sm" />
                </div>
                <div className="flex items-center justify-between gap-3" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', paddingBottom: 'var(--sp-2)', borderBottom: 'var(--bw-hair) dashed var(--border)' }}>
                  <span>Tasker nộp phí 8% trong 3 ngày</span><MoneyAmount value={40000} size="sm" tone="muted" prefix="−" />
                </div>
                <div className="flex items-center justify-between gap-3" style={{ color: 'var(--text-title)', fontWeight: 'var(--fw-bold)' }}>
                  <span>Tasker còn lại</span><MoneyAmount value={460000} size="md" />
                </div>
              </div>
              <div className="flex items-start gap-3" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--brand-tint)' }}>
                <span className="flex-none" style={{ color: 'var(--teal-700)' }}><Icon name="info" size={18} /></span>
                <span style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--text-body)' }}>
                  Với cả hai cách, người đăng việc không trả thêm phí. Phí nền tảng 8% luôn do Tasker chịu và chỉ tính khi công việc hoàn tất.
                </span>
              </div>
            </Card>
          </div>
        </div>
      </RevealSection>

      {/* ===== AI ===== */}
      <RevealSection className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-20)' }}>
        <div className="tc-landing-grid-2" style={{ alignItems: 'center', gap: 'var(--sp-12)' }}>
          <div className="flex flex-col gap-6">
            <SectionHeading
              align="left"
              label="Gợi ý từ AI"
              title="AI làm phần việc khó, bạn giữ quyền quyết định"
              lead="Mọi gợi ý đều được gắn nhãn, kèm lý do và sửa được. Bạn dùng gợi ý hoặc tự chọn lại, không có gì được chọn thay bạn."
            />
          </div>
          <div className="tc-cols-2" style={{ gap: 'var(--sp-4)' }}>
            {AI_FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="flex flex-col gap-2"
                style={{ padding: 'var(--sp-5)', borderRadius: 'var(--r-lg)', border: 'var(--bw) dashed var(--border-brand)', background: 'var(--surface-card)' }}
              >
                <span className="inline-flex items-center gap-2" style={{ color: 'var(--teal-600)', fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)' }}>
                  <Icon name="sparkles" size={15} />Gợi ý từ AI
                </span>
                <strong style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)' }}>{feature.title}</strong>
                <p className="m-0" style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--text-muted)' }}>{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </RevealSection>

      {/* ===== An toan ===== */}
      <RevealSection id="an-toan" className="tc-anchor" style={{ background: 'var(--teal-900)' }}>
        <div className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-20)' }}>
          <SectionHeading
            onDeep
            label="An toàn và minh bạch"
            title="Bạn mời người lạ vào nhà, chúng tôi hiểu điều đó"
            lead="Những lớp kiểm tra dưới đây đang được áp dụng trên hệ thống."
          />
          <div className="tc-landing-grid-3" style={{ marginTop: 'var(--sp-10)' }}>
            {SAFETY.map((item) => (
              <div key={item.title} className="flex flex-col gap-3" style={{ padding: 'var(--sp-6)', borderRadius: 'var(--r-lg)', border: 'var(--bw) solid var(--teal-700)' }}>
                <span style={{ color: 'var(--teal-300)' }}><Icon name={item.icon} size={22} /></span>
                <strong style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--on-deep)' }}>{item.title}</strong>
                <p className="m-0" style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-sm)', color: 'var(--on-deep-muted)' }}>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </RevealSection>

      {/* ===== Chat ===== */}
      <RevealSection className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-20)', paddingBottom: 'var(--sp-20)' }}>
        <SectionHeading
          label="Trao đổi trong ứng dụng"
          title="Mọi thỏa thuận nằm trong một cuộc trò chuyện"
          lead="Tin nhắn hiện ngay khi gửi. Giá đã chốt và giờ đã đổi được ghi lại trong cuộc trò chuyện, hai bên cùng thấy."
        />
        <div className="flex flex-wrap justify-center gap-3" style={{ marginTop: 'var(--sp-10)', maxWidth: 'calc(var(--content-max) + var(--sp-20) * 2)', marginInline: 'auto' }}>
          {CHAT_FEATURES.map((feature) => (
            <span
              key={feature.text}
              className="inline-flex items-center gap-2"
              style={{ padding: 'var(--sp-3) var(--sp-5)', borderRadius: 'var(--r-pill)', border: 'var(--bw) solid var(--border)', background: 'var(--surface-card)', color: 'var(--text-body)', fontWeight: 'var(--fw-semibold)' }}
            >
              <span style={{ color: 'var(--teal-600)' }}><Icon name={feature.icon} size={18} /></span>{feature.text}
            </span>
          ))}
        </div>
      </RevealSection>

      {/* ===== CTA cuoi ===== */}
      <RevealSection className="max-w-container mx-auto px-4 md:px-8" style={{ paddingBottom: 'var(--sp-20)' }}>
        <div
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-8"
          style={{ background: 'var(--teal-900)', borderRadius: 'var(--r-xl)', padding: 'var(--sp-12) var(--sp-10)' }}
        >
          <div className="flex flex-col gap-3" style={{ maxWidth: 'var(--content-max)' }}>
            <h2 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', letterSpacing: 'var(--ls-h1)', fontWeight: 'var(--fw-black)', color: 'var(--on-deep)' }}>
              Một tài khoản cho cả đăng việc và nhận việc.
            </h2>
            <p className="m-0" style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--on-deep-muted)' }}>
              Đăng ký bằng email hoặc tài khoản Google. Tạo tài khoản và đăng việc không mất phí.
            </p>
          </div>
          {/* Cot nut co dinh, cac nut rong bang nhau (block) - tranh 2 nut lech chieu ngang khi xuong dong. */}
          <div className="flex flex-col gap-3 flex-none" style={{ minWidth: 'calc(var(--sp-20) * 3.5)' }}>
            {hasSession
              ? <Link to="/tong-quan"><Button variant="primary" size="lg" icon="gauge" block>Vào Tổng quan</Button></Link>
              : <Link to="/dang-ky"><Button variant="primary" size="lg" icon="user-plus" block>Tạo tài khoản miễn phí</Button></Link>}
            <Link to="/viec-dang-mo" className="tc-deep-outline-btn"><Icon name="search" size={20} />Xem việc đang mở</Link>
          </div>
        </div>
      </RevealSection>

      <LandingFooter sections={NAV_ITEMS} hasSession={hasSession} />
    </div>
  )
}
