import { useEffect, useId, useRef, useState } from 'react'

// 제목 옆 (?)·(i) 설명 (chagok-frontend#226). 마우스를 올리거나 키보드로 들어오면 보이고, 누르면 고정·다시 누르거나 Esc·바깥을 누르면 닫힌다.
// 설명 글은 늘 DOM에 있고 버튼의 aria-describedby라 화면 읽기 프로그램은 누르지 않아도 읽는다.
// props: label(버튼 접근 이름), text(설명), mark('?' | 'i')
export default function InfoTip({ label, text, mark = '?' }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    const onDown = (event) => { if (ref.current && !ref.current.contains(event.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  if (!text) return null
  return (
    <span ref={ref} className={`info-tip${open ? ' is-open' : ''}`}>
      <button type="button" className="info-tip__button" aria-label={label} aria-describedby={id} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">{mark}</span>
      </button>
      <span id={id} role="tooltip" className="info-tip__text">{text}</span>
    </span>
  )
}
