import { useEffect, useRef } from 'react'
import { updateBookingTaskerLocation } from '../../api/tasks.ts'

// Khoang cach toi thieu giua 2 lan goi API gui vi tri - GPS trinh duyet co the bao vi tri moi
// nhieu lan/giay, gui het len se spam backend/WebSocket vo ich (Poster chi can thay marker di
// chuyen muot, khong can tung mili-giay).
const MIN_REPORT_INTERVAL_MS = 10_000

/**
 * Tasker: theo doi vi tri lien tuc (navigator.geolocation.watchPosition - lan dau dung trong
 * repo, cac noi khac chi getCurrentPosition 1 lan) va gui len backend dinh ky trong luc dang
 * MOVING/ARRIVED/WORKING (active=true), de Poster thay marker di chuyen live qua
 * useBookingLocationSocket.ts. Khong bao loi ra UI neu trinh duyet tu choi quyen vi tri hoac
 * goi API that bai - day la tien ich nen, Poster van thay duoc cac moc chinh (Da den/Dang lam)
 * qua Chat du thieu vi tri.
 */
export function useGeolocationReporter(applicationId: string | null, active: boolean) {
  const lastSentAtRef = useRef(0)

  useEffect(() => {
    if (!active || !applicationId || !navigator.geolocation) return undefined

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now()
        if (now - lastSentAtRef.current < MIN_REPORT_INTERVAL_MS) return
        lastSentAtRef.current = now
        updateBookingTaskerLocation(applicationId, position.coords.latitude, position.coords.longitude)
          .catch(() => { /* bo qua loi gui vi tri - khong chan luong lam viec chinh */ })
      },
      () => { /* tu choi quyen vi tri hoac loi GPS - bo qua, khong bao loi */ },
      { enableHighAccuracy: true, maximumAge: 5000 },
    )

    return () => navigator.geolocation.clearWatch(watchId)
  }, [applicationId, active])
}
