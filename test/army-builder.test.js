import assert from "node:assert/strict";
import test from "node:test";
import { createRosterEntry, getArmyPointSummary, setRosterGeneral } from "../army-builder.js";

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

test("new roster entries have an empty optional name and are not generals", () => {
  const model = { name: "Liberators", points: 100 };

  assert.deepEqual(createRosterEntry(1, model), {
    id: 1,
    model,
    customName: "",
    isGeneral: false,
  });
});

test("only one roster entry can be the general and the general can be cleared", () => {
  const entries = [
    createRosterEntry(1, { name: "Liberators", points: 100 }),
    createRosterEntry(2, { name: "Lord-Relictor", points: 120 }),
  ];

  setRosterGeneral(entries, 1, true);
  setRosterGeneral(entries, 2, true);
  assert.deepEqual(entries.map((entry) => entry.isGeneral), [false, true]);

  setRosterGeneral(entries, 2, false);
  assert.deepEqual(entries.map((entry) => entry.isGeneral), [false, false]);
});
