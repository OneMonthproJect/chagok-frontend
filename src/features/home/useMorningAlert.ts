import { useEffect, useRef } from 'react'
import { nowTimeSeoul, todaySeoul } from '@/shared/lib/date'
import { getHome } from './api'
import { alertMessage, isAlertDue, loadSettings, notificationPermission, saveSettings } from './morningAlert'

// 아침 알림 실행 (F-NTF-01, chagok-frontend#115). 앱 틀(AppLayout)이 사장일 때만 켠다 — 탭이 열려 있는 동안 동작한다.
// - 1분마다 + 탭이 다시 보일 때 판단한다. 차례가 되면 먼저 「오늘 판단함」을 저장하고(여러 탭이 겹쳐 두 번 알리지 않게) 04를 부른다.
// - 04가 실패하면 오늘은 다시 부르지 않는다(자동 재요청 없음, 05 POL-125). 0명이면 알리지 않는다.
// - 알림을 누르면 이 창을 앞으로 가져오고 onOpen(→ S-04)을 부른다. 같은 tag로 여러 탭의 알림이 하나로 합쳐진다.
const CHECK_INTERVAL_MS = 60_000
const NOTIFICATION_TAG = 'chagok-morning-alert'

export function useMorningAlert(enabled: boolean, onOpen: () => void): void {
  const onOpenRef = useRef(onOpen)
  useEffect(() => {
    onOpenRef.current = onOpen
  }, [onOpen])

  useEffect(() => {
    if (!enabled) return undefined
    let alive = true

    const check = () => {
      const settings = loadSettings()
      const today = todaySeoul()
      if (!isAlertDue(settings, notificationPermission(), today, nowTimeSeoul())) return
      if (!saveSettings({ ...settings, lastCheckedDate: today })) return // 저장할 수 없으면 하루 1회를 지킬 수 없어 알리지 않는다
      getHome()
        .then((home) => {
          const message = alertMessage(home.todayContactCount)
          if (!alive || message === null) return
          // LIMIT: 일부 모바일 브라우저(Android Chrome 등)는 Notification 생성자를 막아 오류를 던진다 — 그날은 알림 없이 넘어간다
          //        (서비스 워커 알림은 이번 범위 밖, F-NTF-01은 「탭이 열려 있는 동안」)
          const notification = new Notification('차곡 아침 알림', { body: message, tag: NOTIFICATION_TAG })
          notification.onclick = () => {
            window.focus()
            notification.close()
            onOpenRef.current()
          }
        })
        .catch(() => {}) // 오늘은 다시 부르지 않는다(위). 401은 client가 로그인 화면으로 보낸다
    }

    check()
    const timer = window.setInterval(check, CHECK_INTERVAL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled])
}
