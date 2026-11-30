# tools/_work/sources/*.txt (pdftotext 결과) → 단어 목록 json · tsv (tools/lao/check-src-part.mjs 가 씀)
# 사용: 저장소 루트에서 python3 tools/lao/extract-sources.py
import json, re
D = 'tools/_work/sources'
# ① 고용허가제 표준교재 라오스어판 어휘 색인: '한국어 라오어 쪽' 두 칸
pairs = []
pat = re.compile(r'([가-힣][가-힣A-Za-z0-9\s()·~,/\-]*?)\s+([຀-໿][຀-໿\s,()/\.\-]*?)\s+(\d{1,3})(?=\s|$)')
for book in ('1', '2'):
    lines = open(f'{D}/eps-lao-{book}.txt', encoding='utf-8').read().replace('​', '').split('\n')
    idx = [i for i, l in enumerate(lines) if '어휘 색인' in l and i > len(lines) * 0.8]
    for l in lines[idx[0] - 400:]:
        for m in pat.finditer(l):
            ko = m.group(1).strip()
            if len(ko) <= 25:
                pairs.append({'book': book, 'ko': ko, 'lo': re.sub(r'\s+', ' ', m.group(2).strip()), 'page': int(m.group(3))})
# ② Where There Is No Doctor 라오어판: 'English (ລາວ)'
s = open(f'{D}/hesperian-lo-index.txt', encoding='utf-8').read()
med = [{'en': m.group(2).strip(), 'lo': m.group(3).strip(), 'doctor_word': bool(m.group(1))}
       for m in re.finditer(r'(\*?)([A-Z][A-Za-z\-\' ]{2,40}?)(?: \([a-z ,]+\))? ?\(([຀-໿][຀-໿ ,ໆ\.]*?)\)', s)]
# ③ 한국은행 경제금융용어 700선 찾아보기: '용어 ・・・ 쪽'
b = open(f'{D}/bok-700.txt', encoding='utf-8').read()
bok = []
for m in re.finditer(r'([가-힣A-Za-z][가-힣A-Za-z0-9()\s·/\-]{0,30}?)\s*[・·\.]{3,}\s*(\d{1,3})', b[:60000]):
    t = re.sub(r'\s+', ' ', m.group(1)).strip()
    if t and t not in [x['ko'] for x in bok]:
        bok.append({'ko': t, 'page': int(m.group(2))})
# ④ 워싱턴주 법원 영어-라오어 법률 용어집: 영어 표제어 (스캔 글자 그대로)
wa = []
for l in open(f'{D}/legal-wa-1994.txt', encoding='utf-8', errors='replace').read().split('\n'):
    t = re.split(r'\s{3,}', l.strip())[0]
    if t and not t.startswith('(') and not re.search(r'[0-9@=|\\]', t) and re.fullmatch(r"[a-z][a-z \-'/,\.]{2,45}", t) and t not in wa:
        wa.append(t)
for name, data in [('eps-index', pairs), ('hesperian', med), ('bok700', bok), ('wa-legal', [{'en': t} for t in wa])]:
    json.dump(data, open(f'{D}/{name}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
open(f'{D}/eps-index.tsv', 'w').write('book\tpage\tko\tlo\n' + '\n'.join(f"{x['book']}\t{x['page']}\t{x['ko']}\t{x['lo']}" for x in pairs))
open(f'{D}/hesperian.tsv', 'w').write('en\tlo\n' + '\n'.join(f"{x['en']}\t{x['lo']}" for x in med))
open(f'{D}/bok700.list', 'w').write('\n'.join(x['ko'] for x in bok))
open(f'{D}/wa-legal.list', 'w').write('\n'.join(wa))
print(f'교재 {len(pairs)} · Hesperian {len(med)} · 한국은행 {len(bok)} · 법률 {len(wa)}')
