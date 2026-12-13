import { parseReference } from "../shared/reference.mjs";
import { loadCatalog } from "./texts.mjs";

export function referencePath({ book, chapter, verse }) {
  return `/${book}/${chapter}/${verse ? `#${verse}` : ""}`;
}

export async function findReference(query) {
  const { canon } = await loadCatalog();
  const counts = Object.fromEntries(canon.map((book) => [book.id, book.chapters]));
  return parseReference(query, canon, counts);
}

// A search form jumps straight to a reference and otherwise opens the results page.
export function wireSearchForms({ document, location }) {
  for (const form of document.querySelectorAll("form.quaestio")) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const query = new FormData(form).get("q").trim();
      if (!query) return;
      const reference = await findReference(query).catch(() => null);
      location.assign(
        reference ? referencePath(reference) : `/quaere/?${new URLSearchParams({ q: query })}`,
      );
      document.querySelector(".libri").hidePopover?.();
    });
  }
}
