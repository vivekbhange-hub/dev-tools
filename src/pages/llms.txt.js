// /llms.txt: a plain summary for AI search and answer engines, following the llms.txt proposal.
import { TOOLS, SITE } from '../data/tools.js';

export function GET() {
  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.name} (${SITE.origin}) is a free, open-source set of developer utilities that run entirely in the web browser: JSON formatter and validator, JSON to CSV and CSV to JSON, JWT decoder and signature verifier, Base64 and URL encoding, hash generator, regex tester, diff checker, case converter, lorem ipsum, cron expression explainer, Unix timestamp converter and UUID generator. Nothing pasted into the tools is uploaded.`,
    '',
    'Key facts:',
    `- Price: free, no sign-up. Licence: MIT. Source: ${SITE.repo}`,
    '- Privacy: all processing happens in the browser; a Content-Security-Policy (and Connection-Allowlist in Chromium) limits the page to its own origin.',
    '- The JWT decoder only verifies signatures when given the secret or public key (HS, RS, PS and ES algorithms via Web Crypto).',
    '- The regex tester runs patterns in a Web Worker with a 2-second timeout, so catastrophic backtracking cannot freeze the page.',
    `- Made by ${SITE.author} (${SITE.authorUrl}).`,
    '',
    '## Tools',
    '',
    ...TOOLS.map((t) => `- [${t.name}](${SITE.origin}/${t.slug}/): ${t.description}`),
    '',
    '## More',
    '',
    `- [Privacy](${SITE.origin}/privacy/)`,
    ...SITE.siblings.map(([n, u]) => `- [${n}](${u}/): by the same author, also runs in the browser.`),
    `- [More free tools by ${SITE.author}](${SITE.hub})`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
