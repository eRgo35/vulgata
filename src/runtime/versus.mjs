import { loadBook, loadCatalog } from "./texts.mjs";

export function copyText(texts, reference) {
  return [...texts.map((text) => text.replace(/\s+/g, " ").trim()), `(${reference})`].join("\n");
}

// Selecting a verse opens the panel: bookmark and note, copy, share, compare.
export function wireVersus({
  document,
  window,
  navigator,
  history,
  notae,
  onChange,
  describeWord,
}) {
  const article = document.querySelector(".lectio");
  const panel = document.querySelector(".locus");
  if (!article || !panel) return;
  const { book, chapter, locus: chapterName } = article.dataset;
  const body = panel.querySelector(".locus-corpus");
  const name = panel.querySelector("[data-nomen]");
  const message = panel.querySelector("[data-nuntius]");
  const note = panel.querySelector("textarea");
  const comparison = panel.querySelector("[data-pagina='compara']");
  const card = panel.querySelector("[data-pagina='verbum']");
  const steps = panel.querySelector(".verbum-gressus");
  const isWide = window.matchMedia("(min-width: 80rem)");
  let selected = null;
  let loci = new Map();

  const currentId = () => `${book}/${chapter}/${selected.id}`;
  const currentName = () => `${chapterName},${selected.id}`;
  const currentLocus = () => loci.get(currentId()) ?? { color: null, note: "" };

  function showMarks() {
    for (const verse of article.querySelectorAll(".verse")) {
      const locus = loci.get(`${book}/${chapter}/${verse.id}`);
      if (locus?.color) verse.dataset.signum = locus.color;
      else delete verse.dataset.signum;
      verse.toggleAttribute("data-nota", Boolean(locus?.note));
    }
    if (!selected) return;
    for (const button of panel.querySelectorAll("[data-color]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.color === (currentLocus().color ?? "")),
      );
    }
  }

  async function refresh() {
    loci = new Map((await notae.all("loci")).map((locus) => [locus.id, locus]));
    showMarks();
    if (selected && document.activeElement !== note) note.value = currentLocus().note;
  }

  async function save(change) {
    const id = currentId();
    const shown = { ...currentLocus(), ...change, id };
    if (shown.color || shown.note) loci.set(id, shown);
    else loci.delete(id);
    showMarks();
    try {
      const saved = await notae.editLocus(id, change);
      if (saved) loci.set(id, saved);
      else loci.delete(id);
      showMarks();
      onChange();
    } catch {
      message.textContent = "Servari non potuit.";
    }
  }

  function showPage(page) {
    for (const section of panel.querySelectorAll("[data-pagina]")) {
      section.hidden = section.dataset.pagina !== page;
    }
    for (const button of panel.querySelectorAll("[data-actio][aria-expanded]")) {
      button.setAttribute("aria-expanded", String(button.dataset.actio === page));
    }
    if (page === "compara") compare();
    else uncover();
  }

  // Scrolls the verse out from under the bottom panel.
  function uncover() {
    if (isWide.matches) return;
    const hidden = selected.getBoundingClientRect().bottom + 16 - panel.offsetTop;
    if (hidden > 0) window.scrollBy(0, hidden);
  }

  async function compare() {
    const verse = selected;
    const number = Number(verse.id);
    const { texts } = await loadCatalog();
    const entries = await Promise.all(
      texts.map(async ({ id, name: title, lang, books }) => {
        try {
          const chapters = books.includes(book) ? await loadBook(id, book) : null;
          const text = chapters?.[chapter - 1]?.[number - 1];
          return { title, lang, text };
        } catch {
          return { title, text: null, offline: true };
        }
      }),
    );
    if (verse !== selected) return;
    comparison.replaceChildren(
      ...entries.flatMap(({ title, lang, text, offline }) => {
        const heading = document.createElement("h3");
        heading.textContent = title;
        const paragraph = document.createElement("p");
        if (text) paragraph.lang = lang;
        else paragraph.className = "deest";
        paragraph.textContent =
          text ?? (offline ? "Textus sine rete deest." : "deest in hac editione");
        return [heading, paragraph];
      }),
    );
    uncover();
  }

  function select(verse) {
    article.querySelector(".electum")?.classList.remove("electum");
    selected?.classList.remove("electus");
    selected = verse;
    selected?.classList.add("electus");
    panel.classList.toggle("apertus", Boolean(selected));
    body.hidden = !selected;
    message.textContent = "";
    if (!selected) return;
    name.textContent = currentName();
    // The keyboard reaches the words of the verse through these.
    steps.hidden = !selected.querySelector(".w");
    note.value = currentLocus().note;
    showMarks();
    showPage(isWide.matches ? "compara" : null);
    history.replaceState(null, "", `#${selected.id}`);
  }

  function selectWord(word) {
    const verse = word.closest(".verse");
    const isAgain = word.classList.contains("electum");
    select(isAgain ? null : verse);
    if (isAgain) return;
    word.classList.add("electum");
    card.replaceChildren(...describeWord(word));
    showPage("verbum");
  }

  function visibleTexts() {
    return [...selected.querySelectorAll(".vt, .vp")]
      .filter((part) => part.getClientRects().length && !part.classList.contains("deest"))
      .map((part) => {
        const copy = part.cloneNode(true);
        // The initial is drawn twice: once for the eye, once for screen readers.
        for (const drawn of copy.querySelectorAll("[aria-hidden], .w-stratum, .stratum-versus")) {
          drawn.remove();
        }
        return copy.textContent;
      });
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = "Exscriptum est.";
    } catch {
      message.textContent = "Exscribi non potuit.";
    }
  }

  async function share() {
    const url = `${window.location.origin}/${book}/${chapter}/#${selected.id}`;
    const text = copyText(visibleTexts(), currentName());
    if (!navigator.share) return copy(`${text}\n${url}`);
    try {
      await navigator.share({ text, url });
    } catch (error) {
      if (error.name !== "AbortError") await copy(`${text}\n${url}`);
    }
  }

  function stepWord(by) {
    const words = [...selected.querySelectorAll(".w")];
    const at = words.indexOf(selected.querySelector(".electum"));
    const next = words[Math.min(words.length - 1, Math.max(0, at < 0 ? 0 : at + by))];
    if (next && next !== words[at]) selectWord(next);
  }

  const actions = {
    prius: () => stepWord(-1),
    sequens: () => stepWord(1),
    signa: (button) => showPage(button.ariaExpanded === "true" ? null : "signa"),
    compara: (button) => showPage(button.ariaExpanded === "true" ? null : "compara"),
    exscribe: () => copy(copyText(visibleTexts(), currentName())),
    communica: share,
    claude: () => select(null),
  };

  article.querySelector(".textus").addEventListener("click", (event) => {
    const verse = event.target.closest(".verse");
    if (!verse || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (window.getSelection().toString()) return;
    event.preventDefault();
    const word = event.target.closest(".w");
    if (word) selectWord(word);
    else select(verse === selected ? null : verse);
  });
  panel.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button?.dataset.actio) actions[button.dataset.actio](button);
    else if (button) save({ color: button.dataset.color || null });
  });
  note.addEventListener("input", () => save({ note: note.value }));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !selected) return;
    const number = selected.querySelector(".vn");
    select(null);
    number.focus({ preventScroll: true });
  });

  // Another tab or window may have changed the notes meanwhile.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
  refresh();
  return refresh;
}
