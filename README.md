# DevToolkit

**문서 작성 · 데이터 변환/검증 · 웹 점검 · 미디어 최적화 · 개발 유틸리티를 한곳에서 사용하는 브라우저 기반 도구 모음**

DevToolkit은 별도 백엔드 없이 GitHub Pages에 배포할 수 있는 정적 웹앱입니다. 검색 → 도구 선택 → 입력 → 검증/변환/분석 → 미리보기 → 복사/다운로드 흐름을 공통 UX로 사용합니다.

![DevToolkit v3 tools](assets/preview-v3-tools.png)

## v3 핵심 변경

- 기존 **18개 도구 → 26개 실제 도구**로 확장
- 이전 화면의 “다음 확장” 8개 항목을 아이디어가 아니라 **실제 실행 가능한 도구로 구현**
- `YAML ↔ JSON`, `JSON Schema`, `Cron`, `Mock Data`, `SVG Optimizer`, `Favicon`, `HTTP Header/CSP`, `CSS Unit` 추가
- 도구 카드를 카테고리 순으로 재정렬
- 초기 선택 카드 0개 / 클릭한 카드만 활성화 / 닫기 시 선택 해제
- 카테고리 필터와 검색 결과 개수 자동 갱신
- 모바일 390px 기준 가로 오버플로 제거
- 모든 신규 도구는 브라우저에서 로컬 처리

## 구현된 26개 도구

### 문서·생성 — 3

1. **랜딩페이지 빌더** — Navigation, Hero, Logo strip, Features, Stats, Testimonials, Pricing, FAQ, CTA, Footer 조합, 테마/포인트 컬러, iframe 미리보기, HTML 저장
2. **README.md 생성기** — Badge, 목차, 기능, 기술 스택, 설치, 사용법, 배포, 구조, 기여, 라이선스 자동 구성
3. **Markdown Studio** — 서식 툴바, 실시간 미리보기, 표/체크리스트, 글 통계, MD/HTML 저장

### 데이터 — 8

4. **JSON Studio** — 검증, Pretty/Minify, 키 정렬, Tree, 검색, JSON Path 조회, 구조 통계
5. **JSON 비교 + Patch** — 변경/추가/삭제 경로 표시, A/B 교환, JSON Patch 초안
6. **CSV 데이터 분석기** — 구분자 감지, 숫자 통계, 중앙값, 범주 빈도, 결측/중복, 검색, 차트, CSV 저장
7. **대시보드 빌더** — CSV/JSON, KPI, Sum/Avg/Count/Max/Min 집계, Bar/Line/Donut
8. **CSV ↔ JSON 변환기** — 양방향 변환, Pretty JSON, 결과 저장
9. **YAML ↔ JSON Studio** — YAML 문법 검사, YAML→JSON, JSON→YAML, 들여쓰기 설정, 파일 불러오기/저장
10. **JSON Schema 검사기** — 타입/required/enum/pattern/format/숫자·문자·배열·객체 제약, 조합 Schema, 로컬 `$ref`, 오류 경로, 샘플에서 Schema 생성
11. **Mock Data Generator** — Seed 기반 재현 가능한 샘플 데이터, UUID/Email/Phone/Date/Enum/Number/Boolean/회사/도시/URL/IP 등, JSON/CSV 최대 1,000행

### 웹·디자인 — 5

12. **SEO · Meta 검사기** — Title, Description, H1, Viewport, Canonical, Open Graph, lang, Image ALT 점검
13. **색상 · WCAG 도구** — 대비율, AA/AAA 판정, HEX/RGB/HSL, 명암 팔레트
14. **CSS Gradient · Shadow Lab** — Linear Gradient, Box Shadow, 실시간 미리보기, CSS 복사
15. **Favicon Generator** — 텍스트/이모지/이미지, 배경/전경/Radius, PNG 16/32/180, ICO 16+32, SVG, `<link>` 코드
16. **CSS Unit Converter** — px/rem/em/%/vw/vh/pt 상호 환산, Root/Parent/Viewport 기준값, 반응형 `clamp()` 생성

### 개발 — 7

17. **텍스트 비교기** — LCS 기반 줄 비교, 추가/삭제/동일 요약, 공백/대소문자 무시
18. **JWT · Hash · Token** — JWT Header/Payload Decode, 만료시각, SHA-256, 보안 난수 Token
19. **API 요청 코드 빌더** — Method/URL/Headers/Body → Fetch/cURL 코드
20. **SQL 포맷터** — 주요 SQL 절 줄바꿈, Minify, statement/join/table 간단 통계
21. **개발자 도구 박스** — Base64, URL Encode, UUID v4, Timestamp, Regex, Quick JSON, Query Parser, Slug, HTML Entity
22. **Cron Helper** — 표준 5필드 Cron 검증, 프리셋, 사람이 읽는 설명, 다음 실행 시각 최대 20개 계산
23. **HTTP Header · CSP Builder** — CSP, CORS, Cache-Control, HSTS, nosniff, Frame, Referrer, Permissions Policy, Generic/Nginx/Netlify 형식 출력

### 미디어 — 2

24. **이미지 Lab** — Canvas 리사이즈, 프리셋, 비율 유지, 회전, 반전, 품질, WebP/JPEG/PNG, 용량 비교
25. **SVG Optimizer** — XML 검증, 주석/metadata 정리, 위험 script/event 제거, 숫자 precision, Minify/Readable, 안전한 이미지 미리보기, 전후 용량 비교

### 텍스트 — 1

26. **Text Lab** — 문자/단어/줄 통계, Upper/Lower/Title/camel/Pascal/snake/kebab, 공백 정리, Slug

## 이전 “확장 후보” 8종은 이제 포함 기능입니다

| 도구 | 실제 구현 범위 |
|---|---|
| YAML ↔ JSON | 양방향 변환, 검증, Format, Import/Export |
| JSON Schema | 검증, 오류 경로, Schema 자동 생성 |
| Cron Helper | 표현식 검증, 프리셋, 다음 실행 계산 |
| Mock Data | Field rule, Seed, JSON/CSV, Preview |
| SVG Optimizer | Sanitize, Minify, Preview, Download |
| Favicon Generator | PNG, ICO, SVG, HTML link markup |
| HTTP Header Builder | CSP/CORS/Cache/Security, 서버 형식 |
| CSS Unit Converter | 7개 단위 환산, `clamp()` |

## 서비스 조합 아이디어

개별 기능을 더 늘리는 것보다 **이미 구현된 도구를 하나의 작업 흐름으로 연결**하면 활용도가 높습니다.

- **API 개발 흐름:** Mock Data → JSON Schema → JSON Studio → API 코드 빌더 → Header/CSP
- **정적 사이트 배포 흐름:** 랜딩페이지 → SEO 검사 → Favicon → SVG 최적화 → README → GitHub Pages
- **데이터 검증 흐름:** CSV → JSON 변환 → JSON Schema → Dashboard
- **설정 파일 흐름:** YAML ↔ JSON → JSON Diff → Schema 검증
- **프론트엔드 디자인 흐름:** 색상/WCAG → CSS Lab → Unit Converter → 이미지/SVG/Favicon

더 자세한 제품 조합 방식은 [docs/PRODUCT_IDEAS.md](docs/PRODUCT_IDEAS.md)에 정리했습니다.

## 폴더 구조

```text
.
├── index.html
├── styles.css
├── app.js
├── README.md
├── 404.html
├── LICENSE
├── CONTRIBUTING.md
├── .nojekyll
├── assets/
│   ├── favicon.svg
│   ├── preview-v3-hero.png
│   ├── preview-v3-tools.png
│   ├── preview-v3-schema.png
│   └── preview-v3-mobile.png
├── docs/
│   ├── DEPLOY.md
│   ├── PRODUCT_IDEAS.md
│   └── QA.md
└── .github/
    └── workflows/
        └── pages.yml
```

## 로컬 실행

정적 파일만 사용하므로 `index.html`을 직접 열어도 대부분 동작합니다. 로컬 서버로 확인하려면:

```bash
python -m http.server 8000
```

브라우저에서 `http://localhost:8000`에 접속합니다.

## GitHub Pages 배포

1. 이 폴더의 **내용물 전체**를 GitHub 저장소 루트에 업로드합니다.
2. `index.html`의 `YOUR_USERNAME`을 실제 GitHub 사용자명으로 변경합니다.
3. 저장소 **Settings → Pages**에서 Source를 **GitHub Actions**로 설정합니다.
4. `main` 브랜치에 push합니다.
5. `.github/workflows/pages.yml`이 정적 파일을 배포합니다.

자세한 내용은 [docs/DEPLOY.md](docs/DEPLOY.md)를 참고하세요.

## 처리 방식 / 보안 메모

- JSON/CSV/YAML/Text/Schema/Mock/Cron/CSS 계산은 브라우저 메모리에서 처리합니다.
- 이미지/Favicon은 Canvas API를 사용합니다.
- SVG 미리보기는 최적화 결과를 이미지 컨텍스트로 표시하며 script/event 속성을 제거합니다.
- API Builder는 요청을 전송하지 않고 Fetch/cURL 코드만 생성합니다.
- JWT는 서명 검증기가 아니라 Header/Payload 디코더입니다.
- HTTP Header Builder는 설정 문자열을 생성하며 서버 설정을 자동 변경하지 않습니다.
- 테마 이외의 사용자 데이터는 서버에 저장하지 않습니다.

## 라이선스

MIT License
