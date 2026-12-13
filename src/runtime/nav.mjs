export function swipeIntent({ dx, dy, dt, startedInBar = false, blocked = false }) {
  if (blocked) return null;
  if (startedInBar && dy <= -60) return "libri";
  if (Math.abs(dy) >= 40 || dt > 600) return null;
  if (dx <= -60) return "next";
  if (dx >= 60) return "prev";
  return null;
}

// Pages carry only the current book's chapters; the others are filled in here.
function fillChapters(document, libri) {
  for (const details of libri.querySelectorAll("details[data-chapters]")) {
    const grid = details.querySelector(".chapters");
    for (let n = grid.children.length + 1; n <= Number(details.dataset.chapters); n++) {
      const link = document.createElement("a");
      link.href = `/${details.dataset.book}/${n}/`;
      link.textContent = n;
      grid.append(link);
    }
  }
}

function wireTestaments(libri) {
  const buttons = [...libri.querySelectorAll("button[data-testament]")];
  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
      for (const list of libri.querySelectorAll(".libri-list")) {
        list.hidden = list.dataset.testament !== button.dataset.testament;
      }
    });
  }
}

function showCurrentBook(libri) {
  const open = libri.querySelector("details[data-book][open]");
  const scroller = libri.querySelector(".libri-scroll");
  if (!open) return;
  scroller.scrollTop +=
    open.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top -
    scroller.clientHeight / 4;
}

function wireSwipes({ document, window, libri }) {
  let start = null;
  document.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.touches[0];
      start =
        event.touches.length === 1
          ? {
              x: touch.clientX,
              y: touch.clientY,
              time: event.timeStamp,
              inBar: Boolean(event.target.closest?.(".thumbbar")),
              blocked:
                libri.matches(":popover-open") || Boolean(document.querySelector(".electus")),
            }
          : null;
    },
    { passive: true },
  );
  document.addEventListener(
    "touchend",
    (event) => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const intent = swipeIntent({
        dx: touch.clientX - start.x,
        dy: touch.clientY - start.y,
        dt: event.timeStamp - start.time,
        startedInBar: start.inBar,
        blocked: start.blocked || window.getSelection().toString() !== "",
      });
      start = null;
      if (intent === "libri") libri.showPopover();
      else if (intent) document.querySelector(`.thumb-${intent}`)?.click();
    },
    { passive: true },
  );
}

export function wireNav({ document, window }) {
  const libri = document.querySelector(".libri");
  fillChapters(document, libri);
  wireTestaments(libri);
  showCurrentBook(libri);
  libri.addEventListener("toggle", (event) => {
    if (event.newState === "open") showCurrentBook(libri);
  });
  wireSwipes({ document, window, libri });
}
