# 차곡 · chagok-frontend

차곡(정비소용 예약 CRM)의 React 화면입니다. 기획 문서·협업 규칙·코드 구조 규칙은 **[chagok-docs](../chagok-docs)** 에 있습니다.

| 무엇 | 어디 |
|---|---|
| 범위·기능 ID·API 명세·화면 | `chagok-docs/docs/00·04·08·09` |
| 코드 구조 규칙 (프론트 7장) | `chagok-docs/CONVENTIONS.md` |
| 브랜치·이슈·PR·릴리스 | `chagok-docs/CONTRIBUTING.md` |
| 처음 보는 팀원 안내 | `chagok-docs/docs/guide/GUIDE_레포구조_협업규칙_AI스킬안내.md` |
| 디자인 기준 (v3.0 화면·컴포넌트 구조·API 매핑, 참조용) | [`design/README.md`](design/README.md) — 주요 페이지 9 캡처·Mock 프로토타입·변경 기록(`design/CHANGELOG.md`). 정책 기준은 chagok-docs |
| 실제 구현 화면 (코드 동결 SHA 캡처 19장) | [`docs/screenshots/final-2026-12-08/`](docs/screenshots/final-2026-12-08/README.md) — 아래 「실제 화면」 |
| 성능 측정 (A·B·C·D) | [`docs/performance/`](docs/performance/README.md) |

## 지금 상태

P0·P1·P1-보완과 승인된 P2(A·B, E1~E6 — E4는 1단계만, 2단계는 후속 D-108) 화면이 들어가 있습니다. 코드 동결(2026-12-08 17:43 KST, develop `309519c`) 뒤 최종 통합검증 3회차까지 끝났고, 이후는 `fix/`·`docs/`만 받습니다. 성능 측정 기록은 [`docs/performance/`](docs/performance/README.md)에 있습니다. 화면은 실제 백엔드 API에 연결돼 있고, Mock은 개발 서버와 E2E에서만 켜는 보조 수단입니다. main 반영은 형상관리자의 릴리스 PR로 합니다.

| 화면 | 이름 |
|---|---|
| S-01 | 로그인(비밀번호 변경·약관 동의 단계, 사업장정보 확인 단계) |
| S-02 | 홈 — 오늘 예약, 월·주 캘린더, 예약 상세 패널 |
| S-04 | 재점검 대상(문자 초안·연락 결과) |
| S-05 | 고객·차량 목록(「고객」·「차량」 보기) |
| S-06 · S-07 | 고객 상세 · 차량 상세 |
| S-08 | 방문·정비 기록 |
| S-09 | 설정(사장) — 직원·항목·사업장정보·운영시간 등 |
| S-10 | 서비스 관리자: 정비소 관리 |
| S-11 | 방문 상세(읽기 전용) |
| S-12 · S-13 | 운영 분석 · 운영 브리핑(사장) |
| S-14 | 재고관리(P2-E4 1단계, 사장) |

모달은 M-01·M-02·M-03입니다. 화면별 범위·문구는 `chagok-docs/docs/09`가 기준이고, 다음 단계는 `chagok-docs` README 「지금 단계」를 봅니다.

### 실제 화면 (코드 동결 `309519c`)

M4 최종 통합검증 3회차(2026-12-08)에 동결 SHA로 찍은 화면입니다. 데이터는 시연용 가상 데이터, PC 폭 1440×900입니다. 19장 전체와 화면별 설명은 [`docs/screenshots/final-2026-12-08/`](docs/screenshots/final-2026-12-08/README.md)에 있습니다.

| S-02 홈 (주 보기) | S-04 재점검 대상 |
|---|---|
| ![S-02 홈 주 보기](docs/screenshots/final-2026-12-08/S-02_home_week.png) | ![S-04 재점검 대상](docs/screenshots/final-2026-12-08/S-04_reinspection.png) |
| **M-02 예약 등록** | **S-07 차량 상세 (약식 도면)** |
| ![M-02 예약 등록](docs/screenshots/final-2026-12-08/M-02_reservation_form.png) | ![S-07 차량 상세](docs/screenshots/final-2026-12-08/S-07_vehicle_detail.png) |
| **S-12 운영 분석 (사장)** | **S-14 재고관리 (사장)** |
| ![S-12 운영 분석](docs/screenshots/final-2026-12-08/S-12_report.png) | ![S-14 재고관리](docs/screenshots/final-2026-12-08/S-14_inventory.png) |

그 밖의 화면: [S-01 로그인](docs/screenshots/final-2026-12-08/S-01_login.png) · [S-02 월 보기](docs/screenshots/final-2026-12-08/S-02_home_month.png) · [S-02 예약 상세 패널](docs/screenshots/final-2026-12-08/S-02_reservation_panel.png) · [S-04 문자 초안](docs/screenshots/final-2026-12-08/S-04_message_draft.png) · [S-05 고객·차량 목록](docs/screenshots/final-2026-12-08/S-05_customers.png) · [S-06 고객 상세](docs/screenshots/final-2026-12-08/S-06_customer_detail.png) · [S-08 방문·정비 기록](docs/screenshots/final-2026-12-08/S-08_visit_record.png) · [S-09 사업장정보](docs/screenshots/final-2026-12-08/S-09_settings_business.png) · [S-10 정비소 개설](docs/screenshots/final-2026-12-08/S-10_admin_create_shop.png) · [S-11 방문 상세](docs/screenshots/final-2026-12-08/S-11_visit_detail.png) · [S-13 운영 브리핑](docs/screenshots/final-2026-12-08/S-13_briefing.png) · [S-14 부품 상세](docs/screenshots/final-2026-12-08/S-14_part_detail.png) · [404](docs/screenshots/final-2026-12-08/not_found_404.png)

구현 전 디자인(v3.0, 2026-11-25)은 [`design/`](design/README.md)에 있고, 실제 동작은 위 캡처가 기준입니다.

```text
src/
├── main.jsx      공통 스타일(theme.css) + App
├── app/          App.jsx · routes.js·routeCollect.ts(화면 route 수집) · paths.js(경로 상수, 09 S-xx와 1:1) · RequireAuth(로그인 가드) · UnauthorizedRedirect(401 → 로그인, from·reason, D-68) · AppLayout·AppHeader·AppMenu
├── shared/       ← features·pages를 import하지 않음
│   ├── api/client.ts    유일한 fetch 위치. request() · ApiError · onUnauthorized · MOCK_ENABLED · 10초 시간 초과(05 POL-125)
│   ├── ui/              StatusBadge · Button · Layout · Modal · FormField · EmptyState · ErrorNotice · ItemStatusList · theme.css
│   └── lib/             tokenStore(토큰 저장 한 곳) · submitGuard(중복 제출 잠금) · date · noteTag · phoneMask · recordDisplay · submitEdit · useEditForm
├── features/     admin · auth · contact · customer · home · insights · inventory · maintenance · reservation · shop · staff · target — 도메인별 api.ts · types.ts(08 그대로) · components/ · mocks/(개발용)   ← 다른 feature를 import하지 않음
└── pages/        S01 · S02 · S04 ~ S14 — 화면 조립, 09의 S-xx와 1:1 (S-03은 폐지, D-54)
```

### 공통 모듈 쓰는 법

| 모듈 | 예 | 지키는 것 |
|---|---|---|
| `request` | `request<Customer>('GET', '/api/customers/1')` → 성공이면 `data`, 실패면 `ApiError` | 08 0.2 해석. 401 `AUTH_REQUIRED`면 토큰을 지우고 로그인으로(LOGIN_FAILED는 화면이 처리). **자동 재전송 없음**(POL-125). 일시 문자열은 그대로 |
| `ApiError` | `catch (e) { if (e.code === 'INVALID_INPUT') showFieldErrors(e.fieldErrors) }` | `status`(응답 없음은 0) · `code`(08 0.3, 응답 없음은 `NETWORK_ERROR`) · `message` · `fieldErrors` · `details`(예: `{ reservationId }`). 실패해도 입력값을 지우지 않는다(POL-122) |
| Mock | `request('GET', path, { mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.detail(id)) : undefined })` | `features/<도메인>/api.ts`에서만. 개발 서버 + `VITE_USE_MOCK=true`일 때만 켜지고 운영 빌드에서는 빠진다. 응답은 08 0.2 모양 그대로(CONVENTIONS 7장 Mock) |
| `StatusBadge` | `<StatusBadge status={item.status} />` | 서버가 준 `UNKNOWN`·`AHEAD`·`SOON`·`DUE`를 미확인·여유·임박·도래로. 계산하지 않음 |
| `Button` | `<Button onClick={() => save(form)}>저장</Button>` | `onClick`이 Promise면 끝날 때까지 비활성 + "저장 중…", 두 번 눌러도 한 번(POL-120). 오류 표시는 화면이 |
| 공통 화면 틀 | `app/AppLayout` (메뉴·머리 + `<Outlet/>`) | 화면은 `pages/Sxx/route.jsx`만 만들면 이 틀 안에 들어간다(`app/routes.js`가 모음). 화면이 틀을 다시 만들지 않는다 |
| 로그인 가드 | `App.jsx`의 `<Route element={<RequireAuth />}>` 안에 로그인이 필요한 화면을 둔다 | 토큰이 없으면 `/login`. 로그인 화면은 `setToken()`으로 저장, 로그아웃은 `clearToken()`(POL-12) |

### 디자인과 기술

- **디자인**: 최종 디자인 v3.0(`design/`)을 따릅니다. 토큰(색·여백·글꼴)은 `src/shared/ui/theme.css` 한 곳에만 두고(값의 출처 `design/references/COMPONENT_SPEC.md` 1장), 컴포넌트 CSS는 그 변수를 씁니다. 상태 색은 09 0장(미확인 회색·여유 파랑·임박 주황·도래 빨강)이고 글자를 함께 보입니다. 디자인 자료의 화면·프로토타입은 구현 전 **기준**이고, 실제 구현 여부는 위 「지금 상태」와 「실제 화면」이 기준입니다(P1·승인된 P2 화면까지 구현됨. v3.0에 없는 S-11~S-14는 09와 구현을 따름).
- **버전**(`package.json`): React 19.1 · React Router 7.18 · Vite 6.4 · TypeScript 5.8 · Vitest 5.1(jsdom) · ESLint 9. Node 22 LTS(CI와 같음).
- **JS와 TS**: 화면 컴포넌트는 `.jsx`, API 타입·클라이언트는 `.ts`. `tsconfig.json`의 `allowJs`로 함께 쓰고, `npm run build`가 타입 검사(`tsc --noEmit`) 후 빌드합니다.
- **DB는 직접 쓰지 않습니다.** 데이터는 모두 백엔드 REST API(08)로만 받습니다.

## 실행

준비: Node 22 LTS, 백엔드 실행 중(`chagok-backend` README).

```bash
cp .env.example .env.local     # Windows PowerShell: copy .env.example .env.local
npm ci
npm run dev                    # http://localhost:5173/login → 시연 계정(chagok-docs 07 7.1, 예: owner_a / 1234)으로 로그인해 홈이 보이면 연결 성공 (시연 시드를 넣은 DB 기준)
```

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버. `/api`·`/actuator` 요청을 `VITE_DEV_PROXY_TARGET`(기본 `http://localhost:8080`)로 넘김 |
| `npm run lint` | ESLint (경계 규칙·Mock import 금지 포함). CI에서도 실행 |
| `npm run typecheck` | 타입 검사만 |
| `npm test` | Vitest (공통 모듈·공통 UI와 각 feature의 api·흐름·화면 컴포넌트 테스트). CI에서도 실행 |
| `npm run build` | 타입 검사 + 빌드. CI에서도 실행 |
| `npm run e2e` | 브라우저 E2E(Playwright, `e2e/`). Mock 개발 서버(포트 5174)를 스스로 띄워 핵심 흐름·권한·오류 격리·접근성(axe 위반 0)을 본다. 처음이면 `npx playwright install chromium`, 또는 설치된 Chrome으로 `PW_CHANNEL=chrome npm run e2e`. 실제 서버·DB는 보지 않는다 |
| `npm run size` | 번들 예산 검사(size-limit, 한도는 `.size-limit.json`). `npm run build` 뒤에 실행 |
| `npm run preview` | 빌드 결과(`dist`)를 띄우는 서버. 화면 정적 파일 보안 헤더(CSP 등, 08 0.1·D-97)를 붙이고 `/api`·`/actuator`는 개발 서버와 같이 넘김. 운영 모드라 `.env.local`·`.env.production*` 값을 읽음(`.env.development.local`은 읽지 않음) |

CI(`frontend-ci`)는 모든 PR과 develop·main push에서 세 작업을 돌립니다. ① `npm ci` → `npm run lint` → `npm test` → `npm run build` → 번들 예산(size-limit) ② 브라우저 E2E(`npm run e2e`, 실패하면 보고서·추적 파일을 올림) ③ 의존성 취약점 — 운영 의존성 high 이상은 실패(`npm audit --omit=dev --audit-level=high`), 개발 도구까지 포함한 결과는 요약에만 남김. `package.json`·`package-lock.json`이 없으면 실패합니다. 실패(❌)한 PR은 머지하지 않습니다(CONTRIBUTING 5장).

**Windows에서 `npm test`가 전부 실패할 때** — 모든 파일이 `TypeError: Cannot read properties of undefined (reading 'config')`·「no tests」로 실패하면 코드 문제가 아니라 셸의 현재 폴더가 소문자 드라이브(`c:\…`)로 잡힌 경우입니다(VSCode 확장·AI 도구가 연 셸 등, Vitest 5.1). 같은 폴더로 다시 들어가면 `C:`로 바뀌어 통과합니다: PowerShell `Set-Location C:\<작업 폴더>\chagok-frontend`, Git Bash `cd /c/<작업 폴더>/chagok-frontend` 후 `npm test`. CI·lint·build는 영향이 없습니다(#130).

## 환경변수

| 이름 | 설명 |
|---|---|
| `VITE_API_BASE_URL` | API 주소. 비우면 같은 주소(개발 중에는 프록시) |
| `VITE_DEV_PROXY_TARGET` | 개발 서버와 preview 서버가 넘길 백엔드 주소 |
| `VITE_USE_MOCK` | `true`면 개발 서버에서만 Mock 응답 사용(`.env.development.local`). 운영 빌드에서는 무시 |

`.env.local`은 Git에 올리지 않습니다(`.gitignore`). `VITE_`로 시작하는 값은 브라우저에 그대로 노출되므로 비밀값을 넣지 않습니다.

## 작업 폴더와 AI 설정

이 레포는 `chagok-docs` 옆에 있어야 합니다. 화면을 확인하려면 `chagok-backend`도 함께 띄웁니다.

```text
chagok/
├── chagok-docs/
├── chagok-backend/
└── chagok-frontend/   ← 여기
```

Claude를 쓴다면 처음 한 번, 그리고 `chagok-docs`를 pull한 뒤 공용 AI 설정을 복사합니다 (Git Bash).

```bash
bash ../chagok-docs/scripts/sync-claude.sh
```

`.claude/rules·skills·agents`는 복사본이라 커밋되지 않습니다. 고칠 일이 있으면 `chagok-docs`에서 고칩니다.

## 작업할 때마다

```bash
git switch develop && git pull
git switch -c feature/#이슈번호-short-name     # 버그는 fix/, 설정은 chore/
# 작업 → 커밋 → push → develop으로 PR
```

API 모양이 08과 다르면 프론트에서 맞춰 우회하지 않고, 08 문서 PR(`chagok-docs`)이나 백엔드 이슈로 올립니다.
