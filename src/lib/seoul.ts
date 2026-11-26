/**
 * 서울 열린데이터광장 '따릉이 실시간 대여정보'(bikeList) 응답 파서.
 * 외부 모듈을 값으로 import하지 않아 Node에서 단독 테스트할 수 있다.
 *
 * 필드는 서울시 안내 페이지의 한글 항목명(대여소ID, 대여소이름, 자전거주차총건수, 위도, 경도)에
 * 대응하는 stationId, stationName, parkingBikeTotCnt, stationLatitude, stationLongitude를 기대한다.
 * 실제 응답 확인 전이므로 예상과 다르면 조용히 0으로 채우지 않고 오류/null로 처리한다.
 */
import type { Station } from "./types";

export type BikeListResult =
  | { ok: true; stations: Station[]; rowCount: number; skipped: number }
  | { ok: false; code: string; message: string };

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

export function parseBikeList(json: unknown): BikeListResult {
  const root = asObj(json);
  if (!root) return { ok: false, code: "PARSE", message: "응답 형식이 올바르지 않습니다." };

  const body = asObj(root.rentBikeStatus);
  const result = asObj(body?.RESULT) ?? asObj(root.RESULT);
  const code = typeof result?.CODE === "string" ? result.CODE : null;
  if (code && code !== "INFO-000") {
    return { ok: false, code, message: typeof result?.MESSAGE === "string" ? result.MESSAGE : "" };
  }

  const rows = body?.row;
  if (!Array.isArray(rows)) return { ok: false, code: "PARSE", message: "대여소 목록(row)을 찾지 못했습니다." };

  const stations: Station[] = [];
  let skipped = 0;
  for (const r of rows) {
    const o = asObj(r);
    const lat = num(o?.stationLatitude);
    const lng = num(o?.stationLongitude);
    const id = typeof o?.stationId === "string" ? o.stationId.trim() : "";
    const name = typeof o?.stationName === "string" ? o.stationName.trim() : "";
    // 좌표가 없거나 한국 밖(0,0 등)이면 지도에 올릴 수 없으므로 제외한다
    if (!o || !id || !name || lat === null || lng === null || lat < 33 || lat > 39 || lng < 124 || lng > 132) {
      skipped++;
      continue;
    }
    const bikes = num(o.parkingBikeTotCnt);
    stations.push({ id, name, lat, lng, bikes: bikes !== null && bikes >= 0 ? bikes : null });
  }
  return { ok: true, stations, rowCount: rows.length, skipped };
}

/** 서울 API 오류코드를 사용자에게 보여줄 한국어 안내로 바꾼다 (키 값은 포함하지 않는다) */
export function explainSeoulError(code: string): string {
  if (code === "INFO-100") return "서울 API 인증키가 유효하지 않습니다. SEOUL_API_KEY를 확인해 주세요.";
  if (code === "INFO-200") return "해당하는 데이터가 없습니다.";
  if (code === "ERROR-336") return "한 번에 조회할 수 있는 개수(1,000건)를 넘었습니다.";
  if (code === "PARSE") return "서울 API 응답을 해석하지 못했습니다.";
  if (code === "NETWORK") return "서울 API 서버에 연결하지 못했습니다 (응답 지연 또는 네트워크 문제).";
  return `서울 API 오류 (${code})`;
}
