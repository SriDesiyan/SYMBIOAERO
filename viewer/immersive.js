import * as T from 'three';
import {mountShell,icon} from './shell.js';
import {FlightCamera} from './flight-camera.js';
import {SceneViewer} from './scene.js';
import {selection,sampleFlight,projectFlight,formats,clock} from './flight-data.js';
import {playback} from './playback.js';
const $=s=>document.querySelector(s);
let data;
const show=mountShell({active:'explorer',downloads(){
 const list=document.createElement('div');
 if(!data)return '<a href="/history#downloads">Project downloads</a>';
 for(const file of data.artifacts){
 const a=document.createElement('a');a.href=data.base+file;a.download=file;a.textContent=formats[file];list.append(a,document.createElement('br'))}
 return list;
}});
async function open(){
 const id=selection();
 data=id==='sample'?await sampleFlight(new URL('/assets/latest/',location.origin).href):await projectFlight(id,location.origin);
 const d=data;
 const v=new SceneViewer($('#scene'),{onStatus:s=>$('#status').textContent=s,onPick:p=>{
 const label=$('output');label.hidden=!p?.distance;
 if(p?.distance)label.textContent=p.distance.toFixed(3)+(d.metric?' m':' local units');
 $('#scene').classList.toggle('picking',!!p?.pending);
 }});
 v.renderer.setClearColor(0x030712);
 await v.loadReconstruction(d.base,{loadFill:d.sample,onProgress:e=>{
 if(e.total){$('progress').value=e.loaded/e.total;$('#status').textContent='Loading mesh · '+Math.round(e.loaded/e.total*100)+'%'}
 }});
 v.setTrajectory(d.frames,{flight:true});
 const c=new FlightCamera(v,d.frames);
 v.grid.scale.setScalar(c.span/45);v.grid.position.z=c.box.min.z-c.span*.01;
 const stop=playback(d,c);
 window.addEventListener('resize',()=>{v.resize();c.resize()});
 window.addEventListener('pagehide',e=>{if(!e.persisted){c.dispose();v.dispose()}});
 $('#project').textContent=(d.sample?'SAMPLE  ·  ':'')+d.name+'  ⌄';
 $('#project').onclick=()=>{
 const el=document.createElement('div');for(let note of d.notes){let p=document.createElement('p');p.textContent=note;el.append(p)}
 const a=document.createElement('a');a.href=d.sample?'/history':'/?project=sample';a.textContent=d.sample?'Project History':'Open Zurich sample';el.append(a);show(d.name,el)};
 for(const [key,n,title] of [['points',d.points,'Reconstructed points'],['wire',d.triangles,'Mesh triangles'],['clock',clock(d.runtime),'Processing duration'],['camera',d.frames.length,'Registered camera views']]){
 $('#metrics').insertAdjacentHTML('beforeend','<div><b>'+icon(key)+n.toLocaleString()+'</b>'+title+'</div>')}
 for(let [id,key] of [['fly','play'],['free','orbit'],['compare','compare'],['compare2','layers']])$('#'+id).insertAdjacentHTML('afterbegin',icon(key));
 let errors;
 async function heat(on){
 if(on&&!errors){
 const r=await fetch(d.base+'errors.bin');if(!r.ok)throw Error('Survey data unavailable');
 errors=new Uint8Array(await r.arrayBuffer())}
 const colors=[0x00e5a0,0x99df55,0xffdc52,0xff9834,0xf35449,0x566878].map(n=>new T.Color(n));
 v.object.traverse(o=>{
 if(!o.isMesh||o.userData.fill)return;
 const g=o.geometry;
 if(g.attributes.position.count!==errors.length)throw Error('Survey vertex count mismatch');
 if(on){
 const a=new Float32Array(errors.length*3);
 errors.forEach((x,i)=>colors[x===255?5:x>20?4:x>10?3:x>5?2:x>3?1:0].toArray(a,i*3));
 g.setAttribute('color',new T.BufferAttribute(a,3));o.userData.photo=o.material;
 o.material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,wireframe:o.material.wireframe});
 }else{const wire=o.material.wireframe;o.material.dispose();o.material=o.userData.photo;o.material.wireframe=wire;g.deleteAttribute('color')}
 });
 v.render();
 }
 const size=()=>v.setPointSize(+$('#size').value*c.span/120);
 $('#size').oninput=size;
 for(const [name,key,title,visible] of [['mesh','mesh','Photo-textured mesh',true],['cloud','points','Point cloud'],['wire','wire','Wireframe'],['path','route','Flight trajectory',true],['grid','grid','Ground grid',true],['positions','camera','Camera positions'],['fill','layers','Interpolated surfaces'],['heat','heat','Accuracy heatmap']]){
 if(name==='heat'&&!d.sample||name==='fill'&&!v.hasFill||name==='cloud'&&!d.artifacts.includes('pointcloud.ply'))continue;
 const row=document.createElement('label');row.innerHTML=icon(key)+title+'<input type="checkbox" role="switch" data-layer="'+name+'">';
 const input=row.querySelector('input');input.checked=!!visible;$('#layers').append(row);
 if(name==='heat')row.title='Survey distance after alignment · green ≤0.3 m, red >2 m, grey unavailable';
 v.setLayer(name,input.checked);
 input.onchange=async()=>{
 input.disabled=true;
 try{if(name==='cloud'){await v.toggleCloud(input.checked);size()}else if(name==='heat')await heat(input.checked);else {v.setLayer(name,input.checked);if(c.mode==='drone'&&['positions','path'].includes(name))v.setLayer(name,false)}}
 catch(e){input.checked=!input.checked;show('Layer unavailable',document.createTextNode(e.message))}
 finally{input.disabled=false}
 };
 }
 for(const [key,title,fn] of [
 ['measure','Measure distance',()=>{stop();v.setMeasuring(!v.measuring);$('#tools').classList.toggle('measuring',v.measuring)}],
 ['clear','Clear measurements',()=>{v.setMeasuring(false);v.clearMeasurement();$('#tools').classList.remove('measuring')}],
 ['camera','Save screenshot',()=>{let a=document.createElement('a');a.href=v.snapshot();a.download='SYMBIOAERO.png';a.click()}],
 ['reset','Reset camera',()=>{stop();c.reset()}],
 ['expand','Fullscreen',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()],
 ['download','Download model',()=>{let a=document.createElement('a');a.href=d.base+'reconstruction_mesh.glb';a.download='reconstruction_mesh.glb';a.click()}]]){
 if(key==='expand'&&!document.fullscreenEnabled)continue;
 const b=document.createElement('button');b.innerHTML=icon(key);b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;$('#buttons').append(b)}
 if(innerWidth<980){$('#intro').open=false;$('#tools').open=false}
 for(let a of document.querySelectorAll('details'))a.ontoggle=()=>{if(a.open&&innerWidth<980)for(let b of document.querySelectorAll('#ui details'))if(b!==a)b.open=false};
 $('#loading').hidden=true;$('#ui').hidden=false;
 try{localStorage.setItem('symbioaero.active',id)}catch{}
}
open().catch(e=>{$('#status').textContent=e.message;$('progress').hidden=true;$('#loading').insertAdjacentHTML('beforeend','<button data-downloads>Downloads</button><a href="/?project=sample">Open Zurich sample</a>')});
