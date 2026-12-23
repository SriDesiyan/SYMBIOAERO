// One time base for the UI: seconds in the original flight, including the sped-up sample.
export const formats={
  'reconstruction_mesh.glb':'GLB · Textured mesh','reconstruction.obj':'OBJ · Mesh',
  'reconstruction_mesh.fbx':'FBX · Vertex colors','pointcloud.ply':'PLY · Point cloud',
  'reconstruction_utm.las':'LAS · UTM point cloud','surface_model.tif':'GeoTIFF · Surface',
  'camera_poses.npz':'NPZ · Camera poses','trajectory.csv':'CSV · Flight trajectory',
  'report.json':'JSON · Run report','scene.json':'JSON · Scene metadata',
  'cameras.json':'JSON · Camera poses','evaluation.json':'JSON · Survey evaluation',
  'fill_mesh.glb':'GLB · Interpolated surfaces'
};
export function clock(value,precise=false){
  const ticks=Math.max(0,Math.round(value*(precise?100:1)));
  const seconds=precise?Math.floor(ticks/100):ticks;
  const pad=n=>String(n).padStart(2,'0');
  return pad(Math.floor(seconds/60))+':'+pad(seconds%60)+(precise?'.'+pad(ticks%100):'');
}

export function closest(frames,time){
  let lo=0,hi=frames.length-1;
  while(hi-lo>1){
    const mid=(hi+lo)>>1;
    if(frames[mid].time<=time)lo=mid;else hi=mid;
  }
  return Math.abs(time-frames[lo].time)<=Math.abs(frames[hi].time-time)?lo:hi;
}

async function json(url,optional=false){
  const res=await fetch(url);
  if(optional&&res.status===404)return null;
  if(!res.ok)throw Error('Could not load '+url.split('/').at(-1)+' (HTTP '+res.status+').');
  return res.json();
}

const image=(base,i)=>base+'frames/frame_'+String(i).padStart(5,'0')+'.jpg';
function checked(data){
  if(!data.frames.length||data.frames.some((f,i)=> !Number.isFinite(f.time)||f.time<0||
      (i&&f.time<=data.frames[i-1].time)||f.position?.length!==3||!f.position.every(Number.isFinite))){
    throw Error('The registered frames have missing or invalid timestamps or positions.');
  }
  data.duration=Math.max(data.duration||0,data.frames.at(-1).time);
  data.thumbs=data.frames.filter(f=>f.image);
  data.artifacts=data.artifacts.filter(file=>Object.hasOwn(formats,file));
  return data;
}

export async function sampleFlight(base){
  const [s,cams,files]=await Promise.all(['scene.json','cameras.json','manifest.json'].map(file=>json(base+file)));
  const thumbs=new Set(s.thumbnail_frames);
  const intrinsics=[[cams.fx,0,cams.cx],[0,cams.fy,cams.cy],[0,0,1]];
  const frames=cams.c2w.map((matrix,index)=>({
    index,matrix,intrinsics,width:cams.width,height:cams.height,position:[matrix[3],matrix[7],matrix[11]],
    time:s.frame_times[index]*s.preview_speed,image:thumbs.has(index)?image(base,index):null
  }));
  return checked({base,name:'Zurich Urban MAV',sample:true,metric:true,frames,
    duration:s.duration_s,previewSpeed:s.preview_speed,video:base+'flight-preview.mp4',
    points:s.point_count,triangles:s.mesh_triangles,runtime:s.processing_wall_seconds,
    origin:s.utm_origin,epsg:s.utm_epsg,heat:files['errors.bin']?.bytes>0,
    artifacts:Object.keys(files),notes:[s.provenance,
      'Counts describe the full reconstruction. The interactive version contains '+s.web_point_count.toLocaleString()+' points and '+s.web_mesh_triangles.toLocaleString()+' triangles.',
      s.time_is_sum_of_stages?'Processing duration is the sum of measured stages.':'',s.geometry_coordinate_frame].filter(Boolean)});
}

export async function projectFlight(id,origin){
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))throw Error('Invalid project link.');
  const url=new URL('/api/jobs/'+id,globalThis.__SYMBIOAERO_API_BASE__||origin).href;
  const job=await json(url);
  if(job.state!=='complete')throw Error('Project '+job.state+'. '+(job.message||'Check its status in Project History.'));
  const base=url+'/assets/';
  const [report,poses]=await Promise.all([json(base+'report.json'),json(base+'cameras.json',true)]);
  if(!report.artifacts.includes('reconstruction_mesh.glb'))throw Error('This project has no GLB mesh.');
  const frames=report.frames.map((f,index)=>({
    ...poses?.cameras[index],index,time:f.timestamp_s,position:report.trajectory[index]?.position,image:image(base,f.index)
  }));
  const metric=report.georeferenced===true||report.metric_scale_established===true;
  return checked({id,base,name:job.name,metric,frames,duration:report.input?.duration_s,
    origin:report.utm_origin,points:report.points,triangles:report.triangles,runtime:report.runtime_s,
    artifacts:report.artifacts,notes:[report.coordinate_system,...report.warnings,
      !poses?'Camera orientations unavailable. The preview uses registered frame positions only.':''].filter(Boolean)});
}

export function selection(){
  const params=new URLSearchParams(location.search);
  if(params.has('project'))return params.get('project');
  if(location.hash.startsWith('#job/'))return location.hash.slice(5);
  try{return localStorage.getItem('symbioaero.active')||'sample'}catch{return 'sample'}
}
