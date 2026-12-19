# ECONOMY INSIGHT

갤럭시 S25+ 우선 반응형 경제 브리핑 웹사이트.

## GitHub Pages 배포
1. 저장소 `xacarrot.github.io`의 최상위(root)에 이 압축파일의 내용을 업로드합니다.
2. GitHub 저장소의 **Settings → Pages**에서 Build and deployment가 `Deploy from a branch`, Branch가 `main` / `/(root)`인지 확인합니다.
3. `index.html`이 저장소 최상위에 있는지 확인한 뒤 `https://xacarrot.github.io/`에 접속합니다.

## 현재 포함된 기능
- 오전 / 장 마감 브리핑 전환
- 글로벌 뉴스 헤드라인 영역
- 한국 증시 주도 테마 분석 영역
- 시장 지표 영역
- 날짜별 브리핑 아카이브
- 모바일 반응형 화면

## 데이터 관련 중요 안내
`data/briefings.json`에는 화면 확인용 샘플이 들어 있습니다. **현재는 실제 뉴스·시세가 자동 수집되지 않으며, 투자 판단에 사용할 실시간 정보가 아닙니다.**
자동 업데이트를 구현하려면 뉴스·시세 공급원과 이용 조건을 확정하고, 데이터 수집 및 검증 스크립트를 GitHub Actions에 연결해야 합니다. 유료 API 키가 필요하다면 GitHub 저장소의 Settings → Secrets and variables → Actions에 보관하고 HTML/JavaScript에 직접 넣지 마세요.
