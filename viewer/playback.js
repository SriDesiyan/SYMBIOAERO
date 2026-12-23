import {clock,closest} from './flight-data.js';
import {icon} from './shell.js';
const $=s=>document.querySelector(s);
export function playback(d,c){
 let t=0,last,playing=false,index=0,selected,raf;
 let comparison=0,previous='free';
 c.viewer.onResize=()=>c.resize();
 const video=$('video'),img=$('aside img'),bar=$('#seek'),speed=$('#speed'),mode=$('#mode');
 const set=(id,name,label)=>{let b=$(id);b.innerHTML=icon(name);b.title=label;b.setAttribute('aria-label',label)};
 set('#prev','prev','Previous frame');set('#next','next','Next frame');set('#expand','expand','Expand source');
 mode.querySelector('[value=drone]').disabled=!c.canDrone;
 for(let x of [0.5,1,2,4,8])speed.add(new Option(x+'×',x));
 speed.value=d.previewSpeed||1;
 bar.max=d.duration;$('#duration').textContent=clock(d.duration);
 for(let f of d.thumbs){
 const b=document.createElement('button');b.innerHTML='<img loading="lazy" src="'+f.image+'" alt="">'+clock(f.time,true);
 b.onclick=()=>{play(false);seek(f.time)};$('#strip').append(b)}
 function seek(value){
 t=Math.max(0,Math.min(d.duration,value));bar.value=t;
 index=closest(d.frames,t);
 $('#count').textContent=(index+1)+' / '+d.frames.length;
 $('#now').textContent=clock(t,true);
 const n=closest(d.thumbs,t),thumb=$('#strip').children[n];
 if(selected!==thumb){selected?.classList.remove('on');selected=thumb;thumb.classList.add('on');thumb.scrollIntoView({block:'nearest',inline:'nearest'})}
 const frame=d.video?d.thumbs[n]:d.frames[index];
 c.seek(comparison&&video.hidden?frame.time:t);
 if(!video.hidden){if(!playing||Math.abs(video.currentTime-t/d.previewSpeed)>.2)video.currentTime=t/d.previewSpeed}
 else if(img.getAttribute('src')!==frame.image)img.src=frame.image;
 $('time').textContent=clock(video.hidden?frame.time:t,true);
 }
 function tick(ts){if(!playing)return;seek(!video.hidden&&!video.paused&&!video.ended?video.currentTime*d.previewSpeed:t+Math.max(0,ts-last)*speed.value/1000);last=ts;if(t>=d.duration)play(false);else raf=requestAnimationFrame(tick)}
 function play(on){
 cancelAnimationFrame(raf);playing=on;
 for(let id of ['#play','#small'])set(id,on?'pause':'play',on?'Pause':'Play');
 if(!on){video.pause();return}
 if(t>=d.duration)seek(0);
 last=performance.now();raf=requestAnimationFrame(tick);
 if(!video.hidden){video.playbackRate=speed.value/d.previewSpeed;video.play().catch(()=>{if(playing){video.hidden=true;img.hidden=false}})}
 }
 if(d.video){video.src=d.video;video.hidden=false;video.onerror=()=>{video.hidden=true;img.hidden=false;seek(t)}}else img.hidden=false;
 $('#small').onclick=$('#play').onclick=()=>play(!playing);
 speed.onchange=()=>play(playing);
 bar.oninput=()=>{play(false);seek(+bar.value)};
 for(let [id,step] of [['#prev',-1],['#next',1]])$(id).onclick=()=>{play(false);seek(d.frames[index+step]?.time??t)};
 const collapse=()=>{$('#intro').open=false;$('#tools').open=false};
 function change(m,compare=0){
   comparison=compare;
   document.body.classList.remove('big');
   document.body.classList.toggle('compare',compare===1);
   document.body.classList.toggle('overlay',compare===2);
   $('#blend-wrap').hidden=compare!==2;
   $('#compare').setAttribute('aria-pressed',String(compare===1));
   $('#compare2').setAttribute('aria-pressed',String(compare===2));
   mode.value=m;
   for(const layer of ['path','positions']){
     const input=document.querySelector('[data-layer='+layer+']');
     if(input){input.disabled=m==='drone';c.viewer.setLayer(layer,m!=='drone'&&input.checked)}
   }
   c.viewer.resize();
   c.setMode(m,!compare);
   seek(t);
 }
 mode.onchange=()=>{
   const m=mode.value;
   change(m);
   if(m==='chase'){collapse();if(!playing)play(true)}
 };
 $('#scene').addEventListener('freeexplore',()=>{play(false);change('free')});
 $('#fly').onclick=()=>{collapse();change('chase');play(true)};
 $('#free').onclick=()=>{collapse();play(false);change('free');c.reset()};
 $('#expand').onclick=()=>document.body.classList.toggle('big');
 const blend=$('#blend');
 blend.oninput=()=>{
   document.body.style.setProperty('--opacity',blend.value/100);
   $('#percent').textContent=blend.value+'%';
 };
 const ratio=()=>{
   const f=d.frames[index];
   const aspect=f.width&&f.height?f.width/f.height:video.videoWidth/video.videoHeight||img.naturalWidth/img.naturalHeight;
   document.body.style.setProperty('--ratio',aspect||16/9);
 };
 video.onloadedmetadata=img.onload=ratio;
 $('#compare2').disabled=!c.canDrone;
 if(!c.canDrone)$('#compare2').title='Registered camera orientations required';
 function compare(which){
   if(comparison===which)return change(previous);
   if(!comparison)previous=c.mode;
   collapse();ratio();change(c.canDrone?'drone':'free',which);
 }
 $('#compare').onclick=()=>compare(1);
 $('#compare2').onclick=()=>compare(2);
 window.addEventListener('keydown',e=>{if(e.key==='Escape')change(comparison?previous:'free');if(e.target.tagName!=='BODY')return;({' ':$('#play'),ArrowRight:$('#next'),ArrowLeft:$('#prev')})[e.key]?.click()});
 play(false);seek(0);
 return ()=>{play(false);change('free')};
}
