/**
 * 도로교통공단 '자전거 교통사고 다발지역' 응답 파서. 외부 모듈을 값으로 import하지 않아 Node에서 단독 테스트할 수 있다.
 *
 * 필드명(spot_cd, spot_nm, sido_sgg_nm, occrrnc_cnt, caslt_cnt, la_crd, lo_crd)은 같은 도로교통공단
 * 사고다발지역 계열 API의 명세와 응답 항목 설명(중심점 위도·경도, 사고건수, 사상자수)에서 가져온 것이며,
 * 이 API의 실제 응답으로는 아직 확인하지 못했다. 맞지 않으면 0으로 채우지 않고 '해석 실패'로 처리한다.
 */
import type { Hotspot } from "./types";

export type HotspotResult =
  | { ok: true; hotspots: Hotspot[]; skipped: number }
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

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

export function parseHotspots(json: unknown, year: string): HotspotResult {
  const root = asObj(json);
  if (!root) return { ok: false, code: "PARSE", message: "응답 형식이 올바르지 않습니다." };

  // data.go.kr 표준(response.header/body)과 도로교통공단식(최상위 resultCode/items)을 모두 허용한다
  const resp = asObj(root.response);
  const header = asObj(resp?.header);
  const body = asObj(resp?.body) ?? root;
  const code = str(header?.resultCode ?? root.resultCode);
  const msg = str(header?.resultMsg ?? root.resultMsg);
  // 03(NODATA)은 조회는 성공했고 그 구·연도에 다발지역이 없다는 뜻이다 (실제 응답으로 확인: 종로구·성북구·도봉구 2025년)
  if (code === "03") return { ok: true, hotspots: [], skipped: 0 };
  if (code && !["00", "0", "000", "INFO-000"].includes(code)) {
    return { ok: false, code, message: msg };
  }

  const items = asObj(body.items);
  const raw = items?.item ?? (Array.isArray(body.items) ? body.items : undefined);
  // 결과가 0건이면 item이 없거나 빈 문자열일 수 있다 (정상: 해당 지역·연도에 다발지역 없음)
  if (raw === undefined || raw === "" || raw === null) {
    return code || items ? { ok: true, hotspots: [], skipped: 0 } : { ok: false, code: "PARSE", message: "목록(items)을 찾지 못했습니다." };
  }
  const rows = Array.isArray(raw) ? raw : [raw]; // 1건이면 배열이 아닌 객체로 오는 API가 있다

  const hotspots: Hotspot[] = [];
  let skipped = 0;
  for (const r of rows) {
    const o = asObj(r);
    const lat = num(o?.la_crd);
    const lng = num(o?.lo_crd);
    const id = str(o?.spot_cd) || str(o?.afos_id);
    const name = str(o?.spot_nm) || str(o?.sido_sgg_nm);
    if (!o || !id || !name || lat === null || lng === null || lat < 33 || lat > 39 || lng < 124 || lng > 132) {
      skipped++;
      continue;
    }
    const cnt = num(o.occrrnc_cnt);
    hotspots.push({ id, name, lat, lng, accidents: cnt !== null && cnt >= 0 ? cnt : null, year });
  }
  return { ok: true, hotspots, skipped };
}

export function explainKoroadError(code: string): string {
  if (code === "NETWORK") return "사고다발지역 서버에 연결하지 못했습니다.";
  if (code === "NOT_JSON") return "JSON이 아닌 응답을 받았습니다. 인증키(accident_API_KEY)와 활용신청 승인 상태를 확인해 주세요.";
  if (code === "20" || code === "30" || code === "31") return "인증 오류입니다. accident_API_KEY와 이 API의 활용신청 승인 상태를 확인해 주세요.";
  if (code === "22") return "일일 호출 허용량을 초과했습니다. 내일 다시 시도해 주세요.";
  if (code === "10") return "요청 파라미터가 올바르지 않습니다.";
  if (code === "PARSE") return "응답을 해석하지 못했습니다.";
  if (code === "NO_YEAR") return "최근 4년 안에서 조회되는 서울 사고다발지역 통계를 찾지 못했습니다.";
  return `사고다발지역 API 오류 (${code})`;
}
