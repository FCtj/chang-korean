// 라오스어판 문장 풀이: 라오어 낱말 · 한글 발음 · 낱말 뜻 · 번역 속 그 뜻을 같은 색으로
// 낱말 나누기 = src/data/lo/seg.ts (tools/lao/build-seg.mjs) · 낱말 뜻 = 앱 단어장(모든 코스)의 한국어 뜻
// 번역(자연스러운 한국어 문장) 안에서 그 뜻이 보이면 그 부분도 같은 색 (못 찾으면 색 없이)
import type { ReactNode } from 'react'
import { ED_SEG, TRACKS } from './data/tracks'
import { laoNormalize, laoSyllables, laoWords } from './lao'
import { ttsKey } from './ttsKey'

const COLORS = 6
let LEX: Map<string, string> | null = null
/** 라오어 낱말 → 한국어 뜻 (앱의 모든 코스 단어 — 뜻이 여럿이면 둘까지 '라오스/그') */
function lexicon(): Map<string, string> {
  if (LEX) return LEX
  const all = new Map<string, string[]>()
  for (const t of TRACKS)
    for (const u of t.units)
      for (const w of u.words) {
        if (w.kind === 'phrase') continue
        const k = laoNormalize(w.ko)
        const g = shortGloss(w.lo)
        const list = all.get(k) ?? []
        if (g && !list.includes(g)) list.push(g)
        all.set(k, list)
      }
  LEX = new Map([...all].map(([k, v]) => [k, v.slice(0, 2).join('/')]))
  return LEX
}

/** '[동] 있다, 가지다' → '있다' · '대출(대출금)' → '대출' · '~나요? (의문)' → '~나요?' */
export function shortGloss(m: string): string {
  const s = m
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .replace(/\s*\([^)]*\)/g, '')
    .split(/[,;/]|\s·\s/)[0]
    .trim()
  return s.length > 12 ? s.slice(0, 11) + '…' : s
}

/** 낱말 뜻: 단어장에 있으면 그것, 없으면 단어장 낱말로 쪼개서 (예: ຂອງຂ້ອຍ → ~의·저) */
function glossOf(word: string): string {
  const L = lexicon()
  const w = laoNormalize(word)
  const hit = L.get(w)
  if (hit) return hit
  const syl = laoSyllables(w)
  if (syl.length < 2 || syl.length > 10) return ''
  const best: (string[] | null)[] = [[]]
  for (let i = 1; i <= syl.length; i++) {
    best[i] = null
    for (let j = Math.max(0, i - 6); j < i; j++) {
      const prev = best[j]
      const g = prev && L.get(syl.slice(j, i).join(''))
      if (prev && g && (!best[i] || prev.length + 1 < best[i]!.length)) best[i] = [...prev, g.split('/')[0]]
    }
  }
  return best[syl.length]?.join('·') ?? ''
}

export interface LaoTok {
  t: string
  han?: string
  gloss?: string
  c?: number
}
/** 문장 → 낱말 조각 (낱말 나누기가 없으면 null) */
export function laoTokens(text: string): LaoTok[] | null {
  const parts = laoWords(text, ED_SEG[ttsKey(text)])
  if (!parts) return null
  let k = 0
  return parts.map((p) => (p.han ? { ...p, gloss: glossOf(p.t), c: k++ % COLORS } : p))
}

// ── 번역 안에서 뜻 찾기 ──
const HANGUL0 = 0xac00
/** 끝 글자에 활용 받침이 붙은 것도 (말하 → 말합니다 · 해치 → 해칠 · 가 → 갑니다 · 갔어요) — ㄴ ㄹ ㅂ ㅆ 만 */
function stemRe(stem: string): string {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const last = stem.charCodeAt(stem.length - 1)
  if (last < HANGUL0 || last > 0xd7a3) return esc(stem)
  const fin = (last - HANGUL0) % 28
  if (fin) return esc(stem) // 받침이 이미 있으면 그대로 (없 → 없었다)
  return esc(stem.slice(0, -1)) + `[${[0, 4, 8, 17, 20].map((f) => String.fromCharCode(last + f)).join('')}]`
}
const PARTICLE = '은는이가을를의에도와과로랑만께서요'
function patterns(gloss: string): RegExp[] {
  const out: RegExp[] = []
  for (const piece of gloss.split(/[·/]/)) {
    const p = piece.replace(/^~/, '').replace(/[?!.…]/g, '').trim()
    if (!p || !/[가-힣]/.test(p)) continue
    const verb = p.length >= 2 && p.endsWith('다')
    const stems = verb ? [p.slice(0, -1), ...(p.endsWith('하다') && p.length >= 4 ? [p.slice(0, -2)] : [])] : [p]
    for (const st of stems) {
      // 동사 · 형용사 줄기는 끝 글자 받침이 바뀌어도 (말하 → 말합니다), 명사는 그대로
      if (st.length >= 2) out.push(new RegExp(verb ? stemRe(st) : st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      // 한 글자: 낱말 처음에서만 (명사는 뒤에 조사 · 띄어쓰기 · 끝)
      else out.push(new RegExp(`(?<=^|[\\s,.!?'"(])${verb ? stemRe(st) : st}${verb ? '' : `(?=[${PARTICLE}]|[\\s,.!?]|$)`}`))
    }
  }
  return out
}
/** 번역 문장 → 조각 (찾은 뜻은 그 낱말 색) */
export function colorTranslation(tr: string, toks: LaoTok[]): ReactNode[] {
  const marks: { a: number; b: number; c: number }[] = []
  const free = (a: number, b: number) => marks.every((m) => b <= m.a || a >= m.b)
  // 긴 뜻부터 (같이 가 '가다'의 '가'보다 먼저)
  const order = toks.filter((t) => t.c != null && t.gloss).sort((a, b) => b.gloss!.length - a.gloss!.length)
  for (const tok of order) {
    if (tok.c == null || !tok.gloss) continue
    for (const re of patterns(tok.gloss)) {
      const g = new RegExp(re.source, 'g')
      let m: RegExpExecArray | null
      let done = false
      while ((m = g.exec(tr))) {
        if (!m[0]) break
        if (free(m.index, m.index + m[0].length)) {
          marks.push({ a: m.index, b: m.index + m[0].length, c: tok.c })
          done = true
          break
        }
      }
      if (done) break
    }
  }
  marks.sort((x, y) => x.a - y.a)
  const out: ReactNode[] = []
  let pos = 0
  marks.forEach((m, i) => {
    if (m.a > pos) out.push(tr.slice(pos, m.a))
    out.push(
      <span key={i} className={`lw-${m.c} lw-trw`}>
        {tr.slice(m.a, m.b)}
      </span>,
    )
    pos = m.b
  })
  if (pos < tr.length) out.push(tr.slice(pos))
  return out
}

/** 라오어 줄 (낱말마다 색, 단원 단어는 노란 칠) */
export function laoLine(text: string, toks: LaoTok[], term?: string): ReactNode[] {
  const s = laoNormalize(text)
  const tn = term ? laoNormalize(term) : ''
  const at = tn ? s.indexOf(tn) : -1
  let pos = 0
  return toks.map((p, i) => {
    const start = pos
    pos += p.t.length
    if (p.c == null) return p.t
    const inTerm = at >= 0 && start >= at && pos <= at + tn.length
    return (
      <span key={i} className={`lw-${p.c}`}>
        {inTerm ? <mark>{p.t}</mark> : p.t}
      </span>
    )
  })
}

/** 발음 + 뜻 줄: 낱말마다 [한글 발음 / 뜻] (같은 색) */
export function GlossRow({ toks }: { toks: LaoTok[] }) {
  return (
    <div className="lw-gloss">
      {toks.map((p, i) =>
        p.c == null ? (
          /\d/.test(p.t) ? (
            <span key={i} className="lw-w">
              <b>{p.t.trim()}</b>
            </span>
          ) : null
        ) : (
          <span key={i} className={`lw-w lw-${p.c}`}>
            <b>{p.han}</b>
            <small>{p.gloss || '·'}</small>
          </span>
        ),
      )}
    </div>
  )
}
