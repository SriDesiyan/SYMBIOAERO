import {mountShell,icon as shellIcon} from './shell.js';

const $=selector=>document.querySelector(selector);
const all=selector=>[...document.querySelectorAll(selector)];
const icons={
  upload:'M12 16V3M6.5 8.5 12 3l5.5 5.5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  folder:'M3 6a2 2 0 0 1 2-2h5l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h19',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3'
};
const icon=name=>icons[name]?`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`:shellIcon(name);
all('.workspace [data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const form=$('#setup'),fields=form.elements;
const stages=['Video validation','Frame extraction','Camera estimation','Depth estimation','Point cloud fusion','Mesh generation','Texture and export','Viewer loading'];
const active=['running','queued','uploading','cancelling'];
const labels={'reconstruction_mesh.glb':'GLB','pointcloud.ply':'PLY','reconstruction.obj':'OBJ','reconstruction_mesh.fbx':'FBX','surface_model.tif':'GeoTIFF','reconstruction_utm.las':'LAS','camera_poses.npz':'Camera poses','trajectory.csv':'Trajectory','report.json':'Report'};
const text=(id,v)=>{$('#'+id).textContent=v};
const elapsed=seconds=>[Math.floor(seconds/3600),Math.floor(seconds/60)%60,Math.floor(seconds)%60].map(n=>String(n).padStart(2,'0')).join(':');
const asset=id=>new URL('/api/jobs/'+id+'/assets/',location.origin).href;
let health,routeController,job,busy=false;
const full=location.pathname==='/history';
const progressURL=id=>'/studio#job/'+id;
const explorerURL=id=>'/?project='+id;
const names={running:'Processing',queued:'Queued',uploading:'Uploading',complete:'Complete',cancelling:'Cancelling',cancelled:'Cancelled',interrupted:'Interrupted',failed:'Failed'};
mountShell({active:full?'history':'studio'});
function notice(message=''){
  text('notice',message);$('#notice').hidden=!message;
  if(message)$('#notice').scrollIntoView({block:'nearest'});
}
function showError(error){if(error.name!=='AbortError')notice(error.message)}
const API_BASE=(globalThis.__SYMBIOAERO_API_BASE__||'').replace(/\/$/,'');
async function api(path,method='GET',body,signal){
  const response=await fetch(API_BASE+'/api/'+path,{method,signal,body,headers:method==='POST'?{'X-SIH3D-Session':health.session}:{}});
  if(!response.ok)throw new Error((await response.json().catch(()=>null))?.detail||'Request failed ('+response.status+')');
  return response.json();
}
function updateStart(){
  $('#start').disabled=!health?.ready||health.busy||busy;
  $('#start').innerHTML=icon('arrow')+(busy?'Uploading…':health?.busy?'Engine busy':'Start reconstruction');
}
async function connect(){
  try{
    health=await api('health');
    const selected=fields.engine.value;
    fields.engine.replaceChildren();
    if(health.neural)fields.engine.add(new Option('MapAnything · GPU','auto'));
    if(!health.missing.length)fields.engine.add(new Option('Stereo · CPU','local'));
    if(selected==='local'&&!health.missing.length)fields.engine.value='local';
    text('device',health.ready?(health.device==='CPU'?'Local CPU processing':'Detected · '+health.device):'Missing packages · '+health.missing.join(', '));
  }catch(e){
    health=null;text('device','Start Windows Engine to reconnect.');
  }
  updateStart();
}
function files(){
  const file=fields.video.files[0],log=fields.telemetry.files[0];
  text('filename',file?.name||'Drop your drone video here');
  if(file)text('filesize',(file.size/1048576).toFixed(1)+' MiB · '+file.name.split('.').pop().toUpperCase());
  else text('filesize','MP4 or MOV · Up to 1 GiB · 1080p / 4K');
  $('#browse').innerHTML=icon('folder')+(file?'Replace video':'Browse files');
  if(log)text('logname',log.name);
  else $('#logname').innerHTML='Flight telemetry <small>Optional</small>';
  fields.telemetry.parentElement.hidden=!!log;$('#remove').hidden=!log;
  text('geonote',log?'GPS alignment requires synchronized timestamps, altitude and a non-linear route.':'Without telemetry, the model uses local coordinates.');
}
form.onchange=files;
$('#remove').onclick=()=>{fields.telemetry.value='';files()};
const zone=$('#zone');
zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag')};
zone.ondragleave=()=>zone.classList.remove('drag');
zone.ondrop=e=>{
  e.preventDefault();zone.classList.remove('drag');
  if(e.dataTransfer.files.length!==1)return notice('Choose one video per reconstruction.');
  fields.video.files=e.dataTransfer.files;files();
};
form.onsubmit=async e=>{
  e.preventDefault();notice();
  const file=fields.video.files[0],log=fields.telemetry.files[0];
  if(!file?.size||!/[.](mp4|mov)$/i.test(file.name)||file.size>1024**3)return notice('Choose an MP4 or MOV file up to 1 GiB.');
  if(log&&(!/[.](srt|gpx|json|csv)$/i.test(log.name)||!log.size||log.size>10*1024**2))return notice('Choose a valid telemetry log up to 10 MiB.');
  const calibration=fields.calibration.files[0];
  if(calibration&&(!/[.]json$/i.test(calibration.name)||!calibration.size||calibration.size>1024**2))return notice('Choose a JSON camera calibration file up to 1 MiB.');
  if(busy||!health?.ready||health.busy)return;
  busy=true;updateStart();
  try{
    const data=new FormData(form);
    for(const key of ['telemetry','calibration'])if(!fields[key].files.length)data.delete(key);
    const result=await api('jobs','POST',data);
    health.busy=true;location.assign(progressURL(result.id));
  }catch(error){showError(error);await connect()}
  finally{busy=false;updateStart()}
};
function canRetry(row){
  return row.uploaded&&['failed','cancelled','interrupted','complete'].includes(row.state);
}

async function jobAction(id,action,button){
  button.disabled=true;
  try{
    if(!health)await connect();
    if(!health?.session)throw new Error('Start Windows Engine to reconnect.');
    const next=await api('jobs/'+id+'/'+action,'POST');
    if(action==='retry')location.assign(progressURL(next.id));
  }catch(error){showError(error);button.disabled=false}
}

function projectCard(row){
  const card=document.createElement('article');
  card.className='project';
  card.innerHTML=`<div class="thumb">${icon('mesh')}</div>
    <div class="project-info">
      <div class="project-title"><h3></h3><span class="state"></span></div>
      <div class="metadata"><time></time><span class="duration"></span></div>
      <p class="project-detail"></p>
      <div class="formats"></div>
    </div>
    <div class="project-actions">
      <a class="choose open"></a>
      <button class="retry" type="button" hidden>${icon('history')}Retry</button>
    </div>`;
  const find=sel=>card.querySelector(sel);
  find('h3').textContent=row.name;
  const status=find('.state');
  status.classList.add(row.state);
  status.textContent=names[row.state]||row.state;
  const creation=new Date(row.created_at*1000);
  find('time').dateTime=creation.toISOString();
  find('time').textContent=creation.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  const end=row.finished_at??(active.includes(row.state)?Date.now()/1000:null);
  if(end!=null)find('.duration').textContent='Elapsed '+elapsed(Math.max(0,end-row.created_at));
  const complete=row.state==='complete';
  if(!complete){
    find('.project-detail').textContent=(active.includes(row.state)?row.progress?.stage||row.message:row.message)||'';
  }
  const open=find('.open');
  open.href=complete?explorerURL(row.id):progressURL(row.id);
  open.innerHTML=icon(complete?'mesh':'arrow')+(complete?'Open in Explorer':'View details');
  if(full&&canRetry(row)){
    find('.retry').hidden=false;
    find('.retry').onclick=e=>jobAction(row.id,'retry',e.currentTarget);
  }
  return card;
}

async function loadReport(row,card,signal){
  try{
    const report=await api('jobs/'+row.id+'/assets/report.json','GET',undefined,signal);
    if(signal.aborted)return;
    const frame=report.frames?.[0]?.index;
    if(Number.isInteger(frame)){
      const image=new Image();
      image.loading='lazy';image.alt='';
      image.onerror=()=>image.remove();
      image.src=asset(row.id)+'frames/frame_'+String(frame).padStart(5,'0')+'.jpg';
      card.querySelector('.thumb').append(image);
    }
    if(Number.isFinite(report.runtime_s)){
      card.querySelector('.duration').textContent='Processing '+elapsed(report.runtime_s);
    }
    const downloads=card.querySelector('.formats');
    for(const filename of report.artifacts||[]){
      if(!Object.hasOwn(labels,filename))continue;
      const link=document.createElement('a');
      link.href=asset(row.id)+filename;
      link.download=filename;
      link.innerHTML=icon('download')+labels[filename];
      link.title='Download '+filename;
      link.setAttribute('aria-label','Download '+labels[filename]+' for '+row.name);
      downloads.append(link);
    }
  }catch(error){
    if(!signal.aborted)card.querySelector('.project-detail').textContent='Could not read the output report. '+error.message;
  }
}

async function projects(signal){
  const rows=await api('jobs','GET',undefined,signal);
  if(signal.aborted)return;
  const list=$('#projects');
  const downloads=location.hash==='#downloads';
  const displayed=downloads?rows.filter(row=>row.state==='complete'):full?rows:rows.slice(0,3);
  if(rows.some(row=>active.includes(row.state))){
    setTimeout(()=>{if(!signal.aborted)projects(signal).catch(showError)},2500);
  }
  if(!displayed.length){
    const empty=document.createElement('p');
    empty.className='empty';
    empty.textContent=downloads?'No downloads yet. Files appear here when a reconstruction finishes.':'Your reconstructions will appear here.';
    list.replaceChildren(empty);
    return;
  }
  // Preserve completed cards during live polling so thumbnail and report requests run once.
  const reports=[];
  displayed.forEach((row,index)=>{
    const previous=list.children[index];
    if(previous?.dataset.complete===row.id)return;
    const card=projectCard(row);
    if(previous)previous.replaceWith(card);
    else list.append(card);
    if(row.state==='complete'){
      card.dataset.complete=row.id;
      reports.push({row,card});
    }
  });
  while(list.children.length>displayed.length)list.lastElementChild.remove();
  async function next(){
    while(reports.length&&!signal.aborted){
      const {row,card}=reports.shift();
      await loadReport(row,card,signal);
    }
  }
  await Promise.all(Array.from({length:Math.min(4,reports.length)},next));
}
function showProgress(row){
  job=row;text('name',row.name);
  const running=active.includes(row.state),loading=row.state==='complete';
  $('#cancel').hidden=!['running','cancelling'].includes(row.state);
  $('#cancel').disabled=row.state==='cancelling';
  $('#retry').hidden=loading||!canRetry(row);
  $('#restart').hidden=running||loading;
  const stage=row.progress?.stage;
  const alias={'Preparing inputs':1,'Loading model':2,'GPU inference':2,'Fusing geometry':4,'Packaging results':6,'Complete':7};
  const index=loading?7:alias[stage]??stages.indexOf(stage);
  const current=loading?'Viewer loading':running?stage==='GPU inference'?'Camera and depth estimation':stage||names[row.state]:names[row.state]||row.state;
  text('stage',current);text('detail',loading?'Opening the generated GLB…':running?row.progress?.detail||'Waiting for the worker':row.message);
  const end=row.finished_at??(running?Date.now()/1000:null);
  text('elapsed',end==null?'':elapsed(Math.max(0,end-row.created_at)));
  const meter=$('progress');
  if(loading)meter.value=7;
  else if(running&&Number.isFinite(row.progress?.progress))meter.value=7*row.progress.progress;
  else meter.removeAttribute('value');
  meter.hidden=!running&&!loading;
  $('#steps').replaceChildren(...stages.map((name,i)=>{
    const li=document.createElement('li');li.textContent=name;
    if(i<index)li.className='done';else if(i===index)li.className='current';
    return li;
  }));
}
async function follow(id,signal){
  try{
    const row=await api('jobs/'+id,'GET',undefined,signal);
    if(signal.aborted)return;
    showProgress(row);
    if(active.includes(row.state)){
      setTimeout(()=>{if(!signal.aborted)follow(id,signal)},1200);
    }else if(row.state==='complete'){
      location.replace(explorerURL(id));
    }
  }catch(e){
    if(signal.aborted)return;
    showError(e);
    text('stage','Project unavailable');text('detail','Reload this project to try again.');
    $('#cancel').hidden=$('#retry').hidden=true;
    $('#reconnect').href=progressURL(id);$('#reconnect').hidden=false;
  }
}
for(const action of ['cancel','retry']){
  $('#'+action).onclick=e=>jobAction(job.id,action,e.currentTarget);
}
$('#reconnect').onclick=e=>{e.preventDefault();route()};

function route(){
  if(location.hash==='#history'&&!full)return location.replace('/history');
  const downloads=location.hash==='#downloads';
  if(downloads&&!full)return location.replace('/history#downloads');
  if(location.hash==='#new'&&full)return location.replace('/studio');
  const id=location.hash.match(/^#job\/([a-f0-9-]{36})$/)?.[1];
  if(id&&full)return location.replace(progressURL(id));
  routeController?.abort();
  routeController=new AbortController();
  const signal=routeController.signal;
  notice();
  window.scrollTo(0,0);
  const title=downloads?'Downloads':'Project History';
  document.title=(id?'Reconstruction progress':full?title:'Reconstruction Studio')+' · SYMBIOAERO';
  $('#new').hidden=!!id||full;$('#history').hidden=!!id;$('#job').hidden=!id;
  $('#history').classList.toggle('full',full);
  $('#history-heading').innerHTML=full?title:icon('history')+'Recent projects';
  $('#another').hidden=$('#library-label').hidden=!full;
  $('#all').hidden=full;
  $('#projects').replaceChildren();
  connect();
  if(id){
    job=null;
    $('#cancel').hidden=$('#retry').hidden=$('#restart').hidden=$('#reconnect').hidden=true;
    $('#steps').replaceChildren();$('progress').removeAttribute('value');
    text('stage','Opening project');text('detail','');text('elapsed','');text('name','SYMBIOAERO');
    follow(id,signal);
  }else{
    if(!full){
      form.reset();files();
      import('./terrain.js').catch(()=>{$('#terrain').hidden=true});
    }
    projects(signal).catch(showError);
  }
}
window.addEventListener('hashchange',route);
setInterval(()=>{if(!document.hidden&&(!health||health.busy))connect()},6000);
route();
