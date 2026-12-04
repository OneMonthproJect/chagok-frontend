# 차종 추천 데이터 (P1-보완 02-2 A)

차종 칸(고객 등록 06·차량 추가 08·차량 정보 수정 23)의 추천 목록이 쓰는 공공 자료입니다. 생성 결과는 `src/features/customer/data/vehicle-models.json` 하나이고, **원천 CSV·xlsx는 레포에 넣지 않습니다**(`.gitignore`). 계약·결정: chagok-docs#317(issuecomment-7362567263, A 연료 칸 정정 issuecomment-7363762426), PM 승인 #315 ②.

## 출처와 이용조건

확인일 2026-12-03(각 공식 상세 페이지 직접 확인). 바뀔 수 있으니 갱신할 때마다 다시 확인하고 이 표를 고칩니다.

| 기호 | 데이터 | 제공 | 공식 페이지 | 이용조건 | 쓰는 것 | 쓰지 않는 것 |
|---|---|---|---|---|---|---|
| E | 한국에너지공단_자동차 표시연비 정보 (파일데이터) | 한국에너지공단 | https://www.data.go.kr/data/15083023/fileData.do | 이용허락범위 **제한 없음**(상업 이용·가공·재배포 가능) | 모델명·제조(수입사)·차종 | 연비·등급·주행거리(화면에 보이지 않고 저장하지 않음, 사용자 결정 #317) |
| J | 제주특별자치도_차량별자동차등록대수정보 (파일데이터) | 제주특별자치도 | https://www.data.go.kr/data/15128417/fileData.do | 이용허락범위 **제한 없음** | **서로 다른 차명**·연료·차종종별 | 차량별 등록 기록(최초등록일 등)은 쓰지 않음. 번호판·소유자 칸은 원천에도 없음 |
| W | Wikidata 자동차 모델(Q3231690)의 한국어·영어 이름·별칭, 제조사 이름·별칭 | Wikidata | https://www.wikidata.org (SPARQL https://query.wikidata.org) | 구조화 데이터 **CC0 1.0** | 기본 모델 이름(쏘렌토·그랜저 등)과 검색용 별칭(소렌토·그랜져·Kia Sorento·비엠더블유 등) | 설명문·이미지 |

화면 추천 목록 아래에 출처를 한 줄로 표시합니다.

## 이번 생성 기록 (2026-12-03)

| 항목 | 값 |
|---|---|
| E 파일 | `한국에너지공단_자동차 표시연비 정보_20260424.csv` — 파일 이름 날짜 2026-04-24, 포털 수정일 2026-05-22(포털 표시). 실제 데이터 기준일은 포털에 따로 적혀 있지 않음. UTF-8, 4,203행 |
| J 파일 | `제주특별자치도_차량별자동차등록대수정보_20240531.csv` — 데이터기준일자 2024-05-31(파일 안 칸). EUC-KR, 424,332행 → 서로 다른 차명 2,572개 |
| W 수집 | 2026-12-03T01:18Z, 한국어 이름이 있는 자동차 모델 1,316항목(제조사별 행 1,393), 제조사 411곳 |
| 결과 | 세부 모델 5,331개(E만 2,846 · J만 1,928 · 둘 다 557), 기본 모델 1,293개(세부 모델이 묶인 것 132), 제조사 69곳, 세부 모델 중 기본 모델에 묶인 것 2,099개 |
| 제외 | E 모델명 50자 초과 24개(차종 칸 1~50자, 07 3.5·D-58 — 자르지 않고 뺌) |
| 크기 | JSON 466,950바이트(gzip 약 78KB, brotli 약 60KB). 차종 칸에 처음 들어갈 때만 받는 별도 파일 |

## 만드는 방법

```bash
# 1) 원천 받기(사람): 위 공식 페이지에서 E·J 파일을 받아 레포 밖(예: ../.local-run/)에 둔다. 로그인이 필요할 수 있다.
# 2) 위키데이터 받기: 아래 두 질의를 query.wikidata.org/sparql 에 보내 JSON으로 저장(질의는 이 파일 아래 「위키데이터 질의」).
# 3) 생성
node tools/vehicle-models/build.mjs \
  --energy "../.local-run/한국에너지공단_자동차 표시연비 정보_20260424.csv" \
  --jeju "../.local-run/제주특별자치도_차량별자동차등록대수정보_20240531.csv" \
  --wikidata-models ../.local-run/vehicle-models/wikidata-models.json \
  --wikidata-makers ../.local-run/vehicle-models/wikidata-makers.json \
  --wikidata-fetched-at 2026-12-03T01:18Z
# 4) 확인: npm test (데이터 구조·이름 길이·중복·차량번호 모양 없음·검색 예시)
```

### 처리 규칙
- **원본 보존**: 이름은 제어 문자·연속 공백만 정리하고 글자를 바꾸지 않습니다. 원천에 없는 연식·연료·연비·기본 모델명을 만들지 않습니다.
- **중복**: 같은 이름(대소문자·공백·하이픈·괄호·밑줄·가운뎃점 무시, **점은 구분** — 2.5톤 ≠ 25톤)만 하나로 합치고 원천 표시를 함께 남깁니다. `+` 하나만 다른 `4MATIC`/`4MATIC+`, `RX450h`/`RX450h+`는 다른 사양이라 둘 다 둡니다.
- **기본 모델 묶음**: 위키데이터 한국어 이름·별칭이 있는 차종만 기본 모델로 둡니다. 한글 제조사 이름이 앞에 붙은 한국어 이름은 그 접두어를 뺀 것을 표시합니다(기아 쏘렌토 → 쏘렌토, 라틴 제조사는 그대로: BMW 5 시리즈). 세부 모델은 그 이름(또는 한국어 별칭)으로 **시작하고 바로 뒤가 글자로 이어지지 않을 때만**(레이 ≠ 레이스) 묶고, 제조사를 아는 경우 위키데이터 제조사와 같아야 합니다. 가장 긴 이름이 먼저(아이오닉 5 > 아이오닉).
- **제조사 별칭**: E 제조사 이름이 위키데이터 제조사의 한국어·영어 이름·별칭과 **똑같을 때만** 그 별칭을 검색에 붙입니다(포함 관계로 추측하지 않음). 표시 이름은 E 그대로(「(주)」·「주식회사」·「유한회사」만 뺌).
- **제조사가 없는 세부 모델**: J 파일에는 제조사 칸이 없습니다. J 이름이 E에도 똑같이 있으면 E 제조사를 쓰지만, J에만 있는 세부 모델(1,928개)은 제조사를 모릅니다. 그중 기본 모델에 묶인 것(283개)은 그 기본 모델에 제조사가 있으면 그것을 보여 주고, 나머지(2026-12-03 생성 기준 1,645개 — 특장·화물차가 많음, 예: 맥스카니발리무진·GV80)는 **제조사 없이** 표시합니다. 이 항목은 제조사 이름으로는 검색되지 않고 모델 이름으로만 찾습니다. 이름 앞부분으로 제조사를 추측하지 않습니다(위 「제조사 별칭」과 같은 이유).
- **차종 분류**: E 「승용차·승합차·화물차·특수차」를 J 「승용·승합·화물·특수」에 맞춥니다.
- **갱신 안전장치**: 결과 세부 모델 수가 이전 파일보다 20% 넘게 줄면 멈춥니다(`--force`로만 진행). 이미 등록된 고객 차종 값은 이 데이터와 연결돼 있지 않아 갱신해도 바뀌지 않습니다. 이전 버전은 Git 기록으로 되돌립니다.
- **신뢰하지 않는 입력**: 원천 글자는 읽기만 하고 실행하지 않습니다. 화면은 React 글자로만 그립니다.

### 위키데이터 질의
```sparql
# wikidata-models.json
SELECT ?item ?maker ?koLabel ?enLabel (GROUP_CONCAT(DISTINCT ?koAlt; separator="|") AS ?koAlts) (GROUP_CONCAT(DISTINCT ?enAlt; separator="|") AS ?enAlts) WHERE {
  ?item wdt:P31 wd:Q3231690 ; wdt:P176 ?maker .
  OPTIONAL { ?item rdfs:label ?koLabel FILTER(LANG(?koLabel) = "ko") }
  OPTIONAL { ?item rdfs:label ?enLabel FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?item skos:altLabel ?koAlt FILTER(LANG(?koAlt) = "ko") }
  OPTIONAL { ?item skos:altLabel ?enAlt FILTER(LANG(?enAlt) = "en") }
  FILTER(BOUND(?koLabel) || BOUND(?koAlt))
} GROUP BY ?item ?maker ?koLabel ?enLabel

# wikidata-makers.json
SELECT ?maker ?koLabel ?enLabel (GROUP_CONCAT(DISTINCT ?koAlt; separator="|") AS ?koAlts) (GROUP_CONCAT(DISTINCT ?enAlt; separator="|") AS ?enAlts) WHERE {
  { SELECT DISTINCT ?maker WHERE { ?m wdt:P31 wd:Q3231690 ; wdt:P176 ?maker . } }
  OPTIONAL { ?maker rdfs:label ?koLabel FILTER(LANG(?koLabel) = "ko") }
  OPTIONAL { ?maker rdfs:label ?enLabel FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?maker skos:altLabel ?koAlt FILTER(LANG(?koAlt) = "ko") }
  OPTIONAL { ?maker skos:altLabel ?enAlt FILTER(LANG(?enAlt) = "en") }
  FILTER(BOUND(?koLabel) || BOUND(?koAlt))
} GROUP BY ?maker ?koLabel ?enLabel
```
보낼 때 `Accept: application/sparql-results+json`, 개인 정보가 없는 일반 User-Agent를 씁니다.

## 조사했지만 이번에 쓰지 않은 자료

| 자료 | 이유 |
|---|---|
| 제주특별자치도_자동차등록대수현황(모델연도 포함, 1956~) | 공식 상세 페이지·이용허락범위 미확인 — 확인되면 연식 범위 보강용으로 추가 검토 |
| 서울시 신규 자동차 등록 정보 현황 2016~2021 (OA-22359, 제한 없음) | 46MB xlsx — 새 라이브러리 없이 읽으려면 CSV 변환 필요. 2단계 |
| 한국에너지공단 자동차 표시연비 목록 조회 서비스 API (15139827, 제한 없음) | 인증키 필요, 응답에 출시년도가 있는지 미확인. 2단계 |
| US EPA fueleconomy.gov vehicles.csv (퍼블릭 도메인) | 미국 판매 차종만 — 국내 전용 차종 없음. 2단계 |
| 한국환경공단 저공해차 정보 | **차량등록번호 포함** — 개인정보라 제외 |
| NHTSA vPIC | 이용조건 표기가 서로 달라 불명확 — 제외 |
| 한국교통안전공단 자기인증적합시험차량·신규등록정보 API | 행이 적거나 차명코드 표 미확인 — 보류 |

## 검색에서 하는 일 (요약, 자세한 규칙은 `src/features/customer/vehicleModelSearch.ts`)
정확 → 앞부분 → 제조사+모델 → 부분·모델 코드·연료 → 별칭·영문(로마자) → 초성 → 된소리·같은 소리 모음·한영 자판 → 오타(느슨한 자모 5개 이상일 때 1개 차이, 10개 이상이면 2개 차이까지 — 대략 2글자 이상). 같은 단계에서는 세부 모델이 묶인 기본 모델(많은 쪽 먼저) → 세부 모델 → 세부 모델이 없는 기본 모델(위키데이터에만 있는 차종) 순, 그다음 짧은 이름. 연료 표기 동의어(디젤=경유, 가솔린=휘발유, LPG=엘피지, EV=전기, HEV=하이브리드)만 고정 사전이고 차종 이름은 하드코딩하지 않습니다. 전국 판매량·인기 순위는 근거가 없어 쓰지 않습니다.
