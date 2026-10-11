import { useEffect, useRef, useState } from 'react'
import * as vietmapgl from '@vietmap/vietmap-gl-js/dist/vietmap-gl.js'
import '@vietmap/vietmap-gl-js/dist/vietmap-gl.css'
import { Icon } from '@ds/components/core/Icon'
import { getRouteApi } from '../../../api/map.ts'
import type { RouteResultApi } from '../../../api/map.ts'
import { useBookingLocationSocket } from '../../booking/useBookingLocationSocket.ts'
import { VIETMAP_STYLE_URL } from '../../../utils/vietmapStyle.ts'

// Ghim diem den - cung SVG voi LocationPickerMap.tsx/DirectionsModal.tsx (ca 2 file do cung
// dang tu lap lai dung svg nay rieng, giu nguyen tien le thay vi tach util chung).
const DEST_PIN_SVG = `<svg width="30" height="40" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg">
  <path d="M15 0C6.716 0 0 6.716 0 15c0 10.5 15 25 15 25s15-14.5 15-25C30 6.716 23.284 0 15 0z" style="fill: var(--teal-600)" />
  <circle cx="15" cy="15" r="5.5" style="fill: var(--paper-0)" />
</svg>`

// Cham xanh "vi tri Tasker" - cung style ORIGIN_DOT_SVG cua DirectionsModal.tsx (vi tri cua
// chinh minh), o day la vi tri cua NGUOI KHAC nen dung mau khac (--teal-500, khop mau tuyen
// duong) de phan biet voi ghim diem den (--teal-600, dam hon).
const TASKER_DOT_SVG = `<div style="width:var(--sp-4);height:var(--sp-4);border-radius:50%;background:var(--teal-500);border:var(--bw) solid var(--paper-0);box-shadow:0 0 0 var(--bw-hair) var(--border)"></div>`

function createMarkerElement(svg: string): HTMLDivElement {
  const el = document.createElement('div')
  el.innerHTML = svg
  return el
}

/** "23 phút" - cung cach lam tron voi DirectionsModal.tsx. */
function formatDuration(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} phút`
}

interface LiveTaskerMapProps {
  applicationId: string
  destination: { lat: number; lng: number }
}

/**
 * Ban do live cho Poster: marker Tasker di chuyen theo thoi gian thuc (nhan tu WebSocket qua
 * useBookingLocationSocket.ts) + thoi gian con lai (goi lai VietMap Route API moi lan co vi tri
 * moi, dung ham da co getRouteApi() - khong tu tinh ETA tay). Chi mount khi booking dang
 * MOVING/ARRIVED/WORKING (xem PostAssignmentFlow.tsx) - truoc MOVING chua co vi tri nao de hien.
 */
export function LiveTaskerMap({ applicationId, destination }: LiveTaskerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<InstanceType<typeof vietmapgl.Map> | null>(null)
  const taskerMarkerRef = useRef<InstanceType<typeof vietmapgl.Marker> | null>(null)
  const [route, setRoute] = useState<RouteResultApi | null>(null)
  const [hasLocation, setHasLocation] = useState(false)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = new vietmapgl.Map({
      container: containerRef.current,
      style: VIETMAP_STYLE_URL,
      center: [destination.lng, destination.lat],
      zoom: 13,
    })
    new vietmapgl.Marker({ element: createMarkerElement(DEST_PIN_SVG), anchor: 'bottom' })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map)
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      taskerMarkerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useBookingLocationSocket({
    applicationId,
    onLocation: (ping) => {
      const map = mapRef.current
      if (!map) return
      setHasLocation(true)
      const position: [number, number] = [ping.lng, ping.lat]
      if (!taskerMarkerRef.current) {
        taskerMarkerRef.current = new vietmapgl.Marker({ element: createMarkerElement(TASKER_DOT_SVG), anchor: 'center' })
          .setLngLat(position)
          .addTo(map)
        map.fitBounds([position, [destination.lng, destination.lat]], { padding: 64, maxZoom: 15 })
      } else {
        taskerMarkerRef.current.setLngLat(position)
      }
      getRouteApi(ping.lat, ping.lng, destination.lat, destination.lng).then(setRoute).catch(() => { /* giu ETA cu neu loi tam thoi */ })
    },
  })

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={containerRef}
        style={{ height: 240, width: '100%', borderRadius: 'var(--r-lg)', overflow: 'hidden', border: 'var(--bw) solid var(--border)' }}
      />
      <div className="flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        <Icon name="navigation" size={16} />
        {hasLocation && route
          ? <span>Còn khoảng <strong style={{ color: 'var(--text-body)' }}>{formatDuration(route.durationSeconds)}</strong></span>
          : <span>Đang chờ vị trí từ tasker…</span>}
      </div>
    </div>
  )
}
