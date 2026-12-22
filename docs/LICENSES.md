# Third-party software

Golem ships these packages. All allow this use. Checked on 2026-12-22 from `package-lock.json`.

| Licence | Packages |
| --- | --- |
| MIT (Electron and Chromium add their own notices next to `Golem.exe`) | Electron, fflate, qrcode-generator, selfsigned, htmlparser2, @noble/hashes, @peculiar/*, @napi-rs/canvas, dom-serializer, html-escaper, pvtsutils, pvutils, tsyringe, zod, jose, eventsource, eventsource-parser, pkce-challenge, cross-spawn, path-key, shebang-command, shebang-regex |
| Apache-2.0 | pdfjs-dist, @mozilla/readability, cssomnom, reflect-metadata, @modelcontextprotocol/client, @modelcontextprotocol/core, @opentelemetry/api |
| BSD-2-Clause, BSD-3-Clause | css-select, css-what, domelementtype, domhandler, domutils, entities, nth-check, asn1js, bytestreamjs, pkijs |
| ISC, 0BSD | linkedom, boolbase, uhyphen, tslib, isexe, which |
| MPL-2.0 (used unchanged; source at [kewisch/ical.js](https://github.com/kewisch/ical.js)) | ical.js |
| SIL Open Font License 1.1 | Inter, Source Serif 4, JetBrains Mono, Cinzel, Cormorant Garamond, Jost (texts in `src/renderer/assets/fonts/LICENSES.txt`) |

Build tools (electron-builder, playwright-core and what they use) are MIT, ISC, BSD, Apache-2.0, BlueOak, Python-2.0 or WTFPL, and are not shipped.
