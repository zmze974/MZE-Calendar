import test from "node:test";
import assert from "node:assert/strict";
import qrcode from "../src/vendor/qrcode.js";
import { agendaFromQr, readQr } from "../src/qr-scan.js";

const ADE = "https://ade.example.fr/jsp/custom/modules/plannings/anonymous_cal.jsp?resources=1&projectId=2&calType=ical&firstDate=2026-08-17&lastDate=2026-12-18";

/** Image RGBA d'un QR code, comme l'afficherait un écran. */
function render(text, { scale = 4, invert = false } = {}) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), size = (n + 8) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.floor(y / scale) - 4, c = Math.floor(x / scale) - 4;
    const dark = r >= 0 && c >= 0 && r < n && c < n && qr.isDark(r, c);
    data.fill(dark !== invert ? 0 : 255, (y * size + x) * 4, (y * size + x) * 4 + 3);
  }
  return { data, width: size, height: size };
}

test("QR code d'ADE : image → lien d'agenda", () => {
  assert.equal(agendaFromQr(readQr(render(ADE))), ADE);
  assert.equal(readQr(render(ADE, { invert: true }), { thorough: true }), ADE);
  assert.equal(readQr({ data: new Uint8ClampedArray(100 * 100 * 4).fill(255), width: 100, height: 100 }), null);
});

test("QR code : seuls les liens d'agenda sont acceptés", () => {
  assert.equal(agendaFromQr(" webcal://x.fr/a.ics\n"), "webcal://x.fr/a.ics");
  for (const bad of ["", null, "Bonjour", "javascript:alert(1)", "file:///etc/passwd", "https://", "https://a.fr/ b", "https://u:p@a.fr/x", `https://a.fr/${"x".repeat(2000)}`, "WIFI:S:x;;"]) {
    assert.throws(() => agendaFromQr(bad), /lien d'agenda/, String(bad));
  }
  assert.throws(() => agendaFromQr("mzecal://homework?d=abc"), /devoirs/);
});
