# 라오스 관보(laoofficialgazette.gov.la) '현행' 법령 목록 모으기 → tools/_work/sources/gazette-list.json
# 사용: 저장소 루트에서 python3 tools/lao/gazette-list.py [종류 번호 …]   (기본: 13 헌법 · 6 · 16 법률 · 1 민법전 · 10 형법전 · 3 시행령)
#   목록 화면은 한 쪽에 10건 · '&Document_page=N' 으로 넘김 (예전 gazette-laws.json 은 같은 쪽만 여러 번 받아서 12건뿐이었음)
#   [{lt, title, agency, issued, effective, kind, pdf: [라오어 PDF, 영어 PDF …]}] — PDF 주소로 겹침을 뺌
import html, json, os, re, subprocess, sys, time

G = 'https://laoofficialgazette.gov.la/'
D = 'tools/_work/sources'
TYPES = [int(x) for x in sys.argv[1:]] or [13, 6, 16, 1, 10, 3]


def get(url):
    for i in range(8):  # 관보 서버는 연결이 자주 끊김
        r = subprocess.run(['curl', '-sS', '--max-time', '90', '-A', 'Mozilla/5.0 (vocabulary research)', url], capture_output=True)
        if r.returncode == 0 and len(r.stdout) > 5000:
            return r.stdout.decode('utf-8', 'replace')
        time.sleep(6 + 4 * i)
    return ''


def rows(s):
    out = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', s, re.S):
        pdfs = re.findall(r'(kcfinder/upload/files/[^"\'<>]+?\.pdf)', tr, re.I)
        if not pdfs:
            continue
        cells = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', c))).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
        cells = [c for c in cells if c and c != 'ເບິ່ງ']
        if not cells:
            continue
        out.append({'title': cells[0], 'agency': cells[1] if len(cells) > 1 else '', 'issued': cells[2] if len(cells) > 2 else '', 'effective': cells[3] if len(cells) > 3 else '', 'kind': cells[4] if len(cells) > 4 else '', 'pdf': list(dict.fromkeys(html.unescape(p) for p in pdfs))})
    return out


path = f'{D}/gazette-list.json'
have = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else []
seen = {x['pdf'][0] for x in have}
for lt in TYPES:
    page = 1
    last = None
    while True:
        s = get(f'{G}index.php?r=site/list&legaltype={lt}&old=0&Document_page={page}')
        rs = rows(s)
        sig = tuple(r['pdf'][0] for r in rs)
        if not rs or sig == last:
            break
        new = 0
        for r in rs:
            if r['pdf'][0] in seen:
                continue
            seen.add(r['pdf'][0])
            have.append({'lt': lt, **r})
            new += 1
        print(f'종류 {lt} · {page}쪽 · {len(rs)}건 (새 {new}) · 모두 {len(have)}', flush=True)
        last = sig
        pages = [int(x) for x in re.findall(r'Document_page=(\d+)', s)]
        if page >= max(pages or [page]):
            break
        page += 1
        time.sleep(2)
    json.dump(have, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'끝 — {len(have)}건 → {path}')
