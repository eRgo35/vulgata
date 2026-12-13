import { wireFasciculi } from "./fasciculi.mjs";
import { wireSearchForms } from "./locus.mjs";
import { wireNav } from "./nav.mjs";
import { wireNexus } from "./nexus.mjs";
import { openNotae } from "./notae.mjs";
import { wireQuaere } from "./quaere.mjs";
import { register } from "./register-sw.mjs";
import { recordVisit, wireSignacula } from "./signacula.mjs";
import { makeStorage } from "./storage.mjs";
import { wireStrata } from "./strata.mjs";
import { wireTextus } from "./textus.mjs";
import { makeTheme } from "./theme.mjs";
import { wireVersus } from "./versus.mjs";

const storage = makeStorage(window);
const theme = makeTheme({ document, localStorage: storage });
theme.applyInitialTheme();
theme.wireControls();
wireNav({ document, window });
wireSearchForms({ document, location });
wireTextus({ document, location, storage });
wireNexus({ document, window });
const describeWord = wireStrata({ document, location, storage });
wireQuaere({ document, location, history });
wireFasciculi({ document, caches: window.caches, fetch: window.fetch.bind(window) });
openNotae(window.indexedDB).then(async (notae) => {
  let refreshVerses;
  const refreshIndex = wireSignacula({ document, notae, onRestore: () => refreshVerses?.() });
  refreshVerses = wireVersus({
    document,
    window,
    navigator,
    history,
    notae,
    onChange: refreshIndex,
    describeWord,
  });
  await recordVisit({ document, storage, notae });
  refreshIndex();
});
register({ navigator, document, window, location });
