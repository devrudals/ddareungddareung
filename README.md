# DDAREUNGI

**배포 주소: https://ddareungddareung.vercel.app**

서울 자전거 이동 정보를 한 화면에서 비교하는 웹앱입니다. 따릉이 대여소와 잔여 수량, 자전거 경로 2가지(자전거도로 우선 / 최단), 경로 주변 과거 사고다발지역, 출발지 기상예보, 정보별 기준시각·출처를 지도 위에 보여줍니다.

**자전거 이동의 안전이나 주행 가능 여부를 판정·보증하지 않습니다.** 사고다발지역은 과거 통계, 날씨는 예보값입니다.

## 진행 상황 (단계별 프롬프트 기준)

| 단계 | 내용 | 상태 |
|---|---|---|
| 1 | 프로젝트 생성 (Next.js 16 + TypeScript) | 완료 |
| 2 | 프론트엔드 · 예시 데이터 화면 | 완료 |
| 3 | 백엔드 API Route 뼈대 · 키 설정 | 완료 |
| 4 | 따릉이 bikeList 연결 | 완료 — 실제 응답 확인 |
| 5 | 카카오 지도 · 자전거 경로 · 장소 검색 | 완료 — 실제 응답 확인 |
| 6 | 사고다발지역 | 완료 — 실제 응답 확인 (2025년 통계) |
| 7 | 기상청 단기예보 | 완료 — 실제 응답 확인 (기상청 API허브 4.3 단기예보조회) |
| 8 | AI 경로 설명 (선택) | 코드 완료 (가짜 서버로 검증) — 실제 응답은 화면 버튼으로 확인 필요 |
| 9 | 테스트 · 개선 | 완료 — `docs/TEST_REPORT.md` |
| 10 | GitHub 업로드 · Vercel 배포 | 완료 — 배포 사이트에서 4개 API·지도·경로 확인 |

## 로컬 실행

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local`에 키를 채운 뒤 `npm run dev`를 다시 시작하고 http://localhost:3000 을 엽니다. 키가 없는 항목은 화면 설계용 예시 데이터로 표시되고 출처 표에 '예시'로 구분됩니다.

점검 명령: `npm test` (단위 테스트) · `npx tsc --noEmit` (타입) · `npm run lint` · `npm run build` (배포용 빌드)

## 사용 API

| 정보 | 제공처 | 호출 (서버에서만) |
|---|---|---|
| 따릉이 대여소·잔여 수량 | 서울 열린데이터광장 OA-15493 | `http://openapi.seoul.go.kr:8088/{키}/json/bikeList/{시작}/{끝}/` |
| 장소 검색 | 카카오 로컬 | `GET https://dapi.kakao.com/v2/local/search/keyword.json` |
| 자전거 경로 2종 | 카카오 모빌리티 | `GET https://dapi.kakao.com/v2/routing/bicycle` (`BIKE_ONLY`, `SHORTEST`) |
| 지도 | 카카오맵 JavaScript SDK | 브라우저에서 로드 (허용 도메인 필요) |
| 자전거 사고다발지역 | 도로교통공단 (공공데이터포털 15056681) | `https://apis.data.go.kr/B552061/frequentzoneBicycle/getRestFrequentzoneBicycle` (서울 25개 구) |
| 단기예보 (기온·강수확률) | 기상청 | API허브 키: `https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst` · 공공데이터포털 키: `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst` (키 형식으로 자동 선택) |
| AI 경로 설명 (선택) | OpenRouter / OpenAI / Gemini | 조회 결과만 넘겨 요약 |

앱 안의 API Route: `/api/status` · `/api/stations` · `/api/places` · `/api/routes` · `/api/hotspots` · `/api/weather` · `/api/summary`

## 환경변수

| 이름 | 필수 | 발급처 | 비고 |
|---|---|---|---|
| `SEOUL_API_KEY` | 예 | 서울 열린데이터광장 → 일반 인증키 | |
| `KAKAO_REST_API_KEY` | 예 | Kakao Developers → 앱 → 앱 키 → REST API 키 | 앱의 '카카오맵 사용 설정' ON |
| `NEXT_PUBLIC_KAKAO_JS_KEY` | 예 | Kakao Developers → 앱 키 → JavaScript 키 | 브라우저에 공개되는 키. **JavaScript SDK 도메인**에 사이트 주소 등록 필수 |
| `accident_API_KEY` | 예 | 공공데이터포털 → 자전거 교통사고 다발지역 활용신청 | 일반 인증키(Decoding) |
| `weather_API_KEY` | 예 | 기상청 API허브 → 예특보 → 단기예보 → **4.3 단기예보조회** 활용신청 (또는 공공데이터포털 15084084) | 둘 중 어느 키든 자동 인식 |
| `AI_PROVIDER` | 선택 | `openrouter` / `openai` / `gemini` | |
| `AI_MODEL` | 선택 | 예: `openrouter/free` | |
| `OPENROUTER_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | 선택 | 고른 제공자의 키 하나 | |

- `.env.local`은 `.gitignore`로 제외되어 GitHub에 올라가지 않습니다. 형식은 `.env.example`을 참고하세요.
- `NEXT_PUBLIC_`으로 시작하는 키만 브라우저로 전달되고, 나머지는 서버에서만 쓰입니다.
- 키 발급 상세: `docs/API_KEY_GUIDE.md`

## 배포 (GitHub + Vercel)

1. **GitHub**: https://github.com/new 에서 빈 저장소를 만든 뒤(README·.gitignore 추가하지 않음) 이 폴더에서:
   ```bash
   git init
   git add .
   git commit -m "DDAREUNGI 첫 배포"
   git branch -M main
   git remote add origin https://github.com/{아이디}/{저장소}.git
   git push -u origin main
   ```
   올리기 전에 `git ls-files | grep env` 결과가 `.env.example` 하나뿐인지 확인합니다.
2. **Vercel**: https://vercel.com/new → GitHub로 로그인 → 저장소 Import → Framework는 Next.js(자동) → **Environment Variables**의 Key 칸에 `.env.local` 내용을 통째로 붙여넣기 → Deploy.
   - `NEXT_PUBLIC_KAKAO_JS_KEY`는 빌드할 때 코드에 들어가므로, 나중에 바꾸면 **다시 배포(Redeploy)**해야 반영됩니다.
   - 함수 실행 지역은 `vercel.json`에서 서울(`icn1`)로 지정했습니다 (공공 API가 국내 서버라 응답이 빠르고 안정적).
3. **카카오 도메인 등록**: Kakao Developers → 앱 → 플랫폼 키 → JavaScript 키 → **JavaScript SDK 도메인**에 배포 주소(예: `https://{프로젝트}.vercel.app`)를 추가. 빠지면 지도가 비어 보입니다.

## 배포 후 확인 절차

1. `https://{배포주소}/api/status` → 필요한 키가 모두 `true`인지 (값은 보이지 않고 설정 여부만 나옵니다)
2. 첫 화면 왼쪽 위에 "실제 데이터 3/4개 연결" (경로는 검색 후 4/4)
3. 지도와 대여소 숫자 표시가 나오는지 → 안 나오면 카카오 JavaScript SDK 도메인 확인
4. 오른쪽 위 기상예보에 기온·강수확률·발표시각이 나오는지
5. 대여소 선택 → 목적지(예: 서울숲) 검색 → 두 경로 선과 경로별 사고다발지역 수가 나오는지
6. 아래 '기준시각·출처'를 펼쳐 네 줄 모두 '성공'인지. '실패'면 그 줄에 적힌 이유를 확인
7. 휴대폰으로 열어 아래쪽 패널이 스크롤되는지

## 구조

- `src/app/api/*` — 외부 API 호출 (키는 서버에서만 사용, 통일된 응답 `{status, data, message, fetchedAt, source, basis}`)
- `src/lib` — 응답 해석(`seoul`, `kakao`, `koroad`, `kmaForecast`), 격자 변환·발표시각(`kma`), 거리 계산(`geo`), AI 요약(`ai`)
- `src/components` — 전체화면 지도(`KakaoMap`), 입력 순서대로 떠 있는 패널(①출발 대여소 ②목적지 ③경로 비교 ④사고다발지역), 기상예보, 범례·출처
- `tests/lib.test.ts` — 응답 해석·격자 변환·거리 계산 테스트 18개
- 디자인: 지도 위 유리 패널(Apple HIG Materials, NN/g Glassmorphism 가이드, WCAG 2.2 대비 기준), 아이콘 `lucide-react`, 글꼴 `Wanted Sans`
