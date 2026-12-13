import { bookPath, loadCatalog } from "./texts.mjs";

// Stores the files still missing from cache; the page does this itself, so it works
// whether or not a service worker controls it yet.
export async function downloadPack({ cache, fetch, paths, onProgress }) {
  for (const [index, path] of paths.entries()) {
    if (!(await cache.match(path))) {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      await cache.put(path, response);
    }
    onProgress(index + 1);
  }
}

export async function wireFasciculi({ document, caches, fetch }) {
  const buttons = document.querySelectorAll("[data-fasciculus]");
  if (!buttons.length) return;
  const { texts } = await loadCatalog();
  for (const button of buttons) {
    const { id, folder, books } = texts.find((text) => text.id === button.dataset.fasciculus);
    const paths = await Promise.all(
      [false, true].flatMap((strata) => books.map((book) => bookPath(id, book, strata))),
    );
    let cache;
    try {
      cache = await caches.open(`pack-${folder}`);
    } catch {
      button.textContent = "Repositorium vetitum";
      button.disabled = true;
      continue;
    }
    const countSaved = async () => (await cache.keys()).length;
    const showState = async () => {
      const isSaved = (await countSaved()) >= paths.length;
      button.textContent = isSaved ? "Depositum ✓" : "Depone";
      button.disabled = isSaved;
    };
    await showState();
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await downloadPack({
          cache,
          fetch,
          paths,
          onProgress: (done) => {
            button.textContent = `${done} / ${paths.length}`;
          },
        });
        await showState();
      } catch {
        button.textContent = "Iterum conare";
        button.disabled = false;
      }
    });
  }
}
