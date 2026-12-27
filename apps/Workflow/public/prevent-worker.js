import { prevent } from './prevent.js';
self.onmessage=({data})=>{
  try {self.postMessage({value:prevent(data.ctx,data.options)});}
  catch(e) {self.postMessage({error:e.message});}
};
