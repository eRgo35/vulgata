import { wireNav } from "./nav.mjs";
import { register } from "./register-sw.mjs";
import { makeStorage } from "./storage.mjs";
import { makeTheme } from "./theme.mjs";

const theme = makeTheme({ document, localStorage: makeStorage(window) });
theme.applyInitialTheme();
theme.wireControls();
wireNav({ document, window });
register({ navigator, document, window, location });
