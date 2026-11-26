# DDAREUNGI API 키 발급 상세 가이드

> 키는 **`.env.local` 파일에만** 넣으세요. 채팅·GitHub·스크린샷에 붙여넣지 마세요. (`.env.local`은 `.gitignore`로 제외됩니다)
> 아래 화면 이름은 2026-11 기준 공식 문서를 따랐고, 서비스 화면은 바뀔 수 있어요.

## 필요한 키 한눈에
| 순서 | 환경변수 | 어디서 | 언제 필요 | 비용 |
|---|---|---|---|---|
| 1 | `SEOUL_API_KEY` | 서울 열린데이터광장 | 4단계 따릉이 대여소 | 무료 |
| 2 | `KAKAO_REST_API_KEY`, `NEXT_PUBLIC_KAKAO_JS_KEY` | Kakao Developers | 5단계 지도·자전거 경로 | 무료 쿼터 있음 |
| 3 | `accident_API_KEY`, `weather_API_KEY` | 공공데이터포털 (날씨는 기상청 API허브 키도 가능) | 6단계 사고다발지역 / 7단계 날씨 | 무료 |
| 4 | `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` 중 하나 | OpenRouter / OpenAI / Google AI Studio | 8단계 AI 설명(선택) | 모델에 따라 무료·유료 |

AI는 **없어도 앱이 동작**합니다 (설명 카드만 비활성).

## 1. 서울 열린데이터광장 (`SEOUL_API_KEY`)
1. https://data.seoul.go.kr 회원가입·로그인
2. 데이터셋 "서울특별시 공공자전거 실시간 대여정보"(OA-15493) 페이지 → **인증키 신청** (일반 인증키)
3. 발급된 키를 `SEOUL_API_KEY=` 에 입력
- 한 번에 최대 1,000건까지 조회되므로 앱은 1~1000, 1001~2000 식으로 나눠 호출합니다.

## 2. Kakao Developers (`KAKAO_REST_API_KEY`, `NEXT_PUBLIC_KAKAO_JS_KEY`)
1. https://developers.kakao.com 로그인 → **앱 만들기**
2. **[제품 설정] > [카카오맵]에서 사용 설정 ON** (자전거 경로 REST API 호출에 필요. 무료 쿼터는 처음 사용 설정한 앱에만 적용되는 정책이 있으니 앱을 여러 개 만들지 마세요)
3. **[앱 키]**: REST API 키 → `KAKAO_REST_API_KEY`, JavaScript 키 → `NEXT_PUBLIC_KAKAO_JS_KEY`
4. **[앱] > [플랫폼 키] > [JavaScript 키] > [JavaScript SDK 도메인]** 에 `http://localhost:3000` 과 배포 도메인(`https://xxx.vercel.app`)을 등록 (예전 [플랫폼] > Web 메뉴나 [제품 링크 관리]와 다른 곳입니다)
- JavaScript 키는 브라우저에 노출되는 키라서 도메인 등록이 보호 장치입니다.
- 자전거 경로 API: `GET https://dapi.kakao.com/v2/routing/bicycle`, 헤더 `Authorization: KakaoAK {REST키}`, `start_x/start_y/end_x/end_y`(경도/위도), `route_mode`= `BIKE_ONLY`(자전거도로 우선) / `SHORTEST`(최단) / `ACCESSIBLE`(편안한길). 응답은 도보 경로와 같은 구조(`route.properties.totalDistance` m, `totalTime` 초, `legs[].steps[].path.points`).

## 3. 공공데이터포털 (`accident_API_KEY`, `weather_API_KEY`)
1. https://www.data.go.kr 로그인
2. 아래 두 데이터를 각각 **활용신청** (승인까지 시간이 걸릴 수 있음)
   - 자전거 교통사고 다발지역 (데이터 15056681)
   - 기상청 단기예보 조회서비스 (데이터 15084084)
3. 마이페이지에서 **일반 인증키(Decoding)** 를 사고다발지역은 `accident_API_KEY=`, 날씨는 `weather_API_KEY=` 에 입력 (같은 값이어도 됩니다)
- 두 서비스가 같은 키를 쓰는 경우가 많지만, **각각 활용신청을 해야** 호출됩니다.
- **날씨 키를 기상청 API허브(https://apihub.kma.go.kr)에서 받은 경우**(22자 안팎의 키): 앱이 키 형식을 보고 API허브 주소(`/api/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst`, `authKey`)로 자동 호출합니다. 단, API허브에서도 **예특보 → 단기예보 조회서비스를 따로 활용신청**해야 합니다. 신청하지 않으면 "활용신청이 필요한 API 입니다"(HTTP 403)가 표시됩니다.
- 기상청 예보는 02/05/08/11/14/17/20/23시에 발표되며, 앱은 `src/lib/kma.ts`로 가장 최근 발표시각과 격자(nx, ny)를 계산합니다.

## 4. AI 설명 (선택) — 둘 중 하나
### A. Gemini (학생 프로젝트에 추천: 무료 티어)
1. https://aistudio.google.com/apikey → Google 로그인 → **Create API key**
2. `.env.local`
```
AI_PROVIDER=gemini
AI_MODEL=<AI Studio 모델 목록에서 고른 가볍고 빠른 모델명>
GEMINI_API_KEY=...
```
### C. OpenRouter (여러 회사 모델을 키 하나로)
1. https://openrouter.ai/keys 에서 키 생성 (크레딧 충전 필요)
2. `.env.local`
```
AI_PROVIDER=openrouter
AI_MODEL=openai/gpt-6-luna
OPENROUTER_API_KEY=...
```
- 모델 ID는 https://openrouter.ai/models 에서 확인하세요. 요약용은 작고 저렴한 모델이면 충분합니다.

### B. OpenAI (GPT)
1. https://platform.openai.com/api-keys → 키 생성 (ChatGPT 구독과 별개로 API 결제 설정이 필요할 수 있음)
2. `.env.local`
```
AI_PROVIDER=openai
AI_MODEL=<공식 모델 목록에서 고른 작고 저렴한 모델명>
OPENAI_API_KEY=...
```
- **모델명은 자주 바뀌므로** 각 공식 문서의 최신 목록에서 직접 확인해 `AI_MODEL`에 넣으세요. 코드는 모델명을 고정하지 않습니다.
- 앱은 조회된 숫자만 AI에 전달하고 "새 수치 만들지 않기"를 지시하며, 10분당 10회로 호출을 제한합니다.

## 키를 넣은 뒤 확인
1. `.env.local` 저장 후 `npm run dev` 재시작 (환경변수는 서버 시작 때 읽힙니다)
2. 화면 하단 "설정 체크리스트"에서 각 키가 **설정됨**으로 바뀌는지 확인
3. 로컬 테스트: `npm test` (키 없이 실행되는 계산 로직 테스트)
