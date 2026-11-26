import { ChevronUp } from "lucide-react";
import type { SourceRow, SourceStatus } from "@/lib/types";

const LABEL: Record<SourceStatus, string> = { sample: "예시", ok: "성공", pending: "대기", error: "실패", cached: "캐시" };

/** 하단 도크: 지도 범례 + 펼치면 정보별 기준시각·출처 표 */
export function SourceDock({ rows }: { rows: SourceRow[] }) {
  return (
    <footer className="dock glass">
      <details>
        <summary className="dock-row">
          <span className="legend" aria-label="지도 범례">
            <span><span className="mk" style={{ width: 18, height: 18, fontSize: 10, cursor: "default" }} aria-hidden="true">3</span>대여 가능</span>
            <span><span className="mk zero" style={{ width: 18, height: 18, fontSize: 10, cursor: "default" }} aria-hidden="true">0</span>0대</span>
            <span><span className="mk none" style={{ width: 18, height: 18, fontSize: 10, cursor: "default" }} aria-hidden="true">?</span>정보 없음</span>
            <span><span className="mk-hs" style={{ width: 18, height: 18, fontSize: 11 }} aria-hidden="true">!</span>사고다발지역</span>
          </span>
          <span className="src-toggle">기준시각·출처<ChevronUp size={14} aria-hidden="true" /></span>
        </summary>
        <div className="src-pop glass strong">
          <table>
            <thead>
              <tr><th>정보</th><th>제공처</th><th>기준</th><th>조회</th><th>상태</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>{r.provider}</td>
                  <td>{r.basis}</td>
                  <td className="num">{r.fetchedAt ?? "—"}</td>
                  <td className={`st-${r.status}`}>{LABEL[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">모든 시각은 한국 표준시(KST)입니다.</p>
        </div>
      </details>
      <p className="disclaimer">참고용 정보입니다. 자전거 이동의 안전이나 주행 가능 여부를 판정하지 않습니다.</p>
    </footer>
  );
}
