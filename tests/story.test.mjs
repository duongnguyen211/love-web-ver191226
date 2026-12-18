import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isoToday, timeSince, slug, fold } from "../lib/story.ts";
import { provinces, regions } from "../lib/provinces.ts";

test("Change the counter at midnight in Viet Nam", () => {
  const start = "2025-08-19";
  assert.deepEqual(timeSince(start, Date.parse("2025-08-18T17:00:00Z")), [0, 0, 0, 0]);
  assert.deepEqual(timeSince(start, Date.parse("2025-08-19T16:59:59Z")), [0, 23, 59, 59]);
  assert.deepEqual(timeSince(start, Date.parse("2025-08-19T17:00:00Z")), [1, 0, 0, 0]);
  assert.deepEqual(timeSince(start, Date.parse("2026-12-17T17:00:00Z")), [486, 0, 0, 0]);
  assert.equal(isoToday(Date.parse("2026-12-18T17:00:00Z")), "2026-12-19");
});
test("34 regions cover each of the 65 map shapes exactly once", () => {
  const paths = JSON.parse(readFileSync(new URL("../lib/paths.json", import.meta.url), "utf8"));
  const parts = Object.values(regions).flatMap((r) => r.split(" "));
  assert.equal(provinces.length, 34);
  assert.equal(parts.length, 65);
  assert.deepEqual(parts.sort(), Object.keys(paths).sort());
  assert.ok(regions["Tuyên Quang"].includes("hagiang"));
  assert.ok(regions["Đà Nẵng"].includes("hoangsa"));
  assert.ok(regions["Khánh Hòa"].includes("truongsa"));
  assert.equal(slug("Đắk Lắk"), "dak-lak");
  assert.equal(fold("Đà Nẵng"), "da nang");
});
