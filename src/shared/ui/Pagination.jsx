import { pageRangeText, pageWindow } from '@/shared/lib/paging'
import './Pagination.css'

// 목록 아래 「n건 중 a–b」 + 쪽 번호 (S-05에서 옮김, P1-보완 chagok-docs#317: 10개가 넘는 목록은 모두 이 방식, S-04 재점검 대상 제외).
// - page는 0부터(08 0.1), 화면 숫자는 1부터. 지금 쪽은 aria-current="page", 쪽 번호 이름은 「n쪽」.
// - busy(다음 쪽을 받는 중)면 모든 이동을 막아 같은 요청이 겹치지 않게 한다. 지금 쪽을 다시 눌러도 부르지 않는다.
//   막을 때는 disabled가 아니라 aria-disabled를 쓴다(처음·끝 쪽의 이전·다음 포함) — 누른 버튼이 disabled가 되면
//   키보드 초점이 body로 빠지기 때문(실서버 확인: 2쪽에서 Enter로 「이전 쪽」 → 1쪽이 되며 초점 손실, FE#192).
// - 범위 글은 aria-live="polite" — 쪽을 옮기면 화면 읽기 프로그램이 바뀐 범위(「47건 중 11–20」)를 읽는다.
// - 쪽이 하나뿐이면 쪽 번호 없이 범위 글만, 결과가 없으면(total 0) 아무것도 그리지 않는다(빈 상태 문구는 화면이 그린다).
// - 7쪽을 넘으면 처음·끝·지금 앞뒤만 보이고 사이는 「…」(pageWindow).
// - 버튼은 기본 <button>이라 Tab·Enter·Space로 움직인다. 좁은 화면에서는 범위 글 아래로 줄이 바뀐다(Pagination.css).
// props: page, totalPages, total, size, count(이 쪽 줄 수), onChange(nextPage), busy, unit(기본 '건'), noun(선택), label(nav 이름), className
export default function Pagination({
  page,
  totalPages,
  total,
  size,
  count,
  onChange,
  busy = false,
  unit = '건',
  noun = '',
  label = '쪽 나누기',
  className = '',
}) {
  const range = pageRangeText({ page, size, total, count }, unit, noun)
  if (!range) return null
  const go = (next) => {
    if (busy || next === page || next < 0 || next >= totalPages) return
    onChange(next)
  }
  return (
    <div className={`pager${className ? ` ${className}` : ''}`}>
      <span className="pager__range" aria-live="polite">{range}</span>
      {totalPages > 1 && (
        <nav className="pagination" aria-label={label} aria-busy={busy || undefined}>
          <button type="button" className="pagination__step" aria-disabled={busy || page === 0 || undefined} onClick={() => go(page - 1)}>
            이전 쪽
          </button>
          {pageWindow(page, totalPages).map((p, i) =>
            p === 'gap' ? (
              <span key={`gap-${i}`} className="pagination__gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={`pagination__page${p === page ? ' pagination__page--current' : ''}`}
                aria-current={p === page ? 'page' : undefined}
                aria-label={`${p + 1} 쪽`} // 보이는 숫자가 이름 안에 낱말로 들어가게 띄어 쓴다(WCAG 2.5.3 Label in Name)
                aria-disabled={(busy && p !== page) || undefined}
                onClick={() => go(p)}
              >
                {p + 1}
              </button>
            ),
          )}
          <button
            type="button"
            className="pagination__step"
            aria-disabled={busy || page >= totalPages - 1 || undefined}
            onClick={() => go(page + 1)}
          >
            다음 쪽
          </button>
        </nav>
      )}
    </div>
  )
}
