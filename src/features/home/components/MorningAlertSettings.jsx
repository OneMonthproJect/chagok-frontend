import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import {
  isValidAlertTime,
  loadSettings,
  notificationPermission,
  requestNotificationPermission,
  saveSettings,
} from '../morningAlert'
import './MorningAlertSettings.css'

// S-09 「아침 알림」 탭 (F-NTF-01, 09 S-09, D-59, chagok-frontend#115).
// - 받기 켜기·끄기와 시각. 바꾸면 바로 이 브라우저에 저장한다(서버·API 없음). 저장 버튼이 없어 「저장 중」 상태도 없다.
// - 브라우저 알림 허용 상태를 보이고, 아직 묻지 않았으면 [브라우저 알림 허용]으로 묻는다. 거부·미지원이면 이유를 보인다.
// - 실제 알림은 앱 틀(useMorningAlert)이 탭이 열려 있는 동안 보낸다.
const PERMISSION_TEXT = {
  granted: '브라우저 알림이 허용되어 있습니다.',
  default: '브라우저 알림을 허용해야 아침 알림을 받을 수 있습니다.',
  denied: '브라우저에서 알림이 차단되어 있습니다. 브라우저 설정에서 이 사이트의 알림을 허용해 주세요.',
  unsupported: '이 브라우저는 알림을 지원하지 않습니다.',
}

export default function MorningAlertSettings() {
  const [settings, setSettings] = useState(loadSettings)
  const [permission, setPermission] = useState(notificationPermission)
  const [storageFailed, setStorageFailed] = useState(false)
  const [timeError, setTimeError] = useState(undefined)

  const update = (patch) => {
    // 저장소의 최신 값에 바꾼 칸만 얹는다 — 그사이 앱 틀(useMorningAlert)이 저장한 「오늘 판단함」을 되돌리지 않게(하루 1회)
    const next = { ...loadSettings(), ...patch }
    setSettings(next)
    setStorageFailed(!saveSettings(next))
  }

  const changeTime = (event) => {
    const value = event.target.value
    if (!isValidAlertTime(value)) {
      setTimeError('시각을 선택해 주세요.')
      return
    }
    setTimeError(undefined)
    // 오늘 이미 판단했으면 새 시각은 다음 날부터 적용된다(하루 1회, 04 F-NTF-01)
    update({ time: value })
  }

  const askPermission = () => requestNotificationPermission().then(setPermission)

  return (
    <section className="morning-alert" aria-labelledby="morning-alert-title">
      <h2 id="morning-alert-title" className="morning-alert__title">아침 알림</h2>
      <p className="morning-alert__desc">
        정한 시각이 지나면 하루 한 번 「오늘 연락할 고객 N명」을 알려 드립니다. 연락할 고객이 없으면 알리지 않습니다. 알림을 누르면 재점검 대상 화면으로 갑니다.
      </p>

      {storageFailed && (
        <ErrorNotice tone="warn" title="이 브라우저에 설정을 저장하지 못했습니다." body="사생활 보호 모드이거나 저장소가 막혀 있으면 새로 고칠 때 설정이 사라집니다." />
      )}

      <div className="morning-alert__fields">
        <label className="morning-alert__switch">
          <input type="checkbox" role="switch" checked={settings.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
          <span>아침 알림 받기</span>
        </label>

        <div className={`morning-alert__time${timeError ? ' is-error' : ''}`}>
          <label htmlFor="morning-alert-time">알림 시각</label>
          <input
            id="morning-alert-time"
            type="time"
            step="60"
            value={settings.time}
            disabled={!settings.enabled}
            aria-invalid={timeError ? 'true' : undefined}
            aria-describedby={timeError ? 'morning-alert-time-error' : undefined}
            onChange={changeTime}
          />
          {timeError && <p id="morning-alert-time-error" className="morning-alert__error">{timeError}</p>}
        </div>
      </div>

      <div className="morning-alert__permission">
        <p className={`morning-alert__permission-text is-${permission}`} role="status">{PERMISSION_TEXT[permission]}</p>
        {permission === 'default' && (
          <Button variant="secondary" size="sm" pendingText="묻는 중…" onClick={askPermission}>
            브라우저 알림 허용
          </Button>
        )}
      </div>

      <ul className="morning-alert__notes">
        <li>설정은 이 브라우저에만 저장됩니다. 다른 기기·브라우저에서는 다시 설정해 주세요.</li>
        <li>차곡 탭이 열려 있을 때만 알립니다(서버에서 보내는 알림이 아닙니다).</li>
      </ul>
    </section>
  )
}
