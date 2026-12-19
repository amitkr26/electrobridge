/** @jest-environment node */
import { readLimitedJson, BodyTooLargeError } from "../request-limits";

describe("readLimitedJson", () => {
  it("parses valid JSON", async () => {
    expect(await readLimitedJson(new Request("https://example.com", { method: "POST", body: '{"ok":true}' }))).toEqual({ ok: true });
  });
  it("rejects oversized bodies", async () => {
    await expect(readLimitedJson(new Request("https://example.com", { method: "POST", body: '"123456"' }), 4)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
  it("rejects malformed JSON", async () => {
    await expect(readLimitedJson(new Request("https://example.com", { method: "POST", body: "{" }))).rejects.toBeInstanceOf(SyntaxError);
  });
});
