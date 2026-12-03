import { dateDotText } from '@/shared/lib/date'
import { noShowText } from '@/shared/lib/noShow'
import { consentText } from '../detailFlow'
import { INACTIVE_TAG } from '../lifecycleFlow'
import { NO_VISIT_SR_TEXT, NO_VISIT_TEXT, UPCOMING_CHECK_LABEL, visitCountText } from '../metricsFlow'
import './customer.css'
import './customerDetail.css'

// S-06 고객 정보 카드: 고객명 · 연락처(전체, D-40) · 안내 수신 동의 (09 S-06, 08 07, 디자인 v3.0 Customer-Detail).
// 연락처는 서버가 준 전체 번호 그대로 보인다(상세 화면은 마스킹하지 않음, 09 0장).
// P1 지표 요약(최근 방문·방문 횟수·점검 예정, F-CUS-09, #119): 서버 값(08 07) 그대로, 화면이 계산하지 않는다.
// [수정](#32)·비활성화/삭제(P1 #134)는 화면(S-06)이 카드 옆에 둔다. 비활성 고객은 이름 옆 「비활성」 꼬리표(09 0장, 08 07 status).

export default function CustomerInfoCard({ customer }) {
  const { name, phone, consent, lastVisitDate, visitCount, hasUpcomingCheck } = customer
  const lastVisit = dateDotText(lastVisitDate)
  const noShow = noShowText(customer.noShowCount) // (P2-B2a) 1회 이상일 때만, 사실만
  return (
    <section className="customer-info" aria-label="고객 정보">
      <span className="customer-info__avatar" aria-hidden="true">
        {name.slice(0, 1)}
      </span>
      <div className="customer-info__text">
        <div className="customer-info__title">
          <h2 className="customer-info__name">{name}</h2>
          <span className={`customer-consent${consent ? ' customer-consent--yes' : ''}`}>{consentText(consent)}</span>
          {customer.status === 'INACTIVE' && <span className="customer-inactive">{INACTIVE_TAG}</span>}
        </div>
        <p className="customer-info__phone">{phone}</p>
        <dl className="customer-info__metrics" aria-label="고객 지표">
          <div>
            <dt>최근 방문</dt>
            <dd>
              {lastVisit ?? (
                <>
                  <span aria-hidden="true">{NO_VISIT_TEXT}</span>
                  <span className="visually-hidden">{NO_VISIT_SR_TEXT}</span>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>방문 횟수</dt>
            <dd>{visitCountText(visitCount)}</dd>
          </div>
          {noShow && (
            <div>
              <dt className="visually-hidden">노쇼</dt>
              <dd>{noShow}</dd>
            </div>
          )}
          {hasUpcomingCheck && (
            <div>
              <dt className="visually-hidden">점검</dt>
              <dd>
                <span className="customer-upcoming">{UPCOMING_CHECK_LABEL}</span>
              </dd>
            </div>
          )}
        </dl>
      </div>
    </section>
  )
}
