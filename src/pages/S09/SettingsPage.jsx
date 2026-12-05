import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import ShopProfileTab from '@/features/shop/components/ShopProfileTab.jsx'
import StaffAccountsTab from '@/features/staff/components/StaffAccountsTab.jsx'
import ItemCycleSettings from '@/features/maintenance/components/ItemCycleSettings.jsx'
import MorningAlertSettings from '@/features/home/components/MorningAlertSettings.jsx'
import RetentionDueTab from '@/features/customer/components/RetentionDueTab.jsx'
import MessageTemplateTab from '@/features/contact/components/MessageTemplateTab.jsx'
import { TEMPLATE_TAB_LABEL } from '@/features/contact/templateFlow'
import { RETENTION_TAB_LABEL } from '@/features/customer/retentionFlow'
import { PATHS, QUERY } from '@/app/paths'
import './SettingsPage.css'

// S-09 설정 (P1, 사장, 09 S-09, chagok-frontend#115).
// 탭은 아래 TABS 배열 한 곳에서 정한다: { id, label, render }. 각 탭은 feature 컴포넌트를 여기서만 조립한다
// (feature끼리 import 금지, CONVENTIONS 7장). 다른 이슈가 탭을 더할 때는 이 배열에 한 줄을 더한다
// 순서는 09 S-09: 정비사 계정 · 항목 기준표 · 아침 알림 · 보관 기간 경과 고객(#134) · 문자 템플릿(P2-A2).
// - 고른 탭은 주소 ?tab= 에 둔다(새로 고쳐도 그 탭). 모르는 값이면 첫 탭.
// - 사장 전용(route.jsx roles): 메뉴는 사장에게만 보이고, 정비사가 주소로 열면 App.jsx RequireRole이 S-02로 보낸다(#134).
//   막는 것은 서버다 — 03을 못 받아 이 화면이 그려진 경우에도 각 탭의 API가 403 FORBIDDEN을 주면 탭이 안내를 보인다.
// - 탭 키보드: ←/→로 옮기고 Home/End로 처음·끝 (WAI-ARIA tabs, 자동 선택).
// 정비사 비활성화가 담당 예약 때문에 막히면(409 HAS_ACTIVE_RESERVATION) 홈(S-02)의 예약 상세 패널을 연다(08 8.1 50, #134 34-5-c)
const reservationHref = (reservationId) => `${PATHS.HOME}?${new URLSearchParams({ [QUERY.RESERVATION]: String(reservationId) })}`

// 순서(P2-E1, 명령서 05장): 사업장정보(첫 탭 — 정비사 계정 앞) / 정비사 계정 / 보관기간 경과 고객 / 기타 기존 설정
const TABS = [
  { id: 'profile', label: '사업장정보', render: () => <ShopProfileTab /> }, // P2-E1 chagok-frontend#220 (67~72)
  { id: 'staff', label: '정비사 계정', render: () => <StaffAccountsTab reservationHref={reservationHref} /> },
  { id: 'items', label: '항목 기준표', render: () => <ItemCycleSettings /> },
  { id: 'alert', label: '아침 알림', render: () => <MorningAlertSettings /> },
  { id: 'retention', label: RETENTION_TAB_LABEL, render: () => <RetentionDueTab /> }, // #134 34-5-b (F-CUS-11)
  { id: 'template', label: TEMPLATE_TAB_LABEL, render: () => <MessageTemplateTab /> }, // P2-A2 문자 템플릿 (F-CON-01, chagok-docs#323)
]

const TAB_QUERY = QUERY.TAB

export default function SettingsPage({ tabs = TABS }) {
  const [params, setParams] = useSearchParams()
  const tabRefs = useRef({})
  const current = tabs.find((t) => t.id === params.get(TAB_QUERY)) ?? tabs[0]

  const select = (id) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (id === tabs[0].id) next.delete(TAB_QUERY)
        else next.set(TAB_QUERY, id)
        return next
      },
      { replace: true },
    )
  }

  const onKeyDown = (event) => {
    const index = tabs.findIndex((t) => t.id === current.id)
    const target =
      event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length]
        : event.key === 'ArrowLeft' ? tabs[(index - 1 + tabs.length) % tabs.length]
          : event.key === 'Home' ? tabs[0]
            : event.key === 'End' ? tabs[tabs.length - 1]
              : null
    if (!target) return
    event.preventDefault()
    select(target.id)
    tabRefs.current[target.id]?.focus()
  }

  return (
    <div className="settings-page">
      <header className="settings-page__header">
        <h1>설정</h1>
      </header>

      <div className="settings-tabs" role="tablist" aria-label="설정 메뉴" onKeyDown={onKeyDown}>
        {tabs.map((tab) => {
          const selected = tab.id === current.id
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el }}
              type="button"
              role="tab"
              id={`settings-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`settings-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={`settings-tabs__tab${selected ? ' is-active' : ''}`}
              onClick={() => select(tab.id)}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div role="tabpanel" id={`settings-panel-${current.id}`} aria-labelledby={`settings-tab-${current.id}`} className="settings-page__panel">
        {current.render()}
      </div>
    </div>
  )
}
