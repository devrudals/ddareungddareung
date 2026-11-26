import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { LAT, LNG, badRequest, hasEnv, respond } from "@/lib/api";
import { latestBase, toGrid } from "@/lib/kma";
import { parseForecast } from "@/lib/kmaForecast";
import type { Weather } from "@/lib/types";

// 같은 단기예보를 두 곳에서 받을 수 있다. 키 형식으로 발급처를 구분한다:
// 기상청 API허브(apihub.kma.go.kr) authKey는 22자 안팎의 영문·숫자, 공공데이터포털 인증키는 64자 이상
const PROVIDERS = {
  apihub: { source: "기상청 API허브 단기예보", url: "https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst", keyParam: "authKey", portal: "기상청 API허브(apihub.kma.go.kr)" },
  datagokr: { source: "기상청 단기예보 (공공데이터포털)", url: "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst", keyParam: "serviceKey", portal: "공공데이터포털(data.go.kr)" },
} as const;
const isApiHubKey = (k: string) => /^[A-Za-z0-9_-]{16,30}$/.test(k);
const SOURCE = "기상청 단기예보";
const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; body: { weather: Weather; basis: string; source: string } }>();

const hhmm = (t: string) => `${t.slice(0, 2)}:${t.slice(2)}`;
const ymd = (d: string) => `${d.slice(4, 6)}/${d.slice(6)}`;

export async function GET(request: NextRequest) {
  await connection();
  const sp = request.nextUrl.searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  if (!sp.get("lat") || !sp.get("lng") || !(lat >= LAT[0] && lat <= LAT[1]) || !(lng >= LNG[0] && lng <= LNG[1])) {
    return badRequest(SOURCE, "lat, lng 쿼리가 필요합니다 (대한민국 범위의 숫자).");
  }
  if (!hasEnv("weather_API_KEY")) return respond({ status: "unavailable", source: SOURCE, message: "weather_API_KEY가 설정되지 않았습니다. .env.local에 입력해 주세요 (7단계)." });

  const { nx, ny } = toGrid(lat, lng);
  const now = new Date();
  const { baseDate, baseTime } = latestBase(now);
  const cacheKey = `${nx},${ny},${baseDate}${baseTime}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return respond({ status: "ok", data: hit.body.weather, source: hit.body.source, basis: hit.body.basis, fetchedAt: new Date(hit.at).toISOString() });
  }

  let key = process.env.weather_API_KEY!.trim();
  try {
    if (key.includes("%")) key = decodeURIComponent(key);
  } catch {
    /* 그대로 사용 */
  }
  const P = PROVIDERS[isApiHubKey(key) ? "apihub" : "datagokr"];
  const url = new URL(P.url);
  url.searchParams.set(P.keyParam, key);
  url.searchParams.set("pageNo", "1");
  url.searchParams.set("numOfRows", "100"); // 발표 직후 약 8시간치면 충분 (시간당 12개 항목)
  url.searchParams.set("dataType", "JSON");
  url.searchParams.set("base_date", baseDate);
  url.searchParams.set("base_time", baseTime);
  url.searchParams.set("nx", String(nx));
  url.searchParams.set("ny", String(ny));

  const fail = (message: string) => respond({ status: "error", source: P.source, message: `기상예보 조회 불가: ${message}` }, { status: 502 });
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25000) });
  } catch (e) {
    // 원인 코드만 알려준다 (주소·키는 싣지 않음). 예: TimeoutError, UNABLE_TO_VERIFY_LEAF_SIGNATURE
    const err = e as { name?: string; cause?: { code?: string } };
    return fail(`기상청 서버에 연결하지 못했습니다 (원인: ${err.cause?.code ?? err.name ?? "알 수 없음"}).`);
  }
  if (res.status === 401 || res.status === 403) {
    // API허브는 {"result":{"status":403,"message":"..."}} 형태로 이유를 알려준다
    let detail = "";
    try {
      const j = (await res.json()) as { result?: { message?: unknown } };
      if (typeof j?.result?.message === "string") detail = ` 응답: "${j.result.message.slice(0, 80)}".`;
    } catch {
      /* 본문 없음 */
    }
    return fail(`인증이 거부됐습니다(HTTP ${res.status}).${detail} ${P.portal}에서 단기예보 조회서비스 활용신청이 승인됐는지, weather_API_KEY가 맞는지 확인하세요.`);
  }
  if (res.status === 429) return fail("호출 허용량을 넘었습니다. 잠시 후 다시 시도하세요.");
  if (!res.ok) return fail(`기상청 서버가 HTTP ${res.status}로 응답했습니다.`);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    // 인증 오류 등은 JSON이 아니라 XML로 오는 경우가 있다
    return fail(`응답이 JSON이 아닙니다. weather_API_KEY와 ${P.portal} 활용신청 승인 상태를 확인하세요.`);
  }
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  const nowDate = `${kst.getUTCFullYear()}${p(kst.getUTCMonth() + 1)}${p(kst.getUTCDate())}`;
  const parsed = parseForecast(json, nowDate, `${p(kst.getUTCHours())}00`);
  if (!parsed.ok) return fail(parsed.message);

  const { pick } = parsed;
  const weather: Weather = {
    tempC: pick.tempC,
    popPct: pick.popPct,
    announcedAt: `발표 ${ymd(baseDate)} ${hhmm(baseTime)}`,
    targetAt: `예보 ${ymd(pick.fcstDate)} ${hhmm(pick.fcstTime)}`,
  };
  const basis = `격자 (${nx}, ${ny}) · 발표 ${baseDate} ${baseTime} 기준 · 현재 실측값이 아닌 예보값`;
  cache.set(cacheKey, { at: Date.now(), body: { weather, basis, source: P.source } });
  return respond({ status: "ok", data: weather, source: P.source, basis });
}
