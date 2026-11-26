/** 필요한 API 키 안내. 키 값은 들어 있지 않고, 이름·발급처·필요 단계만 담는다. */
export interface KeySpec {
  env: string;
  label: string;
  needFor: string;
  stage: number;
  where: string;
  url: string;
  how: string;
  /** NEXT_PUBLIC_ 키처럼 브라우저에 노출되는 키 */
  browserExposed?: boolean;
  optional?: boolean;
}

export const KEY_SPECS: KeySpec[] = [
  {
    env: "SEOUL_API_KEY",
    label: "서울 열린데이터광장 인증키",
    needFor: "따릉이 대여소·잔여 자전거 (bikeList)",
    stage: 4,
    where: "서울 열린데이터광장",
    url: "https://data.seoul.go.kr",
    how: "로그인 → 마이페이지 또는 'Open API 인증키 신청' → 일반 인증키 발급",
  },
  {
    env: "KAKAO_REST_API_KEY",
    label: "Kakao REST API 키",
    needFor: "자전거 경로 조회, 장소 검색",
    stage: 5,
    where: "Kakao Developers",
    url: "https://developers.kakao.com",
    how: "앱 만들기 → [제품 설정] > [카카오맵]에서 사용 설정 ON → 앱 키에서 REST API 키 확인",
  },
  {
    env: "NEXT_PUBLIC_KAKAO_JS_KEY",
    label: "Kakao JavaScript 키",
    needFor: "지도 표시",
    stage: 5,
    where: "Kakao Developers",
    url: "https://developers.kakao.com",
    how: "같은 앱의 JavaScript 키 확인 → [앱] > [플랫폼 키] > [JavaScript 키] > [JavaScript SDK 도메인]에 http://localhost:3000 과 배포 도메인 등록 (안 되면 배포 주소부터)",
    browserExposed: true,
  },
  {
    env: "accident_API_KEY",
    label: "자전거 사고다발지역 인증키",
    needFor: "자전거 사고다발지역 (데이터 15056681)",
    stage: 6,
    where: "공공데이터포털",
    url: "https://www.data.go.kr",
    how: "자전거 교통사고 다발지역 API에서 활용신청 → 승인 후 마이페이지에서 일반 인증키(Decoding) 확인",
  },
  {
    env: "weather_API_KEY",
    label: "기상청 단기예보 인증키",
    needFor: "기상청 단기예보 (데이터 15084084)",
    stage: 7,
    where: "공공데이터포털",
    url: "https://www.data.go.kr",
    how: "기상청 단기예보 조회서비스에서 활용신청 → 승인 후 마이페이지에서 일반 인증키(Decoding) 확인. 기상청 API허브 키도 되며, 이때는 API허브에서 단기예보 조회서비스를 활용신청해야 함",
  },
  {
    env: "GEMINI_API_KEY",
    label: "Gemini API 키 (선택 · AI 설명, 둘 중 하나)",
    needFor: "AI 경로 설명 (AI_PROVIDER=gemini)",
    stage: 8,
    where: "Google AI Studio",
    url: "https://aistudio.google.com/apikey",
    how: "Google 계정으로 로그인 → Create API key. 무료 티어는 모델별 호출 한도가 있고 AI Studio에서 확인할 수 있어요",
    optional: true,
  },
  {
    env: "OPENAI_API_KEY",
    label: "OpenAI API 키 (선택 · AI 설명, 둘 중 하나)",
    needFor: "AI 경로 설명 (AI_PROVIDER=openai)",
    stage: 8,
    where: "OpenAI Platform",
    url: "https://platform.openai.com/api-keys",
    how: "로그인 → API keys에서 새 키 생성. ChatGPT 구독과 별도로 API 결제 설정이 필요할 수 있어요",
    optional: true,
  },
  {
    env: "OPENROUTER_API_KEY",
    label: "OpenRouter API 키 (선택 · AI 설명, 하나만 선택)",
    needFor: "AI 경로 설명 (AI_PROVIDER=openrouter)",
    stage: 8,
    where: "OpenRouter",
    url: "https://openrouter.ai/keys",
    how: "로그인 → Keys에서 키 생성. 모델 ID는 openrouter.ai/models에서 확인 (예: openai/gpt-6-luna)",
    optional: true,
  },
];
