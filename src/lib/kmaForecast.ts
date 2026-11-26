/**
 * 기상청 단기예보(getVilageFcst) 응답 파서. 외부 모듈을 값으로 import하지 않아 Node에서 단독 테스트할 수 있다.
 * 응답 항목: category(TMP 기온℃, POP 강수확률%), fcstDate(yyyymmdd), fcstTime(hhmm), fcstValue
 */

export interface ForecastPick {
  tempC: number | null;
  popPct: number | null;
  /** 선택된 예보 시각 (KST) 'yyyymmdd', 'hhmm' */
  fcstDate: string;
  fcstTime: string;
}

export type ForecastParse = { ok: true; pick: ForecastPick } | { ok: false; code: string; message: string };

const ERRORS: Record<string, string> = {
  "01": "기상청 서버 오류(APPLICATION_ERROR)",
  "03": "해당 지점·시각의 예보 데이터가 없습니다(NODATA_ERROR)",
  "10": "요청 파라미터가 잘못되었습니다(INVALID_REQUEST_PARAMETER_ERROR)",
  "12": "서비스가 없거나 폐지되었습니다",
  "20": "접근이 거부되었습니다. 활용신청 승인 여부를 확인하세요",
  "22": "일일 호출 허용량을 초과했습니다",
  "30": "등록되지 않은 서비스키입니다. weather_API_KEY를 확인하세요",
  "31": "서비스키 사용 기간이 만료되었습니다",
  "32": "등록되지 않은 IP입니다",
};

/**
 * 발표된 예보 목록에서 기준 시각(KST 'yyyymmdd','hhmm') 이후 가장 가까운 예보 시각의 기온·강수확률을 고른다.
 * 값이 없으면 0이 아니라 null이다.
 */
export function parseForecast(json: unknown, nowKstDate: string, nowKstHhmm: string): ForecastParse {
  const root = (json as { response?: { header?: { resultCode?: unknown; resultMsg?: unknown }; body?: { items?: { item?: unknown } } } } | null)?.response;
  if (!root || !root.header) {
    // 기상청 API허브 오류 형식: {"result":{"status":401,"message":"유효한 인증키가 아닙니다."}}
    const r = (json as { result?: { status?: unknown; message?: unknown } } | null)?.result;
    if (r && typeof r.message === "string") return { ok: false, code: String(r.status ?? "HUB"), message: `기상청 API허브: ${r.message.slice(0, 80)}` };
    return { ok: false, code: "FORMAT", message: "예상하지 못한 응답 형식입니다." };
  }
  const code = String(root.header.resultCode ?? "");
  if (code !== "00") {
    return { ok: false, code, message: ERRORS[code] ?? `기상청 오류 ${code}: ${String(root.header.resultMsg ?? "")}`.trim() };
  }
  const raw = root.body?.items?.item;
  const items = (Array.isArray(raw) ? raw : raw ? [raw] : []) as Array<Record<string, unknown>>;
  const rows = items
    .map((i) => ({ cat: String(i.category ?? ""), d: String(i.fcstDate ?? ""), t: String(i.fcstTime ?? ""), v: String(i.fcstValue ?? "") }))
    .filter((r) => (r.cat === "TMP" || r.cat === "POP") && /^\d{8}$/.test(r.d) && /^\d{4}$/.test(r.t));
  const key = (r: { d: string; t: string }) => r.d + r.t;
  const now = nowKstDate + nowKstHhmm;
  // 기준 시각 이후(같은 시각 포함) 예보가 없으면 가장 마지막 예보를 쓰지 않고 실패로 본다
  const future = [...new Set(rows.filter((r) => key(r) >= now).map(key))].sort();
  if (future.length === 0) return { ok: false, code: "03", message: ERRORS["03"] };
  const target = future[0];
  const num = (cat: string): number | null => {
    const r = rows.find((x) => key(x) === target && x.cat === cat);
    if (!r) return null;
    const n = Number(r.v);
    return r.v.trim() !== "" && Number.isFinite(n) ? n : null;
  };
  return { ok: true, pick: { tempC: num("TMP"), popPct: num("POP"), fcstDate: target.slice(0, 8), fcstTime: target.slice(8) } };
}
