import { loadBook, loadCatalog } from "./texts.mjs";

const KEY = "vulgata.textus";
const CHOICES = ["vulgata", "wujek", "parallelus"];

export function chosenTextus(search, saved) {
  const choice = new URLSearchParams(search).get("t") ?? saved;
  return CHOICES.includes(choice) ? choice : "vulgata";
}

function polishSpan(document, text) {
  const span = document.createElement("span");
  span.className = "vp";
  if (text) {
    span.lang = "pl";
    span.textContent = text;
  } else {
    span.classList.add("deest");
    span.textContent = "deest in hac editione";
  }
  return span;
}

// Puts each Polish verse into the Latin verse with the same number.
function addPolish(document, article, verses) {
  if (!verses) {
    const note = polishSpan(document, null);
    note.classList.replace("vp", "deest-liber");
    article.querySelector(".textus").before(note);
    return;
  }
  const latin = [...article.querySelectorAll(".verse")];
  latin.forEach((verse, index) => {
    if (index < verses.length) verse.append(polishSpan(document, verses[index]));
  });
  verses.slice(latin.length).forEach((text, index) => {
    const number = latin.length + index + 1;
    const verse = document.createElement("span");
    verse.className = "verse";
    verse.id = number;
    const link = document.createElement("a");
    link.className = "vn";
    link.href = `#${number}`;
    link.textContent = number;
    verse.append(link, polishSpan(document, text));
    latin.at(-1).parentNode.append(verse);
  });
}

export function wireTextus({ document, location, storage }) {
  const article = document.querySelector(".lectio");
  const selects = document.querySelectorAll("[data-textus-choice]");
  let polish;

  async function apply(choice) {
    for (const select of selects) select.value = choice;
    if (!article) return;
    if (choice !== "vulgata") {
      const { book, chapter } = article.dataset;
      try {
        polish ??= loadCatalog()
          .then(({ texts }) => texts.find((text) => text.id === "wujek").books.includes(book))
          .then((present) => present && loadBook("wujek", book))
          .then((chapters) => addPolish(document, article, chapters?.[chapter - 1]));
        await polish;
      } catch {
        polish = undefined;
        document.querySelector("[data-status]").textContent = "Textus Wujek sine rete deest.";
        for (const select of selects) select.value = "vulgata";
        article.dataset.textus = "vulgata";
        return;
      }
    }
    article.dataset.textus = choice;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  for (const select of selects) {
    select.addEventListener("change", () => {
      storage.setItem(KEY, select.value);
      document.querySelector("[data-status]").textContent = "";
      apply(select.value);
    });
  }
  return apply(chosenTextus(location.search, storage.getItem(KEY)));
}
