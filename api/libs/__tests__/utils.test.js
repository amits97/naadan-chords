import { escapeHtml } from "../utils";

describe("escapeHtml", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<img src="x" onerror='a()'> & b`)).toBe(
      "&lt;img src=&quot;x&quot; onerror=&#39;a()&#39;&gt; &amp; b",
    );
  });

  it("leaves plain text unchanged", () => {
    expect(escapeHtml("Try - https://example.com")).toBe(
      "Try - https://example.com",
    );
  });
});
