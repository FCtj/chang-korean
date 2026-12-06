# 라오스 정부 누리집 '새 글만' 받기 (하루 3번 자동 업데이트 — tools/lao/gov-daily.sh 가 부름)
# 사용: 저장소 루트에서 python3 tools/lao/gov-new.py
#   KPL 국영 통신사(kpl.gov.la) · 재무부(mof.gov.la): 지난번에 받은 번호 다음부터 최신 번호까지
#   국회(na.gov.la): sitemap 의 lastmod 가 지난번 시각 뒤인 글 · 법령 쪽
#   어디까지 받았는지: tools/lao/lala/daily-state.json (저장소 — 번호 · 시각만)
#   받은 글: tools/_work/sources/gov/{kpl,na,mof}-lo-daily.jsonl (쌓아 둠, gov-dict.mjs 전체 다시 만들기에도 쓰임)
#            + 이번에 받은 글만 tools/_work/sources/gov/new-pages.jsonl  — 기사 본문은 저장소에 넣지 않음
# 천천히(1초에 한 번쯤) · robots.txt 세 곳 모두 허용 (2026-12-01 확인) · 한 번에 곳마다 최대 MAX 쪽
import html, json, os, re, subprocess, sys, time
from datetime import datetime, timezone

D = 'tools/_work/sources/gov'
STATE = 'tools/lao/lala/daily-state.json'
MAX = 300
os.makedirs(D, exist_ok=True)
LAO = re.compile(r'[຀-໿]')
UA = 'Mozilla/5.0 (vocabulary research)'


def get(url, minlen=2000):
    for i in range(3):
        r = subprocess.run(['curl', '-sS', '-L', '--max-time', '40', '-A', UA, url], capture_output=True)
        if r.returncode == 0 and len(r.stdout) > minlen:
            return r.stdout.decode('utf-8', 'replace')
        time.sleep(3 * (i + 1))
    return ''


def paragraphs(s):
    s = re.sub(r'<(script|style|nav|footer|header)[^>]*>.*?</\1>', ' ', s, flags=re.S | re.I)
    out = []
    for b in re.split(r'<(?:p|div|li|h[1-6]|br|td)[^>]*>', s):
        t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', b))).strip()
        if len(LAO.findall(t)) >= 40 and t not in out:
            out.append(t)
    return out


def meta(s, prop):
    m = re.search(rf'<meta[^>]+(?:property|name)="{prop}"[^>]+content="([^"]*)"', s)
    return html.unescape(m.group(1)) if m else ''


def title_of(s):
    t = meta(s, 'og:title') or (re.search(r'<title>(.*?)</title>', s, re.S) or [None, ''])[1]
    return re.sub(r'\s+', ' ', html.unescape(t)).split(' – ')[0].split(' - ')[0].strip()


def kpl_parse(s):
    t = re.search(r'<title>(.*?)</title>', s, re.S)
    title = html.unescape(re.sub(r'\s+', ' ', t.group(1))).strip() if t else ''
    m = re.search(r'(\d{1,2})/(\d{1,2})/(20\d\d)', s)
    date = f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else ''
    ps = [html.unescape(re.sub(r'<[^>]+>', '', p)).strip() for p in re.findall(r'<p[^>]*>(.*?)</p>', s, re.S)]
    ps = [re.sub(r'\s+', ' ', p) for p in ps if len(p) > 40]
    return title, date, '\n'.join(ps)


state = json.load(open(STATE, encoding='utf-8'))
new = open(f'{D}/new-pages.jsonl', 'w', encoding='utf-8')
keep = {k: open(f'{D}/{k}-lo-daily.jsonl', 'a', encoding='utf-8') for k in ('kpl', 'na', 'mof')}
count = {'kpl': 0, 'na': 0, 'mof': 0}


def save(src, rec):
    rec = {'src': src, **rec}
    for f in (new, keep[src]):
        f.write(json.dumps(rec, ensure_ascii=False) + '\n')
        f.flush()
    count[src] += 1


# ── KPL: 지난 번호 다음부터 최신까지 (라오어 · 영어 기사가 같은 번호 줄 — 제목이 라오어인 것만)
home = get('https://kpl.gov.la/')
ids = [int(x) for x in re.findall(r'detail\.aspx\?id=(\d+)', home, re.I)]
if ids:
    top = max(ids)
    last = state['kplLast']
    for i in range(last + 1, min(top, last + MAX) + 1):
        s = get(f'https://kpl.gov.la/detail.aspx?id={i}', 3000)
        time.sleep(0.8)
        title, date, text = kpl_parse(s) if s else ('', '', '')
        if text and LAO.search(title) and len(text) >= 200:
            save('kpl', {'id': i, 'url': f'https://kpl.gov.la/detail.aspx?id={i}', 'date': date, 'title': title, 'text': text})
        state['kplLast'] = i
else:
    print('KPL: 최신 기사 번호를 못 찾음 (이번에는 건너뜀)', file=sys.stderr)

# ── 재무부: news_detail/<번호> — 지난 번호 다음부터 (빈 번호가 있어 최신 번호 + 5 까지)
home = get('https://mof.gov.la/news')
ids = [int(x) for x in re.findall(r'news_detail/(\d+)', home)]
if ids:
    top = max(ids)
    last = state['mofLast']
    for i in range(last + 1, min(top, last + MAX) + 1):
        u = f'https://mof.gov.la/news_detail/{i}'
        s = get(u)
        time.sleep(1)
        if s:
            ps = paragraphs(s)
            m = re.search(r'(\d{1,2})[/-](\d{1,2})[/-](20\d\d)', s)
            date = f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else ''
            if ps:
                save('mof', {'url': u, 'date': date, 'title': title_of(s), 'text': '\n'.join(ps)})
        state['mofLast'] = i
else:
    print('재무부: 최신 번호를 못 찾음 (이번에는 건너뜀)', file=sys.stderr)

# ── 국회: sitemap 의 lastmod 가 지난번 시각 뒤인 글
idx = get('https://na.gov.la/sitemap_index.xml', 200)
since = state['naSince']
# 바뀐 게 있는 sitemap 만 (sitemap 마다 lastmod)
maps = [m for m, mod in re.findall(r'<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>', idx) if re.search(r'/(post|legal|newspapers)-sitemap\d*\.xml$', m) and mod > since]
fresh = []
newest = since
for m in maps:
    x = get(m, 200)
    time.sleep(1)
    for u, mod in re.findall(r'<url>\s*<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>', x):
        if mod > since and 'lang=en' not in u and not re.search(r'\.(jpg|png|pdf)$', u, re.I):
            fresh.append((mod, u))
            newest = max(newest, mod)
for mod, u in sorted(fresh)[:MAX]:
    s = get(u)
    time.sleep(1)
    if not s:
        continue
    ps = paragraphs(s)
    if ps:
        save('na', {'url': u, 'date': (meta(s, 'article:published_time') or mod)[:10], 'title': title_of(s), 'text': '\n'.join(ps)})
if idx:
    state['naSince'] = sorted(fresh)[:MAX][-1][0] if len(fresh) > MAX else newest

state['lastRun'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(STATE, 'a').write('\n')
print(f"새 글 — KPL {count['kpl']} · 국회 {count['na']} · 재무부 {count['mof']}")
