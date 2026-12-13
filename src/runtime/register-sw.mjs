export function register({ navigator, document, window, location }) {
  const serviceWorker = navigator?.serviceWorker;
  if (!serviceWorker) return;

  window.addEventListener("load", async () => {
    let registration;
    try {
      registration = await serviceWorker.register("/service-worker.js");
    } catch {
      return;
    }

    if (registration.waiting) {
      showUpdateNotice({
        registration,
        serviceWorker,
        waitingWorker: registration.waiting,
        document,
        location,
      });
    }

    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      if (!worker) return;

      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && serviceWorker.controller) {
          showUpdateNotice({
            registration,
            serviceWorker,
            waitingWorker: registration.waiting ?? worker,
            document,
            location,
          });
        }
      });
    });
  });
}

function showUpdateNotice({ registration, serviceWorker, waitingWorker, document, location }) {
  if (document.querySelector(".update-notice")) return;

  const notice = document.createElement("div");
  notice.className = "update-notice";
  notice.setAttribute("role", "status");

  const message = document.createElement("p");
  message.className = "update-notice__message";
  message.textContent = "Nova versio parata est.";

  const button = document.createElement("button");
  button.className = "pill update-notice__button";
  button.type = "button";
  button.textContent = "Recarica paginam";
  button.addEventListener("click", () => {
    const worker = registration.waiting ?? waitingWorker;
    if (!worker || button.disabled) return;

    button.disabled = true;
    let reloaded = false;
    serviceWorker.addEventListener(
      "controllerchange",
      () => {
        if (reloaded) return;
        reloaded = true;
        location.reload();
      },
      { once: true },
    );
    worker.postMessage({ type: "ACTIVATE_UPDATE" });
  });

  notice.appendChild(message);
  notice.appendChild(button);
  document.body.appendChild(notice);
}
