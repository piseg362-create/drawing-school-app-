import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CERTIFICATE_TEMPLATES } from "../renderer/lib/certificateTemplates.js";

describe("certificate templates registry", () => {
  it("provides 5 distinct certificate templates with valid theme metadata", () => {
    assert.equal(CERTIFICATE_TEMPLATES.length, 5);

    const ids = new Set();
    for (const tpl of CERTIFICATE_TEMPLATES) {
      assert.ok(tpl.id && typeof tpl.id === "string");
      assert.ok(tpl.name && typeof tpl.name === "string");
      assert.ok(tpl.tagline && typeof tpl.tagline === "string");
      assert.match(tpl.accent, /^#[0-9a-f]{6}$/i);
      assert.equal(Array.isArray(tpl.swatches), true);
      assert.equal(tpl.swatches.length, 3);
      assert.equal(ids.has(tpl.id), false, `Duplicate template id: ${tpl.id}`);
      ids.add(tpl.id);
    }
  });
});
