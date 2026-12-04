import { useAppSelector } from "../../app/hooks";

/** Overlays the live websocket tick (if any) onto an already-fetched base snapshot. */
export function useMergedTick<T extends { instrumentKey: string; timestamp: string }>(
  base: T | null | undefined
): { merged: T | undefined; isLive: boolean } {
  const liveTick = useAppSelector((state) =>
    base ? state.market.ticksByInstrumentKey[base.instrumentKey] : undefined
  );

  if (!base) return { merged: undefined, isLive: false };
  if (!liveTick) return { merged: base, isLive: false };

  return { merged: { ...base, ...liveTick, timestamp: liveTick.capturedAt }, isLive: true };
}
