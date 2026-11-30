# 라오스 관보(laoofficialgazette.gov.la, 법무부)의 현행 경제 법률(+ 약사법) → 통역사 코스(경제 · 의료) 라오어 출처
# 사용: 저장소 루트에서 python3 tools/lao/gazette-econ.py
#   필요: curl, poppler-utils(pdftoppm·pdftotext), tesseract-ocr + tesseract-ocr-lao (apt-get install)
#   결과: tools/_work/sources/laws.json  {코드: {name, lo, year, arts: {조: {title, defs}}}}  (저장소에는 넣지 않음)
#     title = 조 제목(글자 인식), defs = '용어 풀이' 조에서 「… ໝາຍເຖິງ …」 앞의 낱말(법이 직접 뜻을 정한 말)
# 라오어 원문은 스캔이라 글자 인식(OCR) — 조 번호가 잘못 읽히면 앞뒤 순서로 바로잡음
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

D = 'tools/_work/sources'
G = 'https://laoofficialgazette.gov.la/'
# 코드: (한국어 이름, 라오어 이름, 공포 연도, 라오어 PDF 경로, 영어 PDF 경로 또는 None) — 관보 '현행 법률' 목록 (2026-11-30 확인)
LAWS = {
    'inctax': ('라오스 소득세법', 'ກົດໝາຍວ່າດ້ວຍ ອາກອນລາຍໄດ້ (ສະບັບປັບປຸງ)', 2025, 'kcfinder/upload/files/88-25-6-2025_0001.pdf', None),
    'vat': ('라오스 부가가치세법', 'ກົດໝາຍວ່າດ້ວຍ ອາກອນມູນຄ່າເພີ່ມ (ສະບັບປັບປຸງ)', 2024, 'kcfinder/upload/files/ 60.28.6.2024.pdf', None),
    'bol': ('라오스 중앙은행법', 'ກົດໝາຍວ່າດ້ວຍ ທະນາຄານແຫ່ງ ສປປ ລາວ (ສະບັບປັບປຸງ)', 2024, 'kcfinder/upload/files/ 66. 11.12.2024.pdf', None),
    'audit': ('라오스 독립감사법', 'ກົດໝາຍວ່າດ້ວຍ ການກວດສອບອິດສະລະ (ສະບັບປັບປຸງ)', 2024, 'kcfinder/upload/files/73 ສພຊ,11,12,2024.pdf', None),
    'invest': ('라오스 투자진흥법', 'ກົດໝາຍວ່າດ້ວຍ ການສົ່ງເສີມການລົງທຶນ (ສະບັບປັບປຸງ)', 2024, 'kcfinder/upload/files/62 ກົດໝາຍ ວ່າດ້ວຍການສົ່ງເສີມການລົງທຶນ ສະບັບປັບປຸງ 28-06-2024.pdf', None),
    'acct': ('라오스 회계법', 'ກົດໝາຍວ່າດ້ວຍ ການບັນຊີ (ສະບັບປັບປຸງ)', 2023, 'kcfinder/upload/files/46ສພຊ20.11.2023.pdf', None),
    'pay': ('라오스 결제제도법', 'ກົດໝາຍວ່າດ້ວຍ ລະບົບການຊຳລະ (ສະບັບປັບປຸງ)', 2023, 'kcfinder/upload/files/45 ສພຊ20.11.2023.pdf', 'kcfinder/upload/files/20 NOV 2023 - 45 - NA Law On Payment System (Amended).pdf'),
    'bank': ('라오스 상업은행법', 'ກົດໝາຍວ່າດ້ວຍ ທະນາຄານທຸລະກິດ (ສະບັບປັບປຸງ)', 2023, 'kcfinder/upload/files/39ສພຊ1772023.pdf', 'kcfinder/upload/files/17 JUL 2023 - Law on Commercial Banks (Amended) No. 39 - NA.pdf'),
    'ent': ('라오스 기업법', 'ກົດໝາຍວ່າດ້ວຍ ວິສາຫະກິດ (ສະບັບປັບປຸງ)', 2022, 'kcfinder/upload/files/33ສພຊ2022.pdf', 'kcfinder/upload/files/Eng_Enterprise Law_ Final.pdf'),
    'fx': ('라오스 외환관리법', 'ກົດໝາຍວ່າດ້ວຍ ການຄຸ້ມຄອງເງິນຕາຕ່າງປະເທດ (ສະບັບປັບປຸງ)', 2022, 'kcfinder/upload/files/15ສພຊ2022.pdf', 'kcfinder/upload/files/law on foreign exchange management  (Amended) No 15 - NA.pdf'),
    'customs': ('라오스 관세법', 'ກົດໝາຍວ່າດ້ວຍ ພາສີ (ສະບັບປັບປຸງ)', 2020, 'kcfinder/upload/files/81ສພຊ2020.pdf', None),
    'sec': ('라오스 증권법', 'ກົດໝາຍວ່າດ້ວຍ ຫຼັກຊັບ (ສະບັບປັບປຸງ)', 2019, 'kcfinder/upload/files/Securities.pdf', None),
    'bankrupt': ('라오스 기업회생·파산법', 'ກົດໝາຍວ່າດ້ວຍ ການຟື້ນຟູ ແລະ ການລົ້ມລະລາຍຂອງວິສາຫະກິດ (ສະບັບປັບປຸງ)', 2019, 'kcfinder/upload/files/75ສພຊ2019 new.pdf', 'kcfinder/upload/files/Law Rehabilitation and Bankruptcy of Enterprise_promulgated_updated English version.pdf'),
    'ins': ('라오스 보험법', 'ກົດໝາຍວ່າດ້ວຍ ການປະກັນໄພ (ສະບັບປັບປຸງ)', 2019, 'kcfinder/upload/files/78ສພຊ2019.pdf', None),
    'taxadm': ('라오스 조세관리법', 'ກົດໝາຍວ່າດ້ວຍ ການຄຸ້ມຄອງສ່ວຍສາອາກອນ (ສະບັບປັບປຸງ)', 2019, 'kcfinder/upload/files/ກໝ ຄຸ້ມຄອງສ່ວຍສາອາກອນ ປັບປຸງ.pdf', None),
    # 보건 (통역사 코스 의료) — 약사법은 tools/lao/gazette-sources.py 의 DRUG:<조> 와 같은 법. 여기서는 조 번호를 순서로 바로잡고 용어 풀이도 뽑음
    'drug': ('라오스 약사법', 'ກົດໝາຍວ່າດ້ວຍ ຢາ ແລະ ຜະລິດຕະພັນການແພດ (ສະບັບປັບປຸງ)', '2025 개정', 'kcfinder/upload/files/85.25.6.2025.pdf', None),
}
LD = str.maketrans('໐໑໒໓໔໕໖໗໘໙', '0123456789')
os.makedirs(f'{D}/law', exist_ok=True)


def fetch(path, out):
    if os.path.exists(out) and open(out, 'rb').read(4) == b'%PDF':
        return True
    url = G + quote(path)
    for _ in range(8):  # 관보 서버는 연결이 자주 끊김 → 여러 번
        r = subprocess.run(['curl', '-sS', '--max-time', '600', '-o', out, url], capture_output=True)
        if r.returncode == 0 and os.path.exists(out) and open(out, 'rb').read(4) == b'%PDF':
            return True
        time.sleep(8)
    print(f'못 받음: {url}', file=sys.stderr)
    return False


def ocr_page(png):
    base = png[:-4]
    if not os.path.exists(base + '.txt'):
        # 여러 쪽을 함께 돌리므로 tesseract 안의 스레드는 1개로 (아니면 CPU 를 서로 뺏어 수십 배 느려짐)
        subprocess.run(['tesseract', png, base, '-l', 'lao', '--psm', '4'], check=True, stderr=subprocess.DEVNULL, env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
    os.remove(png)
    return base + '.txt'


def ocr(code):
    out = f'{D}/law/{code}-ocr.txt'
    if os.path.exists(out):
        return open(out, encoding='utf-8').read()
    pdf = f'{D}/law/{code}.pdf'
    # 글자가 들어 있는 PDF 면 그대로 (스캔이 아니면)
    t = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True).stdout
    if len(re.findall(r'ມາດຕາ', t)) > 10:
        open(out, 'w', encoding='utf-8').write(t)
        return t
    wd = f'{D}/law/ocr-{code}'
    os.makedirs(wd, exist_ok=True)
    subprocess.run(['pdftoppm', '-r', '300', '-png', pdf, f'{wd}/p'], check=True, stderr=subprocess.DEVNULL)
    pngs = sorted(f'{wd}/{f}' for f in os.listdir(wd) if f.endswith('.png'))
    with ThreadPoolExecutor(os.cpu_count() or 2) as ex:
        txts = list(ex.map(ocr_page, pngs))
    text = '\n'.join(open(f, encoding='utf-8').read() for f in sorted(txts))
    open(out, 'w', encoding='utf-8').write(text)
    return text


def articles(text):
    """조 제목 · 본문 — 본문('ບົດບັນຍັດທົ່ວໄປ' 총칙부터)에서 줄 첫머리의 'ມາດຕາ N' 만.
    공포 법령 · 국회 결의의 '제1조 · 제2조'는 앞에서 거르고, 본문 속 '제N조에 따라'는 번호가 커지는 순서(가장 긴 증가 수열)로 거름.
    개정 법률(ສະບັບປັບປຸງ)은 고친 조만 실리기도 해서 1, 2, 3 … 이 아닐 수 있음. 앞뒤 사이 한 칸이 비면 번호를 채움(글자 인식 오류)"""
    s = text.translate(LD).replace('\u200b', '')
    m0 = re.search(r'ບົດບັນຍັດທົ່?ວໄປ', s)
    start = m0.start() if m0 else 0
    heads = []
    for m in re.finditer(r'^[ \t]*ມາດຕາ[ \t]*(\d{1,3})?[ \t]*[.:]?[ \t]*(.*)$', s[start:], re.M):
        heads.append((int(m.group(1)) if m.group(1) else None, m.group(2).strip(), start + m.start(), start + m.end()))
    nums = [h[0] if h[0] is not None else -1 for h in heads]
    # 가장 긴 증가 수열 (O(n^2), 조 수가 수백이라 충분)
    best = [1] * len(nums)
    prev = [-1] * len(nums)
    for i in range(len(nums)):
        if nums[i] < 1:
            best[i] = 0
            continue
        for j in range(i):
            if 0 < nums[j] < nums[i] and best[j] + 1 > best[i]:
                best[i], prev[i] = best[j] + 1, j
    keep = set()
    i = max(range(len(nums)), key=lambda k: best[k]) if nums else -1
    while i >= 0:
        keep.add(i)
        i = prev[i]
    idx = sorted(keep)
    # 사이에 하나만 빠진 번호(k, ?, k+2)는 그 사이 제목 하나를 k+1 로
    num = {i: nums[i] for i in idx}
    for x, y in zip(idx, idx[1:]):
        if num[y] - num[x] == 2 and y - x == 2:
            num[x + 1] = num[x] + 1
    order = sorted(num)
    arts = {}
    for k, i in enumerate(order):
        end = heads[order[k + 1]][2] if k + 1 < len(order) else len(s)
        arts[num[i]] = {'title': heads[i][1], 'body': s[heads[i][3]:end]}
    return arts


def defs_of(body):
    """'용어 풀이' 조의 「N. 낱말 ໝາຍເຖິງ …」 → 낱말 목록"""
    out = []
    # 글자 인식: ໝາຍເຖິງ → ຫມາຍ / ຫນາຍ / ຫຼາຍ / ຫາຍ ເຖິງ 로도 읽힘
    for m in re.finditer(r'(?:^|\n)[ \t]*\d{1,2}[ \t]*[.)][ \t]*([^\n]{1,80}?)[ \t]*(?:ໝ|ຫມ|ຫນ|ຫຼ|ຫ)າຍ[ \t]*ເຖ[ິີ]ງ', body):
        out.append(m.group(1).strip(' :,'))
    return out


def main():
    only = sys.argv[1:]
    todo = [c for c in LAWS if not only or c in only]
    for c in todo:
        name, lo, year, lo_pdf, en_pdf = LAWS[c]
        fetch(lo_pdf, f'{D}/law/{c}.pdf')
        if en_pdf:
            fetch(en_pdf, f'{D}/law/{c}-en.pdf')
    reg = json.load(open(f'{D}/laws.json', encoding='utf-8')) if os.path.exists(f'{D}/laws.json') else {}
    for c in todo:
        name, lo, year, lo_pdf, en_pdf = LAWS[c]
        if not os.path.exists(f'{D}/law/{c}.pdf'):
            continue
        arts = articles(ocr(c))
        en = {}
        if os.path.exists(f'{D}/law/{c}-en.pdf'):
            et = subprocess.run(['pdftotext', '-layout', f'{D}/law/{c}-en.pdf', '-'], capture_output=True, text=True).stdout
            open(f'{D}/law/{c}-en.txt', 'w').write(et)
            g = re.search(r'General\s+Provision', et, re.I)  # 공포 법령 'Article 1 …' 은 건너뜀
            et = et[g.start():] if g else et
            for m in re.finditer(r'^\s*Article\s+(\d+)\s*[.:]?\s+(?:\(\w+\)\s*)?(.{2,110}?)\s*$', et, re.M):
                en.setdefault(int(m.group(1)), re.sub(r'\s*\.{3,}.*$', '', m.group(2)).strip())  # 차례(…… 1) 꼬리 뺌
        out = {}
        for n, a in arts.items():
            d = defs_of(a['body']) if re.search(r'ອະທິບາຍ|ຄຳສັບ|ຄໍາສັບ|ຄໍາສັບ', a['title']) else []
            out[str(n)] = {'title': a['title'], **({'defs': d} if d else {}), **({'en': en[n]} if n in en else {})}
        reg[c] = {'name': name, 'lo': lo, 'year': year, 'url': G + quote(lo_pdf), 'arts': out}
        nd = sum(len(v.get('defs', [])) for v in out.values())
        print(f'{c} {name} ({year}): {len(out)}조 · 용어 풀이 {nd}개 · 영어 제목 {len(en)}', flush=True)
    json.dump(reg, open(f'{D}/laws.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)


main()
