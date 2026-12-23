// Icons are defined here so every screen uses the same stroke and hit areas.
const paths={
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
  studio:'M4 19h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2Zm6-10 5 3-5 3Z',
  history:'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',
  download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  guide:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14',
  plus:'M5 12h14M12 5v14',menu:'M3 6h18M3 12h18M3 18h18',close:'m6 6 12 12M6 18 18 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',
  layers:'M12 3 2 8l10 5 10-5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  mesh:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  wire:'M12 2 2 19l16 3 4-13-10-7ZM2 19l9-8 7 11M11 11l1-9m-1 9 11-2',
  points:'M3 6h.5M10 5h.5M16 3h.5M21 8h.5M6 11h.5M12 10h.5M18 14h.5M3 17h.5M9 16h.5M13 21h.5M21 19h.5',
  route:'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM22 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM7 6h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h9',
  grid:'M4 4h16v16H4ZM4 9h16M4 15h16M9 4v16m6 0V4',heat:'M12 2c0 7-7 8-7 13a7 7 0 0 0 14 0c0-4-3-7-3-7s0 3-2 3c1-5-2-9-2-9Z',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  camera:'M3 6h4l2-3h6l2 3h4v14H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',shrink:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  measure:'m3 16 13-13 5 5L8 21Zm4-4 2 2m1-5 3 3m0-6 2 2',
  clear:'M4 7h16M9 7V3h6v4m3 0-1 14H7L6 7m4 4v6m4-6v6',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  play:'M7 4v16l13-8Z',pause:'M7 4h3v16H7Zm7 0h3v16h-3Z',
  prev:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7-11 7Z',
  compare:'M12 2v20M9 5H3v14h6m6 0h6V5h-6M3 16l4-5 2 2m6 1 2-2 4 4',
  orbit:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm4-4c3 7-5 15-12 13M4 16C1 9 9 1 16 3M3 12l1 4 4-1m8-6 4-1 1 4',
  inspect:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12h8m-4-4v8',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  photo:'M3 4h18v16H3ZM3 16l6-6 6 6 3-3 3 3M17 8h.2',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.4'
};
export function icon(name){
  return `<svg aria-hidden="true" class="sa-icon i-${name}" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
}
const $=s=>document.querySelector(s);
const guide=`<ol>
<li><b>Capture a continuous flight</b>Choose steady footage with overlapping views, visible texture and sideways motion. Pure rotation cannot establish stereo depth.</li>
<li><b>Prepare your inputs</b>Open Reconstruction Studio and choose MP4 or MOV. A synchronized GPS log with altitude and a curved path can support georeferencing. Provide pinhole calibration if available.</li>
<li><b>Reconstruct on this device</b>The local engine registers cameras, estimates depth across views, fuses points and textures a mesh with source pixels. Available hardware and cached models determine engine choices.</li>
<li><b>Inspect the result</b>Drag to orbit, right-drag to pan and scroll to zoom. On touch screens use two fingers to pan or pinch. Choose a frame or play the path. Space toggles playback and the arrow keys step between registered poses.</li>
<li><b>Check scale before measuring</b>Pick two mesh points with the ruler. Local units indicate unknown scale. Only the Zurich sample includes an independently evaluated survey heatmap.</li>
</ol><div class="sa-links"><a href="/?project=sample">Open Zurich sample</a><button data-credits>Credits / Licenses</button></div>`;
const credits=`<p>SYMBIOAERO | Developed by SRI DESIYAN V</p>
<p>Custom integration of <a href="https://github.com/Suman1108-beep/voxelflight">VoxelFlight / SIH3D</a> by its original contributors. <a href="https://github.com/Suman1108-beep/voxelflight/graphs/contributors">Contributor history</a></p>
<p>Local reconstruction uses COLMAP / pycolmap, OpenCV, NumPy, trimesh, Pillow, plyfile, pyproj, laspy and rasterio. The viewer uses Three.js. The sample uses Zurich Urban MAV imagery and flight data, with swisstopo swissSURFACE3D LiDAR for evaluation.</p>
<p><a href="/credits.txt" target="_blank" rel="noopener">Original references, dataset credits and license terms ↗</a></p>
<p>All original rights and third-party licenses remain in force.</p>
<details><summary>Three.js MIT license</summary>
<p>Copyright 2010-2025 Three.js Authors</p>
<p>Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:</p>
<p>The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.</p>
<p>THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</p></details>`;

export function mountShell({active,downloads}){
  const bar=$('#topbar');
  bar.innerHTML=`<a href="/" class="sa-logo" aria-label="SYMBIOAERO Explorer"><img alt="" src="/aerial.svg" width="35" height="33">SYMBIO<span>AERO</span></a>
  <div class="sa-state" role="status">Connecting</div>
  <nav id="sa-links" aria-label="Main">
    <a href="/" data-page="explorer">${icon('compass')}Explorer</a>
    <a href="/studio" data-page="studio">${icon('studio')}Reconstruction Studio</a>
    <a href="/history" data-page="history">${icon('history')}Project History</a>
    <button data-guide>${icon('guide')}How It Works</button>
    <button data-downloads>${icon('download')}Downloads</button>
  </nav>
  <a class="sa-new" href="/studio" aria-label="New Reconstruction">${icon('plus')}<span>New Reconstruction</span></a>
  <button class="sa-menu" aria-label="Navigation" aria-controls="sa-links" aria-expanded="false">${icon('menu')}</button>`;
  bar.querySelector('[data-page="'+active+'"]').setAttribute('aria-current','page');
  const menu=$('.sa-menu');
  const toggleMenu=on=>{bar.classList.toggle('sa-open',on);menu.setAttribute('aria-expanded',String(on))};
  menu.onclick=()=>toggleMenu(!bar.classList.contains('sa-open'));
  const dialog=document.createElement('dialog');
  dialog.className='sa-modal';dialog.setAttribute('aria-labelledby','sa-title');
  dialog.innerHTML=`<div class="sa-heading"><h2 id="sa-title"></h2><button aria-label="Close dialog">${icon('close')}</button></div><div id="sa-content"></div>`;
  document.body.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  const show=(title,body)=>{
    $('#sa-title').textContent=title;
    $('#sa-content').replaceChildren();
    if(typeof body==='string')$('#sa-content').innerHTML=body;
    else $('#sa-content').append(body);
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  };
  document.addEventListener('click',e=>{
    if(!menu.contains(e.target))toggleMenu(false);
    if(e.target.closest('[data-guide]'))show('How It Works',guide);
    if(e.target.closest('[data-credits]'))show('Credits and Licenses',credits);
    if(e.target.closest('[data-downloads]')){
      if(downloads)show('Downloads',downloads());
      else location.href='/history#downloads';
    }
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleMenu(false)});
  async function update(){
    if(document.hidden)return;
    const state=$('.sa-state');
    try{
      const reply=await fetch((globalThis.__SYMBIOAERO_API_BASE__||'')+'/api/health',{signal:AbortSignal.timeout(6000)});
      if(!reply.ok)throw Error();
      const data=await reply.json();
      state.textContent=data.busy?'Processing':data.ready?'Engine online':'Engine limited';
      state.dataset.ready=data.ready;
      state.title=data.device||'';
    }catch{state.textContent='Engine offline';state.dataset.ready='false'}
  }
  update();setInterval(update,20000);
  return show;
}
