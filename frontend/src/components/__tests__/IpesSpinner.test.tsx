import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { IpesSpinner } from "../ui/IpesSpinner";
import { useLoadingPhase } from "@/hooks/useSpinner";

function QueryView({ loading = false, failed = false }) {
  const phase = useLoadingPhase(loading, !loading && !failed);
  if (!phase) return failed ? <p>Error</p> : <p>Data</p>;
  return <IpesSpinner success={phase === "success"} />;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("keeps the gear intact while loading and reveals the check only on success", () => {
  vi.useFakeTimers();
  const { rerender } = render(<QueryView loading />);
  const gear = screen.getByRole("status", { name: "Loading" });
  expect(gear.querySelector("mask")).toBeNull();
  expect(gear.querySelector(".ipes-check")).toBeNull();
  rerender(<QueryView />);
  expect(screen.getByRole("status", { name: "Loaded" })).toBe(gear);
  expect(gear.querySelector(".ipes-check")).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByText("Data")).toBeInTheDocument();
  expect(screen.queryByRole("status")).toBeNull();
});

it("skips cached data and cancels an earlier reveal when the next load fails", () => {
  vi.useFakeTimers();
  const { rerender } = render(<QueryView />);
  expect(screen.queryByRole("status")).toBeNull();
  rerender(<QueryView loading />);
  rerender(<QueryView />);
  rerender(<QueryView loading />);
  act(() => vi.advanceTimersByTime(600));
  expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  rerender(<QueryView failed />);
  expect(screen.getByText("Error")).toBeInTheDocument();
  expect(screen.queryByRole("status")).toBeNull();
});

it("gives simultaneous page and button spinners independent SVG references", () => {
  const { container } = render(<><IpesSpinner success /><IpesSpinner inline success /></>);
  const ids = Array.from(container.querySelectorAll("[id]"), el => el.id);
  expect(new Set(ids).size).toBe(4);
  expect(screen.getAllByRole("status")).toHaveLength(1);
});
