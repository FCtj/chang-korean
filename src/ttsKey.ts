// 미리 만든 원어민 소리 파일 이름: 읽을 글자 → 16자리 해시 (앱과 tools/tts/gen-lao.mjs 가 같이 씀)
// 단어 id 가 아니라 글자로 만들어서, 같은 말은 어느 단원에 있어도 같은 파일 · 단원이 바뀌어도 그대로
export function ttsKey(text: string): string {
  const s = text.normalize('NFC').trim()
  // FNV-1a 32비트 두 개 (서로 다른 시작값) → 64비트
  let a = 0x811c9dc5
  let b = 0x01000193 ^ 0x5bd1e995
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = Math.imul(b ^ c, 0x01000193 + 0x2c9277b5) >>> 0
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')
}

/** 라오어판에서 소리 내어 읽을 글자 (앱 speechOf 와 같은 규칙: 물결표 ～ · 괄호 메모 빼고 / 는 쉼표) */
export function loSpeech(text: string): string {
  return text.replace(/[～〜]/g, '').replace(/\s*\([^)]*\)/g, '').replace(/\//g, ', ').trim() || text
}
