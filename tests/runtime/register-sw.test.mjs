import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "../../src/runtime/register-sw.mjs";

class EventTarget {
  constructor() {
    this.listeners = new Map();
  }

  addEventListener(type, listener, options) {
    const registered = this.listeners.get(type) ?? [];
    registered.push({ listener, once: options?.once === true });
    this.listeners.set(type, registered);
  }

  async dispatch(type) {
    const registered = this.listeners.get(type) ?? [];
    for (const entry of [...registered]) {
      await entry.listener();
      if (entry.once) {
        const remaining = this.listeners.get(type).filter((candidate) => candidate !== entry);
        this.listeners.set(type, remaining);
      }
    }
  }

  count(type) {
    return (this.listeners.get(type) ?? []).length;
  }
}

class Element extends EventTarget {
  constructor(tagName) {
    super();
    this.tagName = tagName;
    this.children = [];
    this.attributes = new Map();
    this.textContent = "";
    this.disabled = false;
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  appendChild(child) {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  querySelector(selector) {
    for (const child of this.children) {
      if (selector === "button" && child.tagName === "button") return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
}

function makeDocument() {
  const body = new Element("body");
  return {
    body,
    createElement(tagName) {
      return new Element(tagName);
    },
    querySelector(selector) {
      if (selector === ".update-notice") {
        return body.children.find((child) => child.className === "update-notice") ?? null;
      }
      return body.querySelector(selector);
    },
  };
}

function makeEnvironment({ waiting = null, controller = {} } = {}) {
  const window = new EventTarget();
  const serviceWorker = Object.assign(new EventTarget(), {
    controller,
    register: async (url) => {
      serviceWorker.registeredUrl = url;
      return registration;
    },
  });
  const installing = new EventTarget();
  installing.state = "installing";
  const registration = Object.assign(new EventTarget(), { installing, waiting });
  const document = makeDocument();
  const reloads = [];
  const location = { reload: () => reloads.push(true) };
  return { window, serviceWorker, registration, installing, document, location, reloads };
}

test("register waits for page load and safely does nothing without service-worker support", async () => {
  const unsupportedWindow = new EventTarget();
  register({ navigator: {}, document: makeDocument(), window: unsupportedWindow, location: {} });
  assert.equal(unsupportedWindow.count("load"), 0);

  const environment = makeEnvironment();
  register({ ...environment, navigator: { serviceWorker: environment.serviceWorker } });
  assert.equal(environment.serviceWorker.registeredUrl, undefined);
  await environment.window.dispatch("load");
  assert.equal(environment.serviceWorker.registeredUrl, "/service-worker.js");
});

test("a waiting update requires user approval and reloads once after controller change", async () => {
  const worker = {
    messages: [],
    postMessage(message) {
      this.messages.push(message);
    },
  };
  const environment = makeEnvironment({ waiting: worker });
  register({ ...environment, navigator: { serviceWorker: environment.serviceWorker } });

  await environment.window.dispatch("load");
  const notice = environment.document.querySelector(".update-notice");
  assert.ok(notice);
  assert.equal(notice.attributes.get("role"), "status");
  assert.equal(notice.children[0].textContent, "Nova versio parata est.");
  const button = notice.querySelector("button");
  assert.equal(button.textContent, "Recarica paginam");
  assert.equal(worker.messages.length, 0);
  assert.deepEqual(environment.reloads, []);

  await button.dispatch("click");
  assert.deepEqual(worker.messages, [{ type: "ACTIVATE_UPDATE" }]);
  assert.deepEqual(environment.reloads, []);
  await environment.serviceWorker.dispatch("controllerchange");
  await environment.serviceWorker.dispatch("controllerchange");
  assert.deepEqual(environment.reloads, [true]);
});

test("an installed update is disclosed only when an existing worker controls the page", async () => {
  const environment = makeEnvironment();
  register({ ...environment, navigator: { serviceWorker: environment.serviceWorker } });
  await environment.window.dispatch("load");
  assert.equal(environment.document.querySelector(".update-notice"), null);

  await environment.registration.dispatch("updatefound");
  environment.installing.state = "installed";
  await environment.installing.dispatch("statechange");
  const notice = environment.document.querySelector(".update-notice");
  assert.ok(notice);
  await environment.registration.dispatch("updatefound");
  assert.equal(environment.document.body.children.length, 1);
});
