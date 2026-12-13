import { describeParsing, transliterate } from "../shared/greek.mjs";
import { loadBook, loadCatalog } from "./texts.mjs";

const KEY = "vulgata.strata";
// From the top of the stack down to the Latin.
const LAYERS = ["graece", "translitteratio", "wujek"];
const LANGUAGES = { graece: "grc", translitteratio: "grc-Latn", wujek: "pl" };

export function nextGreekState(layers) {
  if (!layers.includes("graece")) return ["graece"];
  return layers.includes("translitteratio") ? [] : ["graece", "translitteratio"];
}

export function toggleLayer(layers, layer) {
  if (layers.includes(layer)) return layers.filter((other) => other !== layer);
  return [...layers, layer].slice(-2);
}

// Returns runs of word indices: neighbours linked to the same words belong together.
export function groupWords(links) {
  const groups = [];
  links.forEach((link, index) => {
    const isSame = Array.isArray(link) && String(links[index - 1]) === String(link);
    if (isSame) groups.at(-1).push(index);
    else groups.push([index]);
  });
  return groups;
}

// load(layer) resolves to the chapter's entries, or null where the edition lacks the book.
export async function loadLayers(layers, load) {
  const result = { loaded: {}, missing: [], failed: [] };
  for (const layer of layers) {
    try {
      const verses = await load(layer);
      if (verses) result.loaded[layer] = verses;
      else result.missing.push(layer);
    } catch {
      result.failed.push(layer);
    }
  }
  return result;
}

const NAMES = { graece: "Textus Graecus", translitteratio: "Textus Graecus", wujek: "Wujek" };

export function wireStrata({ document, location, storage }) {
  const article = document.querySelector(".lectio");
  const keys = [...document.querySelectorAll("[data-stratum]")];
  const greekKey = document.querySelector(".thumb-graece");
  const status = document.querySelector("[data-status]");
  const originals = new Map();
  const words = new WeakMap();
  let layers = (storage.getItem(KEY) ?? "").split(" ").filter((layer) => LAYERS.includes(layer));

  function element(name, className, ...children) {
    const node = document.createElement(name);
    node.className = className;
    node.append(...children);
    return node;
  }

  function layerText(layer, link, entry) {
    if (!Array.isArray(link)) return link;
    const text = link.map((index) => entry.g[index][0]).join(" ");
    return layer === "translitteratio" ? transliterate(text) : text;
  }

  // One stack: the Latin first for screen readers, the layers drawn above it.
  function stack(latin, group, entries) {
    const node = element("span", "w", element("span", "w-latine", ...latin));
    for (const layer of LAYERS.filter((name) => layers.includes(name)).reverse()) {
      const entry = entries[layer];
      const text = entry?.w ? layerText(layer, entry.w[group[0]], entry) : "";
      const row = element("span", `w-stratum w-${layer}`, text);
      if (/^[·—]?$/.test(text)) row.setAttribute("aria-hidden", "true");
      else row.lang = LANGUAGES[layer];
      // The space keeps the layers apart when read aloud.
      node.append(" ", row);
    }
    words.set(node, { group, entries });
    return node;
  }

  function verseBlock(entry) {
    const text = entry.g.map(([form]) => form).join(" ");
    const block = element("span", "stratum-versus");
    for (const layer of ["graece", "translitteratio"]) {
      if (!layers.includes(layer)) continue;
      const row = element("span", `w-${layer}`);
      row.lang = LANGUAGES[layer];
      row.textContent = layer === "graece" ? text : transliterate(text);
      block.append(row);
    }
    return block;
  }

  function wrapVerse(verse, entries) {
    const text = verse.querySelector(".vt");
    originals.set(
      text,
      [...text.childNodes].map((node) => node.cloneNode(true)),
    );
    for (const drawn of text.querySelectorAll("[aria-hidden]")) drawn.remove();
    for (const hidden of text.querySelectorAll(".visually-hidden")) {
      hidden.replaceWith(...hidden.childNodes);
    }
    text.normalize();

    const linked = Object.values(entries).filter((entry) => entry?.w);
    const count = linked[0]?.w.length ?? 0;
    // Words are grouped only where every shown layer agrees.
    const links = Array.from({ length: count }, (_, index) =>
      linked.every((entry) => Array.isArray(entry.w[index]))
        ? linked.map((entry) => entry.w[index].join(","))
        : null,
    );
    const groups = new Map(groupWords(links).map((group) => [group[0], group]));
    const nodes = [];
    const walker = document.createTreeWalker(text, 4);
    while (walker.nextNode()) {
      if (!walker.currentNode.parentElement.closest(".rubrica")) nodes.push(walker.currentNode);
    }
    let index = 0;
    for (const node of linked.length ? nodes : []) {
      // Words, each with the punctuation that follows it.
      const tokens = [...node.data.matchAll(/\p{L}+[^\p{L}\s]*(?:\s+[:;!?]+)?/gu)];
      const parts = [];
      let position = 0;
      for (let at = 0; at < tokens.length; ) {
        // A group never crosses the end of a line.
        const group = groups.get(index) ?? [index];
        const size = Math.min(group.length, tokens.length - at);
        const start = tokens[at].index;
        const last = tokens[at + size - 1];
        const end = last.index + last[0].length;
        parts.push(node.data.slice(position, start));
        parts.push(stack([node.data.slice(start, end).replace(/\s+/g, " ")], group, entries));
        position = end;
        at += size;
        index += size;
      }
      parts.push(node.data.slice(position));
      node.replaceWith(...parts);
    }
    const greek = entries.graece ?? entries.translitteratio;
    if (greek && !greek.w) text.append(verseBlock(greek));
    // A verse the other text lacks is shown as a gap.
    const absent = [
      ...new Set(
        Object.keys(entries)
          .filter((layer) => !entries[layer])
          .map((layer) => NAMES[layer]),
      ),
    ];
    if (absent.length)
      text.append(element("span", "stratum-versus deest", `${absent.join(", ")}: deest`));
  }

  function clear() {
    for (const [text, nodes] of originals) text.replaceChildren(...nodes);
    originals.clear();
  }

  async function loadEntries(textId) {
    const { book, chapter } = article.dataset;
    const { texts } = await loadCatalog();
    if (!texts.find((text) => text.id === textId).books.includes(book)) return null;
    return (await loadBook(textId, book, true))[chapter - 1];
  }

  function showKeys() {
    for (const key of keys) {
      key.setAttribute("aria-pressed", String(layers.includes(key.dataset.stratum)));
    }
    const steps = ["graece", "translitteratio"].filter((layer) => layers.includes(layer));
    greekKey?.setAttribute("data-gradus", layers.includes("graece") ? steps.length : 0);
  }

  let run = 0;
  async function apply() {
    showKeys();
    if (!article) return;
    const current = ++run;
    const { loaded, missing, failed } = await loadLayers(layers, (layer) =>
      loadEntries(layer === "wujek" ? "wujek" : "graece"),
    );
    if (current !== run) return;
    clear();
    const notes = [
      ...missing.map((layer) => `${NAMES[layer]}: deest in hac editione.`),
      ...failed.map((layer) => `${NAMES[layer]}: sine rete deest.`),
    ];
    status.textContent = [...new Set(notes)].join(" ");
    article.classList.toggle("stratificatus", Object.keys(loaded).length > 0);
    if (!Object.keys(loaded).length) return;
    article.querySelectorAll(".verse").forEach((verse, index) => {
      const entries = Object.fromEntries(
        Object.entries(loaded).map(([layer, verses]) => [layer, verses[index]]),
      );
      wrapVerse(verse, entries);
    });
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  function change(next) {
    layers = next;
    storage.setItem(KEY, layers.join(" "));
    apply();
  }

  for (const key of keys) {
    key.addEventListener("click", () => change(toggleLayer(layers, key.dataset.stratum)));
  }
  greekKey?.addEventListener("click", () => change(nextGreekState(layers)));
  apply();

  // The word card: what stands over a Latin word, explained.
  return function describeWord(node) {
    const { group, entries } = words.get(node);
    const card = [
      element("h3", "", node.querySelector(".w-latine").textContent.replace(/[^\p{L}]+$/u, "")),
    ];
    const greek = entries.graece ?? entries.translitteratio;
    const links = (entry) => (Array.isArray(entry?.w?.[group[0]]) ? entry.w[group[0]] : []);
    for (const index of links(greek)) {
      const [form, lemma, strong, parsing, gloss] = greek.g[index];
      const head = element("p", "verbum-graecum");
      const word = element("span", "", form.replace(/[,.;·]+(?=\]?$)/u, ""));
      word.lang = "grc";
      head.append(word, " ", element("i", "", transliterate(word.textContent)));
      card.push(head);
      const details = element("dl", "verbum-notae");
      const rows = [
        ["Lemma", lemma, "grc"],
        ["Forma", parsing && describeParsing(parsing), "la"],
        ["Strong", strong],
        ["Anglice", gloss, "en"],
      ];
      for (const [label, value, lang] of rows) {
        if (!value) continue;
        const description = element("dd", "", value);
        if (lang) description.lang = lang;
        if (label === "Strong" || label === "Lemma") {
          const link = element("a", "", value);
          link.href = `/quaere/?${new URLSearchParams({ q: value, modus: "formae" })}`;
          description.replaceChildren(link);
        }
        details.append(element("dt", "", label), description);
      }
      card.push(details);
      if (form.startsWith("[")) card.push(element("p", "deest", "Lectio Byzantina."));
    }
    if (greek && !links(greek).length) {
      const isUncertain = greek.w?.[group[0]] === "·";
      const reason = isUncertain ? "Nexus incertus." : "Nullum verbum Graecum respondet.";
      card.push(element("p", "deest", reason));
    }
    const polish = links(entries.wujek).map((index) => entries.wujek.g[index][0]);
    if (polish.length) {
      const paragraph = element("p", "", polish.join(" "));
      paragraph.lang = "pl";
      card.push(element("h3", "", "Wujek"), paragraph);
    }
    return card;
  };
}
