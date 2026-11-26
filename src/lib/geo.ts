const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

/** 두 좌표 사이의 직선거리(m) */
export function haversineM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`;
}

type LatLng = { lat: number; lng: number };

/** 점 p에서 선분 a-b까지의 최단거리(m). 좁은 범위(수 km)에서 쓰는 평면 근사 */
export function pointToSegmentM(p: LatLng, a: LatLng, b: LatLng): number {
  const mPerLat = 111_320;
  const mPerLng = 111_320 * Math.cos((p.lat * Math.PI) / 180);
  const ax = (a.lng - p.lng) * mPerLng, ay = (a.lat - p.lat) * mPerLat;
  const bx = (b.lng - p.lng) * mPerLng, by = (b.lat - p.lat) * mPerLat;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** 점에서 경로(점 배열)까지의 최단거리(m). 경로가 비어 있으면 null */
export function pointToPolylineM(p: LatLng, path: LatLng[]): number | null {
  if (path.length === 0) return null;
  if (path.length === 1) return haversineM(p.lat, p.lng, path[0].lat, path[0].lng);
  let min = Infinity;
  for (let i = 0; i < path.length - 1; i++) min = Math.min(min, pointToSegmentM(p, path[i], path[i + 1]));
  return min;
}
