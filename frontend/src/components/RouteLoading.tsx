import { Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import { Center, Stack, Text } from "@mantine/core";
import { useLoadingPhase } from "@/hooks/useSpinner";
import { IpesSpinner } from "./ui/IpesSpinner";

// Track the committed fallback so cached routes skip the animation entirely.
function PendingRoute({ setPending }: { setPending: (pending: boolean) => void }) {
  useLayoutEffect(() => {
    setPending(true);
    return () => setPending(false);
  }, [setPending]);
  return null;
}

export function RouteBoundary({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const phase = useLoadingPhase(pending, !pending);

  return (
    <>
      {phase && (
        <Center mih="12rem" role="status" aria-live="polite">
          <Stack align="center" gap="sm">
            <div aria-hidden="true"><IpesSpinner className="w-9 h-9" success={phase === "success"} /></div>
            <Text c="dimmed">{pending ? "Loading page…" : "Page loaded"}</Text>
          </Stack>
        </Center>
      )}
      <div style={{ display: phase ? "none" : "contents" }}>
        <Suspense fallback={<PendingRoute setPending={setPending} />}>
          {children}
        </Suspense>
      </div>
    </>
  );
}
