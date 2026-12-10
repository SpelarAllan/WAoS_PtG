import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { parseArmyPointPdf } from "../scripts/parse-army-points.js";

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pdfPath = path.join(
  projectDirectory,
  "Resources",
  "eng_18-11_aos_core&key_battle_profiles-zkklb3imsv-mdlgxppjam.pdf",
);

test("parses army model names, points, and special profile context", async () => {
  const armies = await parseArmyPointPdf(pdfPath);
  const findArmy = (name) => armies.find((army) => army.army === name);
  const cities = findArmy("CITIES OF SIGMAR");

  assert.ok(cities);
  assert.ok(cities.models.some((model) => model.name === "Alchemite Warforger" && model.points === 140));
  assert.ok(
    cities.models.some(
      (model) => model.name === "Freeguild Command Corps Auxiliaries" && model.points === 0,
    ),
  );
  assert.ok(
    cities.models.some(
      (model) =>
        model.name === "Pontifex Zenestra, Matriarch of the Great Wheel" &&
        model.points === 160 &&
        model.context === "Scourge of Aqshy",
    ),
  );
  assert.ok(
    cities.models.some(
      (model) =>
        model.name === "Auric Hearthguard" &&
        model.points === 130 &&
        model.context === "Allies of the Free Cities",
    ),
  );

  const whiteDwarf = findArmy("WARHAMMER LEGENDS – WHITE DWARF");
  assert.ok(whiteDwarf);
  assert.ok(
    whiteDwarf.models.some((model) => model.name === "Hamilcar Bear-Eater" && model.points === 230),
  );
});
