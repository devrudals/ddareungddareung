import { DataState } from "./DataState";
import { Step, type StepState } from "./Step";
import { formatDistance } from "@/lib/geo";
import type { PreviewState, Station } from "@/lib/types";

export type StationWithDistance = Station & { distanceM: number };

interface Props {
  step: StepState;
  state: PreviewState;
  stations: StationWithDistance[];
  selectedId: string | null;
  radiusM: number;
  onlyAvailable: boolean;
  /** 기준 시각 문구 (예: "13:05 기준", "예시") */
  basis: string;
  /** 조회 실패 이유 (서버가 알려준 문구) */
  errorText?: string;
  onRadius: (m: number) => void;
  onOnlyAvailable: (v: boolean) => void;
  onSelect: (id: string) => void;
}

const RADII = [500, 1000, 2000, 5000];
const EMPTY = "이 반경에 조건에 맞는 대여소가 없습니다. 반경을 넓혀 보세요.";

export function StationList({ step, state, stations, selectedId, radiusM, onlyAvailable, basis, errorText, onRadius, onOnlyAvailable, onSelect }: Props) {
  return (
    <section className="panel glass shrink" aria-labelledby="st-h">
      <div className="phead">
        <Step n={1} state={step} />
        <h2 id="st-h">출발 대여소</h2>
        <span className="phint">{basis}</span>
      </div>

      <div className="chips" role="group" aria-label="검색 반경">
        {RADII.map((r) => (
          <button key={r} className="chip" aria-pressed={radiusM === r} onClick={() => onRadius(r)}>
            {r >= 1000 ? `${r / 1000}km` : `${r}m`}
          </button>
        ))}
      </div>
      <label className="toggle">
        <input type="checkbox" checked={onlyAvailable} onChange={(e) => onOnlyAvailable(e.target.checked)} />
        대여 가능한 곳만
      </label>

      <div className="scroll">
        <DataState state={state} emptyText={EMPTY} errorText={errorText}>
          {stations.length === 0 ? (
            <div className="state">{EMPTY}</div>
          ) : (
            <ul className="list">
              {stations.map((s) => (
                <li key={s.id}>
                  <button className="row" aria-pressed={s.id === selectedId} onClick={() => onSelect(s.id)}>
                    <span>
                      <span className="row-name">{s.name}</span>
                      <span className="row-sub">{formatDistance(s.distanceM)}</span>
                    </span>
                    {s.bikes === null ? (
                      <span className="count none">정보 없음</span>
                    ) : (
                      <span className={`count${s.bikes === 0 ? " zero" : ""}`}>
                        {s.bikes}
                        <small>대</small>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DataState>
      </div>
      <p className="note">직선거리순입니다. 잔여 수량은 현장과 다를 수 있습니다.</p>
    </section>
  );
}
