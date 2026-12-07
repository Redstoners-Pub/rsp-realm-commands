import {world,BlockPermutation} from "@minecraft/server";
import {PLOT_CONFIG as c} from "./config.js";
import {regions,rings} from "./merge_geometry.js";
import {fill} from "./clearing.js";
import {withLoadedRegions} from "./chunk_loading.js";
export function planMerge(a,b){
 const old=[...regions(a.cells),...regions(b.cells)], next=regions([...a.cells,...b.cells]);
 const keys=new Set(old.map(v=>v.key)), added=next.filter(v=>!keys.has(v.key));
 return {old,next,added};
}
export async function prepareTerrain(plan,unlink,validate){
 const d=world.getDimension(c.dimension);
 await withLoadedRegions(d,unlink?[...plan.removed,...rings(plan.next)]:[...plan.added,...rings(plan.old)],()=>{},validate);
}
// Outer slab border: the one-block shell around the union of buildable regions.
function borderRegions(bounds) {
 const inside=(x,z)=>bounds.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ);
 const out=[];
 for(const b of bounds) {
  for(const [axis,fixed,start,end] of [
   ["x",b.minX-1,b.minZ-1,b.maxZ+1],
   ["x",b.maxX+1,b.minZ-1,b.maxZ+1],
   ["z",b.minZ-1,b.minX,b.maxX],
   ["z",b.maxZ+1,b.minX,b.maxX]
  ]) {
   let first;
   for(let n=start;n<=end+1;n++) {
    const x=axis==="x"?fixed:n,z=axis==="x"?n:fixed;
    const border=n<=end&&!inside(x,z);
    if(border&&first===undefined)first=n;
    if(!border&&first!==undefined) {
     out.push(axis==="x"?{minX:fixed,maxX:fixed,minZ:first,maxZ:n-1}:{minX:first,maxX:n-1,minZ:fixed,maxZ:fixed});
     first=undefined;
    }
   }
  }
 }
 return out;
}
export async function applyMerge(plan){
 const d=world.getDimension(c.dimension);
 const edges=rings(plan.old), nextEdges=rings(plan.next);
 await withLoadedRegions(d,plan.added,b=>{
  fill(d,b,c.borderY,c.borderY,"minecraft:air");fill(d,b,c.surfaceY,c.surfaceY,c.blocks.ground);
  for(const e of nextEdges){const i={minX:Math.max(e.minX,b.minX),maxX:Math.min(e.maxX,b.maxX),minZ:Math.max(e.minZ,b.minZ),maxZ:Math.min(e.maxZ,b.maxZ)};if(i.minX<=i.maxX&&i.minZ<=i.maxZ)fill(d,i,c.surfaceY,c.surfaceY,c.blocks.groundRing);}
 });
 await withLoadedRegions(d,edges,b=>{
  for(let x=b.minX;x<=b.maxX;x++)for(let z=b.minZ;z<=b.maxZ;z++){
   if(nextEdges.some(e=>x>=e.minX&&x<=e.maxX&&z>=e.minZ&&z<=e.maxZ))continue;
   const block=d.getBlock({x,y:c.surfaceY,z});if(block?.typeId===c.blocks.groundRing)block.setType(c.blocks.ground);
  }
 });
 const slab=BlockPermutation.resolve(c.blocks.border,{"minecraft:vertical_half":"bottom"});
 await withLoadedRegions(d,borderRegions(plan.next),b=>fill(d,b,c.borderY,c.borderY,slab));
}
export function planUnlink(group){const old=regions(group.cells),next=group.cells.flatMap(c=>regions([c]));return {old,next,removed:old.filter(b=>!b.key.endsWith(":cell"))};}
export async function applyUnlink(plan){
 const d=world.getDimension(c.dimension);
 // Remove only obsolete perimeter slabs, including those outside removed connectors.
 const nextBorders=borderRegions(plan.next);
 await withLoadedRegions(d,borderRegions(plan.old),b=>{
  for(let x=b.minX;x<=b.maxX;x++)for(let z=b.minZ;z<=b.maxZ;z++){
   if(nextBorders.some(e=>x>=e.minX&&x<=e.maxX&&z>=e.minZ&&z<=e.maxZ))continue;
   const block=d.getBlock({x,y:c.borderY,z});
   if(block?.typeId===c.blocks.border)block.setType("minecraft:air");
  }
 });
 for(const original of plan.removed){
 await withLoadedRegions(d,[original],b=>{
 fill(d,b,c.surfaceY+1,319,"minecraft:air");
 fill(d,b,c.foundationY,c.surfaceY,c.blocks.road);
 const kind=original.key.split(/[:;]/).at(-1);
 const edges=[];
 if(kind==="east")edges.push({...original,maxX:original.minX},{...original,minX:original.maxX});
 if(kind==="south")edges.push({...original,maxZ:original.minZ},{...original,minZ:original.maxZ});
 if(kind==="corner")for(const X of [original.minX,original.maxX])for(const Z of [original.minZ,original.maxZ])edges.push({minX:X,maxX:X,minZ:Z,maxZ:Z});
 for(const e of edges){const i={minX:Math.max(e.minX,b.minX),maxX:Math.min(e.maxX,b.maxX),minZ:Math.max(e.minZ,b.minZ),maxZ:Math.min(e.maxZ,b.maxZ)};if(i.minX<=i.maxX&&i.minZ<=i.maxZ)fill(d,i,c.borderY,c.borderY,BlockPermutation.resolve(c.blocks.border,{"minecraft:vertical_half":"bottom"}));}
 });
 }
 const slab=BlockPermutation.resolve(c.blocks.border,{"minecraft:vertical_half":"bottom"});
 await withLoadedRegions(d,nextBorders,b=>fill(d,b,c.borderY,c.borderY,slab));
 await withLoadedRegions(d,plan.next.flatMap(b=>rings([b])),e=>fill(d,e,c.surfaceY,c.surfaceY,c.blocks.groundRing));
}
