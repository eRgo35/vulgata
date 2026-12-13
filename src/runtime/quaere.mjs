import { findLemma, findVerses, highlight } from "../shared/search.mjs";
import { findReference, referencePath } from "./locus.mjs";
import { loadBook, loadCatalog } from "./texts.mjs";

const PAGE = 100;

async function loadBooks(id, books, strata = false) {
  const chapters = await Promise.all(books.map((book) => loadBook(id, book, strata)));
  return Object.fromEntries(books.map((book, index) => [book, chapters[index]]));
}

async function loadText({ id, lang, books }) {
  return { id, lang, books: await loadBooks(id, books) };
}

// One entry per verse, in canonical order, with the texts that matched.
function mergeHits(results, order) {
  const verses = new Map();
  for (const { text, hits } of results) {
    for (const hit of hits) {
      const key = `${hit.book}/${hit.chapter}/${hit.verse}`;
      if (!verses.has(key)) verses.set(key, { ...hit, texts: [] });
      verses.get(key).texts.push({ text, forms: hit.forms });
    }
  }
  return [...verses.values()].sort(
    (a, b) => order.get(a.book) - order.get(b.book) || a.chapter - b.chapter || a.verse - b.verse,
  );
}

function element(document, name, properties = {}, ...children) {
  const node = Object.assign(document.createElement(name), properties);
  node.append(...children);
  return node;
}

export async function wireQuaere({ document, location, history }) {
  const page = document.querySelector(".quaere");
  if (!page) return;
  const form = page.querySelector("form.quaere-forma");
  const status = page.querySelector("[data-quaere-status]");
  const jump = page.querySelector("[data-locus]");
  const strip = page.querySelector("[data-distributio]");
  const list = page.querySelector("[data-eventus]");
  const more = page.querySelector("[data-plura]");
  const { canon, texts } = await loadCatalog();
  const order = new Map(canon.map((book, index) => [book.id, index]));
  const books = new Map(canon.map((book) => [book.id, book]));
  const loaded = new Map();
  let lemmas;
  let hits = [];
  let shown = 0;
  let query = "";
  let mode = "verba";
  let run = 0;

  function loadLemmas({ id, books: all }) {
    lemmas ??= loadBooks(
      id,
      all.filter((book) => books.get(book).testament === "novum"),
      true,
    );
    lemmas.catch(() => {
      lemmas = undefined;
    });
    return lemmas;
  }

  function card(hit) {
    const { abbr, name } = books.get(hit.book);
    const link = element(document, "a", {
      href: referencePath(hit),
      textContent: `${abbr} ${hit.chapter},${hit.verse}`,
    });
    const article = element(
      document,
      "li",
      { className: "eventus" },
      element(document, "p", { className: "eventus-caput" }, link, ` ${name}`),
    );
    for (const { text, forms } of hit.texts) {
      const verse = text.books[hit.book][hit.chapter - 1][hit.verse - 1];
      const parts = highlight(verse, forms ?? query, mode, text.lang).map((part) =>
        part.hit ? element(document, "mark", { textContent: part.text }) : part.text,
      );
      article.append(element(document, "p", { lang: text.lang }, ...parts));
    }
    return article;
  }

  function showMore() {
    list.append(...hits.slice(shown, shown + PAGE).map(card));
    shown = Math.min(shown + PAGE, hits.length);
    more.hidden = shown >= hits.length;
  }

  function showStrip(all) {
    const counts = new Map();
    for (const hit of all) counts.set(hit.book, (counts.get(hit.book) ?? 0) + 1);
    const most = Math.max(1, ...counts.values());
    strip.replaceChildren(
      ...canon.map(({ id, name }) => {
        const count = counts.get(id) ?? 0;
        const bar = element(document, "span", { title: `${name}: ${count}` });
        bar.style.height = count ? `${12 + (88 * count) / most}%` : "2px";
        bar.classList.toggle("vacuum", !count);
        return bar;
      }),
    );
    strip.hidden = !all.length;
  }

  async function search() {
    const current = ++run;
    const data = new FormData(form);
    query = data.get("q").trim();
    mode = data.get("modus");
    const testament = data.get("testamentum");
    // Only the Greek New Testament carries lemmas and Strong's numbers.
    const chosen = texts.filter((text) =>
      mode === "formae" ? text.id === "graece" : data.getAll("textus").includes(text.id),
    );
    const section = data.get("pars");
    history.replaceState(null, "", `/quaere/?${new URLSearchParams(data)}`);

    list.replaceChildren();
    more.hidden = true;
    strip.hidden = true;
    jump.hidden = true;
    if (!query) {
      status.textContent = "";
      return;
    }
    status.textContent = "Quaeritur…";
    const reference = await findReference(query);
    if (reference) {
      const { abbr } = books.get(reference.book);
      const place = reference.verse ? `,${reference.verse}` : "";
      jump.href = referencePath(reference);
      jump.textContent = `Aperi ${abbr} ${reference.chapter}${place} ›`;
      jump.hidden = false;
    }
    let results;
    try {
      results = await Promise.all(
        chosen.map(async (text) => {
          if (!loaded.has(text.id)) loaded.set(text.id, await loadText(text));
          const found =
            mode === "formae"
              ? findLemma(await loadLemmas(text), query)
              : findVerses(loaded.get(text.id), query, mode);
          return { text: loaded.get(text.id), hits: found };
        }),
      );
    } catch {
      if (current === run) status.textContent = "Textus legi non potest. Conare iterum cum rete.";
      return;
    }
    if (current !== run) return;
    hits = mergeHits(results, order).filter(({ book }) => {
      const entry = books.get(book);
      return (
        (testament === "omnia" || entry.testament === testament) &&
        (section === "omnes" || entry.section === section)
      );
    });
    shown = 0;
    status.textContent = hits.length ? `Loci inventi: ${hits.length}` : "Nihil inventum.";
    showStrip(hits);
    showMore();
  }

  const address = new URLSearchParams(location.search);
  if (address.has("q")) form.elements.q.value = address.get("q");
  for (const name of ["modus", "testamentum", "pars"]) {
    if (address.has(name)) form.elements[name].value = address.get(name);
  }
  if (address.has("textus")) {
    const chosen = address.getAll("textus");
    for (const box of form.elements.textus) box.checked = chosen.includes(box.value);
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    search();
  });
  form.addEventListener("change", (event) => {
    if (event.target.name !== "q") search();
  });
  more.addEventListener("click", showMore);
  search();
}
