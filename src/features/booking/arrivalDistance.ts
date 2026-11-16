// Khoang cach (met) giua 2 toa do theo cong thuc haversine - khop utils/bookingLocation.ts cua mobile.
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const earthRadius = 6_371_000 // ban kinh Trai Dat (m)
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * earthRadius * Math.asin(Math.sqrt(a))
}

// Vi tri hien tai 1 lan cua trinh duyet - null neu khong ho tro, bi tu choi quyen, het gio hoac GPS loi (khi do khong canh bao).
export function getCurrentPositionOrNull(timeoutMs = 8000): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10_000 },
    )
  })
}

// "120 m" duoi 1 km, "1,3 km" tu 1 km tro len - de nguoi dung thay ro khoang cach con lai.
export function formatArrivalDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
}
