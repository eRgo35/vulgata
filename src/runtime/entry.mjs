import { wireSearchForms } from "./locus.mjs";
import { wireNav } from "./nav.mjs";
import { wireQuaere } from "./quaere.mjs";
import { register } from "./register-sw.mjs";
import { makeStorage } from "./storage.mjs";
import { wireTextus } from "./textus.mjs";
import { makeTheme } from "./theme.mjs";

const storage = makeStorage(window);
const theme = makeTheme({ document, localStorage: storage });
theme.applyInitialTheme();
theme.wireControls();
wireNav({ document, window });
wireSearchForms({ document, location });
wireTextus({ document, location, storage });
wireQuaere({ document, location, history });
register({ navigator, document, window, location });
