import { describe, expect, it, vi } from "vitest";
import { AsyncTimeoutError, withTimeout } from "./asyncGuard";

describe("withTimeout", () => {
  it("returns the task result when it settles before the timeout", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 1000, "fast task")).resolves.toBe("ok");
  });

  it("rejects when the timeout wins", async () => {
    vi.useFakeTimers();
    try {
      const pending = withTimeout(new Promise<string>(() => undefined), 1000, "slow task");
      const timeoutExpectation = expect(pending).rejects.toBeInstanceOf(AsyncTimeoutError);
      const messageExpectation = expect(pending).rejects.toThrow("slow task timed out after 1000ms");

      await vi.advanceTimersByTimeAsync(1000);

      await timeoutExpectation;
      await messageExpectation;
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears the timer after a fast task", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

      await withTimeout(Promise.resolve("ok"), 1000, "fast task");

      expect(clearTimeoutSpy).toHaveBeenCalled();
      clearTimeoutSpy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});
