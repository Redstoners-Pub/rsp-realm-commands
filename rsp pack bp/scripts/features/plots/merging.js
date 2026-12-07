import {world,BlockPermutation} from "@minecraft/server";
import {PLOT_CONFIG as c} from "./config.js";
import {regions,rings} from "./merge_geometry.js";
import {fill,loaded} from "./clearing.js";
export function planMerge(a,b){
 const old=[...regions(a.cells),...regions(b.cells)], next=regions([...a.cells,...b.cells]);
 const keys=new Set(old.map(v=>v.key)), added=next.filter(v=>!keys.has(v.key));
 return {old,next,added};
}
export function applyMerge(plan){
 const d=world.getDimension(c.dimension);
 for(const b of plan.added){fill(d,b,c.borderY,c.borderY,"minecraft:air");fill(d,b,c.surfaceY,c.surfaceY,c.blocks.ground);}
 const edges=rings(plan.old), nextEdges=rings(plan.next);
 for(const e of nextEdges) for(const b of plan.added){const i={minX:Math.max(e.minX,b.minX),maxX:Math.min(e.maxX,b.maxX),minZ:Math.max(e.minZ,b.minZ),maxZ:Math.min(e.maxZ,b.maxZ)};if(i.minX<=i.maxX&&i.minZ<=i.maxZ)fill(d,i,c.surfaceY,c.surfaceY,c.blocks.groundRing);}
 for(const b of edges) for(let x=b.minX;x<=b.maxX;x++)for(let z=b.minZ;z<=b.maxZ;z++){
 if(nextEdges.some(e=>x>=e.minX&&x<=e.maxX&&z>=e.minZ&&z<=e.maxZ))continue;
 const block=d.getBlock({x,y:c.surfaceY,z});if(block?.typeId===c.blocks.groundRing)block.setType(c.blocks.ground);
 }
}
export function checkLoaded(plan){const d=world.getDimension(c.dimension);return [...plan.added,...rings(plan.old)].every(b=>loaded(d,b));}

export function planUnlink(group){const old=regions(group.cells),next=group.cells.flatMap(c=>regions([c]));return {old,next,removed:old.filter(b=>!b.key.endsWith(":cell"))};}
export function applyUnlink(plan){
 const d=world.getDimension(c.dimension);
 for(const b of plan.removed){
 fill(d,b,c.surfaceY+1,319,"minecraft:air");
 fill(d,b,c.foundationY,c.surfaceY,c.blocks.road);
 const [x,z,kind]=b.key.split(/[:;]/);
 const edges=[];
 if(kind==="east")edges.push({...b,maxX:b.minX},{...b,minX:b.maxX});
 if(kind==="south")edges.push({...b,maxZ:b.minZ},{...b,minZ:b.maxZ});
 if(kind==="corner")for(const X of [b.minX,b.maxX])for(const Z of [b.minZ,b.maxZ])edges.push({minX:X,maxX:X,minZ:Z,maxZ:Z});
 for(const e of edges)fill(d,e,c.borderY,c.borderY,BlockPermutation.resolve(c.blocks.border,{"minecraft:vertical_half":"bottom"}));
 }
 for(const b of plan.next)for(const e of rings([b]))fill(d,e,c.surfaceY,c.surfaceY,c.blocks.groundRing);
}
