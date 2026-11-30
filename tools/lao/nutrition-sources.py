# 라오스 보건부 「영양 용어 사전」(Nutrition Dictionary / ຄຳສັບໂພຊະນາການ, 2023, 국가영양센터 · Purdue ANRCB, SUN CSA Laos 배포)
# → 통역사 코스(의료) 출처 'NUT:p<쪽>'
# 사용: 저장소 루트에서 python3 tools/lao/nutrition-sources.py
#   필요: curl, poppler-utils, tesseract-ocr + tesseract-ocr-lao (PDF 가 그림이라 글자 인식)
#   결과: tools/_work/sources/nutrition.json  {쪽: {lo: [라오어 줄], en: [영어 줄]}} · nutrition.txt (사람이 읽기)
#   쪽 = 책에 찍힌 쪽 = PDF 쪽 - 3 (저장소에는 넣지 않음). 쪽마다 라오어 단(낱말 + 풀이) · 영어 단(같은 순서)
import json, os, re, subprocess, sys

D = 'tools/_work/sources/nut'
URL = 'https://suncsalaos.org/document/nutrition-glossary-2023/'
os.makedirs(f'{D}/ocr', exist_ok=True)
pdf = f'{D}/nutrition-2023.pdf'
if not os.path.exists(pdf):
    # 내려받기 링크(?wpdmdl=…&refresh=…)는 문서 쪽에서 매번 새로 나옴
    page = subprocess.run(['curl', '-sS', '-L', '--max-time', '60', URL], capture_output=True, text=True).stdout
    m = re.search(r'(https://suncsalaos\.org/document/nutrition-glossary-2023/\?wpdmdl=\d+(?:&(?:amp;)?refresh=[0-9a-f]+)?)', page)
    if not m:
        sys.exit('내려받기 링크를 못 찾음 — ' + URL)
    subprocess.run(['curl', '-sS', '-L', '--max-time', '900', '-o', pdf, m.group(1).replace('&amp;', '&')], check=True)
LAO = re.compile(r'[\u0e80-\u0eff]')
pages = {}
for p in range(11, 79):  # 라오어 → 영어 부분 (PDF 11~78쪽)
    txt = f'{D}/ocr/p-{p:03d}.txt'
    if not os.path.exists(txt):
        subprocess.run(['pdftoppm', '-r', '300', '-png', '-f', str(p), '-l', str(p), pdf, f'{D}/ocr/p'], check=True)
        subprocess.run(['tesseract', f'{D}/ocr/p-{p:03d}.png', txt[:-4], '-l', 'lao+eng', '--psm', '4'], check=True, stderr=subprocess.DEVNULL, env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
        os.remove(f'{D}/ocr/p-{p:03d}.png')
    s = open(txt, encoding='utf-8').read()
    # 쪽마다 라오어 단(낱말 + 풀이) 다음에 영어 단 — 검사는 라오어 줄, 사람이 볼 때는 영어 단도
    pages[str(p - 3)] = {'lo': [l.strip() for l in s.split('\n') if LAO.search(l)], 'en': [l.strip() for l in s.split('\n') if l.strip() and not LAO.search(l)]}
json.dump(pages, open('tools/_work/sources/nutrition.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
with open('tools/_work/sources/nutrition.txt', 'w', encoding='utf-8') as f:
    for k, v in pages.items():
        f.write(f'=== p.{k}\n' + '\n'.join(v['lo']) + '\n--- English\n' + '\n'.join(v['en']) + '\n')
print(f'{len(pages)}쪽 (책 쪽 {min(map(int, pages))}~{max(map(int, pages))}) · 라오어 줄 {sum(len(v["lo"]) for v in pages.values())}')
