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

## 데이터 구성과 자동 업데이트
- **뉴스(자동)**: `scripts/fetch-news.mjs`가 국내(연합뉴스·한국경제·매일경제)와 해외(BBC·CNBC·연합뉴스 세계·한국경제 국제) RSS에서 제목·출처·발행시각·**원문 링크**만 수집해 `data/briefings.json`에 반영합니다. 본문은 복제하지 않습니다.
- **실행 시각**: GitHub Actions가 평일 07:00 KST(오전), 16:00 KST(장 마감)에 실행합니다. Actions 탭에서 `Run workflow`로 수동 실행도 가능합니다. 주말은 건너뜁니다.
- **시세(자동)**: 오전 브리핑은 나스닥·다우(전일 미국장 종가), 장 마감 브리핑은 코스피·코스닥을 자동 입력합니다(Yahoo Finance·Stooq·네이버 증권 순으로 시도, 값이 비정상이면 비워 둠). 직접 입력한 값은 덮어쓰지 않습니다(자동 값에는 `market.source: "auto"`).
- **주도 테마·체크포인트(자동)**: 저장소 Secrets에 `ANTHROPIC_API_KEY`를 등록하면 Claude가 수집된 헤드라인과 지수만 근거로 작성합니다(`ANTHROPIC_MODEL`로 모델 변경 가능). 키가 없거나 실패하면 키워드 집계 방식으로 대체합니다. 직접 작성한 테마는 덮어쓰지 않습니다(자동 값에는 `analysis_source: "auto"`).
- 피드가 실패하면 해당 피드만 건너뛰고, 모두 실패하면 기존 데이터를 유지합니다. 에디터 노트는 제거했습니다.
