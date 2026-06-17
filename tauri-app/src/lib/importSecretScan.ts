export type ImportSecretFinding =
  | "access_key_id"
  | "secret_access_key"
  | "authorization"
  | "cookie"
  | "session_token"
  | "access_key_like_token"
  | "secret_key_like_assignment";

const namedSecretPattern =
  /["']?\s*(?:access_key_id|accesskeyid|secret_access_key|secretaccesskey|volc_accesskey|volc_secretkey|x-security-token|authorization|cookie|sessionid)\s*["']?\s*[:=]/i;
const volcAccessKeyTokenPattern = /\bAKLT[A-Za-z0-9]{16,}\b/;
const secretAssignmentPattern =
  /(?:^|[\s,{])["']?\s*(?:sk|secret|secret_key|secretkey)\s*["']?\s*[:=]\s*["']?[A-Za-z0-9/+_=.-]{12,}/i;

export function importSecretFindings(source: string): ImportSecretFinding[] {
  const findings = new Set<ImportSecretFinding>();

  if (namedSecretPattern.test(source)) {
    if (/["']?\s*(?:access_key_id|accesskeyid|volc_accesskey)\s*["']?\s*[:=]/i.test(source)) {
      findings.add("access_key_id");
    }
    if (/["']?\s*(?:secret_access_key|secretaccesskey|volc_secretkey)\s*["']?\s*[:=]/i.test(source)) {
      findings.add("secret_access_key");
    }
    if (/["']?\s*authorization\s*["']?\s*[:=]/i.test(source)) {
      findings.add("authorization");
    }
    if (/["']?\s*cookie\s*["']?\s*[:=]/i.test(source)) {
      findings.add("cookie");
    }
    if (/["']?\s*(?:x-security-token|sessionid)\s*["']?\s*[:=]/i.test(source)) {
      findings.add("session_token");
    }
  }

  if (volcAccessKeyTokenPattern.test(source)) {
    findings.add("access_key_like_token");
  }
  if (secretAssignmentPattern.test(source)) {
    findings.add("secret_key_like_assignment");
  }

  return [...findings].sort();
}

export function assertNoImportSecrets(source: string): void {
  if (importSecretFindings(source).length) {
    throw new Error("导入内容包含密钥或登录凭证");
  }
}
