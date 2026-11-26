import { hasEnv, respond } from "@/lib/api";
import { explainKoroadError, parseHotspots } from "@/lib/koroad";
import type { Hotspot } from "@/lib/types";

const SOURCE = "도로교통공단 자전거 교통사고 다발지역 (공공데이터포털)";
const ENDPOINT = "https://apis.data.go.kr/B552061/frequentzoneBicycle/getRestFrequentzoneBicycle";
const SIDO_SEOUL = "11";
// 서울 25개 자치구 법정동 시군구 코드 (이 API는 구 단위로 조회)
const GU: Record<string, string> = {
  "110": "종로구", "140": "중구", "170": "용산구", "200": "성동구", "215": "광진구", "230": "동대문구", "260": "중랑구",
  "290": "성북구", "305": "강북구", "320": "도봉구", "350": "노원구", "380": "은평구", "410": "서대문구", "440": "마포구",
  "470": "양천구", "500": "강서구", "530": "구로구", "545": "금천구", "560": "영등포구", "590": "동작구", "620": "관악구",
  "650": "서초구", "680": "강남구", "710": "송파구", "740": "강동구",
};
const PROBE_GU = ["680", "710", "560"]; // 연도 탐색용 (다발지역이 많은 구)
const TTL_MS = 24 * 60 * 60 * 1000; // 연 단위 통계라 하루 캐시
const PARTIAL_TTL_MS = 10 * 60 * 1000; // 일부 구가 빠진 결과는 10분만 쓰고 다시 받는다
const CONCURRENCY = 5;

class KoroadError extends Error {
  constructor(public code: string) {
    super(explainKoroadError(code));
  }
}

interface Loaded {
  at: number;
  year: string;
  hotspots: Hotspot[];
  failedGu: string[];
  /** 진단용: 실패한 구의 오류 코드 (키·주소는 담지 않음) */
  failedCodes: string[];
}

let cache: Loaded | null = null;
let inflight: Promise<Loaded> | null = null;

function serviceKey(): string {
  const k = process.env.accident_API_KEY!.trim();
  // 포털의 'Encoding 키'(%가 들어 있음)를 넣은 경우 이중 인코딩을 막는다
  try {
    return k.includes("%") ? decodeURIComponent(k) : k;
  } catch {
    return k;
  }
}

async function fetchGu(key: string, year: string, gu: string): Promise<Hotspot[]> {
  const url = new URL(ENDPOINT);
  url.searchParams.set("ServiceKey", key);
  url.searchParams.set("searchYearCd", year);
  url.searchParams.set("siDo", SIDO_SEOUL);
  url.searchParams.set("guGun", gu);
  url.searchParams.set("type", "json");
  url.searchParams.set("numOfRows", "100");
  url.searchParams.set("pageNo", "1");
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  } catch {
    throw new KoroadError("NETWORK");
  }
  if (!res.ok) throw new KoroadError(`HTTP ${res.status}`);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new KoroadError("NOT_JSON"); // 인증 실패 시 XML 오류가 올 수 있다
  }
  const parsed = parseHotspots(json, year);
  if (!parsed.ok) throw new KoroadError(parsed.code);
  return parsed.hotspots;
}

async function inBatches<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += n) out.push(...(await Promise.allSettled(items.slice(i, i + n).map(fn))));
  return out;
}

async function loadAll(key: string): Promise<Loaded> {
  const forced = process.env.ACCIDENT_YEAR?.trim();
  const thisYear = new Date().getFullYear();
  const candidates = forced && /^\d{4}$/.test(forced) ? [forced] : [1, 2, 3, 4].map((d) => String(thisYear - d));

  // 가장 최근에 데이터가 있는 연도를 찾는다
  let year: string | null = null;
  let lastErr: KoroadError | null = null;
  for (const y of candidates) {
    const probe = await Promise.allSettled(PROBE_GU.map((g) => fetchGu(key, y, g)));
    const okOnes = probe.filter((p): p is PromiseFulfilledResult<Hotspot[]> => p.status === "fulfilled");
    if (okOnes.some((p) => p.value.length > 0)) {
      year = y;
      break;
    }
    const rej = probe.find((p) => p.status === "rejected") as PromiseRejectedResult | undefined;
    if (okOnes.length === 0 && rej) {
      lastErr = rej.reason as KoroadError;
      break; // 인증/네트워크 오류는 연도를 바꿔도 소용없다
    }
  }
  if (!year) throw lastErr ?? new KoroadError("NO_YEAR");

  const guList = Object.keys(GU);
  const results = await inBatches(guList, CONCURRENCY, (g) => fetchGu(key, year!, g));
  const hotspots: Hotspot[] = [];
  const retry: string[] = [];
  results.forEach((r, i) => (r.status === "fulfilled" ? hotspots.push(...r.value) : retry.push(guList[i])));
  if (retry.length === guList.length) throw new KoroadError("NETWORK");
  // 실패한 구는 한 번 더, 하나씩 천천히 시도한다 (동시 요청이 많을 때 일시적으로 실패하는 경우가 있음)
  const failedGu: string[] = [];
  const failedCodes: string[] = [];
  for (const g of retry) {
    try {
      hotspots.push(...(await fetchGu(key, year, g)));
    } catch (e) {
      failedGu.push(GU[g]);
      failedCodes.push(e instanceof KoroadError ? e.code : "UNKNOWN");
    }
  }
  // 같은 지점이 구 경계에서 중복될 수 있어 id로 제거
  const uniq = [...new Map(hotspots.map((h) => [h.id, h])).values()];
  return { at: Date.now(), year, hotspots: uniq, failedGu, failedCodes };
}

export async function GET() {
  if (!hasEnv("accident_API_KEY")) {
    return respond({ status: "unavailable", source: SOURCE, message: "accident_API_KEY가 설정되지 않았습니다. .env.local에 입력해 주세요 (6단계)." });
  }
  try {
    let c = cache;
    if (!c || Date.now() - c.at > (c.failedGu.length > 0 ? PARTIAL_TTL_MS : TTL_MS)) {
      inflight ??= loadAll(serviceKey()).finally(() => {
        inflight = null;
      });
      c = await inflight;
      cache = c;
    }
    const partial = c.failedGu.length > 0 ? ` 일부 자치구(${c.failedGu.join(", ")})는 가져오지 못해 빠져 있습니다.` : "";
    return respond({
      status: "ok",
      source: SOURCE,
      data: { hotspots: c.hotspots, year: c.year, failedGu: c.failedGu, failedCodes: c.failedCodes },
      basis: `${c.year}년 통계. 1년간 반경 200m 안에 자전거 사고가 4건 이상(사망 포함 시 3건 이상) 난 지점으로, 과거 통계이며 실시간 위험도가 아닙니다.${partial}`,
      fetchedAt: new Date(c.at).toISOString(),
    });
  } catch (e) {
    const message = e instanceof KoroadError ? e.message : "사고다발지역 정보를 가져오지 못했습니다.";
    return respond({ status: "error", source: SOURCE, message: `${message} 0건이 아니라 '조회 불가' 상태입니다.` }, { status: 502 });
  }
}
