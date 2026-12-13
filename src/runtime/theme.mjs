const THEME_KEY = "vulgata.thema";
const TYPE_KEY = "vulgata.modus";
const THEMES = ["systema", "clarum", "obscurum"];

const themeLabels = {
  systema: "Systema",
  clarum: "Clarum",
  obscurum: "Obscurum",
};

function updateButtons(buttons, current, label) {
  for (const button of buttons) {
    button.dataset.current = current;
    button.querySelector("[data-control-label]").textContent = label;
    button.setAttribute("aria-label", label);
  }
}

export function makeTheme({ document, localStorage }) {
  const root = document.documentElement;
  const buttons = [...document.querySelectorAll("[data-control]")];
  const themeButtons = buttons.filter((button) => button.dataset.control === "thema");
  const typeButtons = buttons.filter((button) => button.dataset.control === "modus");

  function currentTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.includes(saved) ? saved : "systema";
  }

  function currentType() {
    return localStorage.getItem(TYPE_KEY) === "classicus" ? "classicus" : "clarus";
  }

  function applyTheme(value) {
    if (value === "systema") {
      root.removeAttribute("data-theme");
    } else {
      root.dataset.theme = value;
    }
    updateButtons(themeButtons, value, `Thema: ${themeLabels[value]}`);
  }

  function applyType(value) {
    root.dataset.type = value;
    const label = value === "clarus" ? "Clarus" : "Classicus";
    updateButtons(typeButtons, value, `Modus: ${label}`);
  }

  function applyInitialTheme() {
    applyTheme(currentTheme());
    applyType(currentType());
  }

  function setThema(value) {
    if (value === "systema") {
      localStorage.removeItem(THEME_KEY);
    } else {
      localStorage.setItem(THEME_KEY, value);
    }
    applyTheme(value);
  }

  function setModus(value) {
    localStorage.setItem(TYPE_KEY, value);
    applyType(value);
  }

  function wireControls() {
    for (const button of themeButtons) {
      button.addEventListener("click", () => {
        setThema(THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length]);
      });
    }
    for (const button of typeButtons) {
      button.addEventListener("click", () => {
        setModus(currentType() === "clarus" ? "classicus" : "clarus");
      });
    }
  }

  return { applyInitialTheme, wireControls, setThema, setModus };
}
