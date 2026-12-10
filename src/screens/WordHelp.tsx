// '?' 설명 창: 단어 · 발음 · 뜻 + 예문(한국어 · 발음 · 내 언어) + 사용 팁
import { IS_KO } from '../edition'
import { useApp } from '../ctx'
import { translation, type Native, type Word } from '../data/words'
import { useExample } from '../examples'
import { ED_LALA, ED_LALA_LAWS, ED_SRC } from '../data/tracks'
import { laoNormalize } from '../lao'
import { colorTranslation, GlossRow, laoLine, laoTokens } from '../laoSentence'
import { koAlign, koAlignLine, koAlignTr, KoAlignRow, PosLegend } from '../koSentence'
import type { ExampleLine } from '../data/example-types'
import { localPron } from '../pron'
import { useStore } from '../store'
import { speakText, speakWord } from '../audio'
import { Icon, LoHan, Pron } from '../ui'
import { useState } from 'react'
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

/** 라오스어판: 라-라 사전 — 라오스 법이 정한 뜻(라오어로) · 정부 누리집(KPL · 국회 · 재무부) 글 속 쓰임 (tools/lao/build-lala.mjs) */
function LalaBox({ term }: { term: string }) {
  const [all, setAll] = useState(false)
  const e = ED_LALA[laoNormalize(term)]
  if (!e) return null
  const defs = e.d ?? []
  return (
    <div className="wh-lala">
      <span className="wh-label">📖 라-라 사전 · 정부 공문서 속 뜻</span>
      {(all ? defs : defs.slice(0, 1)).map(([d, li, art], i) => {
        const law = ED_LALA_LAWS[li]
        return (
          <div key={i} className="lala-def">
            <p className="lala-text ko" lang="lo">
              {d}
              <LoHan term={d} />
            </p>
            <p className="lala-src">
              ⚖️ {law?.[0]} 제{art}조{law?.[1] ? ` · ${law[1]}` : ''} ·{' '}
              <a href={law?.[2]} target="_blank" rel="noopener noreferrer">
                관보 원문
              </a>
            </p>
          </div>
        )
      })}
      {defs.length > 1 && !all && (
        <button className="link-btn" onClick={() => setAll(true)}>
          다른 법이 정한 뜻 {defs.length - 1}개 더 보기
        </button>
      )}
      <p className="lala-use">
        📰 라오스 정부 글 {e.k}쪽{e.s ? ` (국영 통신사 KPL ${e.s[0]} · 국회 ${e.s[1]} · 재무부 ${e.s[2]})` : ''} · 관보 법률 {e.l}건에 나와요
      </p>
      {e.x && (
        <div className="lala-ex">
          <p className="ko" lang="lo">
            {e.x[0]}
            <LoHan term={e.x[0]} />
          </p>
          <p className="lala-src">
            — {e.x[1]} ({e.x[2]}) ·{' '}
            <a href={e.x[3]} target="_blank" rel="noopener noreferrer">
              원문 보기
            </a>
          </p>
        </div>
      )}
      <p className="lala-note">관보 법령은 스캔 글자를 읽은 것이라 철자가 조금 틀릴 수 있어요 — 원문으로 확인</p>
    </div>
  )
}

function PhraseParts({ text, tr }: { text: string; tr: string }) {
  const toks = laoTokens(text)
  if (!toks) return null
  return (
    <div className="wh-ex">
      <span className="wh-label">🧩 낱말 풀이</span>
      <p className="wh-ex-ko ko lw-line">{laoLine(text, toks)}</p>
      <GlossRow toks={toks} />
      <p className="wh-ex-tr">{colorTranslation(tr, toks)}</p>
    </div>
  )
}

/** 한국어판 상황 문장: 어절마다 품사 색 · 번호 ↔ 내 언어 번역 속 같은 뜻 (src/data/ko-align.ts) */
function KoPhraseParts({ text, tr, n }: { text: string; tr: string; n: Native }) {
  const { t } = useApp()
  const toks = koAlign(text, n)
  if (!toks) return null
  return (
    <div className="wh-ex ka-box">
      <span className="wh-label">{t('partsTitle')}</span>
      <p className="wh-ex-ko ko ka-line">{koAlignLine(text, toks)}</p>
      <KoAlignRow toks={toks} n={n} />
      <p className={`wh-ex-tr ka-line nf-${n}`}>{koAlignTr(tr, toks)}</p>
      <PosLegend toks={toks} t={t} />
    </div>
  )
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
        {/* 라오스어판: 정부 공문서 속 뜻 · 쓰임 (라-라 사전) */}
        {!IS_KO && <LalaBox term={word.ko} />}
        {/* 라오스어판 상황 문장: 낱말 풀이 (낱말 · 발음 · 뜻 같은 색) */}
        {word.kind === 'phrase' && !IS_KO && <PhraseParts text={word.ko} tr={translation(word)} />}
        {/* 한국어판 상황 문장: 낱말 풀이 (품사 색 · 번호 = 번역 속 같은 뜻) */}
        {word.kind === 'phrase' && IS_KO && <KoPhraseParts text={word.ko} tr={translation(word)} n={n} />}
        {word.kind !== 'phrase' && (
          <div className="wh-ex">
            <span className="wh-label">💬 {t('exampleLabel')}</span>
            {entry ? (
              // 예문 ① (+ 있으면 ②③): 문장 · 발음 · 내 언어
              [{ ex: entry.ex, rom: entry.rom, tr: exTr }, ...(entry.more ?? []).map((m) => ({ ex: m.ex, rom: m.rom, tr: lineTr(m) }))].map((x, i) => {
                // 라오스어판: 낱말마다 색 (라오어 ↔ 한글 발음 같은 색)
                const toks = IS_KO ? null : laoTokens(x.ex)
                return (
                <div key={i} className={i ? 'wh-ex-item more' : 'wh-ex-item'}>
                  <div className="wh-ex-line">
                    {entry.more?.length ? <span className="wh-ex-no num" aria-hidden="true">{i + 1}</span> : null}
                    <p className={toks ? 'wh-ex-ko ko lw-line' : 'wh-ex-ko ko'}>{toks ? laoLine(x.ex, toks, word.ko) : highlight(x.ex, word.ko)}</p>
                    <button className="round-btn sm" onClick={() => speakText(x.ex, 'ko')} aria-label={t('speak')}>
                      <Icon name="speaker" size={16} />
                    </button>
                  </div>
                  {IS_KO ? <span className={`wh-ex-rom nf-${n}`}>{localPron(x.ex, n)}</span> : toks ? <GlossRow toks={toks} /> : x.rom ? <span className="wh-ex-rom ed-pron">{x.rom}</span> : null}
                  <p className={`wh-ex-tr nf-${n}`}>{toks ? colorTranslation(x.tr, toks) : x.tr}</p>
                  {/* 실제 문장: Tatoeba 출처 (CC BY 2.0 FR) */}
                  {i === 0 && entry.src ? (
                    <a className="wh-ex-src" href={`https://tatoeba.org/sentences/show/${entry.src}`} target="_blank" rel="noopener noreferrer">
                      📚 Tatoeba #{entry.src}
                    </a>
                  ) : null}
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
