import type { NextRequest } from "next/server";
import { LAT, LNG, badRequest, hasEnv, numParam, respond } from "@/lib/api";
import { haversineM } from "@/lib/geo";
import { explainSeoulError, parseBikeList } from "@/lib/seoul";
import type { Station } from "@/lib/types";

const SOURCE = "서울 열린데이터광장 (따릉이 실시간 대여정보 bikeList)";
const BASIS = "서울시가 제공한 실시간 대여정보. 대여 가능 자전거 수는 갱신 시점 값이라 현장과 다를 수 있습니다.";
const RADII = [500, 1000, 2000, 5000];
const PAGE = 1000; // 서울 API는 한 번에 최대 1,000건
const MAX_PAGES = 5;
const TTL_MS = 60_000;

let cache: { at: number; stations: Station[] } | null = null;

class SeoulError extends Error {
  constructor(public code: string) {
    super(explainSeoulError(code));
  }
}

async function loadAll(key: string): Promise<Station[]> {
  const all: Station[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const start = page * PAGE + 1;
    // 키는 URL 경로에 들어가므로 오류 메시지·로그에 URL을 절대 싣지 않는다
    const url = `http://openapi.seoul.go.kr:8088/${encodeURIComponent(key)}/json/bikeList/${start}/${start + PAGE - 1}/`;
    let res: Response;
    try {
      res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    } catch {
      throw new SeoulError("NETWORK");
    }
    if (!res.ok) throw new SeoulError(`HTTP ${res.status}`);
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new SeoulError("PARSE");
    }
    const parsed = parseBikeList(json);
    if (!parsed.ok) {
      if (parsed.code === "INFO-200" && page > 0) break; // 마지막 페이지 다음: 정상 종료
      throw new SeoulError(parsed.code);
    }
    all.push(...parsed.stations);
    if (parsed.rowCount < PAGE) break;
  }
  return all;
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const lat = numParam(sp, "lat", ...LAT);
  const lng = numParam(sp, "lng", ...LNG);
  const radius = numParam(sp, "radius", 1, 100000) ?? 1000;
  if (lat === null || lng === null) return badRequest(SOURCE, "lat, lng 쿼리가 필요합니다 (대한민국 범위의 숫자).");
  if (!RADII.includes(radius)) return badRequest(SOURCE, "radius는 500, 1000, 2000, 5000 중 하나여야 합니다.");

  if (!hasEnv("SEOUL_API_KEY")) {
    return respond({ status: "unavailable", source: SOURCE, message: "SEOUL_API_KEY가 설정되지 않았습니다. .env.local에 입력해 주세요 (4단계)." });
  }

  try {
    if (!cache || Date.now() - cache.at > TTL_MS) {
      cache = { at: Date.now(), stations: await loadAll(process.env.SEOUL_API_KEY!.trim()) };
    }
    const nearby = cache.stations
      .map((s) => ({ ...s, distanceM: haversineM(lat, lng, s.lat, s.lng) }))
      .filter((s) => s.distanceM <= radius)
      .sort((a, b) => a.distanceM - b.distanceM);
    return respond({
      status: "ok",
      source: SOURCE,
      data: { stations: nearby, totalStations: cache.stations.length },
      basis: BASIS,
      fetchedAt: new Date(cache.at).toISOString(),
    });
  } catch (e) {
    const message = e instanceof SeoulError ? e.message : "대여소 정보를 가져오지 못했습니다.";
    return respond({ status: "error", source: SOURCE, message: `${message} 0건이 아니라 '조회 불가' 상태입니다.` }, { status: 502 });
  }
}
