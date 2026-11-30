// '?' 설명 창: 단어 · 발음 · 뜻 + 예문(한국어 · 발음 · 내 언어) + 사용 팁
import { IS_KO } from '../edition'
import { useApp } from '../ctx'
import { translation, type Word } from '../data/words'
import { useExample } from '../examples'
import { ED_SEG, ED_SRC } from '../data/tracks'
import { laoNormalize, laoWords } from '../lao'
import { ttsKey } from '../ttsKey'
import type { ExampleLine } from '../data/example-types'
import { localPron } from '../pron'
import { useStore } from '../store'
import { speakText, speakWord } from '../audio'
import { Icon, Pron } from '../ui'
import { useState, type ReactNode } from 'react'
import FeedbackSheet from './Feedback'

/** 예문에서 단어(동사·형용사는 '-다' 를 뗀 줄기)를 굵게 */
function highlight(sentence: string, ko: string) {
  const stem = ko.length > 1 && ko.endsWith('다') ? ko.slice(0, -1) : ko.replace(/[?.!]$/, '')
  const at = stem ? sentence.indexOf(stem) : -1
  if (at < 0) return sentence
  return (
    <>
      {sentence.slice(0, at)}
      <mark>{sentence.slice(at, at + stem.length)}</mark>
      {sentence.slice(at + stem.length)}
    </>
  )
}

/** 라오스어판 예문: 낱말마다 색 — 라오어 낱말과 그 한글 발음이 같은 색 (단어는 노란 칠). 낱말 나누기가 없으면 null */
function laoExample(ex: string, term: string): { lo: ReactNode[]; han: ReactNode[] } | null {
  const parts = laoWords(ex, ED_SEG[ttsKey(ex)])
  if (!parts) return null
  const s = laoNormalize(ex)
  const tn = laoNormalize(term)
  const at = tn ? s.indexOf(tn) : -1
  let pos = 0
  let k = 0
  const lo: ReactNode[] = []
  const han: ReactNode[] = []
  parts.forEach((p, i) => {
    const start = pos
    pos += p.t.length
    if (!p.han) {
      lo.push(p.t)
      if (/\d/.test(p.t)) han.push(<span key={i}>{p.t.trim()}</span>)
      return
    }
    const c = `lw-${k++ % 5}`
    const inTerm = at >= 0 && start >= at && pos <= at + tn.length
    lo.push(
      <span key={i} className={c}>
        {inTerm ? <mark>{p.t}</mark> : p.t}
      </span>,
    )
    han.push(
      <span key={i} className={c}>
        {p.han}
      </span>,
    )
  })
  return { lo, han }
}

/** 판 단어의 출처 — 단어 id 't-daily-7-vl-01-03' 의 트랙(daily-7)과 말로 찾음 */
const srcOf = (w: Word): string | undefined => {
  const m = /^t-(daily-\d+)-/.exec(w.roundId ?? '')
  return m ? ED_SRC[`${m[1]}|${w.ko}`] : undefined
}

export default function WordHelp({ word, onClose }: { word: Word; onClose: () => void }) {
  const s = useStore()
  const { t } = useApp()
  const { entry, mn, ar, ready } = useExample(word.ko, word.id)
  const n = s.native
  // 몽골어·아랍어: 예문 파일 안 → 따로 번역한 파일 순서로
  const exTr = !entry ? '' : n === 'mn' ? entry.mn ?? mn?.mn ?? '' : n === 'ar' ? entry.ar ?? ar?.ar ?? '' : entry[n]
  const lineTr = (m: ExampleLine) => (n === 'mn' ? m.mn ?? '' : n === 'ar' ? m.ar ?? '' : m[n])
  const tipTr = n === 'mn' ? entry?.tip?.mn ?? mn?.tip : n === 'ar' ? entry?.tip?.ar ?? ar?.tip : entry?.tip?.[n]
  const [fb, setFb] = useState(false)
  if (fb) return <FeedbackSheet word={word} onClose={() => setFb(false)} />
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet word-help" role="dialog" aria-label={t('wordHelp')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="wh-head">
          <span className="wh-emoji" aria-hidden="true">
            {word.emoji}
          </span>
          <div className="wh-word">
            <span className="wh-ko ko">{word.ko}</span>
            <Pron ko={word.ko} sm />
          </div>
          <button className="round-btn sm" onClick={() => speakWord(word)} aria-label={t('speak')}>
            <Icon name="speaker" size={18} />
          </button>
        </div>
        <div className="wh-row">
          <span className="wh-label">{t('meaningLabel')}</span>
          <span className={`wh-meaning nf-${n}`}>{translation(word)}</span>
        </div>
        {/* 판: 이 말의 출처 (통역사 코스) */}
        {!IS_KO && srcOf(word) && <div className="wh-src">📚 출처: {srcOf(word)}</div>}
        {word.kind !== 'phrase' && (
          <div className="wh-ex">
            <span className="wh-label">💬 {t('exampleLabel')}</span>
            {entry ? (
              // 예문 ① (+ 있으면 ②③): 문장 · 발음 · 내 언어
              [{ ex: entry.ex, rom: entry.rom, tr: exTr }, ...(entry.more ?? []).map((m) => ({ ex: m.ex, rom: m.rom, tr: lineTr(m) }))].map((x, i) => {
                // 라오스어판: 낱말마다 색 (라오어 ↔ 한글 발음 같은 색)
                const lw = IS_KO ? null : laoExample(x.ex, word.ko)
                return (
                <div key={i} className={i ? 'wh-ex-item more' : 'wh-ex-item'}>
                  <div className="wh-ex-line">
                    {entry.more?.length ? <span className="wh-ex-no num" aria-hidden="true">{i + 1}</span> : null}
                    <p className={lw ? 'wh-ex-ko ko lw-line' : 'wh-ex-ko ko'}>{lw ? lw.lo : highlight(x.ex, word.ko)}</p>
                    <button className="round-btn sm" onClick={() => speakText(x.ex, 'ko')} aria-label={t('speak')}>
                      <Icon name="speaker" size={16} />
                    </button>
                  </div>
                  {IS_KO ? <span className={`wh-ex-rom nf-${n}`}>{localPron(x.ex, n)}</span> : lw ? <span className="wh-ex-rom ed-pron lw-han">{lw.han}</span> : x.rom ? <span className="wh-ex-rom ed-pron">{x.rom}</span> : null}
                  <p className={`wh-ex-tr nf-${n}`}>{x.tr}</p>
                </div>
                )
              })
            ) : (
              <p className="note">{ready ? t('exampleSoon') : '…'}</p>
            )}
          </div>
        )}
        {tipTr && (
          <div className={`wh-tip nf-${n}`}>
            💡 {tipTr}
          </div>
        )}
        <button className="btn btn-soft btn-block" onClick={onClose}>
          {t('ok')}
        </button>
        <button className="fb-link" onClick={() => setFb(true)}>
          {t('fbOpenWord')}
        </button>
      </section>
    </div>
  )
}
