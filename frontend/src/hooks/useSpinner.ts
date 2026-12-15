import { useEffect, useState } from "react";

// Allow the gear to settle and the check to draw before replacing the loader.
const revealMs = 500;

export function useLoadingPhase(loading: boolean, succeeded: boolean) {
  const [shown, setShown] = useState(loading);
  if (loading !== shown && (loading || !succeeded)) {
    setShown(loading);
  }
  useEffect(() => {
    if (!loading && shown && succeeded) {
      const timer = window.setTimeout(() => setShown(false), revealMs);
      return () => window.clearTimeout(timer);
    }
  }, [loading, shown, succeeded]);

  return loading ? "loading" : shown && succeeded ? "success" : null;
}

export function useSuccessReveal() {
  const [success, setSuccess] = useState(false);
  async function reveal() {
    setSuccess(true);
    await new Promise(resolve => window.setTimeout(resolve, revealMs));
    setSuccess(false);
  }
  return { success, reveal };
}

export function useSpinnerMutation<Input, Output>(mutation: {
  isPending: boolean;
  mutateAsync: (input: Input) => Promise<Output>;
}) {
  const { success, reveal } = useSuccessReveal();
  return {
    success,
    isPending: mutation.isPending || success,
    async mutateAsync(input: Input) {
      const result = await mutation.mutateAsync(input);
      await reveal();
      return result;
    },
  };
}
