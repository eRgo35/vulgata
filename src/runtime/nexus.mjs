import { loadBook } from "./texts.mjs";

// links: for each Latin word the indices of its Polish words, or a mark.
export function counterparts(links, side, index) {
  const polonice = side === "polonice" ? [index] : Array.isArray(links[index]) ? links[index] : [];
  const latine = links.flatMap((link, at) =>
    Array.isArray(link) && link.some((word) => polonice.includes(word)) ? [at] : [],
  );
  return latine.length ? { latine, polonice } : { latine: [], polonice: [] };
}

// In the parallel view, pointing at a word marks the words that correspond to it.
export function wireNexus({ document, window }) {
  const article = document.querySelector(".lectio");
  const highlights = window.CSS?.highlights;
  if (!article || !highlights) return;

  function wordRanges(part) {
    const ranges = [];
    const walker = document.createTreeWalker(part, 4);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement.closest(".rubrica, [aria-hidden]")) continue;
      for (const { index, 0: word } of node.data.matchAll(/\p{L}+/gu)) {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        ranges.push(range);
      }
    }
    return ranges;
  }

  function isUnder(range, { clientX, clientY }) {
    return [...range.getClientRects()].some(
      ({ left, right, top, bottom }) =>
        clientX >= left && clientX <= right && clientY >= top && clientY <= bottom,
    );
  }

  article.addEventListener("pointermove", async (event) => {
    if (event.pointerType !== "mouse") return;
    highlights.delete("nexus");
    const verse = event.target.closest(".verse");
    const part = event.target.closest(".vt, .vp");
    const isParallel = article.dataset.textus === "parallelus";
    if (!isParallel || !part || article.classList.contains("stratificatus")) return;
    const { book, chapter } = article.dataset;
    const strata = await loadBook("wujek/strata", book).catch(() => null);
    const links = strata?.[chapter - 1]?.[verse.id - 1]?.w;
    if (!links) return;
    const index = wordRanges(part).findIndex((range) => isUnder(range, event));
    if (index < 0) return;
    const side = part.classList.contains("vt") ? "latine" : "polonice";
    const found = counterparts(links, side, index);
    const latin = wordRanges(verse.querySelector(".vt"));
    const polish = wordRanges(verse.querySelector(".vp"));
    highlights.set(
      "nexus",
      new window.Highlight(
        ...found.latine.map((at) => latin[at]),
        ...found.polonice.map((at) => polish[at]),
      ),
    );
  });
  article.addEventListener("pointerleave", () => highlights.delete("nexus"));
}
