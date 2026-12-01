# Chang 이모티콘 글꼴 만들기: tools/emoji/svg/emoji_u*.svg → src/assets/chang-emoji.woff2 + src/chang-emoji.css
# 사용 (저장소 루트): python3 tools/emoji/build.py   — 필요: pip install nanoemoji brotli (+ ninja)
# 색 글꼴 COLRv0 (단색 면을 겹친 것 — 크롬 · 사파리 · 파이어폭스 · 안드로이드 웹뷰 모두). 화면 글자 속 이모티콘이 이 그림으로 바뀌고,
# 단어 카드 그림(--font-word-emoji 쓰는 곳)은 기기 이모티콘 그대로. 그림 규칙 = tools/emoji/STYLE.md
import glob, os, re, shutil, subprocess, sys, tempfile
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
svgs = sorted(glob.glob(os.path.join(ROOT, 'tools/emoji/svg/emoji_u*.svg')))
if not svgs:
    sys.exit('그림이 없어요: tools/emoji/svg/emoji_u*.svg')
work = tempfile.mkdtemp(prefix='chang-emoji-')
cmd = ['nanoemoji', '--color_format', 'glyf_colr_0', '--family', 'ChangEmoji', '--output_file', 'ChangEmoji.ttf',
       '--build_dir', os.path.join(work, 'build'), *svgs]
r = subprocess.run(cmd, cwd=work, capture_output=True, text=True)
ttf = os.path.join(work, 'build', 'ChangEmoji.ttf')
if r.returncode != 0 or not os.path.exists(ttf):
    print(r.stdout[-3000:], r.stderr[-3000:])
    sys.exit('글꼴 만들기 실패')
f = TTFont(ttf)
f.flavor = 'woff2'
os.makedirs(os.path.join(ROOT, 'src/assets'), exist_ok=True)
out = os.path.join(ROOT, 'src/assets/chang-emoji.woff2')
f.save(out)
# unicode-range: 그린 글자 + 이어 붙이는 글자(FE0F 변형 선택자 · 200D ZWJ) — 띄어쓰기 · 숫자 · 영문은 넣지 않음
cps = set()
for p in svgs:
    for h in re.match(r'emoji_u(.+)\.svg', os.path.basename(p)).group(1).split('_'):
        cps.add(int(h, 16))
cps |= {0xFE0F, 0x200D}
rng = ', '.join(f'U+{c:X}' for c in sorted(cps))
css = f"""/* Chang 이모티콘 글꼴 — python3 tools/emoji/build.py 가 만듦 (직접 고치지 말 것). 그림: tools/emoji/svg · 규칙: tools/emoji/STYLE.md */
@font-face {{
  font-family: 'ChangEmoji';
  src: url('./assets/chang-emoji.woff2') format('woff2');
  font-display: swap;
  size-adjust: 112%;
  unicode-range: {rng};
}}
"""
open(os.path.join(ROOT, 'src/chang-emoji.css'), 'w').write(css)
shutil.rmtree(work, ignore_errors=True)
print(f'✓ src/assets/chang-emoji.woff2 ({os.path.getsize(out) // 1024}KB) · 그림 {len(svgs)}개 · 글자 {len(cps)}개')
