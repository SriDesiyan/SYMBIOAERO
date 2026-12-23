// Decorative contour illustration for the masthead, independent of the job viewer.
const canvas=document.querySelector('#terrain'), c=canvas.getContext('2d');
c.scale(2,2);
const glow=c.createRadialGradient(453,100,10,453,100,265);
glow.addColorStop(0,'#073d6580');glow.addColorStop(1,'#001b4400');
c.fillStyle=glow;c.fillRect(0,0,740,205);
for(let x=0;x<740;x+=24)for(let y=14;y<202;y+=24){
  c.fillStyle='#4198ec55';c.fillRect(x,y,1,1);
}
let seed=429;
function random(){seed=seed*16807%2147483647;return seed/2147483647}
const {sin,cos,exp}=Math;
function surface(x,z){
  const peak=(u,v,w,d,h)=>h*exp(-((x-u)**2/w**2+(z-v)**2/d**2));
  const ridge=peak(446,3,83,31,94)+peak(374,-6,110,28,38)+peak(589,-16,60,30,68)+peak(282,10,75,35,48)+peak(535,29,78,22,39);
  const folds=sin(x*.078+sin(x*.046+z*.078)+z*.12)+.6*cos(x*.19-z*.16)+.32*sin(x*.48+z*.23);
  const height=ridge*(1+.082*folds)+3*folds;
  return {x,y:151+z-height,h:height};
}
let last=[];
for(let row=0;row<50;row++){
  let line=[];
  for(let i=0;i<134;i++){
    const p=surface(i*5.8+row*.9-27+(random()-.5)*2.7,row*2.4-61);
    line.push(p);
    if(!row||!i)continue;
    const q=line[i-1],r=last[i],s=last[i-1],t=Math.min(1,Math.max(.05,p.h/120));
    const alpha=Math.max(0,Math.min(1,row/16,(49-row)/14));
    c.beginPath();c.moveTo(q.x,q.y);c.lineTo(p.x,p.y);c.lineTo(r.x,r.y);c.lineTo(s.x,s.y);c.closePath();
    c.fillStyle=`rgba(5,${17+43*t},${36+65*t},${alpha*.94})`;c.fill();
    c.strokeStyle=`rgba(${22+61*t},${108+142*t},255,${(.25+t*.48)*alpha})`;c.lineWidth=.55;c.stroke();
    c.beginPath();c.moveTo(q.x,q.y);c.lineTo(r.x,r.y);c.lineWidth=.32;c.stroke();
    if(random()<.23){c.fillStyle=`rgba(125,244,255,${(.34+.6*t)*alpha})`;c.fillRect(p.x-.7,p.y-.7,1.4,1.4)}
  }
  last=line;
}
for(const [x,z] of [[286,9],[449,1],[585,-12],[542,35],[373,17]]){
  const {y}=surface(x,z);
  c.strokeStyle='#54dffa85';c.lineWidth=.7;c.setLineDash([2,4]);c.beginPath();c.moveTo(x,y);c.lineTo(x,y-30);c.stroke();c.setLineDash([]);
  c.shadowColor='#22ddff';c.shadowBlur=10;c.fillStyle='#bdffff';c.beginPath();c.arc(x,y,2.1,0,7);c.fill();
  c.beginPath();c.arc(x,y,5.5,0,7);c.stroke();c.shadowBlur=0;
}
