import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { IpesSpinner } from "../ui/IpesSpinner";
import { REVEAL_MS, useSpinnerMutation } from "@/hooks/useSpinner";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function MutationHarness({
  run,
  onResolved,
}: {
  run: (input: string) => Promise<string>;
  onResolved?: (value: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrapped = useSpinnerMutation({
    isPending: pending,
    mutateAsync: async (input: string) => {
      setPending(true);
      try {
        return await run(input);
      } finally {
        setPending(false);
      }
    },
  });

  const handleClick = async () => {
    setError(null);
    try {
      const value = await wrapped.mutateAsync("payload");
      onResolved?.(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "failed");
    }
  };

  return (
    <div>
      <button type="button" onClick={handleClick} disabled={wrapped.isPending}>
        {wrapped.isPending || wrapped.success ? (
          <IpesSpinner inline success={wrapped.success} />
        ) : null}
        {wrapped.success ? "Saved" : wrapped.isPending ? "Saving..." : "Save"}
      </button>
      {error && <p>{error}</p>}
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("keeps the gear intact while loading and stops cleanly on success without Web Animations", () => {
  const { rerender } = render(<IpesSpinner />);
  const gear = screen.getByRole("status", { name: "Loading" });
  expect(gear.querySelector("mask")).toBeNull();
  expect(gear.querySelector(".ipes-check")).toBeNull();
  expect(gear.querySelector(".ipes-gear")?.classList.contains("ipes-gear--stopped")).toBe(false);

  rerender(<IpesSpinner success />);
  expect(screen.getByRole("status", { name: "Loaded" })).toBe(gear);
  expect(gear.querySelector(".ipes-check")).toBeInTheDocument();
  expect(gear.querySelector(".ipes-gear")?.classList.contains("ipes-gear--stopped")).toBe(true);

  rerender(<IpesSpinner />);
  expect(gear.querySelector(".ipes-gear")?.classList.contains("ipes-gear--stopped")).toBe(false);
});

it("gives simultaneous page and button spinners independent SVG references", () => {
  const { container } = render(
    <>
      <IpesSpinner success />
      <IpesSpinner inline success />
    </>
  );
  const ids = Array.from(container.querySelectorAll("[id]"), (el) => el.id);
  expect(new Set(ids).size).toBe(4);
  expect(screen.getAllByRole("status")).toHaveLength(1);
});

it("returns mutation results immediately without blocking on the reveal timer and cleans up on unmount", async () => {
  vi.useFakeTimers();
  const req = deferred<string>();
  const onResolved = vi.fn();

  const { unmount } = render(<MutationHarness run={() => req.promise} onResolved={onResolved} />);
  const button = screen.getByRole("button", { name: "Save" });

  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(button.querySelector('[data-ipes-spinner="loading"]')).toBeInTheDocument();

  await act(async () => {
    req.resolve("ok");
    await Promise.resolve();
  });

  // Caller received the result and button unlocked before advancing any timers
  expect(onResolved).toHaveBeenCalledWith("ok");
  expect(button).not.toBeDisabled();
  expect(button).toHaveTextContent("Saved");
  expect(button.querySelector('[data-ipes-spinner="success"]')).toBeInTheDocument();

  act(() => {
    vi.advanceTimersByTime(REVEAL_MS);
  });
  expect(button).toHaveTextContent("Save");
  expect(button.querySelector("[data-ipes-spinner]")).toBeNull();

  // Trigger again and unmount before timer completes to ensure cleanup has no errors
  const req2 = deferred<string>();
  fireEvent.click(button);
  await act(async () => {
    req2.resolve("ok2");
    await Promise.resolve();
  });
  unmount();
  act(() => {
    vi.advanceTimersByTime(REVEAL_MS);
  });
});

it("propagates rejections without showing a check and skips timed reveal under reduced motion", async () => {
  vi.useFakeTimers();
  const failing = deferred<string>();

  const { rerender } = render(<MutationHarness run={() => failing.promise} />);
  const button = screen.getByRole("button", { name: "Save" });
  fireEvent.click(button);

  await act(async () => {
    failing.reject(new Error("Request failed"));
    await Promise.resolve();
  });

  expect(screen.getByText("Request failed")).toBeInTheDocument();
  expect(button.querySelector('[data-ipes-spinner="success"]')).toBeNull();

  // Reduced motion skips the timed checkmark reveal completely
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)",
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

  const succeeding = deferred<string>();
  const onResolved = vi.fn();
  rerender(<MutationHarness run={() => succeeding.promise} onResolved={onResolved} />);
  fireEvent.click(button);

  await act(async () => {
    succeeding.resolve("done");
    await Promise.resolve();
  });

  expect(onResolved).toHaveBeenCalledWith("done");
  expect(button).toHaveTextContent("Save");
  expect(button.querySelector('[data-ipes-spinner="success"]')).toBeNull();
});
