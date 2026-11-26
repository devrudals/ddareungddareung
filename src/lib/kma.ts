/** 기상청 단기예보용 격자 변환·발표시각 계산 (외부 의존성 없음) */

// 기상청 격자 투영 상수 (Lambert Conformal Conic)
const RE = 6371.00877; // 지구 반경(km)
const GRID = 5.0; // 격자 간격(km)
const SLAT1 = 30.0;
const SLAT2 = 60.0;
const OLON = 126.0;
const OLAT = 38.0;
const XO = 43; // 기준점 X 격자
const YO = 136; // 기준점 Y 격자

export function toGrid(lat: number, lng: number): { nx: number; ny: number } {
  const D = Math.PI / 180;
  const re = RE / GRID;
  const slat1 = SLAT1 * D;
  const slat2 = SLAT2 * D;
  const olon = OLON * D;
  const olat = OLAT * D;

  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
  ro = (re * sf) / Math.pow(ro, sn);

  let ra = Math.tan(Math.PI * 0.25 + lat * D * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);
  let theta = lng * D - olon;
  if (theta > Math.PI) theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;

  return { nx: Math.floor(ra * Math.sin(theta) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5) };
}

const ANNOUNCE_HOURS = [2, 5, 8, 11, 14, 17, 20, 23];
const AVAILABLE_DELAY_MIN = 10; // 발표 후 자료 제공까지의 여유(발표시각 + 10분 이후부터 조회)

/**
 * 서울(KST) 기준 가장 최근에 조회 가능한 발표 base_date/base_time.
 * 입력은 UTC 기준 Date. 자정 직후에는 전날 2300 발표를 사용한다.
 */
export function latestBase(now: Date): { baseDate: string; baseTime: string } {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const minutes = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  let hour = -1;
  for (const h of ANNOUNCE_HOURS) if (minutes >= h * 60 + AVAILABLE_DELAY_MIN) hour = h;
  let d = kst;
  if (hour === -1) {
    hour = 23;
    d = new Date(kst.getTime() - 24 * 3600_000);
  }
  const p = (n: number) => String(n).padStart(2, "0");
  return { baseDate: `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`, baseTime: `${p(hour)}00` };
}
