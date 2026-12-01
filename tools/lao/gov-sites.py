# 라오스 국회(na.gov.la) · 재무부(mof.gov.la) 글 모으기 → 라-라 사전의 깨끗한 글자(사람이 입력한 웹 글) 재료
# 사용: 저장소 루트에서 python3 tools/lao/gov-sites.py na   (또는 mof) — 오래 걸림 → setsid nohup … &
#   국회는 쪽이 많아(7천여) 나눠 돌림: python3 tools/lao/gov-sites.py na 0 3 · na 1 3 · na 2 3 (n번째 일꾼 / 모두 몇)
#   na : sitemap(Yoast) 의 글 · 법령 쪽 → gov/na-lo.jsonl {src, url, date, title, text} + 법령 PDF 주소 gov/na-pdf.json
#   mof: news_detail/1 … 최신 번호 → gov/mof-lo.jsonl
#   robots.txt: 두 곳 모두 모든 쪽 허용 (2026-12-01 확인) · 천천히(1초에 한 번쯤) · 이미 받은 주소는 건너뜀
#   쪽마다 라오 글자가 40자 넘는 문단만 (메뉴 · 바닥글처럼 모든 쪽에 같은 문단은 gov-dict.mjs 가 뺌). 저장소에는 넣지 않음
import html, json, os, re, subprocess, sys, time

D = 'tools/_work/sources/gov'
os.makedirs(D, exist_ok=True)
LAO = re.compile(r'[຀-໿]')
SITE = sys.argv[1] if len(sys.argv) > 1 else 'na'
PART = int(sys.argv[2]) if len(sys.argv) > 2 else 0
PARTS = int(sys.argv[3]) if len(sys.argv) > 3 else 1


def get(url, minlen=2000):
    for i in range(4):
        r = subprocess.run(['curl', '-sS', '-L', '--max-time', '60', '-A', 'Mozilla/5.0 (vocabulary research)', url], capture_output=True)
        if r.returncode == 0 and len(r.stdout) > minlen:
            return r.stdout.decode('utf-8', 'replace')
        time.sleep(4 * (i + 1))
    return ''


def paragraphs(s):
    s = re.sub(r'<(script|style|nav|footer|header)[^>]*>.*?</\1>', ' ', s, flags=re.S | re.I)
    blocks = re.split(r'<(?:p|div|li|h[1-6]|br|td)[^>]*>', s)
    out = []
    for b in blocks:
        t = html.unescape(re.sub(r'<[^>]+>', ' ', b))
        t = re.sub(r'\s+', ' ', t).strip()
        if len(LAO.findall(t)) >= 40 and t not in out:
            out.append(t)
    return out


def meta(s, prop):
    m = re.search(rf'<meta[^>]+(?:property|name)="{prop}"[^>]+content="([^"]*)"', s)
    return html.unescape(m.group(1)) if m else ''


def title_of(s):
    t = meta(s, 'og:title') or (re.search(r'<title>(.*?)</title>', s, re.S) or [None, ''])[1]
    return re.sub(r'\s+', ' ', html.unescape(t)).split(' – ')[0].split(' - ')[0].strip()


out_path = f'{D}/{SITE}-lo.jsonl' if PARTS == 1 else f'{D}/{SITE}-lo-{PART}.jsonl'
have = set()
for f in os.listdir(D):
    if re.match(rf'{SITE}-lo(-\d+)?\.jsonl$', f):
        for line in open(f'{D}/{f}', encoding='utf-8'):
            try:
                have.add(json.loads(line)['url'])
            except Exception:
                pass
out = open(out_path, 'a', encoding='utf-8')
n = 0


def save(url, s, date=''):
    global n
    ps = paragraphs(s)
    if not ps:
        return
    rec = {'src': SITE, 'url': url, 'date': date, 'title': title_of(s), 'text': '\n'.join(ps)}
    out.write(json.dumps(rec, ensure_ascii=False) + '\n')
    out.flush()
    n += 1
    if n % 50 == 0:
        print(time.strftime('%H:%M:%S'), f'{SITE}: {n}쪽 · 마지막 {url[:80]}', flush=True)


if SITE == 'na':
    idx = get('https://na.gov.la/sitemap_index.xml', 200)
    maps = [m for m in re.findall(r'<loc>([^<]+)</loc>', idx) if re.search(r'/(post|legal|page|newspapers)-sitemap\d*\.xml$', m)]
    urls = []
    for m in maps:
        urls += re.findall(r'<loc>([^<]+)</loc>', get(m, 200))
        time.sleep(1)
    print(f'na: 쪽 {len(urls)}개 · 이미 {len(have)}', flush=True)
    pdfs = {}
    urls = [u for i, u in enumerate(urls) if i % PARTS == PART]
    pdf_path = f'{D}/na-pdf.json' if PARTS == 1 else f'{D}/na-pdf-{PART}.json'
    if os.path.exists(pdf_path):
        pdfs = json.load(open(pdf_path, encoding='utf-8'))
    for u in urls:
        if u in have or re.search(r'\.(jpg|png|pdf)$', u, re.I):
            continue
        s = get(u)
        time.sleep(1)
        if not s:
            continue
        date = (meta(s, 'article:published_time') or '')[:10]
        save(u, s, date)
        # 법령 쪽의 PDF (라오어 법률 원문)
        for p in re.findall(r'href="(https?://na\.gov\.la/wp-content/uploads/[^"]+?\.pdf)"', s, re.I):
            pdfs.setdefault(p, {'page': u, 'title': title_of(s), 'date': date})
        if n % 25 == 0:
            json.dump(pdfs, open(pdf_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(pdfs, open(pdf_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'na 끝 — 글 {n}쪽 · 법령 PDF {len(pdfs)}개', flush=True)
else:
    home = get('https://mof.gov.la/news', 2000)
    top = max([int(x) for x in re.findall(r'news_detail/(\d+)', home)] or [800])
    print(f'mof: 최신 번호 {top} · 이미 {len(have)}', flush=True)
    for i in range(top + 20, 0, -1):
        u = f'https://mof.gov.la/news_detail/{i}'
        if u in have:
            continue
        s = get(u)
        time.sleep(1)
        if not s:
            continue
        m = re.search(r'(\d{1,2})[/-](\d{1,2})[/-](20\d\d)', s)
        date = f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else ''
        save(u, s, date)
    print(f'mof 끝 — 글 {n}쪽', flush=True)
