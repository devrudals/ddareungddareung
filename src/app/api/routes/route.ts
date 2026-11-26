import type { NextRequest } from "next/server";
import { LAT, LNG, badRequest, hasEnv, numParam, respond } from "@/lib/api";
import { parseBikeRoute } from "@/lib/kakao";
import { allow } from "@/lib/rateLimit";
import type { RoutePath } from "@/lib/types";

const SOURCE = "카카오 모빌리티 (자전거 경로)";

const MODES = [
  { id: "bike-only", label: "자전거도로 우선", mode: "BIKE_ONLY" },
  { id: "shortest", label: "최단 경로", mode: "SHORTEST" },
] as const;

async function fetchMode(key: string, mode: string, o: { lat: number; lng: number }, d: { lat: number; lng: number }) {
  const url = new URL("https://dapi.kakao.com/v2/routing/bicycle");
  url.searchParams.set("start_x", String(o.lng));
  url.searchParams.set("start_y", String(o.lat));
  url.searchParams.set("end_x", String(d.lng));
  url.searchParams.set("end_y", String(d.lat));
  url.searchParams.set("route_mode", mode);
  const res = await fetch(url, { headers: { Authorization: `KakaoAK ${key}` }, cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (res.status === 401 || res.status === 403) return { ok: false as const, message: "카카오 인증 오류입니다. 앱의 '카카오맵 사용 설정'과 REST API 키를 확인해 주세요." };
  if (res.status === 429) return { ok: false as const, message: "카카오 API 호출 한도를 넘었습니다. 잠시 후 다시 시도해 주세요." };
  if (!res.ok) return { ok: false as const, message: `카카오 API 오류 (HTTP ${res.status})` };
  return parseBikeRoute(await res.json());
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const oLat = numParam(sp, "originLat", ...LAT);
  const oLng = numParam(sp, "originLng", ...LNG);
  const dLat = numParam(sp, "destLat", ...LAT);
  const dLng = numParam(sp, "destLng", ...LNG);
  if (oLat === null || oLng === null || dLat === null || dLng === null) {
    return badRequest(SOURCE, "originLat, originLng, destLat, destLng 쿼리가 필요합니다 (대한민국 범위의 숫자).");
  }
  if (!hasEnv("KAKAO_REST_API_KEY")) {
    return respond({ status: "unavailable", source: SOURCE, message: "KAKAO_REST_API_KEY가 설정되지 않았습니다. .env.local에 입력해 주세요 (5단계)." });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(`routes:${ip}`, 20)) return respond({ status: "error", source: SOURCE, message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, { status: 429 });

  const key = process.env.KAKAO_REST_API_KEY!.trim();
  const o = { lat: oLat, lng: oLng };
  const d = { lat: dLat, lng: dLng };
  const results = await Promise.all(
    MODES.map(async (m) => {
      try {
        return { m, r: await fetchMode(key, m.mode, o, d) };
      } catch {
        return { m, r: { ok: false as const, message: "경로 조회에 실패했습니다." } };
      }
    }),
  );

  const routes: RoutePath[] = [];
  const failed: { id: string; label: string; message: string }[] = [];
  for (const { m, r } of results) {
    if (r.ok) routes.push({ id: m.id, label: m.label, distanceM: r.distanceM, durationMin: r.durationMin, hotspotDistancesM: null, path: r.path });
    else failed.push({ id: m.id, label: m.label, message: r.message });
  }
  if (routes.length === 0) {
    return respond({ status: "error", source: SOURCE, message: failed[0]?.message ?? "경로를 찾지 못했습니다." }, { status: 502 });
  }
  return respond({ status: "ok", source: SOURCE, data: { routes, failed }, basis: "조회 시점 기준 경로. 도로 통제·교통 상황은 반영되지 않을 수 있습니다." });
}
