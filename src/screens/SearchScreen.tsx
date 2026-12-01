// 🔍 단어 찾기 (판: 라오스어 · 일본어 · 영어) — 모든 코스의 단어를 라오어(외국어) · 한국어 뜻 · 한글 발음으로 찾기
// 누르면 '?' 설명 창 · 아래에 그 말이 들어간 문장(예문 · 상황 문장)을 낱말 풀이와 함께 · 없으면 운영자에게 물어보기
import { useMemo, useState } from 'react'
import { useStudyClock } from '../activity'
import { useApp } from '../ctx'
import { EDITION } from '../edition'
import { ED_EXAMPLES, TRACKS } from '../data/tracks'
import type { Word } from '../data/words'
import { laoHangul, laoNormalize } from '../lao'
import { colorTranslation, GlossRow, laoLine, laoTokens, shortGloss } from '../laoSentence'
import { speakText } from '../audio'
import { Icon, TopBar } from '../ui'
import WordHelp from './WordHelp'
import FeedbackSheet from './Feedback'

interface Entry {
  w: Word
  unit: string
  key: string // 찾기용 (정규화한 외국어)
  pron: string // 한글 발음 (라오스어판) 또는 로마자
  mean: string
}
const norm = (s: string) => (EDITION === 'lo' ? laoNormalize(s) : s.normalize('NFC')).toLowerCase().replace(/\s+/g, '')

let ALL: Entry[] | null = null
function allEntries(ui: string): Entry[] {
  if (ALL) return ALL
  const seen = new Set<string>()
  ALL = []
  for (const t of TRACKS)
    for (const u of t.units)
      for (const w of u.words) {
        if (seen.has(w.ko)) continue
        seen.add(w.ko)
        const title = (u.title as Record<string, string>)[ui] || (u.title as Record<string, string>).ko || ''
        ALL.push({ w, unit: title, key: norm(w.ko), pron: (EDITION === 'lo' ? laoHangul(w.ko) : w.rom).replace(/\s+/g, '').toLowerCase(), mean: w.lo })
      }
  return ALL
}

/** 그 말이 들어간 문장: 예문 + 상황 문장 */
interface Sent {
  text: string
  tr: string
}
let SENTS: Sent[] | null = null
function allSentences(): Sent[] {
  if (SENTS) return SENTS
  const seen = new Set<string>()
  SENTS = []
  for (const e of Object.values(ED_EXAMPLES))
    for (const x of [e, ...(e.more ?? [])])
      if (!seen.has(x.ex)) {
        seen.add(x.ex)
        SENTS.push({ text: x.ex, tr: x.lo })
      }
  for (const t of TRACKS)
    for (const u of t.units)
      for (const w of u.words)
        if (w.kind === 'phrase' && !seen.has(w.ko)) {
          seen.add(w.ko)
          SENTS.push({ text: w.ko, tr: w.lo })
        }
  return SENTS
}

export default function SearchScreen() {
  const { ui } = useApp()
  // 단어 목록 보기 · 단어 찾기도 공부 시간으로 (마지막 조작 뒤 3분 안일 때만)
  useStudyClock()
  const [q, setQ] = useState('')
  const [help, setHelp] = useState<Word | null>(null)
  const [ask, setAsk] = useState<string | null>(null)
  const query = q.trim()

  const results = useMemo(() => {
    if (!query) return []
    const qn = norm(query)
    const out: { e: Entry; score: number }[] = []
    for (const e of allEntries(ui)) {
      let score = 99
      if (e.key === qn) score = 0
      else if (e.key.startsWith(qn)) score = 1
      else if (e.key.includes(qn)) score = 3
      if (/[가-힣]/.test(query)) {
        const m = e.mean.replace(/\s+/g, '')
        const short = shortGloss(e.mean).replace(/\s+/g, '')
        if (short === qn || m === qn) score = Math.min(score, 0)
        else if (short.startsWith(qn)) score = Math.min(score, 1)
        else if (m.includes(qn)) score = Math.min(score, 2)
      }
      if (score === 99 && qn.length >= 2 && e.pron.includes(qn)) score = 4
      if (score < 99) out.push({ e, score })
    }
    out.sort((a, b) => a.score - b.score || a.e.w.ko.length - b.e.w.ko.length)
    return out.slice(0, 40).map((x) => x.e)
  }, [query, ui])

  // 문장: 외국어로 찾으면 그 글자, 한국어로 찾으면 가장 잘 맞는 단어
  const target = query ? (/[가-힣a-z]/i.test(query) && EDITION === 'lo' ? results[0]?.w.ko ?? '' : query) : ''
  const sents = useMemo(() => {
    if (!target) return []
    const tn = norm(target)
    return allSentences()
      .filter((s) => norm(s.text).includes(tn))
      .sort((a, b) => a.text.length - b.text.length)
      .slice(0, 12)
  }, [target])

  return (
    <div className="screen search-screen">
      <TopBar title="🔍 단어 찾기" sub="뜻 · 발음 · 문장 · 모르면 물어보기" />
      <div className="search-body">
        <input
          className="input search-input"
          type="search"
          autoFocus
          enterKeyHint="search"
          placeholder={EDITION === 'lo' ? '라오어 · 한국어 뜻 · 한글 발음 (예: 병원, 쌈라, ໂຮງໝໍ)' : '단어 · 한국어 뜻으로 찾기'}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        {query && results.length > 0 && (
          <ul className="search-list">
            {results.map((e) => (
              <li key={e.w.id}>
                <button className="search-row" onClick={() => setHelp(e.w)}>
                  <span className="search-emoji" aria-hidden="true">
                    {e.w.emoji}
                  </span>
                  <span className="search-main">
                    <span className="search-word ko">{e.w.ko}</span>
                    <span className="search-pron ed-pron">{EDITION === 'lo' ? laoHangul(e.w.ko) : e.w.rom}</span>
                  </span>
                  <span className="search-side">
                    <span className="search-mean">{e.w.lo}</span>
                    <span className="search-unit note">{e.unit}</span>
                  </span>
                  <span className="search-q" aria-hidden="true">
                    ?
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {query && results.length === 0 && (
          <div className="panel search-none">
            <p>
              <b>「{query}」</b> 은(는) 아직 앱 단어장에 없어요.
            </p>
            <button className="btn btn-pink btn-block" onClick={() => setAsk(query)}>
              ❓ 이 말 물어보기
            </button>
            <p className="note">운영자에게 바로 전달돼요. 뜻 · 쓰는 법을 확인해서 단어장에 넣을게요.</p>
          </div>
        )}

        {sents.length > 0 && (
          <section className="search-sents">
            <h3 className="h3">💬 「{target}」 이(가) 들어간 문장</h3>
            {sents.map((s) => {
              const toks = laoTokens(s.text)
              return (
                <div key={s.text} className="wh-ex-item search-sent">
                  <div className="wh-ex-line">
                    <p className={toks ? 'wh-ex-ko ko lw-line' : 'wh-ex-ko ko'}>{toks ? laoLine(s.text, toks, target) : s.text}</p>
                    <button className="round-btn sm" onClick={() => speakText(s.text, 'ko')} aria-label="듣기">
                      <Icon name="speaker" size={16} />
                    </button>
                  </div>
                  {toks && <GlossRow toks={toks} />}
                  <p className="wh-ex-tr">{toks ? colorTranslation(s.tr, toks) : s.tr}</p>
                </div>
              )
            })}
          </section>
        )}

        {query && results.length > 0 && (
          <button className="btn btn-soft btn-block search-ask" onClick={() => setAsk(query)}>
            ❓ 찾는 뜻이 아니에요 · 물어보기
          </button>
        )}
        {!query && <p className="note search-hint">라오어로 쓰거나, 한국어 뜻(예: 약국)이나 한글 발음(예: 컵짜이)으로 찾아도 돼요. 단어를 누르면 뜻 · 예문 · 출처가 나와요.</p>}
      </div>
      {help && <WordHelp word={help} onClose={() => setHelp(null)} />}
      {ask !== null && <FeedbackSheet preset={`❓ 단어 질문: 「${ask}」 — 뜻 · 쓰는 법이 궁금해요.`} onClose={() => setAsk(null)} />}
    </div>
  )
}
