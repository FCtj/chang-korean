# 라오스 관보(laoofficialgazette.gov.la, 법무부)의 '현행' 법률 · 민법전 · 형법전 전체 → 글자(OCR) — 라-라 사전(정부가 직접 정한 낱말 뜻)용
# 사용: 저장소 루트에서 python3 tools/lao/gazette-all.py   (오래 걸림 → setsid nohup … &)
#   목록: tools/_work/sources/gazette-list.json (tools/lao/gazette-list.py — 현행 헌법 · 법률 · 민법전 · 형법전 181건, PDF 로 겹침 뺌)
#   결과: tools/_work/sources/law/gz/<번호>-ocr.txt + index.json {번호: {title, agency, issued, pdf, url}}
#   예전에 읽은 글(law/all — 잘못 모은 목록으로 읽던 것)은 PDF 주소가 같으면 다시 읽지 않고 씀
#   이미 읽은 경제 법률(tools/lao/gazette-econ.py, law/<코드>-ocr.txt)은 다시 읽지 않고 그대로 씀
#   다 읽은 PDF · 쪽 그림은 지움(글자만 남김). 저장소에는 넣지 않음 (tools/_work 는 git 밖)
import json, os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

D = 'tools/_work/sources'
OUT = f'{D}/law/gz'
OLD = f'{D}/law/all'
os.makedirs(OUT, exist_ok=True)
G = 'https://laoofficialgazette.gov.la/'
LIST = json.load(open(f'{D}/gazette-list.json', encoding='utf-8'))
# 예전 목록으로 이미 읽은 글: PDF 경로 → 파일
REUSE = {}
if os.path.exists(f'{OLD}/index.json'):
    for k, v in json.load(open(f'{OLD}/index.json', encoding='utf-8')).items():
        if os.path.exists(f'{OLD}/{k}-ocr.txt') and os.path.getsize(f'{OLD}/{k}-ocr.txt') > 2000:
            REUSE[v['pdf']] = f'{OLD}/{k}-ocr.txt'
# 경제 법률은 이미 읽음: PDF 경로 → 코드
ECON = {}
src = open('tools/lao/gazette-econ.py', encoding='utf-8').read()
for code, path in re.findall(r"'(\w+)': \('[^']*', '[^']*', [^,]+, '([^']+\.pdf)'", src):
    ECON[path] = code


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def fetch(path, out):
    if os.path.exists(out) and open(out, 'rb').read(4) == b'%PDF':
        return True
    url = G + quote(path)
    for i in range(10):  # 관보 서버는 연결이 자주 끊김 → 여러 번
        r = subprocess.run(['curl', '-sS', '--max-time', '900', '-A', 'Mozilla/5.0 (vocabulary research)', '-o', out, url], capture_output=True)
        if r.returncode == 0 and os.path.exists(out) and open(out, 'rb').read(4) == b'%PDF':
            return True
        time.sleep(10 + 5 * i)
    log('못 받음', path)
    return False


def ocr_page(png):
    base = png[:-4]
    if not os.path.exists(base + '.txt'):
        # 여러 쪽을 함께 돌리므로 tesseract 안의 스레드는 1개로 (아니면 서로 CPU 를 뺏어 수십 배 느려짐)
        subprocess.run(['tesseract', png, base, '-l', 'lao', '--psm', '4'], stderr=subprocess.DEVNULL, env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
    if os.path.exists(png):
        os.remove(png)
    return base + '.txt'


def read(pdf, out, wd):
    # 글자가 들어 있는 PDF 면 그대로 (스캔이 아니면)
    t = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True).stdout
    if len(re.findall(r'ມາດຕາ', t)) > 10:
        open(out, 'w', encoding='utf-8').write(t)
        return 'text'
    os.makedirs(wd, exist_ok=True)
    subprocess.run(['pdftoppm', '-r', '300', '-png', pdf, f'{wd}/p'], stderr=subprocess.DEVNULL)
    pngs = sorted(f'{wd}/{f}' for f in os.listdir(wd) if f.endswith('.png'))
    with ThreadPoolExecutor(os.cpu_count() or 2) as ex:
        txts = list(ex.map(ocr_page, pngs))
    text = '\n'.join(open(f, encoding='utf-8').read() for f in sorted(txts) if os.path.exists(f))
    open(out, 'w', encoding='utf-8').write(text)
    return f'ocr {len(pngs)}쪽'


index_path = f'{OUT}/index.json'
index = json.load(open(index_path, encoding='utf-8')) if os.path.exists(index_path) else {}
todo = [x for x in LIST if x.get('pdf')]
log(f'법률 {len(todo)}건')
for n, x in enumerate(todo, 1):
    key = f'{n:03d}'
    pdf_path = x['pdf'][0]
    cells = x.get('cells') or []
    index[key] = {'title': x['title'], 'lt': x['lt'], 'agency': x.get('agency') or (cells[0] if cells else ''), 'issued': x.get('issued') or (cells[1] if len(cells) > 1 else ''), 'pdf': pdf_path, 'url': G + quote(pdf_path)}
    out = f'{OUT}/{key}-ocr.txt'
    if pdf_path in REUSE and not os.path.exists(out):
        shutil.copy(REUSE[pdf_path], out)
        index[key]['how'] = 'reuse'
    if pdf_path in ECON and os.path.exists(f'{D}/law/{ECON[pdf_path]}-ocr.txt'):
        if not os.path.exists(out):
            shutil.copy(f'{D}/law/{ECON[pdf_path]}-ocr.txt', out)
        index[key]['how'] = 'econ'
    if os.path.exists(out) and os.path.getsize(out) > 2000:
        continue
    t0 = time.time()
    pdf = f'{OUT}/{key}.pdf'
    if not fetch(pdf_path, pdf):
        index[key]['how'] = 'fail'
        continue
    how = read(pdf, out, f'{OUT}/ocr-{key}')
    index[key]['how'] = how
    os.remove(pdf)
    shutil.rmtree(f'{OUT}/ocr-{key}', ignore_errors=True)
    json.dump(index, open(index_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    log(f'{key} {x["title"][:40]} — {how} · {int(time.time() - t0)}초')
json.dump(index, open(index_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
log('끝')
