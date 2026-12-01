# Dev Tools

**Free developer utilities that run entirely in your browser.**
Tokens, keys, JSON and code you paste stay on your device.

**Live:** https://devtools.vivekbhange.tech

## Tools

| Data | Encode and decode | Text | Time and IDs |
|---|---|---|---|
| [JSON formatter](https://devtools.vivekbhange.tech/json-formatter/) | [JWT decoder](https://devtools.vivekbhange.tech/jwt-decoder/) | [Regex tester](https://devtools.vivekbhange.tech/regex-tester/) | [Cron expression explainer](https://devtools.vivekbhange.tech/cron-expression/) |
| [JSON to CSV](https://devtools.vivekbhange.tech/json-to-csv/) | [Base64 encode and decode](https://devtools.vivekbhange.tech/base64-encode-decode/) | [Diff checker](https://devtools.vivekbhange.tech/diff-checker/) | [Unix timestamp converter](https://devtools.vivekbhange.tech/unix-timestamp-converter/) |
| [CSV to JSON](https://devtools.vivekbhange.tech/csv-to-json/) | [URL encode and decode](https://devtools.vivekbhange.tech/url-encode-decode/) | [Case converter](https://devtools.vivekbhange.tech/case-converter/) | [UUID generator](https://devtools.vivekbhange.tech/uuid-generator/) |
| | [Hash generator](https://devtools.vivekbhange.tech/hash-generator/) | [Lorem ipsum generator](https://devtools.vivekbhange.tech/lorem-ipsum-generator/) | |

## Details worth knowing

- **JSON errors** come with the exact line and column and a plain reason ("trailing comma before }", "keys must use double quotes"). Browsers word `JSON.parse` errors differently and newer ones drop the position, so a small scanner in `src/lib/json.js` finds it.
- **JWT verification** uses the browser's Web Crypto API: HS256/384/512 with a secret, RS*, PS* and ES* with a PEM public key. Decoding alone never claims a token is genuine.
- **Regex** runs in a Web Worker with a 2-second timeout, so catastrophic backtracking (`(a+)+$`) is stopped instead of freezing the tab.
- **Cron** reads standard 5-field Unix cron, including names, ranges, steps and `@daily`-style shortcuts, and applies the real day-of-month OR day-of-week rule. Next runs are shown in local time or UTC.
- **Base64** is UTF-8 safe (unlike plain `btoa`), supports URL-safe Base64, and decodes binary data to a file with the right extension.
- **UUID v7** puts the creation time first so IDs sort by age; the checker reads that time back.
- **MD5** is hand-written (Web Crypto does not offer it); the SHA family uses Web Crypto.

## Privacy

Everything runs in the browser. `public/_headers` sends a Content-Security-Policy with `connect-src 'self'`, and a Connection-Allowlist header for browsers that support it, so the page cannot send what you paste to any other site. No dependencies are loaded from other sites, and there is no analytics script.

## Run it locally

Requires Node 22.23.4 or newer (see `.nvmrc`).

```sh
npm install
npm run dev      # http://localhost:4360
npm test         # all tool logic: JSON, CSV, Base64/URL, JWT (HS256 and RS256), cron, diff, hashes, UUIDs, regex
npm run build    # static site in dist/
```

## How it works

| File | Job |
|---|---|
| `src/lib/` | Pure, tested logic for every tool: `json.js`, `csv.js`, `encoding.js`, `jwt.js`, `cron.js`, `diff.js`, `regex.js`, `misc.js` (UUIDs, hashes, timestamps, case, lorem). |
| `src/workers/regex.js` | Runs regexes off the main thread so they can be stopped. |
| `src/scripts/app.js` | Wires each tool's page to its logic. |
| `src/components/Tool.astro` | The markup for each tool. |
| `src/data/tools.js` | Every page's title, description, steps and FAQ. Add a page here. |

## Deploy

Static site. On Cloudflare Pages: build command `npm run build`, output folder `dist`, environment variable `NODE_VERSION=22.23.4`.

## Roadmap

- Word-level highlighting in the diff checker
- JSON path query and JSON schema validation
- YAML ⇄ JSON, XML formatter, SQL formatter
- Cron builder (pick times, get the expression)
- HMAC generator and password generator

## Author

Built by [Vivek Bhange](https://vivekbhange.tech), Full-Stack AI Engineer.
See this project on my portfolio: https://vivekbhange.tech/projects/dev-tools/
More free tools: https://vivekbhange.tech/tools/

## Licence

MIT
