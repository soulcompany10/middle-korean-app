#!/usr/bin/env python3
"""중등국어 5분 — 아이콘 · 샘플 시험지 이미지 · 웹폰트 서브셋 생성 스크립트"""
import os
import sys
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # sites/middle-korean-app
WS = os.path.abspath(os.path.join(ROOT, "..", ".."))
ICONS = os.path.join(ROOT, "icons")
ASSETS = os.path.join(ROOT, "assets")
FONTS_OUT = os.path.join(ASSETS, "fonts")
os.makedirs(ICONS, exist_ok=True)
os.makedirs(FONTS_OUT, exist_ok=True)

NOTO_SRC = os.path.join(WS, ".fonts", "NotoSansKR.ttf")
JUA_SRC = os.path.join(WS, ".fonts", "Jua-Regular.ttf")


def noto(size, weight=400):
    f = ImageFont.truetype(NOTO_SRC, size)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


def jua(size):
    return ImageFont.truetype(JUA_SRC, size)


# ────────────────────────────────────────────────
# 1) 앱 아이콘
# ────────────────────────────────────────────────
def gradient_bg(S=1024):
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    t = (xx + yy) / (2 * S)  # 대각선 그라데이션
    c1 = np.array([79, 112, 255], dtype=np.float32)   # #4F70FF
    c2 = np.array([43, 64, 216], dtype=np.float32)    # #2B40D8
    arr = c1[None, None, :] * (1 - t[:, :, None]) + c2[None, None, :] * t[:, :, None]
    # 우상단 노란빛 글로우
    cx, cy = int(S * 0.82), int(S * 0.14)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / (S * 0.52)
    glow = np.clip(1 - d, 0, 1) ** 2 * 0.55
    arr = arr * (1 - glow[:, :, None]) + np.array([255, 210, 94], dtype=np.float32) * glow[:, :, None]
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr, "RGB").convert("RGBA")
    return img


def star(draw, cx, cy, r, fill):
    pts = []
    for i in range(8):
        ang = math.pi / 4 * i - math.pi / 2
        rr = r if i % 2 == 0 else r * 0.34
        pts.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
    draw.polygon(pts, fill=fill)


def draw_icon_content(img, scale=1.0, offset_y=0):
    S = img.size[0]
    d = ImageDraw.Draw(img)
    cx = S // 2
    # 큰 "5분"
    f_big = jua(int(470 * scale))
    txt = "5분"
    bbox = d.textbbox((0, 0), txt, font=f_big)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = cx - tw / 2 - bbox[0]
    y = S * 0.50 - th / 2 - bbox[1] + offset_y
    # 그림자
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.text((x, y + int(14 * scale)), txt, font=f_big, fill=(18, 28, 90, 110))
    shadow = shadow.filter(ImageFilter.GaussianBlur(int(16 * scale)))
    img.alpha_composite(shadow)
    d = ImageDraw.Draw(img)
    d.text((x, y), txt, font=f_big, fill=(255, 255, 255, 255))

    # 아래쪽 노란 알약 "중등 국어"
    f_small = jua(int(104 * scale))
    label = "중등 국어"
    lb = d.textbbox((0, 0), label, font=f_small)
    lw, lh = lb[2] - lb[0], lb[3] - lb[1]
    pad_x, pad_y = int(42 * scale), int(20 * scale)
    bx1 = cx - lw / 2 - pad_x
    by1 = S * 0.775 - lh / 2 - pad_y + offset_y
    bx2 = cx + lw / 2 + pad_x
    by2 = by1 + lh + pad_y * 2
    d.rounded_rectangle([bx1, by1, bx2, by2], radius=int((by2 - by1) / 2), fill=(255, 210, 94, 255))
    d.text((cx - lw / 2 - lb[0], by1 + pad_y - lb[1]), label, font=f_small, fill=(36, 42, 120, 255))

    # 반짝이
    star(d, int(S * 0.735), int(S * 0.235), int(54 * scale), (255, 255, 255, 235))
    star(d, int(S * 0.215), int(S * 0.30), int(30 * scale), (255, 255, 255, 200))
    return img


def rounded_mask(S, radius):
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=radius, fill=255)
    return mask


def make_icon(size, kind="rounded"):
    S = 1024
    if kind == "maskable":
        img = gradient_bg(S)
        draw_icon_content(img, scale=0.72)
        out = img.resize((size, size), Image.LANCZOS).convert("RGB")
        return out
    if kind == "square":
        img = gradient_bg(S)
        draw_icon_content(img)
        return img.resize((size, size), Image.LANCZOS).convert("RGB")
    # rounded
    img = gradient_bg(S)
    draw_icon_content(img)
    img.putalpha(rounded_mask(S, 230))
    return img.resize((size, size), Image.LANCZOS)


def build_icons():
    icon512 = make_icon(512, "rounded")
    icon512.save(os.path.join(ICONS, "icon-512.png"))
    icon192 = make_icon(192, "rounded")
    icon192.save(os.path.join(ICONS, "icon-192.png"))
    make_icon(512, "maskable").save(os.path.join(ICONS, "icon-maskable-512.png"))
    make_icon(180, "square").save(os.path.join(ICONS, "apple-touch-icon.png"))
    fav64 = make_icon(64, "rounded")
    fav64.save(os.path.join(ICONS, "favicon.png"))
    # ico
    base = make_icon(256, "rounded")
    base.save(os.path.join(ICONS, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
    print("icons done")


# ────────────────────────────────────────────────
# 2) 샘플 시험지 이미지 (사진 오답 체험용)
# ────────────────────────────────────────────────
def build_sample_exam():
    W, H = 800, 1120
    paper = Image.new("RGB", (W, H), (252, 251, 246))
    d = ImageDraw.Draw(paper)

    # 종이 질감 느낌의 아주 옅은 줄
    for y in range(150, H - 60, 46):
        d.line([(56, y), (W - 56, y)], fill=(238, 236, 227), width=1)

    ink = (34, 38, 52)
    ink2 = (92, 98, 114)
    red = (224, 52, 58)
    blue = (52, 84, 220)

    # 머리말
    d.text((56, 42), "중2 국어 · 1학기 기말고사", font=noto(24, 700), fill=ink2)
    d.rounded_rectangle([W - 190, 38, W - 56, 78], radius=20, fill=(232, 237, 255))
    d.text((W - 172, 45), "샘플 시험지", font=noto(21, 700), fill=blue)
    d.line([(56, 96), (W - 56, 96)], fill=ink, width=3)

    d.text((56, 116), "중2 국어 기말고사", font=jua(46), fill=ink)
    d.text((W - 360, 128), "이름: ○○○", font=noto(24, 500), fill=ink)
    # 점수 (빨간 펜)
    d.rounded_rectangle([W - 140, 114, W - 56, 170], radius=12, outline=red, width=4)
    d.text((W - 126, 122), "76점", font=noto(28, 800), fill=red)
    d.text((56, 180), "※ 앱 체험용 샘플이며 실제 시험지가 아닙니다. 빨간 펜 표시는 틀린 문제예요.", font=noto(18, 400), fill=ink2)

    def draw_q(y, no, prompt, body_lines, opts, mark):
        # 번호 + 문제
        d.text((56, y), f"{no}.", font=noto(27, 800), fill=ink)
        d.text((104, y), prompt, font=noto(26, 700), fill=ink)
        yy = y + 46
        for line in body_lines:
            if line == "UNDERLINE":
                continue
            d.text((104, yy), line, font=noto(25, 500), fill=ink)
            yy += 38
        yy += 6
        # 보기 2열
        col_x = [104, 424]
        row_y = yy
        for i, opt in enumerate(opts):
            cx = col_x[i % 2]
            cy = row_y + (i // 2) * 44
            d.text((cx, cy), opt, font=noto(24, 500), fill=ink)
        yy = row_y + ((len(opts) + 1) // 2) * 44 + 8
        # 빨간 펜 표시
        for kind, idx in mark:
            cx = col_x[idx % 2]
            cy = row_y + (idx // 2) * 44
            if kind == "x":
                d.line([(cx - 10, cy + 2), (cx + 32, cy + 36)], fill=red, width=5)
                d.line([(cx + 32, cy + 2), (cx - 10, cy + 36)], fill=red, width=5)
            elif kind == "circle":
                d.ellipse([cx - 18, cy - 6, cx + 250, cy + 40], outline=red, width=5)
                d.line([(cx + 20, cy + 42), (cx + 58, cy + 58)], fill=red, width=4)
        return yy + 26

    y = 232
    y = draw_q(
        y, 1,
        "다음 문장에서 밑줄 친 ‘만큼’의 품사는?",
        ["그는 너만큼 노래를 잘한다."],
        ["① 격조사", "② 접속 조사", "③ 보조사", "④ 어미"],
        [("x", 1), ("circle", 2)]
    )
    # 1번 밑줄 직접 그리기
    # "그는 너만큼 노래를 잘한다." 중 '만큼' 위치 계산
    f25 = noto(25, 500)
    pre = d.textlength("그는 너", font=f25)
    w_word = d.textlength("만큼", font=f25)
    ux = 104 + pre
    uy = 232 + 46 + 38 - 2
    d.line([(ux, uy + 4), (ux + w_word, uy + 4)], fill=blue, width=3)

    y = draw_q(
        y, 2,
        "다음 중 역설을 활용한 표현은?",
        [],
        ["① 찬란한 슬픔의 봄", "② 봄이 오면 꽃이 핀다", "③ 그는 달리다가 넘어졌다", "④ 나는 배가 고프다"],
        [("x", 3), ("circle", 0)]
    )
    y = draw_q(
        y, 3,
        "어린 ‘나’의 눈으로 어른들의 사랑을 그린",
        ["1인칭 관찰자 시점 작품은?"],
        ["① 소나기", "② 동백꽃", "③ 사랑손님과 어머니", "④ 하늘은 맑건만"],
        [("x", 0), ("circle", 2)]
    )

    # 빨간 펜 메모
    memo = "다시 풀 개념: 보조사 · 역설 · 시점"
    f_memo = noto(24, 700)
    mw = d.textlength(memo, font=f_memo)
    mx = W - 56 - mw
    d.text((mx, y - 2), memo, font=f_memo, fill=red)
    d.line([(mx, y + 32), (W - 56, y + 30)], fill=red, width=3)

    # 꼬리말
    d.line([(56, H - 74), (W - 56, H - 74)], fill=(210, 208, 198), width=2)
    d.text((56, H - 58), "중등국어 5분 · 사진 오답 다시 풀기 체험용 샘플", font=noto(18, 500), fill=ink2)
    d.text((W - 150, H - 58), "1 / 1", font=noto(18, 500), fill=ink2)

    out = paper.resize((W, H), Image.LANCZOS)
    out.save(os.path.join(ASSETS, "sample-exam.jpg"), quality=88, optimize=True)
    print("sample exam done")


# ────────────────────────────────────────────────
# 3) 웹폰트 서브셋 (앱에서 쓰는 글자만 남겨 woff2로)
# ────────────────────────────────────────────────
def build_fonts():
    sys.path.insert(0, os.path.join(WS, ".local"))
    from fontTools import subset

    texts = []
    for name in ["index.html", "data.js", "app.js", "manifest.json"]:
        with open(os.path.join(ROOT, name), encoding="utf-8") as fp:
            texts.append(fp.read())
    chars = set("".join(texts))
    # 기본 문자 보강
    for c in "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz .,!?:;~()[]{}<>+-_/\\'\"“”‘’·…%&*=@#":
        chars.add(c)
    for c in "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ":
        chars.add(c)
    for c in "①②③④⑤✓✕✔✗→←↑↓※":
        chars.add(c)
    codepoints = sorted(ord(c) for c in chars if ord(c) >= 32 and ord(c) != 127)
    uf = os.path.join(FONTS_OUT, "_unicodes.txt")
    with open(uf, "w") as fp:
        fp.write("\n".join(f"{cp:04X}" for cp in codepoints))

    jobs = [
        (NOTO_SRC, os.path.join(FONTS_OUT, "NotoSansKR.woff2")),
        (JUA_SRC, os.path.join(FONTS_OUT, "Jua.woff2")),
    ]
    for src, dst in jobs:
        subset.main([src, f"--unicodes-file={uf}", "--flavor=woff2", "--layout-features=*",
                     "--name-IDs=*", "--notdef-outline", f"--output-file={dst}"])
        print("font subset:", os.path.basename(dst), os.path.getsize(dst), "bytes")
    os.remove(uf)


if __name__ == "__main__":
    build_icons()
    build_sample_exam()
    build_fonts()
    print("ALL DONE")
