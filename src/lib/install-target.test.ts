import { describe, expect, it } from "vitest";
import { installTarget } from "./install-target";

const href = (ua: string, touch?: number) => installTarget(ua, touch)?.href ?? null;

describe("installTarget", () => {
  it("picks the app that fits the device", () => {
    expect(href("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile")).toBe("/download/android");
    expect(href("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("/install");
    expect(href("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("/install");
    expect(href("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("/download/windows");
  });

  it("offers nothing where there is no app", () => {
    expect(href("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBeNull();
    expect(href("Mozilla/5.0 (X11; Linux x86_64)")).toBeNull();
  });
});
