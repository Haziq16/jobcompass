import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  actionLabels,
  clientErrors,
  errorCatalogue,
  errorEntry,
  errorMessage,
} from "../src/lib/error-messages";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return sourceFiles(file);
    return /\.(ts|tsx)$/.test(name) ? [file] : [];
  });
}
const sources = sourceFiles(path.resolve("src")).map((file) => ({
  file,
  text: readFileSync(file, "utf8"),
}));

test("every AppError code has a plain-language message and next action", () => {
  const codes = new Set<string>();
  for (const { text } of sources)
    for (const match of text.matchAll(/new AppError\(\s*"([a-z0-9_]+)"/g))
      codes.add(match[1]);
  assert.ok(codes.size >= 100, `found only ${codes.size} codes`);
  const missing = [...codes].filter((code) => !errorCatalogue[code]);
  assert.deepEqual(missing, [], `codes without a message: ${missing}`);
});

test("error codes written directly in API responses are covered", () => {
  const codes = new Set<string>();
  for (const { file, text } of sources)
    if (file.includes(`${path.sep}api${path.sep}`) || file.endsWith("http.ts"))
      for (const match of text.matchAll(/error: "([a-z0-9_]+)"/g))
        codes.add(match[1]);
  const missing = [...codes].filter((code) => !errorCatalogue[code]);
  assert.deepEqual(missing, [], `codes without a message: ${missing}`);
});

test("entries are readable sentences with a known action", () => {
  for (const [code, entry] of Object.entries(errorCatalogue)) {
    assert.match(entry.message, /^[A-Z].*[.!?]$/, code);
    if (code.includes("_"))
      assert.ok(!entry.message.includes(code), `${code} repeats its raw code`);
    assert.ok(entry.action in actionLabels, code);
  }
});

test("unknown codes fall back to a generic message and overrides win", () => {
  assert.equal(
    errorMessage("no_such_code"),
    clientErrors.request_failed.message,
  );
  assert.equal(
    errorMessage("cv_too_large", { cv_too_large: "Under 3 MB, please." }),
    "Under 3 MB, please.",
  );
  assert.equal(errorEntry("unauthenticated").action, "sign_in");
  assert.equal(errorEntry("database_storage_full").action, "free_space");
});
