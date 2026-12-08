# Korean translation checks

The OS is Korean by default. These scripts find English that still shows in Korean mode.

- `node qa/static-scan.js`: English UI strings in the code with no Korean in `app/i18n.js` (sample data shows up too; ignore it).
- `node qa/tpl-scan.js`: English pieces inside template strings. A piece in the middle of a sentence needs `tr(en, ko)` in the code or a pattern in `PATTERNS`.
- `node qa/i18n-scan.js out.json [routes]`: opens every page in Korean with Playwright, clicks the create and edit buttons, and lists English left on screen, in forms, placeholders and toasts. Needs Playwright; serves the repo itself, no server needed.
- In the browser, in Korean mode: `HHOS_I18N.missing()` lists English text that had no translation on the pages you visited.

Add a translation to the `KO` table in `app/i18n.js`, or a pattern to `PATTERNS` for text with numbers or names in it.
