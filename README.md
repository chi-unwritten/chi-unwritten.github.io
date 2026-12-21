# CHI — 온라인 전시 (chi.unwritten)

치(`@chi.unwritten`)의 첫 온라인 웹 전시관. 정적 파일만으로 동작한다. 빌드 없음.

- 전시: **Unwritten Revision / Breathing Grid / Exposed Several Times / The Last Stroke / Where They Touched / After the Water Left / Where the Water Returned / Where It Dried Twice / Where It Was Touched / The Terrain After the Hand**, 2026
- 색: 종이 `#F3F0E9` · 먹 `#151417` · 붉은 표식 `#96422D`
- 언어: EN / KR 토글(기본 EN, 선택은 `localStorage`에 저장, `?lang=ko`로도 진입)

## 구조

```
chi_exhibition/
  index.html              전시 페이지 (한·영 본문이 모두 들어 있고 CSS로 전환)
  css/site.css            전체 스타일
  js/breathing-grid.js    작품 02의 Canvas 2D 엔진 (외부 라이브러리 없음)
  js/touched-paper.js     작품 09의 인터랙티브 엔진 — 손이 닿은 자리에서만 물이 스며 마름 (외부 라이브러리 없음)
  js/site.js              언어 전환 · 확대 보기 · 전체 화면 · 작품 09 캔버스 연결
  assets/
    work_01.jpg           작품 01, 표시·확대용 (1800 × 2400, q93 4:4:4, 505 KB)
    work_01.png           작품 01 원본 복사 (1800 × 2400, 3.0 MB) — 보존용
    work_03.jpg           작품 03, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_04.jpg           작품 04, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_05.jpg           작품 05, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_06.jpg           작품 06, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_07.jpg           작품 07, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_08.jpg           작품 08, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_09.jpg           작품 09 정지 도판 (1400 × 1867, 정지 상태 예시)
    work_10.jpg           작품 10, 표시·확대용 (1800 × 2400, q93 4:4:4)
    work_02_still.jpg     작품 02 스틸 (1400 × 1400, 247 KB)
    avatar.jpg            프로필 심볼 크롭 (480 × 480, 12 KB)
    og.jpg                공유 미리보기 (1200 × 630, 93 KB)
    favicon.svg           파비콘
  space/                  3D 전시관 《CHI — In Space》 (https://chi-unwritten.github.io/space/)
    index.html            3D 전시관 (three.js, WebGL; 2D 도록으로 돌아가는 링크는 `../`)
    css/gallery.css       3D 전시관 스타일
    js/                   장면·건축·카메라·작품 패널·앰비언스 (data.js의 TWO_D_URL = "../")
    vendor/               three.module.min.js
    assets/               3D 전시관용 도판·파비콘
```

## 로컬에서 보기

```bash
cd chi-unwritten
python3 -m http.server 8000
# http://localhost:8000/
```

`index.html`을 브라우저로 직접 열어도 동작한다(별도 서버 없이). 파일을 열면 바로 실행되고, 포인터를 움직이면 실이 반응한다.

## GitHub Pages 배포

1. `chi-unwritten/chi-unwritten.github.io` 저장소(프로필 저장소, public)의 `main` 브랜치에 이 폴더의 내용(`index.html`, `css/`, `js/`, `assets/`, `space/`, `README.md`)을 올린다.
2. Settings → Pages → Source: `Deploy from a branch`, Branch: `main` / `/(root)`.
3. 주소: `https://chi-unwritten.github.io/`

배포 후 확인할 것:

- `index.html`의 `og:image`, `og:url`, `canonical`이 위 주소로 되어 있다. 저장소 이름이나 도메인이 달라지면 이 세 줄을 바꾼다.
- 인스타그램 프로필의 웹사이트 링크(모바일 앱에서만 수정 가능)에 위 주소를 넣으면 된다.

## 메모

- 작품 02는 페이지 안에 직접 통합된 Canvas 2D 엔진이다. 원본 엔진은 전체 화면 크기를 전제로 픽셀 상수(150 / 470 / 30 px 등)가 박혀 있어서, 전시관에서는 그 상수를 캔버스 높이에 대한 비율로 바꿨다. 덕분에 폰(350 px)부터 큰 화면(900 px)까지 스틸 이미지와 같은 구도를 유지한다.
- 움직임 최소화 설정(`prefers-reduced-motion: reduce`)이 켜져 있으면 스틸이 먼저 보이고, `작품 재생`을 눌러야 움직인다. 자바스크립트가 없어도 스틸이 그대로 보인다.
- 화면 밖으로 나가거나 탭이 가려지면 그리기를 멈춘다.
- 작품 01의 표시용 파일은 JPEG(q93, 4:4:4)이고 원본 PNG는 `assets/work_01.png`에 그대로 보관했다.
- 작품 09(「건드린 자리」)는 페이지 안과 3D 전시관 09실(서쪽 벽) 양쪽에서 같은 규칙으로 살아 움직인다. 누르면(클릭) 둥근 웅덩이가 부풀고, 끌면(드래그) 물이 길을 따라 번지고, 가만히 머물면(호버 0.55초부터 약 4초까지) 아주 천천히 스민다. 손을 떼면 스스로 마르며 가장자리에 물결 자국과 이중 테두리, 두꺼운 곳에 실금, 젖은 종이의 오그라듦이 남는다. 이미 마른 자리를 다시 건드리면 옛 먹이 풀려 그 자리가 뒤집힌다. 붉은 실은 물이 젖은 자리 위에서만 포인터를 따라오고, 물이 마르면 그 자리에 매듭지어 멈춘다. `새 종이`로 처음 상태로 돌리고 `이미지 저장`으로 현재 장면을 PNG로 내려받는다.
- 3D 09실에서 작품 앞(약 6ｍ 이내)에 서서 작품을 누르거나 끌면 레이캐스트한 UV 좌표가 같은 엔진으로 들어간다. 가까이 서서 작품을 바라보기만 해도 시선이 닿은 자리가 아주 천천히 젖는다. 밖에서는 물이 마르는 계산만 이어 가고 텍스처는 올리지 않는다.
- 작품 10(「손이 떠난 지형」)은 손이 떠난 뒤의 종이를 그린 정지 회화다. 마른 판의 균열, 물러서다 멈춘 턱, 두 물 사이에 밀려 쌓인 능선과 빠져나간 물길, 땅에 말라붙은 붉은 실이 모두 코드로 계산된다. 3D 전시관 10실(북쪽, 09실 북쪽 벽의 문에서 이어짐)은 바닥이 그 지형대로 도톰하게 솟은 지형면이고, 천장에는 열 가닥의 등고선 모양 슬릿에서 빛이 내린다. 붉은 실은 문에서 작업 벽까지 골짜기 바닥을 따라 놓여 있다.
