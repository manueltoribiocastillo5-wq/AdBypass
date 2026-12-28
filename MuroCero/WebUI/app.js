/* MuroCero — app controller: state, native bridge, rendering and events. */

const STORAGE_KEY = "murocero.settings.v1";
const AVAILABLE_LANGS = ["es", "en", "pt", "fr", "de"];
// FNV-1a hashes of the creator codes that unlock Plus for free. Dash, space and
// case differences do not matter. Codes are not written in plain text here.
const PLUS_CODE_HASHES = new Set([3440526151]); // Manuel
