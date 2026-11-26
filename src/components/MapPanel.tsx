import { BASE, SAMPLE_HOTSPOTS } from "@/lib/sample";
import type { Station } from "@/lib/types";

interface Props {
  stations: Station[];
  selectedId: string | null;
  radiusM: number;
  showRoutes: boolean;
  onSelect: (id: string) => void;
}

const W = 1600;
const H = 1000;
const PX_PER_M = 0.12;
const M_PER_DEG_LAT = 111_000;
const M_PER_DEG_LNG = 88_000;

function project(lat: number, lng: number) {
  return {
    x: W / 2 + (lng - BASE.lng) * M_PER_DEG_LNG * PX_PER_M,
    y: H / 2 - (lat - BASE.lat) * M_PER_DEG_LAT * PX_PER_M,
  };
}

/** 카카오 지도 연결 전 자리표시자 지도. 모든 마커는 예시 배치입니다. */
export function MapPanel({ stations, selectedId, radiusM, showRoutes, onSelect }: Props) {
  const selected = stations.find((s) => s.id === selectedId) ?? null;
  const start = selected ? project(selected.lat, selected.lng) : project(BASE.lat, BASE.lng);
  const dest = { x: W / 2 + 360, y: H / 2 - 260 };
  const mid = { x: (start.x + dest.x) / 2, y: (start.y + dest.y) / 2 };

  return (
    <>
      <svg className="map-canvas" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label="지도 자리표시자(카카오 지도 연결 전, 예시 배치)">
        <defs>
          <pattern id="g" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="#d6ddd2" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="#e9eee6" />
        <rect width={W} height={H} fill="url(#g)" />
        <path d="M-10 640 C 300 580, 520 700, 800 640 S 1300 560, 1610 620 L1610 720 C 1300 660, 1050 780, 800 760 S 300 700, -10 750 Z" fill="#b9d7ea" />
        <text x="40" y="700" fill="#4a7a92" fontSize="16">강 (예시)</text>

        <circle cx={W / 2} cy={H / 2} r={radiusM * PX_PER_M} fill="#12824a" fillOpacity="0.06" stroke="#12824a" strokeOpacity="0.5" strokeDasharray="4 5" />
        <circle cx={W / 2} cy={H / 2} r="5" fill="#15201a" />
        <text x={W / 2 + 8} y={H / 2 - 8} fill="#4c5c53" fontSize="14">기준 위치</text>

        {SAMPLE_HOTSPOTS.map((h) => {
          const p = project(h.lat, h.lng);
          return (
            <g key={h.id} transform={`translate(${p.x} ${p.y})`}>
              <rect x="-10" y="-10" width="20" height="20" rx="5" fill="#f76707" stroke="#fff" strokeWidth="2" />
              <text y="5" textAnchor="middle" fill="#15201a" fontSize="13" fontWeight="800">!</text>
            </g>
          );
        })}

        {showRoutes && (
          <g>
            <path d={`M${start.x} ${start.y} Q ${mid.x - 40} ${mid.y - 60} ${dest.x} ${dest.y}`} fill="none" stroke="#12824a" strokeWidth="6" strokeLinecap="round" />
            <path d={`M${start.x} ${start.y} L ${dest.x} ${dest.y}`} fill="none" stroke="#b8235a" strokeWidth="5" strokeLinecap="round" />
            <circle cx={dest.x} cy={dest.y} r="8" fill="#15201a" stroke="#fff" strokeWidth="3" />
            <text x={dest.x + 14} y={dest.y + 5} fill="#15201a" fontSize="14" fontWeight="700">목적지(예시)</text>
          </g>
        )}

        {stations.map((s) => {
          const p = project(s.lat, s.lng);
          const active = s.id === selectedId;
          const empty = s.bikes === 0;
          const unknown = s.bikes === null;
          return (
            <g key={s.id} transform={`translate(${p.x} ${p.y})`} onClick={() => onSelect(s.id)} style={{ cursor: "pointer" }}>
              <circle r={active ? 17 : 13} fill={unknown ? "#6b7770" : empty ? "#c92a2a" : "#12824a"} stroke="#fff" strokeWidth={active ? 4 : 2} />
              <text textAnchor="middle" y="4" fontSize="12" fontWeight="700" fill="#fff">{unknown ? "?" : s.bikes}</text>
            </g>
          );
        })}
      </svg>
    </>
  );
}
