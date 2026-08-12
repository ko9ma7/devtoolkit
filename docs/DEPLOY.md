# GitHub Pages 배포 가이드

## 1. 저장소 만들기

GitHub에서 예를 들어 `devtoolkit` 저장소를 만든 뒤 이 폴더의 **내용물 전체**를 저장소 루트에 올립니다.

## 2. 사용자명 수정

`index.html` 안의 `YOUR_USERNAME`을 실제 GitHub 사용자명으로 전체 치환합니다. README 생성기 안의 기본 GitHub 링크와 상단 GitHub 버튼에 사용됩니다.

예시:

```text
https://github.com/my-name/devtoolkit
```

## 3. Pages 설정

저장소에서 **Settings → Pages → Build and deployment → Source → GitHub Actions**를 선택합니다.

이 프로젝트에는 다음 워크플로가 포함되어 있습니다.

```text
.github/workflows/pages.yml
```

`main` 브랜치에 push하면 정적 파일 전체가 Pages artifact로 업로드되고 배포됩니다.

## 4. 배포 전 체크리스트

- `index.html`이 저장소 루트에 있는지
- `styles.css`, `app.js` 경로가 유지되는지
- `assets/favicon.svg`가 존재하는지
- `YOUR_USERNAME`이 남아 있지 않은지
- 브라우저 개발자 도구 Console에 JavaScript 오류가 없는지
- 모바일에서 가로 스크롤이 생기지 않는지

## 5. 커스텀 도메인

커스텀 도메인을 사용할 경우 GitHub Pages 설정에서 도메인을 추가하고 DNS를 설정합니다. 저장소에서 CNAME을 직접 유지해야 하는 운영 방식이라면 Pages 설정과 충돌하지 않도록 배포 절차에 맞춰 관리하세요.
