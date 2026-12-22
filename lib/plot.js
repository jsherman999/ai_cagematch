import { heightScale } from './height.js';

export const palette=['#daa1b8','#cfb7f4','#b7ace7','#b8c9ef','#b1dfd1','#c2e6ba','#e6d5a8','#d8bca4','#a6cad5','#d8d5c4'];
const gold='#ffce7c';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const classified=p=>Number.isFinite(p.potential)&&Number.isFinite(p.outlook);
export const scoreText=p=>p.simcluster?`${p.simcluster.percent}%`:p.simcluster===undefined?'checking…':'unavailable';

// The browser canvas and the preview service draw from the same frozen view.
export function renderPlot(ctx,{width,height,people,axes:activeAxes,view,fontScale}){
 const {selected,yaw,tilt,zoom,heightMode}=view;
 function project(x,z,y=0){
  const rx=x*Math.cos(yaw)-z*Math.sin(yaw),rz=x*Math.sin(yaw)+z*Math.cos(yaw);
  // Fill more of the canvas by default so names have room to spread out on first render.
  const scale=Math.max(1,Math.min((width-40)/2.55,(height-56)/2.85))*zoom;
  // Center the floor in top-down view; reserve headroom only when height is visible.
  const centerY=height*(.5+.12*Math.cos(tilt));
  return {x:width/2+rx*scale,y:centerY+(rz*Math.sin(tilt)-y*Math.cos(tilt))*scale,depth:rz*Math.cos(tilt)+y*Math.sin(tilt)};
 }
 function line(a,b,color,lineWidth=1){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke();}
 function labelScale(){return (fontScale??(width<600?.72:1))*clamp(.85+.15*zoom,.8,1.3);}
 function text(label,p,color,size=11){ctx.font=`600 ${size*labelScale()}px system-ui`;ctx.textAlign='center';ctx.lineWidth=width<600?2.5:4;ctx.strokeStyle='#19251e';ctx.strokeText(label,p.x,p.y);ctx.fillStyle=color;ctx.fillText(label,p.x,p.y);}
 function coversMarker(x,y,w,h){
  return projected.some(p=>Math.abs(x-p.x)<w/2+11&&Math.abs(y-p.y)<h/2+11);
 }
 function drawAxisLabels(scale){
  const entries=[
   [activeAxes.potential.low.toUpperCase(),project(-1.28,0),'#b5edcb'],[activeAxes.potential.high.toUpperCase(),project(1.28,0),'#b5edcb'],
   [activeAxes.outlook.high.toUpperCase(),project(0,-1.3),'#c8b8ff'],[activeAxes.outlook.low.toUpperCase(),project(0,1.3),'#c8b8ff'],
   tilt<1.55?[scale.title,project(-1,-1,1.95),gold]:[scale.title+' · HEIGHT HIDDEN',{x:0,y:height-14},gold]
  ];
  const placed=[],fontSize=11*labelScale();
  ctx.font=`600 ${fontSize}px system-ui`;
  for(const [label,point,color]of entries){
   const w=ctx.measureText(label).width+12,h=fontSize+10;
   const x=clamp(point.x,w/2+6,width-w/2-6),preferred=clamp(point.y, h+6,height-10);
   let y=preferred;
   // Keep labels readable when rotated axes meet the same viewport edge.
   for(let step=0;step<entries.length*2;step++){
    const candidate=clamp(preferred+(step%2?1:-1)*Math.ceil(step/2)*(h+4),h+6,height-10);
    if(!coversMarker(x,candidate-fontSize/2,w,h)&&!placed.some(p=>Math.abs(x-p.x)<(w+p.w)/2+4&&Math.abs(candidate-p.y)<h+4)){y=candidate;break;}
   }
   // Keep displaced labels connected to their original axis endpoints.
   if(Math.abs(y-preferred)>h&&point.x>=0&&point.x<=width&&point.y>=0&&point.y<=height)
    line(point,{x,y:y-fontSize/2},color+'88');
   placed.push({x,y,w});
   ctx.fillStyle='#17211ff2';ctx.fillRect(x-w/2,y-fontSize-5,w,h);
   text(label,{x,y},color);
  }
  return placed;
 }
 function drawMarker(point,person,color,active){
  const arc=(r,fraction,stroke,weight)=>{
   ctx.beginPath();ctx.arc(point.x,point.y,r,-Math.PI/2,-Math.PI/2+fraction*Math.PI*2);
   ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();
  };
  if(active)arc(13,1,'#fff',1.25);
  ctx.beginPath();ctx.arc(point.x,point.y,8,0,Math.PI*2);ctx.fillStyle='#152219';ctx.fill();
  if(person.simcluster){
   arc(8,1,'#627068',2);
   if(person.simcluster.percent>0)arc(8,person.simcluster.percent/100,gold,2.5);
  }else{
   ctx.setLineDash([3,3]);arc(8,1,'#c3cec7',1.5);ctx.setLineDash([]);
  }
  ctx.beginPath();ctx.arc(point.x,point.y,active?5.5:4.5,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
 }
 const scale=heightScale(people,heightMode);
 for(let n=-1;n<=1.001;n+=.2){line(project(n,-1),project(n,1),'#8bae9326');line(project(-1,n),project(1,n),'#8bae9326');}
 line(project(-1.15,0),project(1.15,0),'#b5edcb88',1.5);line(project(0,-1.15),project(0,1.15),'#c8b8ff88',1.5);
 if(tilt<1.55){
  line(project(-1,-1),project(-1,-1,1.8),'#f1d5a5',1.5);
  scale.ticks.forEach(tick=>{const p=project(-1,-1,tick.height);line({x:p.x-4,y:p.y},{x:p.x+4,y:p.y},'#f1d5a5');text(String(tick.value),{x:p.x-15,y:p.y+3},'#f1d5a5',10);});
 }
 const projected=people.map((p,i)=>({...project((p.potential-50)/50,-(p.outlook-50)/50,scale.point(p)),i})).filter(p=>classified(people[p.i])).sort((a,b)=>b.depth-a.depth);
 // Draw stems underneath the rings, and keep the selected point on top.
 for(const point of projected){
  const person=people[point.i],color=palette[point.i%palette.length],active=selected===point.i;
  const base=project((person.potential-50)/50,-(person.outlook-50)/50);
  line(base,point,color+(active?'bb':'55'),active?2:1);
  ctx.beginPath();ctx.arc(base.x,base.y,2,0,Math.PI*2);ctx.fillStyle=color+'77';ctx.fill();
 }
 const labels=drawAxisLabels(scale);
 const points=[...projected].sort((a,b)=>Number(a.i===selected)-Number(b.i===selected));
 for(const point of points)drawMarker(point,people[point.i],palette[point.i%palette.length],point.i===selected);
 // Place the selected name first. Crowded names remain available in the list.
 const fontSize=12*labelScale();
 ctx.font=`${fontSize}px system-ui`;ctx.textAlign='center';
 for(const point of points.reverse()){
  if(point.x<0||point.x>width||point.y<0||point.y>height)continue;
  const person=people[point.i],active=selected===point.i;
  const shortName=person.name.length>17?person.name.slice(0,16)+'…':person.name;
  const name=active?`${shortName} · ${scoreText(person)}`:shortName;
  const w=ctx.measureText(name).width,dx=w/2+(active?17:12);
  const offsets=[[dx,4],[-dx,4],[0,-15],[0,23],[dx,-12],[-dx,-12],[dx,20],[-dx,20]];
  let position;
  for(const [ox,oy]of offsets){
   const x=point.x+ox,y=point.y+oy;
   if(x-w/2<4||x+w/2>width-4||y<fontSize+4||y>height-5)continue;
   if(coversMarker(x,y-fontSize/3,w,fontSize))continue;
   if(!labels.some(l=>Math.abs(x-l.x)<(w+l.w)/2+5&&Math.abs(y-l.y)<fontSize+6)){position={x,y,w};break;}
  }
  if(!position&&!active)continue;
  position??={x:clamp(point.x,w/2+4,width-w/2-4),y:clamp(point.y-16,fontSize+4,height-5),w};
  labels.push(position);
  ctx.lineWidth=width<600?2.5:4;ctx.strokeStyle='#19251e';ctx.strokeText(name,position.x,position.y);ctx.fillStyle=active?'#fff':'#d5dfd7';ctx.fillText(name,position.x,position.y);
 }
 return projected;
}
