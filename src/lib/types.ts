export type ApiStatus = "ok" | "sample" | "unavailable" | "not_connected" | "error";

/** 모든 API 라우트의 공통 응답 형식. 기준시각·출처를 항상 함께 담는다. */
export interface ApiEnvelope<T = unknown> {
  status: ApiStatus;
  data?: T;
  message?: string;
  /** 서버가 데이터를 받아온(또는 응답을 만든) 시각, ISO 8601 */
  fetchedAt: string;
  /** 제공처 이름 */
  source: string;
  /** 데이터의 기준(측정/발표/통계 기준 설명). 제공되지 않으면 그 사실을 적는다 */
  basis?: string;
}

export interface Station {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** null = 데이터 없음 (0과 구분) */
  bikes: number | null;
}

export interface RoutePath {
  id: "bike-only" | "shortest";
  label: string;
  distanceM: number;
  durationMin: number;
  /** 경로 선과 각 사고다발지역 중심점 사이의 직선거리(m). null = 조회 불가 */
  hotspotDistancesM: number[] | null;
  /** 지도에 그릴 경로 좌표 (카카오 응답에서 변환). 예시 데이터에는 없다 */
  path?: { lat: number; lng: number }[];
}

export interface Place {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface Hotspot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  accidents: number | null;
  /** 통계 기준연도 (예: "2024") */
  year: string;
  /** 화면 표시용: 기준(경로 또는 기준 위치)과의 거리(m). 서버 응답에는 없다 */
  distanceM?: number;
}

export interface Weather {
  tempC: number | null;
  popPct: number | null;
  announcedAt: string;
  targetAt: string;
}

export type SourceStatus = "sample" | "ok" | "pending" | "error" | "cached";

export interface SourceRow {
  name: string;
  provider: string;
  basis: string;
  fetchedAt: string | null;
  status: SourceStatus;
}

export type PreviewState = "normal" | "loading" | "error" | "empty";
