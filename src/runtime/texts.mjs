// Loads the JSON texts written by the build. The service worker keeps what was loaded.
const books = new Map();

export function loadBook(textId, bookId) {
  const path = `/texts/${textId}/${bookId}.json`;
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

let catalog;

// { canon, texts }: the book registry with chapter counts, and the files of each text.
export function loadCatalog() {
  catalog ??= fetch("/catalog.json").then((response) => response.json());
  return catalog;
}
