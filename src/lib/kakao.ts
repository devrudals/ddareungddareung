/**
 * 카카오 REST 응답 파서 (장소 검색, 자전거 경로). 외부 모듈을 값으로 import하지 않아 Node에서 단독 테스트할 수 있다.
 * 자전거 경로 응답은 공식 문서상 '도보 경로 응답과 동일'하므로 그 구조(route.properties, route.legs[].steps[].path.points)를 따른다.
 */
import type { Place } from "./types";

export type LatLng = { lat: number; lng: number };

const asObj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

export function parsePlaces(json: unknown): Place[] {
  const docs = asObj(json)?.documents;
  if (!Array.isArray(docs)) return [];
  const out: Place[] = [];
  for (const d of docs) {
    const o = asObj(d);
    const lng = num(o?.x);
    const lat = num(o?.y); // 카카오: x = 경도, y = 위도
    const id = typeof o?.id === "string" ? o.id : "";
    const name = typeof o?.place_name === "string" ? o.place_name.trim() : "";
    if (!o || !id || !name || lat === null || lng === null || lat < 33 || lat > 39 || lng < 124 || lng > 132) continue;
    const road = typeof o.road_address_name === "string" ? o.road_address_name.trim() : "";
    const jibun = typeof o.address_name === "string" ? o.address_name.trim() : "";
    out.push({ id, name, address: road || jibun, lat, lng });
  }
  return out;
}

export type BikeRouteResult =
  | { ok: true; distanceM: number; durationMin: number; path: LatLng[] }
  | { ok: false; code: string; message: string };

const STATUS_MESSAGE: Record<string, string> = {
  SAME_POINT: "출발지와 도착지가 같습니다.",
  START_LINK_NOT_FOUND: "출발지 근처에서 자전거로 갈 수 있는 길을 찾지 못했습니다.",
  END_LINK_NOT_FOUND: "도착지 근처에서 자전거로 갈 수 있는 길을 찾지 못했습니다.",
  TOO_MANY_SEARCH_LINK: "탐색 범위가 너무 넓어 경로를 찾지 못했습니다.",
  TOO_FAR_AWAY: "출발지와 도착지가 너무 멀어 경로를 찾지 못했습니다.",
  ROUTE_RESULT_NOT_FOUND: "경로를 찾지 못했습니다.",
};

export function parseBikeRoute(json: unknown): BikeRouteResult {
  const root = asObj(json);
  if (!root) return { ok: false, code: "PARSE", message: "응답 형식이 올바르지 않습니다." };
  const route = asObj(root.route);
  const status = typeof root.status === "string" ? root.status : typeof route?.status === "string" ? route.status : route ? "OK" : null;
  if (status !== "OK") {
    const code = status ?? "PARSE";
    return { ok: false, code, message: STATUS_MESSAGE[code] ?? "경로 응답을 해석하지 못했습니다." };
  }
  const props = asObj(route?.properties);
  const distanceM = num(props?.totalDistance);
  const sec = num(props?.totalTime);
  if (distanceM === null || sec === null || distanceM < 0 || sec < 0) {
    return { ok: false, code: "PARSE", message: "경로의 거리·시간을 찾지 못했습니다." };
  }
  const path: LatLng[] = [];
  const legs = Array.isArray(route?.legs) ? route.legs : [];
  for (const leg of legs) {
    const steps = asObj(leg)?.steps;
    if (!Array.isArray(steps)) continue;
    for (const st of steps) {
      const pts = asObj(asObj(st)?.path)?.points;
      if (!Array.isArray(pts)) continue;
      for (const p of pts) {
        if (!Array.isArray(p)) continue;
        const lng = num(p[0]);
        const lat = num(p[1]);
        if (lat === null || lng === null) continue;
        const last = path[path.length - 1];
        if (!last || last.lat !== lat || last.lng !== lng) path.push({ lat, lng });
      }
    }
  }
  return { ok: true, distanceM: Math.round(distanceM), durationMin: Math.max(1, Math.round(sec / 60)), path };
}
