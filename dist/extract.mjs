export function extract(text) {
  const patterns = [
    ['Matter ID', /\bPI-\d{4}\b/g],
    ['Client', /(?:Client|Patient):[ \t]*([^\n]+)/gi],
    ['Provider', /Provider:[ \t]*([^\n]+)/gi],
    ['Treatment date', /(?:Treatment date|Date of service):[ \t]*([^\n]+)/gi],
    ['Amount', /(?:Amount|Total|Balance due):[ \t]*(\$[\d,]+\.\d{2})/gi],
    ['Event', /(?:Event|Description):[ \t]*([^\r\n]+)/gi],
    ['Claim number', /Claim(?: number| #)?:[ \t]*([^\n]+)/gi]
  ];
  const facts = [];
  for (const [label, pattern] of patterns) {
    for (const match of text.matchAll(pattern)) {
      facts.push({id: `${label}-${match.index}`, label, value:(match[1] || match[0]).trim(), source:match[0], offset:match.index, status:'Pending Review'});
    }
  }
  return {facts, category: categoryFor(text)};
}

export function categoryFor(text) {
  return /\b(bill|balance due|invoice)\b/i.test(text) ? 'Medical Bill' : /insurance|claim number/i.test(text) ? 'Insurance Correspondence' : /medical record|diagnosis|treatment/i.test(text) ? 'Medical Record' : /client (?:message|communication)|^From:/im.test(text) ? 'Client Communication' : 'Other';
}
