import {validTitle,validateCatalog} from './intake.mjs?v=3b9af642a7';
export const matterNames = {'PI-1042':'Jordan Ellis','PI-1086':'Morgan Reed'};
export const categories = ['Other','Medical Bill','Medical Record','Insurance Correspondence','Client Communication'];
const statuses = ['Pending Review','Approved','Corrected','Rejected','Escalated'];
export const isApproved = fact => ['Approved','Corrected'].includes(fact.status);

export function normalizeDocument(text) {
  return text.replace(/\r\n?/g, '\n').trim();
}

// A custom filing label must not switch off bill checks or source comparisons.
export function documentType(review) {
  return categories.includes(review.category) ? review.category : review.detectedCategory || review.category;
}

export function missingFields(review) {
  const expected = documentType(review) === 'Medical Bill' ? ['Client','Provider','Treatment date','Amount'] : ['Client'];
  return expected.filter(label => !review.facts.some(fact => fact.label === label));
}

export function findConflicts(review, fact, reviews) {
  // Restrict comparison to the same matter and comparable document types.
  const related = reviews.filter(other => {
    if(other.id === review.id || other.matter !== review.matter) return false;
    if(['Client','Matter ID','Claim number'].includes(fact.label)) return true;
    const provider = review.facts.find(item=>item.label==='Provider')?.original;
    const otherProvider = other.facts.find(item=>item.label==='Provider')?.original;
    return provider && otherProvider && provider.toLowerCase() === otherProvider.toLowerCase() && documentType(other) === documentType(review);
  });
  return related.flatMap(other => other.facts.filter(item => item.label === fact.label && isApproved(item) && item.value.toLowerCase() !== fact.value.toLowerCase()).map(item => ({...item,documentId:other.id})));
}

export function validateBackup(data) {
  if(!data || !Array.isArray(data.reviews)) throw new Error('Choose a Matter Review backup.');
  validateCatalog(data.intakeCatalog);
  const ids = new Set();
  const string = value => typeof value === 'string';
  for(const review of data.reviews) {
    if (review?.filename != null && typeof review.filename !== 'string') throw new Error('The backup contains an invalid document name.');
    if(!string(review.id) || ids.has(review.id) || !Object.hasOwn(matterNames,review.matter) || !string(review.text) || review.text.length > 1000000 || !validTitle('category',review.category) || (review.origin != null && review.origin !== '' && !validTitle('origin',review.origin)) || (review.detectedCategory !== undefined && !categories.includes(review.detectedCategory)) || (review.categoryOverride !== undefined && typeof review.categoryOverride !== 'boolean') || !Array.isArray(review.facts) || !Array.isArray(review.history)) throw new Error('The backup contains an invalid document.');
    ids.add(review.id);
    for(const fact of review.facts) {
      if(!['id','label','value','source','original'].every(field=>string(fact[field])) || !statuses.includes(fact.status) || !Number.isInteger(fact.offset) || fact.offset < 0 || review.text.slice(fact.offset,fact.offset+fact.source.length)!==fact.source) throw new Error('The backup contains an invalid source reference.');
    }
    if(review.tasks && !Array.isArray(review.tasks)) throw new Error('The backup contains invalid follow-up items.');
    for(const task of review.tasks || []) {
      if(!['id','factId','title','owner','due','notes','createdAt'].every(field=>string(task[field])) || !['Open','Completed'].includes(task.status) || !review.facts.some(fact=>fact.id===task.factId)) throw new Error('The backup contains an invalid follow-up item.');
    }
    for(const entry of review.history) {
      if(!['at','reviewer','action','detail'].every(field=>string(entry[field]))) throw new Error('The backup contains an invalid history entry.');
    }
  }
  return data.reviews;
}

// Display only. Never use date distance to decide whether two bills describe one visit.
// Round-trip each UTC date to reject values that a parser might normalize (e.g. Feb 30).
export function dateGap(first, second) {
  const days = [];
  for (const value of [first, second]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const ms = Date.parse(value + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) return null;
    days.push(ms / 86400000);
  }
  return Math.abs(days[0] - days[1]);
}
