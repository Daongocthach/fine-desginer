import { comparePixels, composeWidgets } from './visual-diff.utils';
describe('SCADA visual diff',()=>{
  it('counts pixels above the RGB threshold and bounds connected regions',()=>{
    const a=Buffer.alloc(32*32*4,255),b=Buffer.from(a);
    b.set([0,0,0,255],0);
    const diff=comparePixels(a,b,32,32);
    expect(diff.mismatched).toBe(1);
    expect(diff.mismatchPercent).toBe(100/1024);
    expect(diff.regions).toEqual([{x:0,y:0,width:16,height:16,pixels:1}]);
    expect(comparePixels(a,a,32,32).regions).toEqual([]);
    expect(()=>comparePixels(a,b,1,1)).toThrow('RGBA dimensions');
  });
  it('ignores differences below the configured threshold',()=>{
    expect(comparePixels(Buffer.from([250,250,250,255]),Buffer.from([255,255,255,255]),1,1).mismatched).toBe(0);
  });
  it('lifts page widgets above the master and deduplicates IDs like runtime',()=>{
    const widget=(id:string,zIndex:number)=>({id,name:id,type:'TEXT',visible:true,config:{},position:{x:0,y:0,width:1,height:1,rotation:0,zIndex}});
    const own=[widget('page',0)];
    expect(composeWidgets(own,[])).toBe(own);
    expect(composeWidgets(own,[widget('master',50),widget('page',10)]).map(w=>[w.id,w.position.zIndex])).toEqual([['master',50],['page',51]]);
  });
});
