# DESIGN.md — Sweet Dream Book's 고정 디자인 시스템 v1.0

> **기준일**: 2026-12-30 · **테마**: 딥 옵시디언 다크 단일 · **외부 의존 0** (CDN · 웹폰트 · 아이콘 패키지 · 외부 스크립트 없음)
> **선행 학습 4곳**(사용자 고정 지시, 12-20): ① Refero Styles ② Supahero ③ 3dicons ④ Liquid Glass (Samasante)
> **적용 범위**: 이 문서는 `downloads/sweet-dream-books-site/`(`index.html` · `styles.css` · `app.js` · `data/posts.js`)에서 실제로 사용한 토큰과 규칙이다. 이후 `DAY 02`, `DAY 03`… 새 글을 붙이거나 새 웹사이트를 만들 때 이 파일을 먼저 읽고 같은 토큰·금지 규칙을 따른다.

---

## 01. 선행 학습 요약 — 레퍼런스 4곳

### 1) Refero Styles — 에디토리얼 타이포 · 여백 · 다크 모드 계층 · 콘텐츠 리듬
- **조사 경로**: `styles.refero.design` (Editorial / Dark Mode 스타일 목록), `refero.design/styles` (개별 스타일의 Color · Typography · Token · Do/Don't), `styles.refero.design/style/…` (Capital — midnight editorial gallery)
- **핵심 원리 (실제 발췌 요지)**
  - "다크 웹사이트는 라이트 UI를 뒤집은 것이 아니다" — **근접 블랙 표면 단계 + 저채도 보더 + 오프화이트 텍스트**로 계층을 만든다. 순수 검정·순수 흰색은 자극적이므로 피한다.
  - **액센트는 적게**: 다크 페이지는 글로우 액센트로 금방 지배된다. 색은 포커스·상태·행동에만 쓴다. 장식용 그라데이션 금지.
  - **에디토리얼은 읽기 리듬**: 헤딩 · 덱(부제) · 본문 · 캡션 · 강조 요소의 관계가 분명해야 하고, **밀도에 변화**를 준다(조용한 구간 ↔ 강한 이미지/인용/전환).
  - **타이포 계층**: 큰 디스플레이는 얇거나(300) 아주 굵게(700~800) 극단적으로 건너뛰고, **마이크로 라벨은 12px 대문자 + 8~18% 트래킹**으로 섹션 표시.
  - **본문 가독성**: 조용한 배경 위 본문은 충분한 행간(1.6~1.85), 본문 폭은 좁게.
- **이 사이트에 반영한 것**
  - 표면 4단계: `--bg #0D0F0F` → `--surface #141917` → `--surface-2 #181F1D` → `--bg-2 #101413`
  - 액센트(에메랄드 `#3DDC97`)는 **진행 바 · DAY 배지 · 체크 상태 · CTA 글로우 · 아이콘 타일**에만. 본문은 오프화이트/그레이 계열.
  - 섹션마다 라벨 체계: `KEY POINTS` / `TODAY'S QUOTE WALLPAPER` = 11.5px 대문자 + `0.16em` 트래킹, 본문 헤딩은 23~28px/800.
  - 밀도 리듬: 넓은 상단 히어로 → 구분선 → 짧은 도입 → 표(책 정보) → 카드 3장 → 체크리스트 → 짧은 마무리 → 큰 이미지 → 저장 CTA.

### 2) Supahero — 미니멀 임팩트 히어로 · 첫 화면 몰입
- **조사 경로**: `supahero.io` (Website hero section library) 및 개별 히어로 엔트리(`supahero.io/hero/plain`, `…/untold`)
- **핵심 원리**
  - 첫 화면은 **한 가지 메시지 · 한 가지 시선**만 남긴다. 요소가 적을수록 메시지가 커진다.
  - 헤드라인은 화면 폭을 거의 채우는 큰 활자 + **짧은 덱 한 줄**, 그 아래 최소한의 행동 유도.
  - 여백 자체가 임팩트다 — 히어로에 카드·통계·배지 같은 군더더기를 얹지 않는다.
- **이 사이트에 반영한 것**
  - 히어로 구성: `[하루 한 권]` 키커(작은 칩) → **훅 헤드라인 한 문장**(`의지력이 약해서 / 포기한 게 아니에요.`, 모바일 33px → 데스크톱 50px, 800, `-0.035em`) → 부제 `『아주 작은 습관의 힘』 핵심 3줄 정리 · 전체 줄거리` → 메타 한 줄(`DAY 01 · 2026. 12. 30. · 7분 읽기`).
  - 히어로에는 카드·버튼·아이콘을 두지 않는다. 첫 행동(저장)은 글을 끝까지 읽은 **맨 마지막**에 배치.

### 3) 3dicons — CC0 3D 아이콘 원리
- **조사 경로**: `3dicons.co`, `3dicons.co/about`, `3dicons.co/collection` (Overlayz Studio · vijay verma · CC0 · Blender 제작)
- **핵심 원리**
  - 아이콘은 **하나의 둥근 '점토/렌더' 덩어리**처럼 보여야 한다 — 부드러운 모서리, 좌상단 하이라이트, 하단 그림자, 바닥에 떨어지는 부드러운 컬러 섀도우.
  - 색은 소수(Clay · Gradient · Color 변주)로 절제하고, 형태는 단순 기하(원·사각·굵은 스트로크).
  - 라이선스 CC0(상업·수정·배포 자유). 단, 이 사이트는 외부 PNG를 내려받지 않고 **원리만 빌려 순수 CSS + 인라인 SVG로 직접 구현**해 로딩·저작권 이슈를 0으로 둔다.
- **이 사이트에 반영한 것 — `.icon3d`**
  - 46×46px · `border-radius: 14px` 타일.
  - 레이어: ① 좌상단 흰색 radial 하이라이트(42%) ② 에메랄드 3-stop 대각선 그라데이션 ③ `inset 0 1px 1px` 상단 림 ④ `inset 0 -6px 12px` 하단 음영 ⑤ 바닥 컬러 글로우 `0 10px 20px -8px` ⑥ `0 2px 0` 하드 섀도우.
  - 글리프: `01 growth`(상승 화살표) · `02 identity`(사람) · `03 laws`(2×2 사각형, 하나는 채움). 23px · 스트로크 1.9 · 흰색 · `drop-shadow(0 1px 1px)`.
  - 변주 3종(`--growth` 에메랄드 / `--identity` 틸민트 / `--laws` 딥그린)으로 같은 재질 안에서만 색을 살짝 움직인다.

### 4) Liquid Glass (Samasante) — 반투명 글래스 표면
- **조사 경로**: `github.com/samasante/liquid-glass` (MIT · `@samasante/liquid-glass`), `glass.samasante.com`, `designforai.dev/liquid-glass-css`
- **핵심 원리**
  - **Liquid Glass ≠ Glassmorphism**: 유리 표면은 "① 틴트된 프로스트 바디(blur + saturate) ② 가장자리를 굴절시키는 렌즈 ③ **상단 밝은 1px · 하단 어두운 1px 하이라이트** ④ 바깥 소프트 섀도우"의 4겹.
  - **`saturate(160~180%)`가 핵심** — blur만 쓰면 채도가 빠져 뿌연 플라스틱이 된다.
  - **자식(텍스트·컨트롤)은 항상 선명한 최상위 레이어**. 유리 위 글자에 blur·투명도 금지.
  - **작은 떠 있는 컨트롤에만**: 내비게이션 바, 칩, 버튼, 시트. 카드 본문·긴 글 배경에는 쓰지 않는다(가독성·성능).
  - 굴절(`backdrop-filter: url(#lens)`)은 Chromium 전용이라 **추가 레이어로만** 얹고, blur+saturate+rim은 모든 브라우저에서 동작하는 기본값으로 설계한다. 글래스 위에 글래스를 겹치지 않는다.
- **이 사이트에 반영한 것 — `styles.css`의 Liquid Glass 토큰**
  - 상단 고정 헤더 `.site-header`: `background: var(--glass-bg)` + `backdrop-filter: blur(18px) saturate(170%)` + `border-bottom: 1px solid rgba(255,255,255,.08)` + `inset 0 1px 0 rgba(255,255,255,.07)` + `0 10px 30px rgba(0,0,0,.35)`. 스크롤 시 배경 알파만 .62 → .80.
  - `목록` 버튼 · `닫기` 버튼 · 목록 패널: `blur(14px)` / `blur(26px) saturate(170%)` + 1px 하이라이트 보더 + 소프트 섀도우.
  - 진행 바: 3px 트랙(`rgba(255,255,255,.05)`) 위 에메랄드 그라데이션 필 + `box-shadow: 0 0 12px rgba(61,220,151,.75)`.
  - 굴절 SVG 필터는 **넣지 않음**(Chromium 전용 + 긴 글 스크롤 성능 부담). 대신 상단 하이라이트·하단 음영·림으로 "두께 있는 유리" 인상을 만든다.
  - **금지**: 네온 테두리 도배, 알약 버튼 남발, 반투명 카드 안에 또 반투명 카드, 본문 영역 글래스.

---

## 02. 무드 · 금지 규칙

| 구분 | 규칙 |
|---|---|
| 무드 | 딥 옵시디언 블랙 + 은은한 에메랄드 글로우 + 오프화이트 타이포 |
| 금지 | 베이지/세피아/크림 등 올드한 톤, 파스텔, 네온 아웃라인, 알약 버튼 도배, 유리 위 유리, 외부 CDN·웹폰트, 사용자 실명·계정 핸들 노출 |
| 액센트 예산 | 화면당 에메랄드는 **진행 바 · DAY 배지 · 키커 · 포인트 번호 · 체크 상태 · CTA 글로우**까지만. 본문 텍스트에 에메랄드 남용 금지 |
| 실명 배제 | 사이트·푸터·메타·주석 어디에도 사용자 실명·계정 핸들 없음. 브랜드는 `Sweet Dream Book's`, 배경화면 하단 시그니처는 기존 이미지의 `잠깐만이거보고갈래` 그대로 |

---

## 03. Core Tokens (실제 CSS 값)

### 3-1. Color
| Token | 값 | 용도 |
|---|---|---|
| `--bg` | `#0D0F0F` | 페이지 캔버스 (딥 옵시디언) |
| `--bg-2` | `#101413` | 그라데이션 바닥·이미지 플레이스홀더 |
| `--surface` | `#141917` | 기본 카드 |
| `--surface-2` | `#181F1D` | 카드 상단 그라데이션 |
| `--ink` | `#F4F6F4` | 제목·본문 (오프화이트) |
| `--ink-2` | `#C6D0CC` | 보조 본문 |
| `--muted` | `#8A9692` | 메타·캡션·비활성 |
| `--faint` | `#616D69` | 각주·구분 기호 |
| `--line` | `rgba(244,246,244,.08)` | 1px 구조 보더 |
| `--line-2` | `rgba(244,246,244,.06)` | 약한 구분선 |
| `--line-strong` | `rgba(244,246,244,.14)` | 강조 구분선 |
| `--emerald` | `#3DDC97` | **유일한 액센트** — 진행 바·체크·포인트 |
| `--emerald-2` | `#86EDBE` | 액센트 위 작은 텍스트 (DAY 배지 등) |
| `--emerald-deep` | `#1B8A62` | 그라데이션 시작점 |
| `--emerald-soft` | `rgba(61,220,151,.12)` | 액센트 틴트 배경 |
| `--emerald-line` | `rgba(61,220,151,.26)` | 액센트 보더 |
| `--on-accent` | `#05160E` | 액센트 위 어두운 글자(체크) |

### 3-2. Liquid Glass
| Token | 값 |
|---|---|
| `--glass-bg` | `rgba(13,15,15,.62)` |
| `--glass-bg-scrolled` | `rgba(13,15,15,.80)` |
| `--glass-bg-strong` | `rgba(16,20,19,.88)` |
| `--glass-rim` | `rgba(255,255,255,.16)` |
| `--glass-stroke` | `rgba(255,255,255,.08)` |
| `--glass-shadow` | `0 18px 48px rgba(0,0,0,.55)` |
| `--blur` | `blur(18px) saturate(170%)` |
| `--blur-strong` | `blur(26px) saturate(170%)` |

**Glass 규칙**
1. 유리 = `background` + `-webkit-backdrop-filter` + `backdrop-filter` + `1px` 스트로크 + `inset 0 1px 0` 하이라이트 + 소프트 섀도우.
2. 텍스트는 항상 유리 밖/위의 선명한 레이어. 글자에 blur·opacity 금지.
3. 사용처: **고정 헤더, `목록` 버튼, 슬라이드오버 패널 + 스크림(블러 8px)** 뿐. 글 카드에는 쓰지 않는다.
4. `backdrop-filter` 미지원 폴백: `--glass-bg-scrolled`(.80) 알파로도 글자가 읽히게 설계.

### 3-3. Typography
| 역할 | 크기 / 굵기 / 행간 | 자간 |
|---|---|---|
| 훅 헤드라인 H1 | `clamp(33px, 8.2vw, 50px)` / 800 / 1.17 | `-0.035em` |
| 부제 | `clamp(19px, 4.6vw, 24px)` / 600 / 1.42 | `-0.022em` |
| 섹션 헤딩 H2 | `clamp(23px, 5.4vw, 28px)` / 800 / 1.25 | `-0.03em` |
| 섹션 라벨(■ 책 정보 등) | 15px / 700 | `-0.01em` |
| 마이크로 아이브로 | 11.5px / 800 / 대문자 | `0.16em` |
| 포인트 제목 H3 | `clamp(18px, 4.4vw, 20px)` / 700 / 1.4 | `-0.022em` |
| 포인트 리드 | 16px / 600 / 1.62 | `-0.015em` |
| 본문 | 15px / 400 / 1.82 | `-0.008em` |
| 도입부 | `clamp(16.5px, 4.2vw, 18px)` / 400 / 1.85 | `-0.012em` |
| 체크리스트 항목 | 15.5px / 400 / 1.6 | `-0.012em` |
| 마무리 한 줄 | `clamp(16.5px, 4.3vw, 18px)` / 600 / 1.75 | `-0.015em` |
| 메타·캡션 | 12.5~14px / 500~600 | `0.005~0.02em` |
| 숫자·ISBN·DAY | `font-variant-numeric: tabular-nums` | |

- **폰트(외부 웹폰트 금지)**: `"Pretendard", "Pretendard Variable", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", system-ui, sans-serif` — 기기에 Pretendard가 있으면 우선, 없으면 OS 한글 폰트로 자연스럽게 대체.
- 한글 줄바꿈: `word-break: keep-all` (단어 중간에서 끊지 않음) + 긴 문단은 `text-wrap: pretty`.
- 훅 헤드라인의 줄바꿈은 `data/posts.js`의 `hook`에 `\n`으로 명시(문구·줄바꿈을 디자인 의도대로 고정).

### 3-4. Spacing · Shape · Elevation
- **기본 단위 4px**. 스케일: `4 · 6 · 8 · 10 · 12 · 14 · 16 · 18 · 20 · 22 · 24 · 26 · 32 · 34 · 36 · 40 · 44 · 46 · 50 · 54 · 56 · 72`.
- **읽기 열**: `--col: 680px`(콘텐츠 폭), 좌우 패딩 `--gutter: clamp(20px, 5vw, 28px)`(≥720px에서 32px) → `.post { max-width: calc(var(--col) + var(--gutter)*2) }`.
  - 모바일 390px: 좌우 20px → 본문 350px 풀폭 1열.
  - PC 1440px: 가운데 680px 1열, 양옆 약 348px의 다크 여백 + 상단 에메랄드 글로우.
- **섹션 간격**: `46px`(모바일) / `54px`(≥720px). 구분선 `margin: 34px 0` / 40px.
- **반경**: `8px`(번호 배지·태그) · `10px`(키커·필터 칩) · `12px`(법칙 행) · `14px`(3D 아이콘 타일) · `16px`(이전/다음 카드·목록 항목) · `20px`(책 카드·포인트 카드) · `22px`(체크리스트) · `26px`(배경화면 프레임) · `999px`(DAY 배지·헤더 버튼·CTA).
- **그림자**: `--shadow-card: inset 0 1px 0 rgba(255,255,255,.045), 0 18px 40px -24px rgba(0,0,0,.85)` · `--shadow-float: 0 16px 34px -14px rgba(0,0,0,.75)` · 배경화면 프레임: `0 34px 70px -28px rgba(0,0,0,.9), 0 0 70px -18px rgba(61,220,151,.28)`.
- **터치 타깃**: 체크 행 최소 46px(모바일 48px) · 헤더 버튼 38~42px 높이 · 아이콘 버튼 42px 원형 · CTA 56px.
- **포커스**: `:focus-visible { outline: 2px solid #6FE7B0; outline-offset: 3px; }` (체크박스는 박스에 표시).

---

## 04. 레이아웃 & 컴포넌트

### 4-1. 상단 고정 Liquid Glass 헤더 (`header.site-header`)
- 좌: 워드마크 `Sweet Dream Book's` (10px 에메랄드 3D 점 + 16.5px/800, `Book's`는 `--emerald-2`).
- 우: **`DAY 01` 배지**(11.5px/800 · 에메랄드 틴트 칩) + **`목록` 글래스 버튼**(`aria-haspopup="dialog"`, `aria-expanded`).
- 맨 아래 **읽기 진행 바 3px**: `scaleX(0 → 1)`, `aria-valuenow 0~100`. 스크롤 이벤트는 `requestAnimationFrame`으로 스로틀.
- 높이 60px(≥720px 64px) + `env(safe-area-inset-top)`.

### 4-2. 글 본문 순서 — **절대 변경 금지 (사용자 12-30 확정 · 같은 날 줄거리·요약 보강 지시로 항목 추가)**
1. **제목 & 서브타이틀** — `[하루 한 권]` 키커 → 훅 헤드라인 → 부제 → 메타(`7분 읽기`)
2. **공감 도입부** (4문장)
3. **■ 책 정보 카드** — `<dl>` 7행: 도서명 · 저자 · 옮긴이 · 출판사 · 출간일 · 쪽수 · ISBN (교보문고·예스24·알라딘·비즈니스북스 교차 확인 실데이터)
4. **■ 이 책의 줄거리 · 전체 흐름** — `BOOK OUTLINE` 아이브로 + H2 + `.story` 세로 타임라인(프롤로그 → PART 1~6 → 에필로그, 총 8장 카드). 각 카드 = 파트 배지(`.story__part`) · 파트 제목(`h3.story__title`) · 공식 목차 칩(`.story__toc`, 비즈니스북스·예스24·교보문고 목차 대조) · 요약 본문(`.story__summary`) · ‘한 줄 정리’(`.story__takeaway`). 왼쪽 레일 점(`.story__dot`)은 에메랄드 글로우, 마지막 카드에서 선이 끝난다.
5. **핵심 포인트 3가지** — `KEY POINTS` 아이브로 + H2 + `01/02/03` 3D 아이콘 카드 (03은 4가지 법칙 미니 리스트) + 각 카드 끝에 일상 예시 1줄(`.point__example`, `예` 태그)
6. **■ 4가지 법칙 한눈에 보기** — `4 LAWS CHEAT SHEET` 아이브로 + H2 + `.lawboard` 4장 카드. 카드마다 머리줄(`1법칙` 배지 + `신호 단계`) → 2열 그리드: 왼쪽 `좋은 습관 · 만들기`(에메랄드 계열) / 오른쪽 `나쁜 습관 · 깨기`(뮤트). 1열 신호·2열 열망·3열 반응·4열 보상.
7. **■ 이런 분께 추천해요** — `FOR YOU` 아이브로 + H2 + `.reco` 체크 아이콘 4줄
8. **■ 오늘 바로 써먹을 3가지** — 에메랄드 틴트 체크리스트 카드, 클릭 → 체크 → `localStorage`(`sdb.checklist.v1:<postId>`) 저장, 우측 상단 `n / 3 완료`(`aria-live="polite"`)
9. **구분선 + 짧은 마무리 한 줄** — 44px 에메랄드 숏룰 + 중앙 정렬 문장
10. **맨 마지막: 오늘의 명언 배경화면 쇼케이스** — H2 + 캡션 `스마트폰 잠금화면용 고화질 (1080 × 1920)` → 9:16 프레임(최대 380px, `object-fit: cover`) → **화이트 CTA `배경화면 무료 저장하기`**(`<a download>` → `assets/quote-wallpaper-book-01.png`) → `1080 × 1920 PNG · 무료` → 태그 5개 (`#아주작은습관의힘 #하루한권 #자기계발서 #제임스클리어 #습관`)
11. **하단 네비게이션** — `← 이전 글` / `다음 글 →` 2열 카드(글이 없으면 `aria-disabled` 비활성 안내: "아직 이전 글이 없어요" / "다음 글은 준비 중이에요") + `목록으로` 글래스 버튼

### 4-3. 서재 목록 슬라이드오버 (`#library`)
- 스크림(블러 8px, `rgba(4,7,6,.62)`) + 오른쪽 패널(최대 430px, 모바일 ≤520px는 전체 화면).
- 패널 배경 `rgba(14,18,17,.86)` + `blur(26px) saturate(170%)` + 왼쪽 1px 하이라이트 보더 + `-30px 0 80px` 섀도우. 슬라이드 `translateX(104% → 0)` 0.42s `cubic-bezier(.22,.61,.36,1)`.
- 내용: `LIBRARY` 아이브로 + `서재 목록` + 닫기(42px 원형) → **태그 필터 칩**(`전체` + 실제 글이 쓰는 태그, `aria-pressed`) → `총 n편 · 전체` → 글 카드 목록(DAY 배지 · 날짜 · 제목 · 훅 · 태그, 현재 글은 `aria-current="true"` + "지금 읽는 중") → 하단 한 줄.
- 접근성: `role="dialog" aria-modal="true" aria-labelledby`, 열림 시 닫기 버튼으로 포커스 이동, `Tab` 트랩, `Esc`·스크림·닫기로 닫힘, 닫힐 때 직전 포커스 복귀, 열린 동안 `body.is-locked`(스크롤 잠금).

### 4-4. 반응형 브레이크포인트
| 구간 | 변화 |
|---|---|
| ≤400px | 워드마크 15.5px, DAY 배지 26px, 책 정보 라벨 열 64px, 카드 패딩 축소 (타임라인 레일 26px · 법칙 셀 패딩 11px) |
| ≤520px | 서재 패널 100% 폭 (전체 화면 시트) |
| ≥720px | 헤더 64px · 거터 32px · 섹션 54px · 카드 패딩 24px · 상단 여백 56px (타임라인 레일 34px · 점 20px) |
| ≥1024px | 상단 여백 64px (양옆 다크 여백 + 680px 1열) |

### 4-5. 모션
- 스크롤 등장 `.reveal`: `opacity 0 → 1`, `translateY(14px → 0)`, 0.6s. 포인트 카드는 70ms 스태거(`--reveal-delay`). `IntersectionObserver`(threshold .08, rootMargin 하단 -6%).
- `prefers-reduced-motion: reduce` → 모든 전환 제거 + `.reveal` 즉시 표시.
- JS가 꺼져 있으면 `html.js`가 없어 `.reveal`이 처음부터 보인다(점진적 향상).

---

## 05. 접근성 · 품질 체크리스트
- [x] `lang="ko"` · 시맨틱 랜드마크(`header` / `main` / `article` / `nav` / `footer`) · `skip-link`
- [x] 제목 계층: H1(훅) → H2(책 정보·핵심 포인트·체크리스트·배경화면·서재) → H3(포인트 제목)
- [x] 진행 바 `role="progressbar"` + `aria-valuemin/max/now`
- [x] 체크리스트는 네이티브 `<input type="checkbox">` + `<label for>` (키보드 Space 동작, `:focus-visible` 링)
- [x] 배경화면 `alt`에 이미지 속 문장·출처·서명까지 텍스트로 제공 + `figcaption.sr-only`
- [x] 모든 아이콘 `aria-hidden="true"` + `focusable="false"`
- [x] `aria-expanded` / `aria-controls` / `aria-haspopup="dialog"` / `aria-modal` / `aria-current` / `aria-pressed`
- [x] 외부 요청 0 — 모든 자산이 상대경로(`assets/…`, `data/posts.js`, `app.js`, `styles.css`)
- [x] 사용자 실명·계정 핸들 0건 (본문·푸터·메타·주석·문서 전수 검사)

---

## 06. 확장 방법 — DAY 02 추가하기
1. `assets/`에 새 배경화면 2종을 넣는다: `quote-wallpaper-book-02.jpg`(미리보기) · `quote-wallpaper-book-02.png`(고화질 다운로드, 1080×1920).
2. `data/posts.js`의 `POSTS` 배열 **맨 앞**에 `DAY 01`과 같은 모양의 객체를 하나 추가한다 (`id: "day-02"`, `day: "DAY 02"`, `dateLabel`, `hook`, `title`, `book`, `points`, `actions`, `closing`, `wallpaper`, `tags`).
3. 끝. 별도 코드 수정 없이 자동으로:
   - 홈(`index.html`)이 **최신 글**을 보여주고,
   - 헤더 `DAY` 배지 · `document.title`이 바뀌고,
   - `목록` 서재와 태그 필터에 새 글이 뜨고,
   - `다음 글 →` / `← 이전 글` 링크가 서로 이어지며,
   - 체크리스트 저장 키(`sdb.checklist.v1:day-02`)가 글마다 분리된다.

> 해시 주소: 홈 = `index.html`, 특정 글 = `index.html#/day-01`(또는 `#/day-02`). 서버 리라이트 없이 GitHub Pages·Cloudflare Pages·로컬 파일 어디서나 동일하게 동작한다.

---

## 07. 출처 (선행 학습 원문)
- Refero Styles — https://styles.refero.design/ · https://styles.refero.design/design-styles/editorial-websites · https://styles.refero.design/design-styles/dark-mode-websites · https://refero.design/styles/b82728c6-07f0-41cd-8534-59731c3380b0 · https://styles.refero.design/style/37e20981-1f35-4314-87c1-fdb61ab2f0c0
- Supahero — https://supahero.io/ · https://supahero.io/hero/plain · https://supahero.io/hero/untold
- 3dicons — https://3dicons.co/ · https://3dicons.co/about · https://3dicons.co/collection/b68cf8-v1
- Liquid Glass (Samasante) — https://github.com/samasante/liquid-glass · https://glass.samasante.com/ · https://designforai.dev/liquid-glass-css
- 도서 정보(교차 확인) — 교보문고 https://product.kyobobook.co.kr/detail/S000001813652 · 예스24 https://www.yes24.com/product/goods/69655504 · 알라딘 https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=379447436 · 비즈니스북스 http://www.businessbooks.co.kr/businessbooks/book_detail.asp?idx=344
