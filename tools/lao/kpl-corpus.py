# 라오스 국영 통신사 KPL(ຂປລ, kpl.gov.la — 정보문화관광부) 기사 모으기 → 라오스 정부 공식 글에서 실제로 쓰는 말
# 사용: 저장소 루트에서 python3 tools/lao/kpl-corpus.py 6000   (최신 기사 번호부터 6000개 번호를 훑음)
#   나눠서 함께 돌리기: python3 tools/lao/kpl-corpus.py 3000 109000 b   (109000 번부터 3000개, 결과는 kpl-lo-b.jsonl …)
#   라오어 · 영어 기사가 같은 번호 줄을 씀 → 한 번 받아서 말에 따라 나눔
#   결과: tools/_work/sources/gov/kpl-lo.jsonl · kpl-en.jsonl  {id, date, title, text}  — 기사 본문은 저장소에 넣지 않음
#   앱에는 낱말마다 '몇 건에 나왔는지 + 기사 제목 · 날짜 · 주소' 만 넣음 (tools/lao/build-gov.mjs)
# 천천히(1초에 한 번쯤) · 이미 받은 id 는 건너뜀 · 최신 기사 id 에서 아래로
import html, json, os, re, subprocess, sys, time

SCAN = int(sys.argv[1]) if len(sys.argv) > 1 else 6000
START = int(sys.argv[2]) if len(sys.argv) > 2 else 0
TAG = f'-{sys.argv[3]}' if len(sys.argv) > 3 else ''
D = 'tools/_work/sources/gov'
os.makedirs(D, exist_ok=True)
BASE = 'https://kpl.gov.la/'
LAO = re.compile(r'[\u0e80-\u0eff]')


def get(url):
    for i in range(4):
        r = subprocess.run(['curl', '-sS', '-L', '--max-time', '40', '-A', 'Mozilla/5.0 (study-vocabulary research)', url], capture_output=True)
        if r.returncode == 0 and len(r.stdout) > 3000:
            return r.stdout.decode('utf-8', 'replace')
        time.sleep(3 * (i + 1))
    return ''


def parse(s):
    t = re.search(r'<title>(.*?)</title>', s, re.S)
    title = html.unescape(re.sub(r'\s+', ' ', t.group(1))).strip() if t else ''
    m = re.search(r'(\d{1,2})/(\d{1,2})/(20\d\d)', s)
    date = f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else ''
    ps = [html.unescape(re.sub(r'<[^>]+>', '', p)).strip() for p in re.findall(r'<p[^>]*>(.*?)</p>', s, re.S)]
    ps = [re.sub(r'\s+', ' ', p) for p in ps if len(p) > 40]
    return title, date, '\n'.join(ps)


have = set()
for f in sorted(os.listdir(D)):
    path = f'{D}/{f}'
    if re.match(r'kpl-(lo|en|skip)(-\w+)?\.jsonl$', f):
        for line in open(path, encoding='utf-8'):
            try:
                have.add(json.loads(line)['id'])
            except Exception:
                pass
if START:
    top = START
else:
    home = get(BASE)
    ids = [int(x) for x in re.findall(r'detail\.aspx\?id=(\d+)', home, re.I)]
    if not ids:
        sys.exit('최신 기사 번호를 못 찾음')
    top = max(ids)
print(f'최신 id {top} · 이미 {len(have)}개 · {SCAN}개 번호를 훑음', flush=True)
files = {k: open(f'{D}/kpl-{k}{TAG}.jsonl', 'a', encoding='utf-8') for k in ('lo', 'en', 'skip')}
n = {'lo': 0, 'en': 0, 'skip': 0}
for i in range(top, max(0, top - SCAN), -1):
    if i in have:
        continue
    s = get(f'{BASE}detail.aspx?id={i}')
    time.sleep(0.7)
    title, date, text = parse(s) if s else ('', '', '')
    # 말은 제목으로 가름 (영어 기사 쪽에도 라오어 메뉴 · 바닥글 문단이 섞여 있음)
    lang = 'skip' if not text else 'lo' if LAO.search(title) else 'en' if re.search(r'[A-Za-z]{3}', title) and re.search(r'\b(the|and|of)\b', text) else 'skip'
    rec = {'id': i, 'date': date, 'title': title, 'text': text} if lang != 'skip' else {'id': i}
    files[lang].write(json.dumps(rec, ensure_ascii=False) + '\n')
    files[lang].flush()
    n[lang] += 1
    if sum(n.values()) % 200 == 0:
        print(f"id {i} ({date}) · 라오어 {n['lo']} · 영어 {n['en']} · 없음 {n['skip']}", flush=True)
print(f"끝 — 라오어 {n['lo']} · 영어 {n['en']} · 없음/다른 말 {n['skip']}", flush=True)
