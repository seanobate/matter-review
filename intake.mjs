// Bounded, user-authored metadata. These choices never extend the model output schema.
export const titleLimit = Object.freeze({category:80, origin:200});
export const sampleOrigins = Object.freeze(['Harbor Physical Therapy','Sample document']);
export const maxChoices = 100;
const kinds = Object.keys(titleLimit);
const fold = text => text.toLowerCase();
const same = (a,b) => fold(a) === fold(b);
const clean = value => value.normalize('NFC').trim();

export function validTitle(kind, value) {
  return Object.hasOwn(titleLimit,kind) && typeof value === 'string' && value.length > 0
    && value.trim() === value && value.length <= titleLimit[kind]
    && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
}
export function validateCatalog(catalog) {
  if (catalog === undefined) return;
  for (const kind of kinds) {
    const entries = catalog?.[kind];
    if (!Array.isArray(entries) || entries.length > maxChoices
        || entries.some(value => !validTitle(kind,value))
        || new Set(entries.map(fold)).size !== entries.length)
      throw new Error('The backup contains an invalid document choice list.');
  }
}
export function editChoice(catalog, kind, input, defaults = [], previous = '') {
  validateCatalog(catalog);
  const value = clean(input);
  if (!validTitle(kind,value)) throw new Error('Enter a single-line name of up to ' + titleLimit[kind] + ' characters.');
  const list = [...catalog[kind]];
  const old = list.indexOf(previous);
  if (previous && old < 0) throw new Error('Choose a saved option to rename.');
  const canonical = defaults.find(item => same(item,value)) || list.find((item,i) => i!==old && same(item,value));
  if (previous && canonical) throw new Error('That name already exists. Choose a different name.');
  if (canonical) return {catalog, value:canonical};
  if (old >= 0) list[old] = value;
  else if (list.length < maxChoices) list.push(value);
  else throw new Error('The saved list is full. Rename an existing option.');
  return {catalog:{...catalog,[kind]:list},value};
}
export function catalogFrom(data, standardCategories) {
  validateCatalog(data.intakeCatalog);
  if (data.intakeCatalog) return data.intakeCatalog;
  const result = {category:[],origin:[]};
  // Older backups stored the sender only on the document itself.
  for (const review of data.reviews || []) for (const kind of kinds) {
    const value = review[kind];
    if (validTitle(kind,value) && result[kind].length < maxChoices
        && !(kind==='category' ? standardCategories : sampleOrigins).some(item=>same(item,value))
        && !result[kind].some(entry => same(entry,value))) result[kind].push(value);
  }
  return result;
}
export function mergeCatalogs(first, second) {
  validateCatalog(first); validateCatalog(second);
  const merged = {};
  for (const kind of kinds) {
    merged[kind] = [...first[kind]];
    for (const name of second[kind]) if (!merged[kind].some(item => same(item,name))) merged[kind].push(name);
    if (merged[kind].length > maxChoices) throw new Error('There are too many saved choices to merge these workspaces.');
  }
  return merged;
}
export async function readTextFile(files) {
  if (!files?.length) return null; // Cancelled file chooser.
  if (files.length !== 1) throw new Error('Choose one TXT file at a time.');
  const file = files[0];
  if (!/\.txt$/i.test(file.name) || !Number.isFinite(file.size) || file.size > 1000000)
    throw new Error('Choose a TXT file up to 1 MB.');
  let contents;
  let bytes;
  try { bytes = await file.arrayBuffer(); } catch { throw new Error('This file could not be read. Paste its text or choose another file.'); }
  try { contents = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw new Error('Choose a plain-text TXT file saved as UTF-8.'); }
  if (!contents.trim()) throw new Error('This file is empty. Choose a TXT file that contains document text.');
  if (contents.includes('\0')) throw new Error('Choose a plain-text TXT file saved as UTF-8.');
  return {name:file.name, contents};
}

// A shared native chooser preserves keyboard and OS file selection. Drops use
// precisely the same read/validate callback and never transfer file contents.
export function bindFileDrop(area, input, browseButton, receive) {
  browseButton.addEventListener('click', () => { input.value = ''; input.click(); });
  const hasFiles = event => [...(event.dataTransfer?.types || [])].includes('Files');
  let depth = 0;
  area.addEventListener('dragenter', event => {
    if (!hasFiles(event)) return;
    event.preventDefault(); depth++; area.classList.add('drop-active');
  });
  area.addEventListener('dragover', event => {
    if (!hasFiles(event)) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'copy';
  });
  area.addEventListener('dragleave', () => {
    if (--depth <= 0) { depth = 0; area.classList.remove('drop-active'); }
  });
  area.addEventListener('drop', event => {
    // Prevent accidental navigation even if a non-file item was dropped.
    event.preventDefault(); depth = 0; area.classList.remove('drop-active');
    if (hasFiles(event) || event.dataTransfer?.files?.length) receive(event.dataTransfer.files, area);
  });
}
