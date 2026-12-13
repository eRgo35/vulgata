import { loadBook, loadCatalog } from "./texts.mjs";

// Downloads a whole optional text. The service worker stores each file it passes on.
export async function wireFasciculi({ document, navigator, caches }) {
  const buttons = document.querySelectorAll("[data-fasciculus]");
  if (!buttons.length) return;
  const { texts } = await loadCatalog();
  for (const button of buttons) {
    const { id, books } = texts.find((text) => text.id === button.dataset.fasciculus);
    const countSaved = async () => (await (await caches.open(`pack-${id}`)).keys()).length;
    const showState = async () => {
      const isSaved = (await countSaved()) >= books.length;
      button.textContent = isSaved ? "Depositum ✓" : "Depone";
      button.disabled = isSaved;
    };
    if (!caches || !navigator.serviceWorker) {
      button.disabled = true;
      continue;
    }
    await showState();
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await navigator.serviceWorker.ready;
        for (const [index, book] of books.entries()) {
          button.textContent = `${index + 1} / ${books.length}`;
          await loadBook(id, book);
        }
        await showState();
      } catch {
        button.textContent = "Iterum conare";
        button.disabled = false;
      }
    });
  }
}
