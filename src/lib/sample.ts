import type { Hotspot, RoutePath, SourceRow, Station, Weather } from "./types";

/** 모든 데이터는 화면 설계용 가상 예시입니다. 실제 대여소·사고·날씨와 무관합니다. */
export const BASE = { name: "여의도 한강공원 (기본 위치)", lat: 37.5284, lng: 126.9326 };

const st = (n: number, dLat: number, dLng: number, bikes: number | null): Station => ({
  id: `sample-st-${n}`,
  name: `샘플 대여소 ${String(n).padStart(2, "0")}`,
  lat: BASE.lat + dLat,
  lng: BASE.lng + dLng,
  bikes,
});

export const SAMPLE_STATIONS: Station[] = [
  st(1, 0.001, 0.002, 7),
  st(2, -0.002, 0.004, 0),
  st(3, 0.0035, -0.003, 12),
  st(4, -0.0045, -0.006, null),
  st(5, 0.007, 0.009, 3),
  st(6, -0.01, 0.015, 5),
  st(7, 0.02, 0.01, 9),
  st(8, -0.03, -0.025, 2),
];

export const SAMPLE_ROUTES: RoutePath[] = [
  { id: "bike-only", label: "자전거도로 우선", distanceM: 4200, durationMin: 20, hotspotDistancesM: [70, 320, 760] },
  { id: "shortest", label: "최단 경로", distanceM: 3600, durationMin: 17, hotspotDistancesM: [30, 80, 95, 400, 900] },
];

export const SAMPLE_HOTSPOTS: Hotspot[] = [
  { id: "sample-hs-1", name: "샘플 사고다발지 A", lat: BASE.lat + 0.004, lng: BASE.lng + 0.006, accidents: 5, year: "예시" },
  { id: "sample-hs-2", name: "샘플 사고다발지 B", lat: BASE.lat + 0.009, lng: BASE.lng + 0.012, accidents: 4, year: "예시" },
  { id: "sample-hs-3", name: "샘플 사고다발지 C", lat: BASE.lat - 0.003, lng: BASE.lng + 0.011, accidents: 3, year: "예시" },
  { id: "sample-hs-4", name: "샘플 사고다발지 D", lat: BASE.lat + 0.013, lng: BASE.lng - 0.004, accidents: null, year: "예시" },
];

export const SAMPLE_WEATHER: Weather = {
  tempC: 14,
  popPct: 30,
  announcedAt: "발표 05:00",
  targetAt: "예보 15:00",
};

export const SAMPLE_SOURCES: SourceRow[] = [
  { name: "따릉이 대여소·잔여 수량", provider: "서울 열린데이터광장", basis: "측정시각 미제공(현장과 다를 수 있음)", fetchedAt: null, status: "sample" },
  { name: "자전거 경로", provider: "카카오 모빌리티", basis: "조회 시점 기준 경로", fetchedAt: null, status: "sample" },
  { name: "사고다발지역", provider: "도로교통공단", basis: "통계 기준연도(과거 통계)", fetchedAt: null, status: "sample" },
  { name: "기온·강수확률", provider: "기상청 단기예보", basis: "발표시각·예보 대상 시각(예보값)", fetchedAt: null, status: "sample" },
];
