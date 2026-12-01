// Runs regexes off the main thread. The page terminates this worker if a pattern takes too long.
import { runRegex } from '../lib/regex.js';

self.onmessage = (e) => {
  const { id, ...job } = e.data;
  self.postMessage({ id, ...runRegex(job) });
};
