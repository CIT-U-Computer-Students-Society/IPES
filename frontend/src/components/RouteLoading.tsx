import { Center, Stack, Text } from "@mantine/core";
import { IpesSpinner } from "./ui/IpesSpinner";

export function RouteLoading() {
  return (
    <Center mih="12rem" role="status" aria-live="polite">
      <Stack align="center" gap="sm">
        <div aria-hidden="true">
          <IpesSpinner inline className="w-9 h-9" />
        </div>
        <Text c="dimmed">Loading page…</Text>
      </Stack>
    </Center>
  );
}
