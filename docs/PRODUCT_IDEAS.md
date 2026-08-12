# DevToolkit 제품 조합 아이디어

이 문서는 “언젠가 추가할 기능 목록”이 아닙니다. **현재 구현된 26개 도구를 서로 연결해 더 큰 작업 흐름으로 사용하는 방법**을 정리합니다.

## 공통 UX 원칙

모든 도구는 가능한 한 다음 흐름을 공유합니다.

**입력 → 검증/변환/분석 → 즉시 미리보기 → 복사/다운로드**

이 공통 구조 덕분에 서로 다른 도구도 하나의 서비스처럼 연결해서 사용할 수 있습니다.

## 1. API Prototype Workspace

**Mock Data Generator → JSON Schema → JSON Studio → API Builder → HTTP Header/CSP**

1. Mock Data에서 테스트 객체를 만든다.
2. 샘플 JSON에서 Schema를 자동 생성한다.
3. JSON Studio로 구조와 경로를 확인한다.
4. API Builder에서 Fetch/cURL 요청 코드를 만든다.
5. Header Builder에서 CORS/CSP/Cache 정책을 준비한다.

이 조합은 백엔드가 준비되기 전 프론트엔드/API 계약 테스트에 특히 잘 맞습니다.

## 2. Static Site Launch Workspace

**Landing Builder → Markdown/README → SEO → WCAG → SVG → Favicon → GitHub Pages**

페이지 초안부터 저장소 설명, 검색 메타, 접근성 색상, 아이콘 최적화와 배포 자료까지 한 서비스 안에서 이어집니다.

## 3. Data QA Workspace

**CSV Analyzer → CSV↔JSON → JSON Schema → JSON Diff → Dashboard**

- CSV 품질/결측/중복 확인
- JSON 구조 변환
- Schema 기반 입력 검증
- 이전 버전과 데이터 구조 차이 비교
- KPI/차트로 결과 확인

## 4. Config Migration Workspace

**YAML ↔ JSON → JSON Studio → JSON Diff → JSON Schema**

환경설정 파일을 JSON으로 변환한 뒤 구조 탐색, 버전 차이 비교, 규칙 검증까지 이어갈 수 있습니다.

## 5. Frontend Asset Workspace

**Color/WCAG → CSS Gradient/Shadow → CSS Unit → Image Lab → SVG Optimizer → Favicon**

디자인 토큰을 만들고, 단위를 정리하고, 래스터/벡터 자산과 favicon을 브라우저에서 마무리합니다.

## 6. 반복 작업 자동화용 UX 아이디어

현재 26개 도구의 기능을 바꾸지 않고도 다음 UI 개선을 적용할 수 있습니다.

- 최근 사용 도구 5개 LocalStorage 저장
- 즐겨찾기 Pin
- `Ctrl/Cmd + K` Command Palette
- 도구별 샘플 입력 전환
- 결과 패널 전체화면
- 민감 데이터 도구를 제외한 입력 자동 저장
- 처리 시간/원본·결과 바이트 공통 표시
- `#tool-json`, `#tool-schema` 같은 Deep link 공유
- 키보드 단축키
- 성공/오류 상태 규격 통일

## 코드 구조 권장

현재 버전은 GitHub Pages에 **빌드 단계 없이 바로 올리는 구조**를 우선해 `index.html + styles.css + app.js`를 유지합니다.

도구 수가 계속 늘어날 경우 다음처럼 모듈화하면 유지보수가 쉬워집니다.

```text
src/
├── core/
│   ├── router.js
│   ├── storage.js
│   └── utils.js
├── tools/
│   ├── json-studio.js
│   ├── csv-analyzer.js
│   ├── yaml-json.js
│   ├── json-schema.js
│   ├── cron-helper.js
│   └── ...
├── ui/
│   ├── toast.js
│   ├── tool-shell.js
│   └── command-palette.js
└── styles/
```

핵심은 “새 기능 예정” 목록을 전면에 보여주는 것이 아니라, **이미 구현된 도구를 더 빠르게 찾고 서로 연결해서 쓰게 하는 것**입니다.
