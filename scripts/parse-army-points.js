import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const resourcesDirectory = path.resolve(scriptDirectory, "..", "Resources");
const supportedTables = new Set(["HEROES", "UNITS", "LEGENDS HEROES", "LEGENDS UNITS"]);
const ignoredHeadings = new Set(["BATTLE PROFILES", "CONTENTS"]);
const modelContexts = ["Scourge of Aqshy", "Allies of the Free Cities", "The Iron March"];

function cleanText(text) {
  return text.replace(/[\u0000-\u001f\u007f\u00ae]/g, " ").replace(/\s+/g, " ").trim();
}

function getLines(items) {
  const grouped = new Map();

  for (const item of items) {
    if (!item.str?.trim()) continue;

    const y = Math.round(item.transform[5] * 2) / 2;
    const line = grouped.get(y) ?? [];
    line.push({ x: item.transform[4], text: item.str });
    grouped.set(y, line);
  }

  return [...grouped.entries()]
    .map(([y, lineItems]) => ({
      y,
      items: lineItems.sort((left, right) => left.x - right.x),
    }))
    .sort((left, right) => right.y - left.y);
}

function getArmyHeading(line) {
  // The document places each section title in a consistent band near the top of the page.
  if (line.y <= 685 || line.y >= 700) return null;

  const heading = cleanText(
    line.items
      .filter((item) => item.x < 400)
      .map((item) => item.text)
      .join(" "),
  );

  return heading && !ignoredHeadings.has(heading) ? heading : null;
}

function getTableHeading(line) {
  const firstColumn = cleanText(
    line.items
      .filter((item) => item.x < 150)
      .map((item) => item.text)
      .join(" "),
  ).toUpperCase();

  return supportedTables.has(firstColumn) ? firstColumn : null;
}

function isNonModelTableHeading(line) {
  const firstColumn = cleanText(
    line.items
      .filter((item) => item.x < 150)
      .map((item) => item.text)
      .join(" "),
  ).toUpperCase();

  return /^(TYPE|REGIMENTS|MERCENARY)$/.test(firstColumn);
}

function getPointValue(line) {
  // Model tables share a fixed points column in the source PDF.
  const pointItem = line.items.find(
    (item) => item.x >= 210 && item.x < 250 && /^\d+$/.test(item.text.trim()),
  );

  return pointItem ? Number(pointItem.text.trim()) : null;
}

function getNameFragments(line) {
  return line.items
    .filter((item) => item.x < 150)
    .map((item) => ({
      x: item.x,
      y: line.y,
      text: cleanText(item.text),
    }))
    .filter((item) => item.text);
}

function addNameFragments(rows, lines) {
  for (const line of lines) {
    if (!line.army || !line.table) continue;

    for (const fragment of getNameFragments(line)) {
      const nearestRow = rows
        .filter((row) => row.army === line.army && row.table === line.table)
        .reduce((nearest, row) => {
          const distance = Math.abs(row.y - fragment.y);
          return distance < nearest.distance ? { row, distance } : nearest;
        }, { row: null, distance: Number.POSITIVE_INFINITY });

      if (nearestRow.row && nearestRow.distance <= 9) {
        nearestRow.row.nameFragments.push(fragment);
      }
    }
  }
}

function makeModelName(fragments) {
  const seen = new Set();
  const orderedText = fragments
    .sort((left, right) => right.y - left.y || left.x - right.x)
    .filter((fragment) => {
      const key = `${fragment.y}:${fragment.x}:${fragment.text}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((fragment) => fragment.text)
    .join(" ");

  let name = cleanText(orderedText)
    .replace(/\bIssue\s+\d+\b/gi, "")
    .replace(/\s+-\s+/g, "-")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  const context = modelContexts.find((label) => name.startsWith(`${label} `));
  if (context) name = name.slice(context.length).trim();

  return { name, context };
}

export async function parseArmyPointPdf(pdfPath) {
  const fileData = await readFile(pdfPath);
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(fileData),
    useSystemFonts: true,
  });
  const armies = new Map();

  try {
    const pdf = await loadingTask.promise;
    let currentArmy = null;
    let currentTable = null;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const lines = getLines((await page.getTextContent()).items);
      const pageRows = [];
      const pageLines = [];

      for (const line of lines) {
        const heading = getArmyHeading(line);
        if (heading) {
          if (heading !== currentArmy) currentTable = null;
          currentArmy = heading;
        }

        const tableHeading = getTableHeading(line);
        if (tableHeading) {
          currentTable = tableHeading;
        } else if (isNonModelTableHeading(line)) {
          currentTable = null;
        }

        const taggedLine = { ...line, army: currentArmy, table: currentTable };
        pageLines.push(taggedLine);

        const points = currentArmy && currentTable ? getPointValue(line) : null;
        if (points !== null) {
          pageRows.push({
            army: currentArmy,
            table: currentTable,
            points,
            pageNumber,
            y: line.y,
            nameFragments: [],
          });
        }
      }

      addNameFragments(pageRows, pageLines);

      for (const row of pageRows) {
        const { name, context } = makeModelName(row.nameFragments);
        if (!name) {
          throw new Error(
            `Could not read a model name for "${row.army}" on PDF page ${row.pageNumber}.`,
          );
        }

        const army = armies.get(row.army) ?? { army: row.army, models: [] };
        army.models.push({
          name,
          points: row.points,
          ...(context ? { context } : {}),
        });
        armies.set(row.army, army);
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  const parsedArmies = [...armies.values()];
  if (!parsedArmies.length) {
    throw new Error(`No army model profiles were found in "${pdfPath}".`);
  }

  return parsedArmies;
}

async function findResourcePdf() {
  const files = await readdir(resourcesDirectory, { withFileTypes: true });
  const pdfFiles = files.filter((file) => file.isFile() && /\.pdf$/i.test(file.name));

  if (pdfFiles.length !== 1) {
    throw new Error(
      `Expected one PDF in "${resourcesDirectory}", found ${pdfFiles.length}. Pass a PDF path explicitly.`,
    );
  }

  return path.join(resourcesDirectory, pdfFiles[0].name);
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.length > 1) {
    throw new Error("Usage: npm run parse:army-points -- [path-to-pdf]");
  }

  const pdfPath = args[0] ? path.resolve(process.cwd(), args[0]) : await findResourcePdf();
  const armies = await parseArmyPointPdf(pdfPath);
  process.stdout.write(`${JSON.stringify(armies, null, 2)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((error) => {
    console.error(`Failed to parse army points: ${error.message}`);
    process.exitCode = 1;
  });
}
