import {encode} from './ai/encoder.mjs?v=7366d6eba9';
import {createBrowserExtractor} from './browser-fields.mjs';

let extract;
const report = progress => self.postMessage({progress});
self.onmessage = async ({data: text}) => {
  try {
    if (!extract) extract = await createBrowserExtractor(headings => encode(headings, report));
    report({stage:'match'});
    self.postMessage({result:await extract(text)});
  } catch {
    self.postMessage({failed:true});
  }
};
