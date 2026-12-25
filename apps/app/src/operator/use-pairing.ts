import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import {
  claimDevice,
  previewDevice,
  type Claim,
  type DeviceKind,
  type Preview,
} from "#src/operator/devices.ts";
import { feel } from "#src/operator/feel.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { useTroubleLine, type Trouble } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";

/** Looking for the code, choosing for what the screen it belongs to is there, or done. */
export type PairStage =
  | Readonly<{ at: "code" }>
  | Readonly<{ at: "device"; code: string; device: Preview }>
  | Readonly<{ at: "done"; label: string; kind: DeviceKind }>;

const START: PairStage = { at: "code" };

/** Pairing one screen after another (FR-1713): its code, what it said it is, its quest and name. */
export function usePairing() {
  const { eventId, keys } = useOperator();
  const troubleLine = useTroubleLine();
  const here = useHere();
  const [stage, setStage] = useState<PairStage>(START);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const ask = () => {
    setBusy(true);
    setProblem(null);
  };
  const failed = (answer: Trouble) => setProblem(troubleLine(answer));

  const check = async (code: string) => {
    ask();
    const answer = await previewDevice(api.session, eventId, code);
    if (!here.current) return;
    setBusy(false);
    if (answer.kind !== "preview") return failed(answer);
    feel("read");
    setStage({ at: "device", code, device: answer.preview });
  };

  const pair = async (claim: Claim) => {
    const what = `pair:${JSON.stringify(claim)}`;
    ask();
    const answer = await claimDevice(api.session, eventId, claim, keys.of(what));
    keys.answered(what, answer);
    if (!here.current) return;
    setBusy(false);
    if (answer.kind !== "paired") return failed(answer);
    feel("green");
    setStage({ at: "done", label: claim.label, kind: claim.kind });
  };

  const again = () => {
    setProblem(null);
    setStage(START);
  };
  return { stage, busy, problem, setProblem, check, pair, again };
}

export type Pairing = ReturnType<typeof usePairing>;
