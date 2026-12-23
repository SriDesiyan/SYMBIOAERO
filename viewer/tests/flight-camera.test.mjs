import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';

registerHooks({resolve(specifier,context,next) {
  if(specifier==='three') return {url:new URL('../vendor/three.module.js',import.meta.url).href,shortCircuit:true};
  return next(specifier,context);
}});
const {Box3,Vector3,PerspectiveCamera}=await import('three');
const {FlightCamera}=await import('../flight-camera.js');

const viewer=()=>({
  camera:new PerspectiveCamera(45,2,.01,1000),
  controls:{target:new Vector3()},
  marker:{position:new Vector3()},
  box:new Box3(new Vector3(-10,-8,-2),new Vector3(10,8,2)),
  canvas:new EventTarget(),
  render(){this.camera.updateMatrixWorld()}
});
const frame=(time,x)=>({
  time,position:[x,0,0],matrix:[1,0,0,x, 0,1,0,0, 0,0,1,0],
  width:800,height:400,intrinsics:[[400,0,408],[0,401,204],[0,0,1]]
});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('drone projection uses OpenCV basis, actual timestamps and calibrated principal point',()=>{
  const scene=viewer();
  const flight=new FlightCamera(scene,[frame(.1,0),frame(.3,2),frame(1.1,6)]);
  assert.equal(flight.setMode('drone',false),true);
  flight.seek(.7);
  near(scene.camera.position.x,4);
  near(scene.marker.position.x,4);
  const pixel=new Vector3(4,0,3).project(scene.camera);
  near(pixel.x,2*408/800-1);
  near(pixel.y,1-2*204/400);
  assert.ok(new Vector3(4,1,3).project(scene.camera).y<pixel.y);
  scene.camera.aspect=1;
  flight.resize();
  near(new Vector3(4,0,3).project(scene.camera).x,2*8/400);
  flight.seek(-1);
  near(scene.marker.position.x,0);
  flight.seek(100);
  near(scene.marker.position.x,6);
  flight.dispose();
});

test('absent poses disable drone view while positions support chase and manual interruption',()=>{
  const scene=viewer();
  const flight=new FlightCamera(scene,[{time:0,position:[0,0,1]},{time:1,position:[10,0,1]}]);
  assert.equal(flight.setMode('drone',false),false);
  assert.equal(flight.setMode('chase',false),true);
  flight.seek(.5);
  assert.ok(scene.camera.position.x<5 && scene.camera.position.z>1);
  let count=0;
  scene.canvas.addEventListener('freeexplore',()=>count++);
  const before=scene.camera.position.clone();
  scene.canvas.dispatchEvent(new Event('pointerdown'));
  assert.equal(count,1);
  assert.equal(scene.controls.enabled,true);
  assert.equal(flight.mode,'free');
  flight.seek(.75);
  near(before.distanceTo(scene.camera.position),0);
  near(scene.marker.position.x,7.5);
  flight.dispose();
});

test('top view encloses the model on portrait screens and resets to oblique view',()=>{
  const scene=viewer();
  scene.camera.aspect=.55;
  const flight=new FlightCamera(scene,[]);
  assert.equal(flight.setMode('chase',false),false);
  const initial=scene.camera.position.clone();
  flight.setMode('top',false);
  for(const p of [scene.box.min,scene.box.max]) {
    const projected=p.clone().project(scene.camera);
    assert.ok(Math.abs(projected.x)<=1 && Math.abs(projected.y)<=1);
  }
  assert.ok(scene.camera.position.z>initial.z);
  flight.reset(false);
  near(initial.distanceTo(scene.camera.position),0);
  flight.dispose();
});

test('sample poses interpolate by quaternion and keep each registered timestamp exact',async()=>{
  const asset=async file=>JSON.parse(await readFile(new URL('../assets/latest/'+file,import.meta.url)));
  const [cameras,scene]=await Promise.all([asset('cameras.json'),asset('scene.json')]);
  const frames=cameras.c2w.map((matrix,i)=>({matrix,time:scene.frame_times[i]*scene.preview_speed,
    position:[matrix[3],matrix[7],matrix[11]]}));
  const target=viewer(), flight=new FlightCamera(target,frames);
  assert.ok(flight.canDrone);
  flight.setMode('drone',false);
  for(const i of [0,14,285,frames.length-1]){
    const frame=frames[i];
    flight.seek(frame.time);
    near(target.camera.position.distanceTo(new Vector3(...frame.position)),0);
    const m=frame.matrix;
    assert.ok(target.camera.getWorldDirection(new Vector3()).distanceTo(new Vector3(m[2],m[6],m[10]))<.001);
  }
  flight.seek((frames[100].time+frames[101].time)/2);
  near(target.camera.quaternion.length(),1);
  flight.dispose();
});

test('only transitions and orbit schedule frames, and disposal cancels work',()=>{
  const saved=[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame];
  let pending=null;
  globalThis.requestAnimationFrame=fn=>{pending=fn;return 1};
  globalThis.cancelAnimationFrame=()=>{pending=null};
  const advance=time=>{const tick=pending;pending=null;tick(time)};
  try {
    const scene=viewer();
    const flight=new FlightCamera(scene,[frame(0,0),frame(1,4)]);
    assert.equal(pending,null);
    flight.setMode('drone');
    flight.seek(.5);
    advance(performance.now()+900);
    near(scene.camera.position.x,2);
    assert.equal(pending,null);
    flight.setMode('orbit',false);
    const before=scene.camera.position.clone();
    advance(performance.now()+20);
    assert.ok(before.distanceTo(scene.camera.position)>0);
    scene.canvas.dispatchEvent(new Event('wheel'));
    assert.equal(flight.mode,'free');
    assert.equal(pending,null);
    flight.setMode('orbit',false);
    flight.dispose();
    assert.equal(pending,null);
  } finally {
    [globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]=saved;
  }
});

test('chase stays behind the marker through a steep climb and hover',()=>{
 const v=viewer(),flight=new FlightCamera(v,[0,1,2,3,4,5].map((time,i)=>({time,position:[Math.min(i,1),0,i*3]})));
 flight.setMode('chase',false);
 for(let t=0;t<=5;t+=.125){
   flight.seek(t);
   const point=v.marker.position;
   assert.ok(v.camera.position.x<point.x&&v.camera.position.z>point.z);
   near(v.camera.position.y,0);
   const clip=point.clone().project(v.camera);
   assert.ok(Math.abs(clip.y)<.8&&Math.abs(clip.x)<.8);
 }
 flight.dispose();
});
