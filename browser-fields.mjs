import {categoryFor} from './extract.mjs?v=2';
import {maxModelText, validateCandidates} from './model-validation.mjs';

// Compare the heading on each line to examples of the supported field types.
// Values and quotes are copied verbatim. Only the headings enter MiniLM.
const references = {
  'Matter ID': ['Matter', 'Matter ID', 'Case number', 'Legal file reference'],
  'Client': ['Patient', 'Client', 'Patient name', 'Name of injured person'],
  'Provider': ['Provider', 'Care provider', 'Treating clinic', 'Medical facility', 'Billing provider', 'Physician name', 'Doctor name'],
  'Treatment date': ['Treatment date', 'Date of treatment', 'Visit date', 'Day of appointment', 'Date of medical service'],
  'Amount': ['Amount', 'Total', 'Balance due', 'Invoice total', 'Amount payable', 'Amount due', 'Total owed'],
  'Claim number': ['Claim number', 'Insurance claim reference'],
  'Event': ['Event', 'Description', 'Incident summary'],
  // Similar administrative fields can make a plausible but incorrect match.
  'Other': ['Birth date', 'Due date', 'Invoice date', 'Accident date', 'Policy number',
    'Invoice number', 'Phone number', 'Patient address', 'Provider address', 'Amount paid', 'Insured name',
    'Client address', 'Matter status', 'Case status', 'Billed on']
};

function parseLines(text) {
  if (text.length > maxModelText) throw new Error('Document is too long for Browser AI.');
  const lines = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^([^:\n]{1,65}):[ \t]*(.+)$/.exec(line);
    if (!match) continue;
    const heading = match[1].trim();
    const value = match[2].trim();
    if (heading && value && value.length <= 250) lines.push({heading, value, quote:line});
  }
  return lines;
}

function bestMatch(vector, examples) {
  const scores = new Map();
  for (const example of examples) {
    // The encoder produces unit vectors, so their dot product is cosine similarity.
    const similarity = vector.reduce((sum, value, i) => sum + value * example.vector[i], 0);
    scores.set(example.label, Math.max(scores.get(example.label) ?? -1, similarity));
  }
  const [best, runnerUp] = [...scores].sort((a, b) => b[1] - a[1]);
  if (best[0] === 'Other' || best[1] < 0.55 || best[1] - runnerUp[1] < 0.06) return null;
  return best[0];
}

export async function createBrowserExtractor(encode) {
  const examples = Object.entries(references).flatMap(([label, headings]) =>
    headings.map(heading => ({label, heading}))
  );
  const vectors = await encode(examples.map(item => item.heading));
  examples.forEach((item, i) => { item.vector = vectors[i]; });

  return async function analyzeText(text) {
    const lines = parseLines(text);
    const headings = lines.map(line => line.heading);
    const embeddings = headings.length ? await encode(headings) : [];
    const facts = [];
    lines.forEach((line, i) => {
      const label = bestMatch(embeddings[i], examples);
      if (label) facts.push({label, quote:line.quote, value:line.value});
    });
    return validateCandidates(text, {category:categoryFor(text), facts});
  };
}
