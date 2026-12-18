#!/usr/bin/env python3
"""로컬에서 사이트를 띄워 Playwright(모바일 뷰포트)로 화면·동작·레이아웃을 검수한다."""
import os, sys, threading, time, json, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WS = os.path.abspath(os.path.join(ROOT, "..", ".."))
SHOTS = os.environ.get("SHOTS_DIR") or os.path.join(WS, "scratch", "middle-korean-app-shots")
os.makedirs(SHOTS, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def overflow_check(page, label):
    res = page.evaluate("""() => {
        const vw = window.innerWidth;
        const bad = [];
        document.querySelectorAll('body *').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            if (r.right > vw + 1 || r.left < -1) {
                const style = getComputedStyle(el);
                if (style.position === 'fixed') return;
                bad.push({tag: el.tagName, cls: el.className && el.className.toString().slice(0,60), left: Math.round(r.left), right: Math.round(r.right)});
            }
        });
        return {sw: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 8)};
    }""")
    status = "OK" if res["sw"] <= res["vw"] + 1 and not res["bad"] else "OVERFLOW"
    print(f"[layout:{label}] {status} scrollWidth={res['sw']} vw={res['vw']} bad={res['bad']}")
    return status == "OK"


def main():
    live = os.environ.get("BASE_URL")
    if live:
        httpd, port = None, None
        base = live if live.endswith("/") else live + "/"
    else:
        httpd, port = serve()
        base = f"http://127.0.0.1:{port}/"
    errors = []
    results = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=2,
            is_mobile=True, has_touch=True, locale="ko-KR",
        )
        page = ctx.new_page()
        page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)))

        page.goto(base, wait_until="networkidle")
        page.wait_for_timeout(400)
        print("title:", page.title())
        page.screenshot(path=os.path.join(SHOTS, "01-home.png"), full_page=True)
        results["home_layout"] = overflow_check(page, "home")

        # 홈: 카드 수/학년/출판사 필터
        cards = page.locator(".work-card")
        print("home cards (중1):", cards.count(), [cards.nth(i).locator(".work-title").inner_text() for i in range(cards.count())])
        page.locator('[data-action="set-grade"][data-grade="중2"]').click()
        page.wait_for_timeout(150)
        print("중2 cards:", [cards.nth(i).locator(".work-title").inner_text() for i in range(cards.count())])
        page.locator('[data-action="set-grade"][data-grade="중3"]').click()
        page.wait_for_timeout(150)
        print("중3 cards:", [cards.nth(i).locator(".work-title").inner_text() for i in range(cards.count())])
        page.locator('[data-action="set-grade"][data-grade="중1"]').click()
        page.locator('[data-action="set-pub"][data-pub="미래엔"]').click()
        page.wait_for_timeout(150)
        print("중1·미래엔 cards:", [cards.nth(i).locator(".work-title").inner_text() for i in range(cards.count())])
        page.locator('[data-action="set-pub"][data-pub="전체"]').click()
        page.wait_for_timeout(150)

        # 상세: 소나기
        page.locator('.work-card', has_text="소나기").first.click()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(SHOTS, "02-detail-sonagi.png"), full_page=True)
        results["detail_layout"] = overflow_check(page, "detail")
        print("detail title:", page.locator(".detail-title").inner_text())
        print("detail summary lines:", page.locator(".summary-list li").count(), "vocab:", page.locator(".vocab-list li").count())
        print("detail textbooks:", page.locator(".tb-list li").count())

        # 문법 상세
        page.locator('[data-action="detail-back"]').click()
        page.wait_for_timeout(200)
        page.locator('.work-card', has_text="품사 9분류").first.click()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(SHOTS, "03-detail-grammar.png"), full_page=True)
        print("grammar rows:", page.locator(".g-table tbody tr").count(), "blocks:", page.locator(".g-block").count())

        # 상세에서 퀴즈 시작 → 첫 문제 일부러 틀리기
        page.locator('[data-action="detail-quiz"]').click()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(SHOTS, "04-quiz-question.png"), full_page=True)
        results["quiz_layout"] = overflow_check(page, "quiz")
        print("quiz prompt:", page.locator(".q-prompt").inner_text()[:50])
        # 정답이 아닌 첫 선택지를 고르기
        q = page.evaluate("""() => {
          const q = window.APP_DATA.questions.find(x => x.id === null);
          return null;
        }""")
        # 첫 문제의 정답 인덱스를 data.js 순서로 알 수 없으니, 아무거나 눌러 결과 피드백 확인
        page.locator('[data-action="quiz-answer"]').first.click()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(SHOTS, "05-quiz-feedback.png"), full_page=True)
        print("feedback text:", page.locator(".feedback").inner_text().replace("\n", " | ")[:90])
        results["quiz_feedback_layout"] = overflow_check(page, "quiz-feedback")

        # 결과까지 진행
        while page.locator('[data-action="quiz-next"]').count() > 0:
            page.locator('[data-action="quiz-next"]').click()
            page.wait_for_timeout(200)
            if page.locator(".view-result").count() > 0:
                break
            page.locator('[data-action="quiz-answer"]').first.click()
            page.wait_for_timeout(150)
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(SHOTS, "06-result.png"), full_page=True)
        print("result heading:", page.locator(".result-hero h1").inner_text(), "| stats:", page.locator(".result-stats").inner_text().replace("\n", " "))
        print("localStorage wrong:", page.evaluate("localStorage.getItem('korean5:v1:wrong')"))
        results["result_layout"] = overflow_check(page, "result")

        # 오답노트 탭
        page.locator('[data-action="go-home"]').click()
        page.wait_for_timeout(200)
        page.locator('.tab-btn[data-tab="wrong"]').click()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(SHOTS, "07-wrongnote.png"), full_page=True)
        results["wrong_layout"] = overflow_check(page, "wrong")
        print("wrong items:", page.locator(".wrong-item").count())
        if page.locator(".wrong-item").count():
            page.locator('[data-action="wrong-toggle"]').first.click()
            page.wait_for_timeout(150)
            print("explain shown:", page.locator(".wi-explain").count())
            page.screenshot(path=os.path.join(SHOTS, "07b-wrongnote-open.png"), full_page=True)

        # 틀린 문제만 다시 풀기 (모두 맞히면 오답노트에서 빠짐)
        page.locator('[data-action="wrong-start"]').click()
        page.wait_for_timeout(250)
        print("retry mode note:", page.locator(".quiz-mode-note").inner_text())
        while True:
            # 정답을 맞히기 위해 APP_DATA에서 현재 문항의 정답을 조회
            ans = page.evaluate("""() => {
                const idx = document.querySelector('.quiz-count').textContent.split('/')[0].trim() - 1;
                // quiz state isn't exposed; read prompt and find question
                const prompt = document.querySelector('.q-prompt').textContent;
                const q = window.APP_DATA.questions.find(x => x.prompt === prompt);
                return {type: q.type, answer: q.answer};
            }""")
            if ans["type"] == "ox":
                page.locator(f'[data-action="quiz-answer"][data-val="{str(ans["answer"]).lower()}"]').click()
            else:
                page.locator(f'[data-action="quiz-answer"][data-val="{ans["answer"]}"]').click()
            page.wait_for_timeout(200)
            page.locator('[data-action="quiz-next"]').click()
            page.wait_for_timeout(200)
            if page.locator(".view-result").count() > 0:
                break
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(SHOTS, "08-retry-result.png"), full_page=True)
        print("after retry wrong localStorage:", page.evaluate("localStorage.getItem('korean5:v1:wrong')"))
        print("after retry note:", page.locator(".result-note").inner_text() if page.locator(".result-note").count() else "(none)")

        # 홈 진도 / 오답노트 비었는지
        page.locator('[data-action="go-home"]').click()
        page.wait_for_timeout(200)
        print("hero:", page.locator(".hero-title").inner_text(), "|", page.locator(".progress-label").inner_text().replace("\n", " "))

        # 스피드 퀴즈 설정 → 어휘 카테고리
        page.locator('.tab-btn[data-tab="quiz-setup"]').click()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(SHOTS, "09-quiz-setup.png"), full_page=True)
        results["setup_layout"] = overflow_check(page, "setup")
        print("setup pool info:", page.locator(".pool-info").inner_text())
        page.locator('[data-action="set-qcat"][data-cat="어휘"]').click()
        page.wait_for_timeout(150)
        print("setup 어휘 pool:", page.locator(".pool-info").inner_text())
        page.locator('[data-action="set-qcat"][data-cat="전체"]').click()
        page.locator('[data-action="set-qwork"][data-work="grammar-pos"]').click()
        page.wait_for_timeout(150)
        print("setup 문법·품사 pool:", page.locator(".pool-info").inner_text())
        page.locator('[data-action="set-qwork"][data-work="전체"]').click()
        page.wait_for_timeout(150)

        # 사진 오답 탭
        page.locator('.tab-btn[data-tab="photo"]').click()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(SHOTS, "10-photo.png"), full_page=True)
        results["photo_layout"] = overflow_check(page, "photo")
        # 유료 모달
        page.locator('[data-action="paywall-open"]').click()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(SHOTS, "11-paywall.png"))
        print("paywall plans:", page.locator(".plan").count(), page.locator(".sheet").inner_text().replace("\n", " | ")[:160])
        page.locator('[data-action="sheet-close"]').last.click()
        page.wait_for_timeout(200)

        # 샘플 체험
        page.locator('[data-action="photo-sample"]').click()
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(SHOTS, "12-photo-analyzing.png"), full_page=True)
        print("analyzing steps:", page.locator(".analysis-steps li").count())
        page.wait_for_timeout(3600)
        print("route after analysis:", page.evaluate("document.body.dataset.route"))
        page.screenshot(path=os.path.join(SHOTS, "13-photo-result.png"), full_page=True)
        results["photoresult_layout"] = overflow_check(page, "photo-result")
        print("concepts:", page.locator(".concept-item").count())
        page.locator('[data-action="photo-start-quiz"]').click()
        page.wait_for_timeout(300)
        print("photo quiz prompt:", page.locator(".q-prompt").inner_text()[:60])
        page.screenshot(path=os.path.join(SHOTS, "14-photo-quiz.png"), full_page=True)
        # 3문제 모두 정답으로 진행
        while True:
            ans = page.evaluate("""() => {
                const prompt = document.querySelector('.q-prompt').textContent;
                const q = window.APP_DATA.questions.find(x => x.prompt === prompt);
                return {type: q.type, answer: q.answer};
            }""")
            if ans["type"] == "ox":
                page.locator(f'[data-action="quiz-answer"][data-val="{str(ans["answer"]).lower()}"]').click()
            else:
                page.locator(f'[data-action="quiz-answer"][data-val="{ans["answer"]}"]').click()
            page.wait_for_timeout(150)
            page.locator('[data-action="quiz-next"]').click()
            page.wait_for_timeout(200)
            if page.locator(".view-result").count() > 0:
                break
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(SHOTS, "15-photo-result-quiz.png"), full_page=True)
        print("photo result heading:", page.locator(".result-hero h1").inner_text())

        # 내 사진 업로드: 패스 꺼진 상태 → 모달
        page.locator('[data-action="go-home"]').click()
        page.locator('.tab-btn[data-tab="photo"]').click()
        page.wait_for_timeout(200)
        page.locator('[data-action="photo-upload"]').click()
        page.wait_for_timeout(200)
        print("upload w/o pass opens sheet:", page.locator("#sheetLayer").is_visible())
        page.locator('[data-action="pass-demo-on"]').click()
        page.wait_for_timeout(200)
        print("pass after demo:", page.evaluate("localStorage.getItem('korean5:v1:pass')"))
        page.locator('[data-action="photo-upload"]').click()
        page.wait_for_timeout(100)
        # 파일 선택 대화는 열리지 않고 input 이벤트로 파일 주입
        page.set_input_files("#photoInput", os.path.join(ROOT, "assets", "sample-exam.jpg"))
        page.wait_for_timeout(4500)
        print("route after upload analysis:", page.evaluate("document.body.dataset.route"))
        page.screenshot(path=os.path.join(SHOTS, "16-photo-upload-result.png"), full_page=True)

        # 새로고침 후 저장 유지 확인
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(300)
        print("after reload pass:", page.evaluate("localStorage.getItem('korean5:v1:pass')"))
        print("after reload solved count:", page.evaluate("Object.keys(JSON.parse(localStorage.getItem('korean5:v1:solved')||'{}')).length"))

        results["errors"] = errors
        print("CONSOLE/PAGE ERRORS:", json.dumps(errors, ensure_ascii=False))
        browser.close()
    if httpd:
        httpd.shutdown()
    print("RESULTS:", json.dumps(results, ensure_ascii=False))


if __name__ == "__main__":
    main()
