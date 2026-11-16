// Chuong cuoc goi den (2026-11-16): tao am bao bang Web Audio API (khong can file am thanh). Trinh duyet co the chan
// phat am thanh tu dong neu nguoi dung chua tuong tac voi trang - khi do chuong im, hop thoai "Cuoc goi den" van hien.
let context: AudioContext | null = null
let timer: ReturnType<typeof setInterval> | null = null

/** 1 tieng "tu-tu" ngan (hai tan so chong len nhau, nhu chuong dien thoai). */
function beep() {
  if (!context) return
  const now = context.currentTime
  const gain = context.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.05)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
  gain.connect(context.destination)
  for (const frequency of [440, 480]) {
    const oscillator = context.createOscillator()
    oscillator.frequency.value = frequency
    oscillator.connect(gain)
    oscillator.start(now)
    oscillator.stop(now + 0.95)
  }
}

/** Bat dau do chuong lap lai (moi 3 giay) cho den khi goi stopRingtone(). */
export function startRingtone() {
  if (timer) return
  try {
    context = new AudioContext()
    void context.resume()
    beep()
    timer = setInterval(beep, 3000)
  } catch {
    // Trinh duyet khong ho tro/chan Web Audio: bo qua, chi hien hop thoai.
  }
}

/** Dung chuong va giai phong AudioContext. */
export function stopRingtone() {
  if (timer) clearInterval(timer)
  timer = null
  void context?.close().catch(() => {})
  context = null
}
