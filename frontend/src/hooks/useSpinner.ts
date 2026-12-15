import { useCallback, useEffect, useRef, useState } from "react";

// Allow the gear to settle and the check to draw on mounted buttons.
export const REVEAL_MS = 500;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function useSuccessReveal(durationMs: number = REVEAL_MS) {
  const [success, setSuccess] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimer();
    setSuccess(false);
  }, [clearTimer]);

  const trigger = useCallback(() => {
    clearTimer();
    if (prefersReducedMotion()) {
      setSuccess(false);
      return;
    }
    setSuccess(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setSuccess(false);
    }, durationMs);
  }, [clearTimer, durationMs]);

  useEffect(() => clearTimer, [clearTimer]);

  return { success, trigger, reset };
}

export function useSpinnerMutation<Input, Output>(mutation: {
  isPending: boolean;
  mutateAsync: (input: Input) => Promise<Output>;
}) {
  const { success, trigger, reset } = useSuccessReveal();

  return {
    success,
    isPending: mutation.isPending,
    reset,
    async mutateAsync(input: Input) {
      reset();
      const result = await mutation.mutateAsync(input);
      trigger();
      return result;
    },
  };
}
