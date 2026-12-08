import { Navigate } from 'react-router-dom'
import { useMe } from '@/features/auth/useMe'
import { PATHS } from '@/app/paths'

// (P1) 역할 가드 — route.jsx의 roles가 있는 화면만 감싼다(App.jsx, chagok-frontend#134).
// 06 「화면에서 메뉴·라우팅으로도 막지만 막는 것은 서버다」: 사장 전용 화면(S-09)을 정비사가 주소로 열면 홈(S-02)으로 보낸다.
// S-10의 RequireAdmin(사장·정비사 → S-02)과 같은 방식이다.
// - 역할은 08 03(useMe). 응답 전에는 아무것도 그리지 않는다 — 사장 전용 탭이 정비사에게 잠깐 보였다 사라지지 않게.
// - 앱 안에서는 로그인 가드(RequireAuth)가 03 성공 뒤에만 화면을 그리고 실패면 오류 화면을 그리므로(07-1 B안) 여기에는 늘 me가 있다.
//   가드 밖(화면 단독)에서 03이 실패하면 화면을 그대로 그린다. 그 화면의 API가 403을 주면 화면이 안내한다(막는 것은 서버).
// 사용: <RequireRole roles={['OWNER']}><SettingsPage /></RequireRole>
export default function RequireRole({ roles, children }) {
  const { me, error } = useMe()
  if (me) return roles.includes(me.role) ? children : <Navigate to={PATHS.HOME} replace />
  if (error) return children
  return null
}
