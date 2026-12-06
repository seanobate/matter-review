import {encode} from './ai/encoder.mjs';
import {createBrowserExtractor} from './browser-fields.mjs';

let extract;
self.onmessage = async ({data: text}) => {
  try {
    if (!extract) extract = await createBrowserExtractor(encode);
    self.postMessage({running:true});
    self.postMessage({result:await extract(text)});
  } catch {
    self.postMessage({failed:true});
  }
};
