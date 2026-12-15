import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AccountSecurityPage } from '../pages/AccountSecurityPage.tsx'
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage.tsx'
import { InboxPage } from '../features/chat/pages/InboxPage.tsx'
import { JobsPage } from '../features/tasks/pages/JobsPage.tsx'
import { KhieuNaiDetailPage } from '../pages/KhieuNaiDetailPage.tsx'
import { KhieuNaiListPage } from '../pages/KhieuNaiListPage.tsx'
import { KhieuNaiMoiPage } from '../pages/KhieuNaiMoiPage.tsx'
import { KycPage } from '../features/tasker/pages/KycPage.tsx'
import { LandingPage } from '../pages/LandingPage.tsx'
import { LoginPage } from '../pages/LoginPage.tsx'
import { NotFoundPage } from '../pages/NotFoundPage.tsx'
import { NotificationsPage } from '../features/notifications/pages/NotificationsPage.tsx'
import { OverviewPage } from '../features/overview/pages/OverviewPage.tsx'
import { PhoneVerificationGatePage } from '../pages/PhoneVerificationGatePage.tsx'
import { PostTaskPage } from '../features/tasks/pages/PostTaskPage.tsx'
import { PrivacyPage } from '../pages/PrivacyPage.tsx'
import { ProfilePage } from '../pages/ProfilePage.tsx'
import { PublicJobDetailPage } from '../features/public/pages/PublicJobDetailPage.tsx'
import { PublicJobsPage } from '../features/public/pages/PublicJobsPage.tsx'
import { RegisterPage } from '../pages/RegisterPage.tsx'
import { ResetPasswordPage } from '../pages/ResetPasswordPage.tsx'
import { SettingsPage } from '../pages/SettingsPage.tsx'
import { TaskCandidatesPage } from '../features/tasks/pages/TaskCandidatesPage.tsx'
import { TaskDetailPage } from '../features/tasks/pages/TaskDetailPage.tsx'
import { SuggestedTaskersPage } from '../features/matching/pages/SuggestedTaskersPage.tsx'
import { TaskerFeedPage } from '../features/tasker/pages/TaskerFeedPage.tsx'
import { TaskerJobDetailPage } from '../features/tasker/pages/TaskerJobDetailPage.tsx'
import { TaskerSkillsPage } from '../features/tasker/pages/TaskerSkillsPage.tsx'
import { TermsPage } from '../pages/TermsPage.tsx'
import { PaymentReturnPage } from '../pages/PaymentReturnPage.tsx'
import { ThanhToanTamGiuPage } from '../pages/ThanhToanTamGiuPage.tsx'
import { ThuNhapPage } from '../pages/ThuNhapPage.tsx'
import { VerifyEmailPage } from '../pages/VerifyEmailPage.tsx'
import { CallHost } from '../features/call/CallHost.tsx'
import { AuthBootstrap } from './AuthBootstrap.tsx'
import { GuestGuard } from './GuestGuard.tsx'
import { RoleGuard } from './RoleGuard.tsx'
import { ToastContainer } from './ToastContainer.tsx'
import { TopLoadingBar } from './TopLoadingBar.tsx'

/**
 * ComplaintFacadeImpl.requestRefundCheckoutLink() cau hinh returnUrl/cancelUrl PayOS tro ve
 * /complaints/:complaintId/refund-return|refund-cancel (tien to tieng Anh) nhung FE chi dang ky
 * route tieng Viet /khieu-nai/:complaintId, nen PayOS dieu huong ve se 404 - giong bug da gap voi
 * /payment/return (xem PaymentReturnPage.tsx). Trang thai THAT SU van lay tu webhook PayOS, trang
 * nay chi dieu huong UX ve dung thread khieu nai.
 */
function RefundReturnRedirect() {
  const { complaintId } = useParams<{ complaintId: string }>()
  return <Navigate to={complaintId ? `/khieu-nai/${complaintId}` : '/khieu-nai'} replace />
}

function App() {
  return (
    // useTransitions={false}: react-router v7 mac dinh boc moi cap nhat location trong
    // React.startTransition, khien navigate() ben trong flushSync (xem RegisterPage.tsx,
    // LoginPage.tsx) khong con dong bo nhu ky vong - GuestGuard chua kip go khoi cay truoc
    // khi setSession() chay, tu dieu huong nham thang ve /tong-quan thay vi /xac-minh.
    <BrowserRouter useTransitions={false}>
      <AuthBootstrap />
      <TopLoadingBar />
      <ToastContainer />
      <CallHost />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/tong-quan"
          element={(
            <RoleGuard allow={['poster', 'tasker', 'admin']}>
              <OverviewPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/ho-so"
          element={(
            <RoleGuard allow={['poster', 'tasker', 'admin']}>
              <ProfilePage />
            </RoleGuard>
          )}
        />
        <Route
          path="/ho-so/bao-mat"
          element={(
            <RoleGuard allow={['poster', 'tasker', 'admin']}>
              <AccountSecurityPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/cai-dat"
          element={(
            <RoleGuard allow={['poster', 'tasker', 'admin']}>
              <SettingsPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/cai-dat/bao-mat"
          element={(
            <RoleGuard allow={['poster', 'tasker', 'admin']}>
              <SettingsPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/dang-viec"
          element={(
            <RoleGuard allow={['poster']}>
              <PostTaskPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/viec-cua-toi"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <JobsPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/tin-nhan"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <InboxPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/thong-bao"
          element={(
            <RoleGuard allow={['poster', 'tasker', 'admin']}>
              <NotificationsPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/tin-nhan/:applicationId"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <InboxPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/viec-cua-toi/:taskId"
          element={(
            <RoleGuard allow={['poster']}>
              <TaskDetailPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/viec-cua-toi/:taskId/ung-vien"
          element={(
            <RoleGuard allow={['poster']}>
              <TaskCandidatesPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/viec-cua-toi/:taskId/thanh-toan/:applicationId"
          element={(
            <RoleGuard allow={['poster']}>
              <ThanhToanTamGiuPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/khieu-nai"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <KhieuNaiListPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/khieu-nai/:complaintId"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <KhieuNaiDetailPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/viec-cua-toi/:taskId/khieu-nai/moi"
          element={(
            <RoleGuard allow={['poster']}>
              <KhieuNaiMoiPage />
            </RoleGuard>
          )}
        />
        {/* PayOS dieu huong ve sau khi thanh toan nghia vu hoan tien - xem Javadoc RefundReturnRedirect. */}
        <Route
          path="/complaints/:complaintId/refund-return"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <RefundReturnRedirect />
            </RoleGuard>
          )}
        />
        <Route
          path="/complaints/:complaintId/refund-cancel"
          element={(
            <RoleGuard allow={['poster', 'tasker']}>
              <RefundReturnRedirect />
            </RoleGuard>
          )}
        />
        <Route
          path="/thu-nhap"
          element={(
            <RoleGuard allow={['tasker']}>
              <ThuNhapPage />
            </RoleGuard>
          )}
        />
        {/* PayOS dieu huong ve dung 4 duong dan nay sau thanh toan/huy (xem Javadoc
            PaymentFacadeImpl.holdInitial()/topUpToTarget() phia backend, cau hinh returnUrl/
            cancelUrl) - PaymentReturnPage.tsx tu dieu huong tiep ve dung ThanhToanTamGiuPage.tsx. */}
        <Route
          path="/payment/return"
          element={(
            <RoleGuard allow={['poster']}>
              <PaymentReturnPage variant="return" />
            </RoleGuard>
          )}
        />
        <Route
          path="/payment/cancel"
          element={(
            <RoleGuard allow={['poster']}>
              <PaymentReturnPage variant="cancel" />
            </RoleGuard>
          )}
        />
        <Route
          path="/payment/topup-return"
          element={(
            <RoleGuard allow={['poster']}>
              <PaymentReturnPage variant="topup-return" />
            </RoleGuard>
          )}
        />
        <Route
          path="/payment/topup-cancel"
          element={(
            <RoleGuard allow={['poster']}>
              <PaymentReturnPage variant="topup-cancel" />
            </RoleGuard>
          )}
        />
        {/* Phi nen tang (COD) do chinh Tasker thanh toan, khac 4 route tren - xem addendum Javadoc
            PaymentReturnPage.tsx. */}
        <Route
          path="/payment/platform-fee-return"
          element={(
            <RoleGuard allow={['tasker']}>
              <PaymentReturnPage variant="platform-fee-return" />
            </RoleGuard>
          )}
        />
        <Route
          path="/payment/platform-fee-cancel"
          element={(
            <RoleGuard allow={['tasker']}>
              <PaymentReturnPage variant="platform-fee-cancel" />
            </RoleGuard>
          )}
        />
        <Route
          path="/goi-y-tasker"
          element={(
            <RoleGuard allow={['poster']}>
              <SuggestedTaskersPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/goi-y-tasker/:taskId"
          element={(
            <RoleGuard allow={['poster']}>
              <SuggestedTaskersPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/tim-viec"
          element={(
            <RoleGuard allow={['tasker']}>
              <TaskerFeedPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/tim-viec/:jobId"
          element={(
            <RoleGuard allow={['tasker']}>
              <TaskerJobDetailPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/xac-thuc-danh-tinh"
          element={(
            <RoleGuard allow={['tasker']}>
              <KycPage />
            </RoleGuard>
          )}
        />
        <Route
          path="/ho-so-nang-luc"
          element={(
            <RoleGuard allow={['tasker']}>
              <TaskerSkillsPage />
            </RoleGuard>
          )}
        />
        <Route path="/dang-nhap" element={<GuestGuard><LoginPage /></GuestGuard>} />
        <Route path="/dang-ky" element={<GuestGuard><RegisterPage /></GuestGuard>} />
        <Route path="/xac-minh" element={<VerifyEmailPage />} />
        <Route path="/xac-minh-so-dien-thoai" element={<PhoneVerificationGatePage />} />
        <Route path="/quen-mat-khau" element={<GuestGuard><ForgotPasswordPage /></GuestGuard>} />
        <Route path="/dat-lai-mat-khau" element={<ResetPasswordPage />} />
        {/* Che do khach (2026-11-12): xem viec dang mo khong can dang nhap, khong boc guard - BE chi tra
            PublicTaskItemResponse da an vi tri va Poster (GET /public/tasks). */}
        <Route path="/viec-dang-mo" element={<PublicJobsPage />} />
        <Route path="/viec-dang-mo/:taskId" element={<PublicJobDetailPage />} />
        <Route path="/dieu-khoan" element={<TermsPage />} />
        <Route path="/chinh-sach-quyen-rieng-tu" element={<PrivacyPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
