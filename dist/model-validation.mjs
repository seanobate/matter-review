import {categories} from './review-model.mjs';

export const maxModelText = 4000;
const labels = ['Matter ID', 'Client', 'Provider', 'Treatment date', 'Amount', 'Claim number', 'Event'];

export function validateCandidates(text, output) {
  if (!categories.includes(output?.category) || !Array.isArray(output.facts)) {
    throw new Error('Unexpected extraction response');
  }
  const facts = [];
  const seen = new Set();
  for (const candidate of output.facts.slice(0, 40)) {
    if (!candidate || !labels.includes(candidate.label) || typeof candidate.value !== 'string' ||
        typeof candidate.quote !== 'string') continue;
    const value = candidate.value.trim();
    const quote = candidate.quote;
    if (!value || value.length > 250 || !quote.trim() || quote.length > 600 || !quote.includes(value)) continue;
    const offset = text.indexOf(quote);
    if (offset < 0 || text.indexOf(quote, offset + 1) >= 0) continue;
    const id = `${candidate.label}-${offset}-${quote.indexOf(value)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    facts.push({id, label: candidate.label, value, source: quote, offset, status: 'Pending Review'});
  }
  return {category: output.category, facts};
}
