import { Check } from "lucide-react";

export type StepState = "todo" | "now" | "done";

const SR: Record<StepState, string> = { todo: "", now: " (지금 할 단계)", done: " (완료)" };

/** 입력 순서를 보여주는 단계 번호. 완료되면 초록 체크로 바뀐다 */
export function Step({ n, state }: { n: number; state: StepState }) {
  return (
    <span className={`step ${state}`}>
      {state === "done" ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true">{n}</span>}
      <span className="sr">{`${n}단계${SR[state]}`}</span>
    </span>
  );
}
