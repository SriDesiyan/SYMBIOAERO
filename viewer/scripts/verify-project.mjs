// Integration check with a running loopback engine. npm dependencies: jsdom@26 pngjs@7.
// Exercising the DOM and Three.js loaders in Node excludes WebGL rasterization.
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {PNG} from 'pngjs';
import {setTimeout as delay} from 'node:timers/promises';

const origin='http://127.0.0.1:8133/';
const request=globalThis.fetch;
const get=async path=>{
  const response=await request(new URL(path,origin));
  assert.ok(response.ok,path);
  return response;
};
const rows=await (await get('api/jobs')).json();
const job=rows.find(j=>j.state==='complete'&&j.engine==='local');
assert.ok(job,'Run scripts/verify_local.py first');
const report=await (await get('api/jobs/'+job.id+'/assets/report.json')).json();
const html=await (await get('/')).text();
for(const path of ['workspace','explore'])assert.equal(await (await get(path)).text(),html);
const {window}=new JSDOM(html,{url:origin+"?project="+job.id,pretendToBeVisual:true});
const {document}=window;
assert.equal(document.title,'SYMBIOAERO | Developed by SRI DESIYAN V');
window.scrollTo=()=>{};
window.HTMLElement.prototype.scrollIntoView=()=>{};
window.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>({addColorStop(){}})});
Object.assign(globalThis,{innerWidth:1440,cancelAnimationFrame:window.cancelAnimationFrame,window,document,location:window.location,Image:window.Image,Option:window.Option,
  ProgressEvent:window.ProgressEvent,devicePixelRatio:1,self:globalThis,ResizeObserver:class{observe(){}},
  fetch:(input,init)=>request(typeof input==='string'?new URL(input,origin).href:input,init).catch(e=>{console.error(e);throw e})});
let texture,displayed;
globalThis.createImageBitmap=async blob=>{
  // GLB buffer views may include up to three padding bytes after PNG's IEND.
  const bytes=Buffer.from(await blob.arrayBuffer());
  const end=bytes.lastIndexOf('IEND')+8;
  assert.ok(end>8&&end<=bytes.length&&bytes.length-end<4);
  return texture=PNG.sync.read(bytes.subarray(0,end));
};
const three=new URL('../dist/client/vendor/three.module.js',import.meta.url).href;
globalThis.recordFrame=scene=>{displayed=scene};
registerHooks({resolve(specifier,context,next){
  if(specifier==='three'){
    const shim=`export * from '${three}';export class WebGLRenderer{setPixelRatio(){}setClearColor(){}setSize(){}render(scene){recordFrame(scene)}}`;
    return {url:'data:text/javascript,'+encodeURIComponent(shim),shortCircuit:true};
  }
  if(specifier.startsWith('three/addons/'))return {url:new URL('../dist/client/vendor/addons/'+specifier.slice(13),import.meta.url).href,shortCircuit:true};
  return next(specifier,context);
}});
const $=s=>document.querySelector(s);
async function waitFor(fn){
  for(let n=0;n<150;n++){
    if(fn())return;
    if($('#status').textContent.includes('Error'))throw Error($('#status').textContent);
    if($('#status').textContent.includes('could not'))throw Error($('#status').textContent);
    await delay(100);
  }
  throw Error('Timeout: '+fn+' '+$('#status').textContent);
}
window.HTMLDialogElement.prototype.showModal=function(){};window.HTMLMediaElement.prototype.pause=()=>{};
await import('../dist/client/immersive.js');
await waitFor(()=>!$('#ui').hidden);
$('#next').click();
assert.equal($('#count').textContent,'2 / '+report.frames.length);
$('#compare').click();
assert.ok(document.body.classList.contains('compare'));
$('#compare2').click();
assert.ok(document.body.classList.contains('overlay'));
assert.equal($('#blend-wrap').hidden,false);
$('#blend').value=72;
$('#blend').dispatchEvent(new window.Event('input'));
assert.equal(document.body.style.getPropertyValue('--opacity'),'0.72');
$('#compare2').click();
assert.equal($('#blend-wrap').hidden,true);
assert.ok(texture?.width&&texture.height);
let triangles=0;
displayed.traverse(obj=>{if(obj.isMesh&&obj.material.map)triangles+=obj.geometry.index.count/3});
assert.equal(triangles,report.triangles);
$('[data-layer=cloud]').click();
await waitFor(()=>!$('[data-layer=cloud]').disabled);
let points=0;
displayed.traverse(obj=>{if(obj.isPoints && obj.visible)points+=obj.geometry.attributes.position.count});
assert.equal(points,report.points);
$('button[data-downloads]').click();
const model=await get($('#sa-content a').href);
assert.equal(Buffer.from(await model.arrayBuffer()).toString('ascii',0,4),'glTF');
console.log({points,triangles,links:document.querySelectorAll('#sa-content a').length});
process.exit(0);
