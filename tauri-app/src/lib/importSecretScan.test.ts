import { describe, expect, it } from "vitest";
import { assertNoImportSecrets, importSecretFindings } from "./importSecretScan";

describe("importSecretFindings", () => {
  it("detects Volcengine AK/SK material without returning secret values", () => {
    const findings = importSecretFindings(
      '{"AccessKeyId":"AKLT1234567890abcdefghijkl","SecretAccessKey":"super-secret-value"}',
    );

    expect(findings).toContain("access_key_id");
    expect(findings).toContain("secret_access_key");
    expect(findings.join(" ")).not.toContain("super-secret-value");
  });

  it("detects session credentials and auth headers", () => {
    expect(importSecretFindings('headers: { "Authorization": "Bearer token" }')).toContain("authorization");
    expect(importSecretFindings("Cookie: sessionid=abc")).toContain("cookie");
    expect(importSecretFindings("x-security-token: abc")).toContain("session_token");
  });

  it("does not block normal importable project text", () => {
    expect(() =>
      assertNoImportSecrets(
        JSON.stringify({
          input: {
            prompt: "authorization scene without credentials",
            image_url: "https://example.com/image.png",
          },
        }),
      ),
    ).not.toThrow();
  });
});
