// 한국어판 문장 풀이 (2026-12-01): 한국어 어절마다 품사 색 + 번호 → 내 언어 번역 속 같은 뜻 부분도 같은 색 · 같은 번호
// 데이터 = src/data/ko-align.ts (문장마다 어절 · 사전꼴 · 품사 + 언어마다 번역 속 부분, tools/i18n/ko-align-build.mjs)
// 맞춤이 없는 문장은 풀이를 안 보임 (자동으로 짐작하면 '달아요'를 '달다(sweet)'로 잘못 잇는 일이 있어서 맞춘 것만)
import type { ReactNode } from 'react'
import { KO_ALIGN } from './data/ko-align'
import type { Native } from './data/words'
import type { StrKey } from './i18n'

export interface KoTok {
  /** 문장 속 어절 */
  t: string
  /** 사전꼴 (국경일 · 달다) */
  lemma: string
  /** 품사 n v a d m i x */
  pos: string
  /** 내 언어 번역 속 같은 뜻 부분 ('' = 없음) */
  seg: string
  no: number
}

export const POS_KEY: Record<string, StrKey> = { n: 'posN', v: 'posV', a: 'posA', d: 'posD', m: 'posM', i: 'posI' }

/** 문장 → 어절 풀이 (맞춤이 없으면 null) */
export function koAlign(text: string, n: Native): KoTok[] | null {
  const a = KO_ALIGN[text.trim()]
  if (!a) return null
  const segs = a[n] ?? []
  return a.w.map(([t, lemma, pos], j) => ({ t, lemma: lemma || t, pos, seg: segs[j] ?? '', no: j + 1 }))
}

const Sup = ({ no }: { no: number }) => <sup className="ka-no">{no}</sup>

/** 한국어 줄: 어절마다 품사 색 + 작은 번호 (그 단원 단어는 노란 칠) */
export function koAlignLine(text: string, toks: KoTok[], term?: string): ReactNode[] {
  const out: ReactNode[] = []
  let pos = 0
  toks.forEach((k, i) => {
    const at = text.indexOf(k.t, pos)
    if (at < 0) return
    if (at > pos) out.push(text.slice(pos, at))
    const mark = !!term && (k.lemma === term || k.t.startsWith(term))
    out.push(
      <span key={i} className={`ka pos-${k.pos}`}>
        {mark ? <mark>{k.t}</mark> : k.t}
        <Sup no={k.no} />
      </span>,
    )
    pos = at + k.t.length
  })
  if (pos < text.length) out.push(text.slice(pos))
  return out
}

/** 낱말 줄: [번호 · 사전꼴 · 내 언어 뜻] 같은 색 */
export function KoAlignRow({ toks, n }: { toks: KoTok[]; n: Native }) {
  return (
    <div className="ka-row">
      {toks.map((k) => (
        <span key={k.no} className={`ka-chip pos-${k.pos}`}>
          <Sup no={k.no} />
          <b className="ko">{k.lemma}</b>
          <small className={`nf-${n}`}>{k.seg || '—'}</small>
        </span>
      ))}
    </div>
  )
}

/** 번역 줄: 어절과 같은 뜻 부분을 같은 색 · 같은 번호 */
export function koAlignTr(tr: string, toks: KoTok[]): ReactNode[] {
  const marks: { a: number; b: number; k: KoTok }[] = []
  for (const k of toks) {
    if (!k.seg) continue
    let at = -1
    let from = 0
    while ((at = tr.indexOf(k.seg, from)) >= 0) {
      const b = at + k.seg.length
      if (marks.every((m) => b <= m.a || at >= m.b)) break
      from = at + 1
    }
    if (at >= 0) marks.push({ a: at, b: at + k.seg.length, k })
  }
  marks.sort((x, y) => x.a - y.a)
  const out: ReactNode[] = []
  let pos = 0
  marks.forEach((m, i) => {
    if (m.a > pos) out.push(tr.slice(pos, m.a))
    out.push(
      <span key={i} className={`ka ka-tr pos-${m.k.pos}`}>
        {tr.slice(m.a, m.b)}
        <Sup no={m.k.no} />
      </span>,
    )
    pos = m.b
  })
  if (pos < tr.length) out.push(tr.slice(pos))
  return out
}

/** 이 문장에 나온 품사만 작은 색 풀이 */
export function PosLegend({ toks, t }: { toks: KoTok[]; t: (k: StrKey) => string }) {
  const seen = [...new Set(toks.map((k) => k.pos))].filter((p) => POS_KEY[p])
  return (
    <div className="ka-legend">
      {seen.map((p) => (
        <span key={p} className={`ka-leg pos-${p}`}>
          {t(POS_KEY[p])}
        </span>
      ))}
    </div>
  )
}
