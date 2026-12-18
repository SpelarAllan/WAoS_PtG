export function getArmyPointSummary(combinedPoints, selectedPoints) {
  return {
    label: `${combinedPoints}/${selectedPoints ?? "—"}`,
    isOverLimit: selectedPoints !== null && selectedPoints !== undefined && combinedPoints > selectedPoints,
  };
}

export function createRosterEntry(id, model) {
  return { id, model, customName: "", isGeneral: false };
}

export function setRosterGeneral(entries, entryId, isGeneral) {
  for (const entry of entries) {
    if (entry.id === entryId) {
      entry.isGeneral = isGeneral;
    } else if (isGeneral) {
      entry.isGeneral = false;
    }
  }
}

const pointsInput = typeof document === "undefined" ? null : document.querySelector("#points-limit");
const armySelector = typeof document === "undefined" ? null : document.querySelector("#army-selector");
const unitSelector = typeof document === "undefined" ? null : document.querySelector("#unit-selector");
const addUnitButton = typeof document === "undefined" ? null : document.querySelector(".add-unit-button");
const unitForm = typeof document === "undefined" ? null : document.querySelector("#unit-form");
const pointsTracker = typeof document === "undefined" ? null : document.querySelector("#points-tracker");
const builderStatus = typeof document === "undefined" ? null : document.querySelector("#builder-status");
const rosterList = typeof document === "undefined" ? null : document.querySelector("#roster-list");
const unitCount = typeof document === "undefined" ? null : document.querySelector("#unit-count");

if (pointsInput && armySelector && unitSelector && addUnitButton && unitForm) {
  const selectedUnits = [];
  let armies = [];
  let selectedArmy = "";
  let nextUnitId = 0;

  function getSelectedPoints() {
    const points = Number(pointsInput.value);
    return Number.isSafeInteger(points) && points > 0 ? points : null;
  }

  function updateSummary() {
    const combinedPoints = selectedUnits.reduce((total, entry) => total + entry.model.points, 0);
    const summary = getArmyPointSummary(combinedPoints, getSelectedPoints());

    pointsTracker.textContent = summary.label;
    pointsTracker.classList.toggle("is-over-limit", summary.isOverLimit);
  }

  function renderRoster() {
    rosterList.replaceChildren();

    if (!selectedUnits.length) {
      const emptyState = document.createElement("li");
      emptyState.className = "roster-empty";
      emptyState.textContent = "Your chosen units will appear here.";
      rosterList.append(emptyState);
    } else {
      const generalCheckboxes = new Map();

      for (const entry of selectedUnits) {
        const row = document.createElement("li");
        row.className = "roster-item";

        const details = document.createElement("div");
        details.className = "roster-unit-details";

        const name = document.createElement("span");
        name.className = "roster-unit-name";
        name.textContent = entry.model.name;
        details.append(name);

        const customName = document.createElement("input");
        customName.className = "roster-unit-name-input";
        customName.type = "text";
        customName.placeholder = "Unit name (optional)";
        customName.setAttribute("aria-label", `Name for ${entry.model.name}`);
        customName.value = entry.customName;
        customName.addEventListener("input", () => {
          entry.customName = customName.value;
        });
        details.append(customName);

        if (entry.model.context) {
          const context = document.createElement("span");
          context.className = "roster-unit-context";
          context.textContent = entry.model.context;
          details.append(context);
        }

        const points = document.createElement("span");
        points.className = "roster-unit-points";
        points.textContent = `${entry.model.points} pts`;

        const generalLabel = document.createElement("label");
        generalLabel.className = "roster-general";

        const generalCheckbox = document.createElement("input");
        generalCheckbox.type = "checkbox";
        generalCheckbox.checked = entry.isGeneral;
        generalCheckbox.addEventListener("change", () => {
          setRosterGeneral(selectedUnits, entry.id, generalCheckbox.checked);
          for (const [id, checkbox] of generalCheckboxes) {
            checkbox.checked = selectedUnits.find((unit) => unit.id === id).isGeneral;
          }
        });
        generalCheckboxes.set(entry.id, generalCheckbox);
        generalLabel.append(generalCheckbox, document.createTextNode("General"));

        const removeButton = document.createElement("button");
        removeButton.className = "remove-unit-button";
        removeButton.type = "button";
        removeButton.textContent = "Remove";
        removeButton.setAttribute("aria-label", `Remove ${entry.model.name}`);
        removeButton.addEventListener("click", () => {
          const entryIndex = selectedUnits.findIndex((unit) => unit.id === entry.id);
          if (entryIndex !== -1) selectedUnits.splice(entryIndex, 1);
          renderRoster();
          builderStatus.textContent = `${entry.model.name} removed from your roster.`;
        });

        row.append(details, generalLabel, points, removeButton);
        rosterList.append(row);
      }
    }

    unitCount.textContent = `${selectedUnits.length} ${selectedUnits.length === 1 ? "unit" : "units"}`;
    updateSummary();
  }

  function setUnitOptions(armyName) {
    unitSelector.replaceChildren(new Option("- Select a unit -", ""));
    const army = armies.find((entry) => entry.army === armyName);

    if (army) {
      army.models.forEach((model, index) => {
        const details = [model.name];
        if (model.context) details.push(model.context);
        unitSelector.add(new Option(`${details.join(" · ")} — ${model.points} pts`, String(index)));
      });
    }

    unitSelector.disabled = !army;
    addUnitButton.disabled = !army;
    unitSelector.value = "";
  }

  pointsInput.addEventListener("input", updateSummary);

  armySelector.addEventListener("change", () => {
    const nextArmy = armySelector.value;

    if (selectedUnits.length && nextArmy !== selectedArmy) {
      const confirmed = window.confirm("Changing the army will remove all units from your roster. Continue?");
      if (!confirmed) {
        armySelector.value = selectedArmy;
        return;
      }
    }

    if (nextArmy !== selectedArmy) {
      selectedUnits.length = 0;
      selectedArmy = nextArmy;
      renderRoster();
    }

    setUnitOptions(selectedArmy);
    builderStatus.textContent = selectedArmy ? "Select a unit and add it to your roster." : "Choose an army to see its units.";
  });

  unitForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const army = armies.find((entry) => entry.army === selectedArmy);
    const model = army?.models[Number(unitSelector.value)];

    if (!model) {
      builderStatus.textContent = "Select a unit before adding it.";
      return;
    }

    selectedUnits.push(createRosterEntry(nextUnitId, model));
    nextUnitId += 1;
    renderRoster();
    unitSelector.value = "";
    builderStatus.textContent = `${model.name} added to your roster.`;
  });

  fetch("army-points.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Could not load army data (${response.status}).`);
      return response.json();
    })
    .then((data) => {
      if (
        !Array.isArray(data) ||
        data.some((army) =>
          typeof army.army !== "string" ||
          !Array.isArray(army.models) ||
          army.models.some(
            (model) =>
              typeof model.name !== "string" ||
              typeof model.points !== "number" ||
              !Number.isFinite(model.points) ||
              model.points < 0,
          ),
        )
      ) {
        throw new Error("Army data has an invalid format.");
      }

      armies = data;
      for (const army of armies) armySelector.add(new Option(army.army, army.army));
      builderStatus.textContent = "Choose a points limit and army to begin.";
    })
    .catch((error) => {
      builderStatus.textContent = `Army data could not be loaded: ${error.message}`;
      armySelector.disabled = true;
      unitSelector.disabled = true;
      addUnitButton.disabled = true;
    });
}
