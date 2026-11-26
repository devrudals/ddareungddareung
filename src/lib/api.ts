import type { ApiEnvelope } from "./types";

export function respond<T>(body: Omit<ApiEnvelope<T>, "fetchedAt"> & { fetchedAt?: string }, init?: ResponseInit) {
  const full: ApiEnvelope<T> = { ...body, fetchedAt: body.fetchedAt ?? new Date().toISOString() };
  return Response.json(full, init);
}

export function badRequest(source: string, message: string) {
  return respond({ status: "error", source, message }, { status: 400 });
}

/** 숫자 쿼리 파라미터를 범위 검사와 함께 읽는다. 없거나 범위를 벗어나면 null */
export function numParam(sp: URLSearchParams, name: string, min: number, max: number): number | null {
  const raw = sp.get(name);
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** 대한민국 영역 안의 좌표만 허용 */
export const LAT = [33, 39] as const;
export const LNG = [124, 132] as const;

/** 서버 환경변수가 설정돼 있는지만 확인한다 (값은 반환하지 않는다) */
export const hasEnv = (name: string) => Boolean(process.env[name] && process.env[name]!.trim());

/** 실제 API 연동 전(키 없음/미구현) 공통 응답 */
export function notReady(source: string, envName: string, stage: number) {
  if (!hasEnv(envName)) {
    return respond({ status: "unavailable", source, message: `${envName}가 설정되지 않았습니다. .env.local에 입력해 주세요 (${stage}단계).` });
  }
  return respond({ status: "not_connected", source, message: `${stage}단계에서 실제 API를 연결할 예정입니다.` });
}
