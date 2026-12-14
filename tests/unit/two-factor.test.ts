import { describe, expect, it } from "vitest";
import { pathForStep, TWO_FACTOR_DAYS, twoFactorStep } from "@/lib/two-factor";

const now = Date.UTC(2026, 11, 14, 12);
const secondsAgo = (days: number) => Math.floor((now - days * 86_400_000) / 1000);
const login = (daysAgo: number) => ({
  currentLevel: "aal2",
  nextLevel: "aal2",
  currentAuthenticationMethods: [
    { method: "password", timestamp: secondsAgo(daysAgo) },
    { method: "totp", timestamp: secondsAgo(daysAgo) },
  ],
});

describe("two-factor step", () => {
  it("sends users without an app to the setup page", () => {
    expect(twoFactorStep({ currentLevel: "aal1", nextLevel: "aal1", currentAuthenticationMethods: [] }, now)).toBe("setup");
  });

  it("asks for the code after the password step", () => {
    expect(twoFactorStep({ currentLevel: "aal1", nextLevel: "aal2", currentAuthenticationMethods: [] }, now)).toBe("code");
  });

  it("remembers the code for 30 days", () => {
    expect(TWO_FACTOR_DAYS).toBe(30);
    expect(twoFactorStep(login(0), now)).toBe("done");
    expect(twoFactorStep(login(29.9), now)).toBe("done");
    expect(twoFactorStep(login(30), now)).toBe("expired");
  });

  it("builds the next address", () => {
    expect(pathForStep("setup", "/kunder")).toBe("/login/2fa/opsaet?next=%2Fkunder");
    expect(pathForStep("code", "/i-dag")).toBe("/login/2fa?next=%2Fi-dag");
    expect(pathForStep("expired", "/i-dag")).toBe("/auth/log-ud?fejl=udloebet");
    expect(pathForStep("done", "/i-dag")).toBe("/i-dag");
  });
});
