// 재점검 대상(S-04, API 14)의 첫 응답을 미리 받아 서버 캐시를 채운다. 사장·정비사 공통.
// 화면 틀(app)이 부른다. 결과는 쓰지 않고 버리며 실패해도 안내·재시도하지 않는다(POL-125).

import { getTargets } from './api'

const ignore = () => {}

export function prefetchTargets(): void {
  getTargets().catch(ignore)
}
