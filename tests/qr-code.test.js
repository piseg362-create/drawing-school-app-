import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeQrMatrix, renderQrSvg } from "../renderer/lib/qrCode.js";

function assertFinderPattern(modules, top, left) {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const expectedDark =
        r === 0 ||
        r === 6 ||
        c === 0 ||
        c === 6 ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      assert.equal(
        modules[top + r][left + c],
        expectedDark,
        `Finder pattern mismatch at (${top + r}, ${left + c})`
      );
    }
  }
}

describe("offline ISO-18004 QR code generator", () => {
  it("encodes short payloads into valid Version 1 QR matrix with finder/timing/dark modules", () => {
    const qr = encodeQrMatrix("SD-12345678");
    assert.equal(qr.version, 1);
    assert.equal(qr.size, 21);

    assertFinderPattern(qr.modules, 0, 0);
    assertFinderPattern(qr.modules, 0, qr.size - 7);
    assertFinderPattern(qr.modules, qr.size - 7, 0);

    // Timing patterns on row 6 and col 6
    for (let i = 8; i < qr.size - 8; i++) {
      assert.equal(qr.modules[6][i], i % 2 === 0);
      assert.equal(qr.modules[i][6], i % 2 === 0);
    }

    // Dark module at (4 * V + 9, 8)
    assert.equal(qr.modules[4 * qr.version + 9][8], true);
  });

  it("scales QR version cleanly for signed School Desk student QR payloads", () => {
    const payload = "SCHOOLDESK:ID:123e4567-e89b-12d3-a456-426614174000:A1B2C3D4E5";
    const qr1 = encodeQrMatrix(payload);
    const qr2 = encodeQrMatrix(payload);

    assert.ok(qr1.version >= 3 && qr1.version <= 5);
    assert.deepEqual(qr1.modules, qr2.modules);

    assertFinderPattern(qr1.modules, 0, 0);
    assertFinderPattern(qr1.modules, 0, qr1.size - 7);
    assertFinderPattern(qr1.modules, qr1.size - 7, 0);
  });

  it("renders valid crisp SVG markup", () => {
    const svg = renderQrSvg("SCHOOLDESK:ID:test-student:ABCD123456", { size: 160 });
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /width="160" height="160"/);
    assert.match(svg, /<rect /);
    assert.match(svg, /<\/svg>$/);
  });
});
