# DevToolkit v3 QA 체크 결과

## 구조

- 도구 카드: **26개**
- Workspace view: **26개**
- 카드 ↔ Workspace key: 1:1 연결
- 카테고리: 문서 3 / 데이터 8 / 웹·디자인 5 / 개발 7 / 미디어 2 / 텍스트 1
- 중복 HTML id: 없음
- CSV 카드 고정 선택 스타일: 없음
- 초기 `.tool-card.is-active`: **0개**
- 닫기 후 `.tool-card.is-active`: **0개**
- 검색 `cron`: **1개 결과** 확인

## v3 신규 8개 기능 확인

- YAML ↔ JSON: 기본 YAML → JSON 성공, JSON → YAML 성공
- JSON Schema: 정상 샘플 0 errors, 오류 샘플 3 errors, 샘플에서 Schema 생성 확인
- Cron Helper: `*/15 * * * *` → 10개 다음 실행 시각 및 “15분마다 실행” 설명 확인
- Mock Data: 10개 필드 × 12행 생성, Preview 12행 확인
- SVG Optimizer: SVG XML 검증, 결과 생성, 전/후 바이트 감소율 표시 확인
- Favicon: Canvas Preview, favicon/apple-touch `<link>` 코드 생성 확인
- HTTP Header/CSP: CSP와 CORS 포함 Header block 생성 확인
- CSS Unit: `32px → 2rem / 2em / 200% / 2.222222vw / 3.555556vh / 24pt` 확인
- clamp: `clamp(1.25rem, 3vw, 3rem)` 생성 확인

## 기존 주요 기능 회귀 확인

- JSON Studio: Tree/검증/Path
- CSV Analyzer: 통계/표/차트
- CSV ↔ JSON
- Dashboard KPI
- SEO Audit
- WCAG 대비 계산
- CSS Gradient/Shadow
- Text Diff
- JWT/SHA-256/Token
- API Fetch/cURL
- SQL Formatter
- Image Lab
- Text Lab
- Developer Toolbox

## JavaScript / DOM

- `node --check app.js`: 통과
- 브라우저 page error: 0
- 브라우저 console error: 0
- HTML ID 중복: 0

## 반응형

- Desktop QA viewport: 1440×1000
- Mobile QA viewport: 390×844
- Mobile `document.body.scrollWidth`: 390px
- Mobile horizontal overflow: **0px**

## 브라우저 검증 방식

실행 환경에서 `file://` navigation이 차단되어 Chromium/Playwright에 최종 HTML/CSS/JS를 직접 주입한 뒤 DOM, interaction, responsive layout, screenshot을 검증했습니다. GitHub Pages 배포본에서는 정적 파일이 정상적인 HTTPS origin에서 로드됩니다.
