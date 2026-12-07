// Search and organize saved documents without mutating their recorded order.
export function selectDocuments(reviews, query = '', filter = '', sort = 'newest') {
  const needle = query.trim().toLowerCase();
  const matches = reviews.filter(review => {
    if (needle && ![review.filename, review.category, review.origin, review.text].join(' ').toLowerCase().includes(needle)) return false;
    if (filter === 'pending') return review.facts.some(f => f.status === 'Pending Review');
    if (filter === 'flagged') return review.facts.some(f => f.status === 'Escalated');
    if (filter === 'complete') return review.facts.length > 0 && !review.facts.some(f => f.status === 'Pending Review');
    return true;
  });
  const date = r => Date.parse(r.createdAt) || 0;
  const name = r => r.filename || r.text.split('\n',1)[0] || '';
  return matches.sort((a,b) => sort === 'name'
    ? name(a).localeCompare(name(b), undefined, {sensitivity:'base',numeric:true})
    : sort === 'oldest' ? date(a)-date(b) : date(b)-date(a));
}
