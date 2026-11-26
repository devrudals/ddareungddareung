import type { ReactNode } from "react";
import { DataState } from "./DataState";
import { Step, type StepState } from "./Step";
import { formatDistance } from "@/lib/geo";
import type { PreviewState, RoutePath } from "@/lib/types";

/** 지도 선과 같은 색 (KakaoMap ROUTE_COLOR와 맞춘다) */
export const ROUTE_COLOR: Record<string, string> = { "bike-only": "#12824a", shortest: "#b8235a" };

interface Props {
  step: StepState;
  state: PreviewState;
  phase: "idle" | "loading" | "done";
  routes: RoutePath[];
  rangeM: number;
  onRange: (m: number) => void;
  queriedAt: string | null;
  /** true면 가상 예시 경로 */
  sample: boolean;
  /** 사고다발지역 일부 자치구가 빠졌으면 true (개수가 실제보다 적을 수 있음) */
  partial?: boolean;
  /** AI 설명 영역 */
  children?: ReactNode;
}

function countNear(r: RoutePath, rangeM: number): number | null {
  return r.hotspotDistancesM === null ? null : r.hotspotDistancesM.filter((d) => d <= rangeM).length;
}
const rangeText = (m: number) => (m >= 1000 ? "1km" : `${m}m`);

export function RouteCompare({ step, state, phase, routes, rangeM, onRange, queriedAt, sample, partial = false, children }: Props) {
  const effective = state !== "normal" ? state : phase === "loading" ? "loading" : "normal";
  const counts = routes.map((r) => countNear(r, rangeM));
  const known = counts.filter((c): c is number => c !== null);
  // 한 경로만 가장 적을 때만 표시한다 (같으면 표시하지 않음)
  const lowest = known.length > 1 ? Math.min(...known) : null;
  const minCount = !partial && lowest !== null && known.filter((c) => c === lowest).length === 1 ? lowest : null;

  return (
    <section className="panel glass" aria-labelledby="rt-h">
      <div className="phead">
        <Step n={3} state={step} />
        <h2 id="rt-h">경로 비교</h2>
        <span className="phint">{sample && phase === "done" ? "예시" : queriedAt ? `${queriedAt} 조회` : ""}</span>
      </div>

      <DataState state={effective as PreviewState} emptyText="비교할 경로가 없습니다.">
        {phase === "idle" ? (
          <div className="state">출발 대여소와 목적지를 정하면 두 경로를 나란히 비교합니다.</div>
        ) : (
          <>
            <ul className="lanes" aria-label="경로별 비교">
              {routes.map((r, i) => {
                const c = counts[i];
                return (
                  <li className="lane" key={r.id} style={{ listStyle: "none" }}>
                    <span className="lane-bar" style={{ ["--c" as string]: ROUTE_COLOR[r.id] ?? "#4c5c53" }} aria-hidden="true" />
                    <span className="lane-name">{r.label}</span>
                    <span className="lane-nums">
                      {formatDistance(r.distanceM)}
                      <small>{r.durationMin}분</small>
                    </span>
                    <span className="lane-hs">
                      <span>
                        경로 {rangeText(rangeM)} 안 사고다발지역 <b>{c === null ? "조회 불가" : `${c}곳`}</b>
                      </span>
                      {c !== null && c === minCount && <span className="best">가장 적음</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            <label className="range-label" htmlFor="range">
              <span>경로 주변 범위</span>
              <b className="num">{rangeText(rangeM)}</b>
            </label>
            <input id="range" className="range" type="range" min={100} max={1000} step={100} value={rangeM} onChange={(e) => onRange(Number(e.target.value))} />
            <p className="note">
              {sample
                ? "예시 수치입니다. "
                : counts.every((c) => c === null)
                  ? "사고다발지역 정보를 불러오지 못해 '조회 불가'로 표시했습니다. "
                  : "거리·시간은 카카오 자전거 경로, 사고다발지역은 도로교통공단 과거 통계입니다. "}
              {partial && "일부 자치구 자료가 빠져 있어 실제보다 적게 셀 수 있습니다. "}
              사고다발지역이 적다고 더 안전하다는 뜻은 아닙니다.
            </p>
            {children}
          </>
        )}
      </DataState>
    </section>
  );
}
