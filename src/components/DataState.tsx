import type { ReactNode } from "react";
import type { PreviewState } from "@/lib/types";

interface Props {
  state: PreviewState;
  emptyText?: string;
  errorText?: string;
  children: ReactNode;
}

/** 로딩·오류·데이터 없음 상태를 공통 형태로 보여주는 래퍼 */
export function DataState({ state, emptyText = "표시할 데이터가 없습니다.", errorText = "정보를 불러오지 못했습니다. 0건이 아니라 '조회 불가' 상태입니다.", children }: Props) {
  if (state === "loading") {
    return (
      <div aria-busy="true" aria-label="불러오는 중">
        <div className="skel" />
        <div className="skel" />
        <div className="skel" />
      </div>
    );
  }
  if (state === "error") return <div className="state err" role="alert">{errorText}</div>;
  if (state === "empty") return <div className="state">{emptyText}</div>;
  return <>{children}</>;
}
