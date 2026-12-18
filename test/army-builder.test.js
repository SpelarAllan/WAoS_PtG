import assert from "node:assert/strict";
import test from "node:test";
import { getArmyPointSummary } from "../army-builder.js";

test("formats the combined and selected army points", () => {
  assert.deepEqual(getArmyPointSummary(1440, 1500), {
    label: "1440/1500",
    isOverLimit: false,
  });
});

test("flags totals above the selected limit but not totals at the limit", () => {
  assert.equal(getArmyPointSummary(1500, 1500).isOverLimit, false);
  assert.equal(getArmyPointSummary(1510, 1500).isOverLimit, true);
});

test("shows an unset limit without marking the total as over limit", () => {
  assert.deepEqual(getArmyPointSummary(0, null), {
    label: "0/—",
    isOverLimit: false,
  });
});
