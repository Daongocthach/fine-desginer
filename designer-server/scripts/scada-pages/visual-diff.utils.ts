import { absolutePosition, buildParentIndex, createResolver, type ScreenDocument } from '../../src/hmi-core';
import { projectedWidgetConfig } from '../../src/modules/hmi/document-projection';
export function renderWidgets(doc: ScreenDocument) {
  const parents = buildParentIndex(doc.nodes);
  return Object.values(doc.nodes).filter(n => n.id !== doc.rootId).map(n => ({
    id:n.id, name:n.name, type:String(n.meta?.legacyType ?? '').toUpperCase(),
    visible:n.visible !== false && n.variant !== 'popup',
    config:projectedWidgetConfig(n,createResolver([])),
    position:{...absolutePosition(doc.nodes,n.id,parents),
      width:n.size.width.mode === 'fixed' ? n.size.width.value : 1,
      height:n.size.height.mode === 'fixed' ? n.size.height.value : 1,
      zIndex:typeof n.meta?.legacyZ === 'number' ? n.meta.legacyZ : 0,
      rotation:n.placement.kind === 'free' ? n.placement.rotation ?? 0 : 0},
  }));
}
export function composeWidgets(own:ReturnType<typeof renderWidgets>, master:ReturnType<typeof renderWidgets>) {
  const frame=master.filter(m=>!own.some(w=>w.id===m.id));
  if(!frame.length) return own;
  const lift=Math.max(0,...frame.map(w=>w.position.zIndex))+1;
  return [...frame,...own.map(w=>({...w,position:{...w.position,zIndex:w.position.zIndex+lift}}))];
}
export function comparePixels(a:Uint8Array,b:Uint8Array,width:number,height:number,threshold=0.1) {
  if(a.length!==width*height*4||b.length!==a.length) throw new Error('RGBA dimensions differ');
  const heatmap=Buffer.alloc(a.length), tile=16, cols=Math.ceil(width/tile), rows=Math.ceil(height/tile);
  const tiles=new Uint32Array(cols*rows);
  let mismatched=0;
  for(let p=0;p<width*height;p++) {
    const i=p*4, delta=Math.sqrt(((a[i]-b[i])**2+(a[i+1]-b[i+1])**2+(a[i+2]-b[i+2])**2)/3)/255;
    const bad=delta>threshold;
    if(bad) {mismatched++;tiles[Math.floor(p/width/tile)*cols+Math.floor(p%width/tile)]++;}
    const gray=Math.round((a[i]+a[i+1]+a[i+2])/12);
    heatmap.set(bad?[255,32,64,255]:[gray,gray,gray,255],i);
  }
  const regions:Array<{x:number;y:number;width:number;height:number;pixels:number}>=[];
  for(let start=0;start<tiles.length;start++) {
    if(!tiles[start]) continue;
    const queue=[start],seen=new Set([start]);
    let pixels=0,minX=cols,minY=rows,maxX=0,maxY=0;
    for(let q=0;q<queue.length;q++) {
      const p=queue[q],x=p%cols,y=Math.floor(p/cols);
      pixels+=tiles[p];tiles[p]=0;
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
        const n=ny*cols+nx;
        if(nx>=0&&nx<cols&&ny>=0&&ny<rows&&tiles[n]&&!seen.has(n)){seen.add(n);queue.push(n);}
      }
    }
    regions.push({x:minX*tile,y:minY*tile,width:Math.min(width,(maxX+1)*tile)-minX*tile,height:Math.min(height,(maxY+1)*tile)-minY*tile,pixels});
  }
  return {mismatched,mismatchPercent:mismatched/(width*height)*100,heatmap,regions:regions.sort((a,b)=>b.pixels-a.pixels).slice(0,10)};
}
