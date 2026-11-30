# 라오스 관보(laoofficialgazette.gov.la, 법무부)의 현행 법령 → 통역사 코스 출처 목록
# 사용: 저장소 루트에서 python3 tools/lao/gazette-sources.py
#   필요: curl, poppler-utils(pdftoppm·pdftotext), tesseract-ocr + tesseract-ocr-lao (apt-get install)
#   결과: tools/_work/sources/penal-pairs.json(.tsv) · drug-titles.json(.tsv)  (저장소에는 넣지 않음)
# 라오어 원문은 스캔이라 글자 인식(OCR) — ຫ/ທ · ຳ · ລ/ຄ/ດ 같은 오류가 있어 tools/lao/check-src-part.mjs 가 근사 비교함
import json, os, re, subprocess, time

D = 'tools/_work/sources'
G = 'https://laoofficialgazette.gov.la/kcfinder/upload/files/'
LAWS = {
    # 형법전 (2017 제정 · 2018 시행): 라오어 원문 + 정부 영어본(2020)
    'penal-lo': G + '26%E0%BA%AA%E0%BA%9E%E0%BA%8A2018.pdf',
    'penal-en': G + '1Oct2020_Lao%20Penal%20Code_English%20version.pdf',
    # 약사법 (ຢາ ແລະ ຜະລິດຕະພັນການແພດ, 2025 개정): 라오어 원문
    'drug-lo-2025': G + '85.25.6.2025.pdf',
}
LD = str.maketrans('໐໑໒໓໔໕໖໗໘໙', '0123456789')


def fetch(name, url):
    pdf = f'{D}/{name}.pdf'
    for _ in range(5):  # 관보 서버는 연결이 자주 끊김 → 여러 번
        if subprocess.run(['curl', '-sS', '--max-time', '300', '-o', pdf, url]).returncode == 0 and open(pdf, 'rb').read(4) == b'%PDF':
            return pdf
        time.sleep(6)
    raise SystemExit(f'못 받음: {url}')


def ocr(name):
    out = f'{D}/{name}-ocr.txt'
    if os.path.exists(out):
        return open(out, encoding='utf-8').read()
    os.makedirs(f'{D}/ocr', exist_ok=True)
    subprocess.run(['pdftoppm', '-r', '300', '-png', f'{D}/{name}.pdf', f'{D}/ocr/{name}'], check=True, stderr=subprocess.DEVNULL)
    pages = sorted(f for f in os.listdir(f'{D}/ocr') if f.startswith(name) and f.endswith('.png'))
    text = []
    for p in pages:
        base = f'{D}/ocr/{p[:-4]}'
        subprocess.run(['tesseract', base + '.png', base, '-l', 'lao', '--psm', '4'], check=True, stderr=subprocess.DEVNULL)
        text.append(open(base + '.txt', encoding='utf-8').read())
        os.remove(base + '.png')
    open(out, 'w', encoding='utf-8').write('\n'.join(text))
    return '\n'.join(text)


def lao_titles(text):
    s = text.translate(LD).replace('​', '')
    arts = {}
    for m in re.finditer(r'ມາດຕາ\s*(\d{1,3})\s*[.:]?\s*(\(?[^\n]{2,120})', s):
        n, t = m.group(1), m.group(2).strip()
        if str(int(n)) not in arts and re.search(r'[຀-໿]', t):
            arts[str(int(n))] = t
    return arts


for name, url in LAWS.items():
    if not os.path.exists(f'{D}/{name}.pdf'):
        fetch(name, url)

# 형법전: 영어 조 제목 + 라오어 조 제목(OCR)을 조 번호로 짝
subprocess.run(['pdftotext', '-layout', f'{D}/penal-en.pdf', f'{D}/penal-en.txt'], check=True)
en_text = open(f'{D}/penal-en.txt', encoding='utf-8').read()
en_text = en_text[en_text.index('Role of the Penal Code') - 40:]
en = {}
for m in re.finditer(r'^\s*Article\s+(\d+)\s{2,}(.+?)\s*$', en_text, re.M):
    if m.group(1) not in en and len(m.group(2)) < 120:
        en[m.group(1)] = m.group(2).strip()
lo = lao_titles(ocr('penal-lo'))
pairs = {n: {'en': en.get(n), 'lo_ocr': lo.get(n)} for n in sorted(set(en) | set(lo), key=int)}
json.dump(pairs, open(f'{D}/penal-pairs.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
open(f'{D}/penal-pairs.tsv', 'w').write('article\tenglish_title\tlao_title_ocr\n' + '\n'.join(f"{k}\t{v['en'] or ''}\t{v['lo_ocr'] or ''}" for k, v in pairs.items()))

# 약사법: 라오어 조 제목(OCR)
drug = {n: {'lo_ocr': t} for n, t in lao_titles(ocr('drug-lo-2025')).items()}
json.dump(drug, open(f'{D}/drug-titles.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
open(f'{D}/drug-titles.tsv', 'w').write('article\tlao_title_ocr\n' + '\n'.join(f"{k}\t{v['lo_ocr']}" for k, v in sorted(drug.items(), key=lambda x: int(x[0]))))
print(f'형법전 {len(pairs)}조 (영어·라오어 둘 다 {sum(1 for v in pairs.values() if v["en"] and v["lo_ocr"])}) · 약사법 {len(drug)}조')
