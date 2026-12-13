// Loads the JSON texts written by the build; optional texts sit in content-addressed folders.
const books = new Map();
let catalog;

// { canon, texts }: the book registry with chapter counts, and the files of each text.
export function loadCatalog() {
  catalog ??= fetch("/catalog.json").then((response) => {
    if (!response.ok) throw new Error(`catalog: ${response.status}`);
    return response.json();
  });
  catalog.catch(() => {
    catalog = undefined;
  });
  return catalog;
}

export async function bookPath(textId, bookId, strata = false) {
  const { folder } = (await loadCatalog()).texts.find((text) => text.id === textId);
  return `/texts/${folder}/${strata ? "strata/" : ""}${bookId}.json`;
}

// strata: the words that stand over the Latin instead of the verse strings.
export async function loadBook(textId, bookId, strata = false) {
  const path = await bookPath(textId, bookId, strata);
  if (!books.has(path)) {
    const loading = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return response.json();
    });
    loading.catch(() => books.delete(path));
    books.set(path, loading);
  }
  return books.get(path);
}
