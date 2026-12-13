import { parseBackup } from "./notae.mjs";

const RECENT = 4;

export async function recordVisit({ document, storage, notae }) {
  const article = document.querySelector(".lectio");
  if (!article) return;
  const { book, chapter } = article.dataset;
  storage.setItem("vulgata.ultimum", `/${book}/${chapter}/`);
  await notae.put("historia", { id: `${book}/${chapter}`, time: Date.now() });
}

// The bookmark list, the recent chapters and the backup buttons in the Libri index.
export function wireSignacula({ document, notae, onRestore }) {
  const libri = document.querySelector(".libri");
  const list = libri.querySelector("[data-signacula]");
  const recent = libri.querySelector("[data-nuper]");
  const message = libri.querySelector("[data-tabella-nuntius]");
  const books = [...libri.querySelectorAll("details[data-book]")];
  const order = new Map(books.map((details, index) => [details.dataset.book, index]));
  const names = new Map(
    books.map((details) => [details.dataset.book, details.querySelector("b").textContent]),
  );

  function link(id) {
    const [book, chapter, verse] = id.split("/");
    const anchor = document.createElement("a");
    anchor.href = `/${book}/${chapter}/${verse ? `#${verse}` : ""}`;
    anchor.textContent = `${names.get(book)} ${chapter}${verse ? `,${verse}` : ""}`;
    return anchor;
  }

  function compare(a, b) {
    const [bookA, chapterA, verseA] = a.id.split("/");
    const [bookB, chapterB, verseB] = b.id.split("/");
    return order.get(bookA) - order.get(bookB) || chapterA - chapterB || verseA - verseB;
  }

  async function refresh() {
    const isKnown = ({ id }) => order.has(id.split("/")[0]);
    const loci = (await notae.all("loci")).filter(isKnown).sort(compare);
    libri.querySelector("[data-signacula-numerus]").textContent = loci.length;
    list.replaceChildren(
      ...loci.map(({ id, color, note }) => {
        const item = document.createElement("li");
        if (color) item.dataset.signum = color;
        const anchor = link(id);
        if (note) {
          const excerpt = document.createElement("small");
          excerpt.textContent = note;
          anchor.append(excerpt);
        }
        item.append(anchor);
        return item;
      }),
    );
    const here = document.querySelector(".lectio")?.dataset;
    const visits = (await notae.all("historia"))
      .filter((visit) => isKnown(visit) && visit.id !== `${here?.book}/${here?.chapter}`)
      .sort((a, b) => b.time - a.time)
      .slice(0, RECENT);
    recent.replaceChildren("Nuper", ...visits.map(({ id }) => link(id)));
    recent.hidden = !visits.length;
  }

  libri.querySelector("[data-exporta]").addEventListener("click", async () => {
    const json = JSON.stringify(await notae.backup(), null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "vulgata-notae.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

  libri.querySelector("[data-importa]").addEventListener("change", async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      await notae.restore(parseBackup(await file.text()));
      message.textContent = "Importatum est.";
    } catch (error) {
      message.textContent = error.message;
    }
    event.target.value = "";
    refresh();
    onRestore();
  });

  return refresh;
}
