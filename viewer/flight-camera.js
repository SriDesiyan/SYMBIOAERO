import {Vector3, Matrix4, Quaternion, MathUtils} from 'three';

const Z = new Vector3(0, 0, 1);
const look = (position, target) => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(position, target, Z));
const normalLens = {fov:45, x:0, y:0, stretch:1};

// The archived explorer and VF2 both store OpenCV camera-to-world matrices.
// Negating the second and third basis vectors converts down/forward to up/back.
function rotation(m) {
  if (m?.length !== 12 || !m.every(Number.isFinite)) return null;
  const basis = new Matrix4().makeBasis(
    new Vector3(m[0], m[4], m[8]),
    new Vector3(-m[1], -m[5], -m[9]),
    new Vector3(-m[2], -m[6], -m[10])
  );
  if (Math.abs(basis.determinant() - 1) > .02) return null;
  return new Quaternion().setFromRotationMatrix(basis).normalize();
}

// Match a centred, cover-fit source image, including off-axis principal points.
function calibratedLens({width, height, intrinsics}, aspect) {
  if (!(width>0 && height>0 && intrinsics?.[0]?.[0]>0 && intrinsics?.[1]?.[1]>0)) return normalLens;
  const [[fx,,cx],[,fy,cy]] = intrinsics;
  if (![fx,fy,cx,cy].every(Number.isFinite)) return normalLens;
  const scale = Math.max(aspect/width, 1/height);
  return {
    fov:MathUtils.radToDeg(2 * Math.atan(.5/(fy*scale))),
    x:(width - 2*cx)*scale/aspect, y:(2*cy - height)*scale, stretch:fx/fy
  };
}

function blendLens(a,b,t) {
  return {fov:MathUtils.lerp(a.fov,b.fov,t), x:MathUtils.lerp(a.x,b.x,t),
    y:MathUtils.lerp(a.y,b.y,t), stretch:MathUtils.lerp(a.stretch,b.stretch,t)};
}

// Sample once when the asset opens. Isolated stereo outliers should not make
// the bulk of the reconstruction disappear into a corner of its bounding box.
function sceneBounds(viewer) {
  const points = [];
  viewer.object?.updateWorldMatrix(true,true);
  viewer.object?.traverse(child=>{
    if (!child.isMesh || child.userData.fill) return;
    const a = child.geometry.getAttribute('position');
    for (let i=0; i<a.count; i+=Math.max(1,Math.ceil(a.count/5000))) {
      points.push(new Vector3().fromBufferAttribute(a,i).applyMatrix4(child.matrixWorld));
    }
  });
  const box = viewer.box.clone();
  if (points.length>100) {
    for (const axis of ['x','y','z']) {
      const values = points.map(p=>p[axis]).sort((a,b)=>a-b);
      const margin = Math.floor(values.length*.015);
      box.min[axis]=values[margin];
      box.max[axis]=values[values.length-1-margin];
    }
  }
  return box;
}

export class FlightCamera {
  constructor(viewer,frames) {
    this.viewer=viewer;
    this.frames=frames.map(frame=>({...frame,p:new Vector3().fromArray(frame.position),q:rotation(frame.matrix)}));
    this.canDrone=this.frames.length>0 && this.frames.every(f=>f.q);
    this.time=this.frames[0]?.time ?? 0;
    this.mode='free';
    this.box=sceneBounds(viewer);
    this.span=Math.max(1e-6,this.box.getSize(new Vector3()).length());
    this.lens=normalLens;
    // Use horizontal course only. Hold yaw through hovering and vertical travel.
    const radius=MathUtils.clamp(Math.round(frames.length/70),2,8);
    const course=[];
    let yaw;
    this.frames.forEach((f,i)=>{
      const delta=this.frames[Math.min(frames.length-1,i+radius)].p.clone()
        .sub(this.frames[Math.max(0,i-radius)].p);
      if(Math.hypot(delta.x,delta.y)>this.span*.002){
        const angle=Math.atan2(delta.y,delta.x);
        yaw=yaw===undefined?angle:yaw+Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw));
      }
      course.push(yaw);
    });
    const initial=course.find(Number.isFinite)??Math.PI/2;
    this.yaws=course.map((_,i)=>{
      let sum=0,weight=0;
      for(let j=Math.max(0,i-radius);j<=Math.min(course.length-1,i+radius);j++){
        const w=radius+1-Math.abs(i-j);
        sum+=(course[j]??initial)*w;weight+=w;
      }
      return sum/weight;
    });
    this.angle=0;
    this.lastTick=null;
    this.interrupt=()=>{
      this.framed=false;
      if (this.mode==='free' && !this.transition) return;
      this.release();
      viewer.canvas.dispatchEvent(new CustomEvent('freeexplore'));
    };
    for (const event of ['pointerdown','wheel']) {
      // Enable OrbitControls before it handles that very same gesture.
      viewer.canvas.addEventListener(event,this.interrupt,{capture:true,passive:true});
    }
    this.tick=this.tick.bind(this);
    this.reset(false);
    this.seek(this.time);
  }

  at(time) {
    const frames=this.frames;
    if (!frames.length) return null;
    let lo=0, hi=frames.length-1;
    while (hi-lo>1) {
      const mid=(lo+hi)>>1;
      if (frames[mid].time<=time) lo=mid; else hi=mid;
    }
    const a=frames[lo], b=frames[hi];
    const f=b.time>a.time ? MathUtils.clamp((time-a.time)/(b.time-a.time),0,1) : 0;
    const aspect=this.viewer.camera.aspect;
    return {
      p:a.p.clone().lerp(b.p,f),
      q:this.canDrone ? a.q.clone().slerp(b.q,f) : null,
      lens:blendLens(calibratedLens(a,aspect),calibratedLens(b,aspect),f),
      index:lo+f
    };
  }

  seek(seconds) {
    this.time=seconds;
    const pose=this.at(seconds);
    if (!pose) return;
    this.viewer.marker?.position.copy(pose.p);
    if (this.transition) return; // tick reads the latest seek target
    if (this.mode==='drone' || this.mode==='chase') this.draw(this.destination(pose));
    else if (this.mode!=='orbit') this.viewer.render();
  }

  overview(top=false) {
    const aspect=this.viewer.camera.aspect;
    const center=this.box.getCenter(new Vector3()), size=this.box.getSize(new Vector3());
    const rise=this.canDrone ? Math.abs(this.frames[0].matrix[10]) : 0;
    // Steeper, downward-looking passes expose more of the surface from the
    // opposite diagonal. Keep radius constant throughout a complete orbit.
    const direction=top ? new Vector3(0,-.0001,1).normalize() :
      new Vector3(.63-1.12*rise,-1,.76+.42*rise).normalize();
    const right=new Vector3().crossVectors(Z,direction).normalize();
    const up=new Vector3().crossVectors(direction,right).normalize();
    const extent=axis=>Math.abs(axis.x)*size.x+Math.abs(axis.y)*size.y+Math.abs(axis.z)*size.z;
    const halfFov=Math.tan(MathUtils.degToRad(normalLens.fov/2));
    const distance=top ? size.z/2 + 1.06*Math.max(size.x/aspect,size.y)/(2*halfFov)
      : Math.max(this.span*.56,(.50-.04*rise)*Math.max(extent(right)/aspect,extent(up))/halfFov);
    if (!top) direction.applyAxisAngle(Z,this.angle);
    const p=center.clone().addScaledVector(direction,distance);
    return {p,q:look(p,center),distance,lens:normalLens};
  }

  heading(index) {
    const yaw=MathUtils.lerp(this.yaws[Math.floor(index)],this.yaws[Math.ceil(index)],index%1);
    return new Vector3(Math.cos(yaw),Math.sin(yaw),0);
  }

  destination(pose=this.at(this.time)) {
    if (this.mode==='drone') return {p:pose.p,q:pose.q,distance:this.span*.14,lens:pose.lens};
    if (this.mode==='chase') {
      const heading=this.heading(pose.index);
      const offset=this.span*.085;
      const p=pose.p.clone().addScaledVector(heading,-offset).addScaledVector(Z,offset*.62);
      const target=pose.p.clone().addScaledVector(heading,offset*.42);
      return {p,q:look(p,target),distance:p.distanceTo(target),lens:{...normalLens,fov:52}};
    }
    return this.overview(this.mode==='top');
  }

  draw({p,q,distance,lens}) {
    const {camera,controls}=this.viewer;
    camera.position.copy(p);
    camera.quaternion.copy(q);
    controls.target.set(0,0,-distance).applyQuaternion(q).add(p);
    camera.near=this.span/10000;
    camera.far=Math.max(this.span*30,distance*4);
    camera.fov=lens.fov;
    camera.updateProjectionMatrix();
    const m=camera.projectionMatrix.elements;
    m[0]*=lens.stretch;
    m[8]=lens.x;
    m[9]=lens.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.lens=lens;
    this.viewer.render();
  }

  tick(now) {
    if (this.transition) {
      const start=this.transition,end=this.destination();
      const t=MathUtils.smoothstep(now-start.time,0,650);
      this.draw({
        p:start.p.clone().lerp(end.p,t),q:start.q.clone().slerp(end.q,t),
        distance:MathUtils.lerp(start.distance,end.distance,t),lens:blendLens(start.lens,end.lens,t)
      });
      if (t===1) {
        this.transition=null;
        this.viewer.controls.enabled=this.mode==='free' || this.mode==='top';
      }
    } else if (this.mode==='orbit') {
      this.angle+=Math.min(100,now-this.lastTick)*.00014;
      this.draw(this.overview());
    }
    this.lastTick=now;
    this.raf=(this.transition || this.mode==='orbit') ? requestAnimationFrame(this.tick) : null;
  }

  release() {
    const {controls,camera}=this.viewer;
    if (this.raf!=null) cancelAnimationFrame(this.raf);
    // Keep the current viewing direction and roll on the first drag.
    if (this.mode==='drone' || this.transition) camera.up.set(0,1,0).applyQuaternion(camera.quaternion);
    this.mode='free';
    this.framed=false;
    this.transition=null;
    this.raf=null;
    controls.enabled=true;
  }

  move(mode,animated) {
    const {controls,camera}=this.viewer;
    if (this.raf!=null) cancelAnimationFrame(this.raf);
    this.mode=mode;
    this.framed=mode==='free';
    this.angle=0;
    this.transition=null;
    this.lastTick=performance.now();
    camera.up.copy(Z);
    if (animated && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.transition={p:camera.position.clone(),q:camera.quaternion.clone(),lens:this.lens,
        distance:camera.position.distanceTo(controls.target),time:this.lastTick};
    } else {
      this.draw(this.destination());
    }
    controls.enabled=!this.transition && (mode==='free' || mode==='top');
    this.raf=(this.transition || mode==='orbit') ? requestAnimationFrame(this.tick) : null;
  }

  setMode(mode,animated=true) {
    if (mode==='free') this.release();
    else if (mode==='top' || mode==='orbit' || (mode==='chase' && this.frames.length) || (mode==='drone' && this.canDrone)) this.move(mode,animated);
    return mode===this.mode;
  }
  reset(animated=true) {this.move('free',animated);}
  resize() {
    if ((this.framed || this.mode!=='free') && !this.transition) this.draw(this.destination());
  }
  dispose() {
    this.release();
    for (const event of ['pointerdown','wheel']) this.viewer.canvas.removeEventListener(event,this.interrupt,true);
  }
}
