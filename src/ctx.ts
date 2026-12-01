import { createContext, useContext } from 'react'
import type { Word } from './data/words'
import type { makeT, UiLang } from './i18n'

export type QuizKind = 'practice' | 'listen' | 'exam' | 'promo'

export type Route =
  | { name: 'tabs' }
  | { name: 'round'; roundId: string }
  | { name: 'track'; trackId: string }
  /** 기초 코스 단원 화면 (단어팩 + 계급) */
  | { name: 'basic' }
  /** 설정 칸 화면 (설정 탭 메뉴에서 누름) */
  | { name: 'settings'; section: import('./screens/SettingsScreen').SettingsSection }
  | { name: 'review' }
  | { name: 'community' }
  | { name: 'mock' }
  | { name: 'admin' }
  | { name: 'player'; roundId: string; startChunk: number; review?: boolean; /** 다음 STEP 을 새로 시작할 때 화면을 새로 만들기 위한 값 */ nonce?: number }
  | { name: 'placement' }
  | { name: 'search' }
  | { name: 'photozone'; kind?: 'exam' | 'promo' | 'record' | 'rank'; title?: string; tierNo?: number; rank?: { n: number; points: number; period: 'today' | 'month'; scope: 'country' | 'all'; country?: string } }
  | { name: 'quiz'; kind: QuizKind; words: Word[]; pool: Word[]; roundId?: string; tierNo?: number; label: string }

export type Tab = 'learn' | 'ranking' | 'points' | 'community' | 'rewards' | 'settings'

export interface AppCtx {
  ui: UiLang
  t: ReturnType<typeof makeT>['t']
  tf: ReturnType<typeof makeT>['tf']
  push: (r: Route) => void
  pop: () => void
  replace: (r: Route) => void
  home: (tab?: Tab) => void
  tab: Tab
}

export const Ctx = createContext<AppCtx>(null as unknown as AppCtx)
export const useApp = () => useContext(Ctx)
