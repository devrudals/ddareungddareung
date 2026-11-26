import { DataState } from "./DataState";
import { Step, type StepState } from "./Step";
import { formatDistance } from "@/lib/geo";
import type { Hotspot, PreviewState } from "@/lib/types";

interface Props {
  step: StepState;
  state: PreviewState;
  items: Hotspot[];
  /** true면 경로 주변, false면 기준 위치 주변 */
  onRoute: boolean;
  /** true면 가상 예시 데이터 */
  sample?: boolean;
  /** 통계 기준연도 */
  year?: string;
  /** 불러오지 못한 자치구 (있으면 목록과 개수가 불완전하다는 뜻) */
  missing?: string[];
  /** 조회 실패 이유 */
  errorText?: string;
}

export function Hotspots({ step, state, items, onRoute, sample = true, year, missing = [], errorText }: Props) {
  const empty = onRoute ? "경로 주변 범위 안에 사고다발지역이 없습니다. 조회는 성공했습니다." : "기준 위치 주변에 사고다발지역이 없습니다. 조회는 성공했습니다.";
  return (
    <section className="panel glass shrink" aria-labelledby="hs-h">
      <div className="phead">
        <Step n={4} state={step} />
        <h2 id="hs-h">{onRoute ? "경로 주변 사고다발지역" : "주변 사고다발지역"}</h2>
        <span className="phint">{sample ? "예시" : year ? `${year}년 통계` : ""}</span>
      </div>
      <div className="scroll">
        <DataState state={state} emptyText={empty} errorText={errorText}>
          {items.length === 0 ? (
            <div className="state">{empty}</div>
          ) : (
            <ul className="list">
              {items.map((h) => (
                <li className="row" key={h.id}>
                  <span>
                    <span className="row-name">{h.name}</span>
                    <span className="row-sub">
                      {h.distanceM !== undefined ? `${onRoute ? "경로에서" : "기준 위치에서"} ${formatDistance(h.distanceM)}` : `기준연도 ${h.year}`}
                    </span>
                  </span>
                  {h.accidents === null ? <span className="count none">정보 없음</span> : <span className="count hs">{h.accidents}<small>건</small></span>}
                </li>
              ))}
            </ul>
          )}
        </DataState>
      </div>
      {missing.length > 0 && <p className="msg" style={{ margin: "10px 0 0" }}>일부 자치구({missing.join(", ")})는 불러오지 못해 목록과 경로별 개수에서 빠져 있습니다.</p>}
      <p className="note">과거 사고 통계이며 실시간 위험도가 아닙니다.</p>
    </section>
  );
}
