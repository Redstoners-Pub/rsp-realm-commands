import {plotBounds,plotKey} from "./geometry.js";
import {PLOT_CONFIG as c} from "./config.js";
export function regions(cells) {
 const keys=new Set(cells.map(v=>plotKey(v.x,v.z))), out=[];
 const has=(x,z)=>keys.has(plotKey(x,z));
 for(const {x,z} of cells){
 const b=plotBounds(x,z), east=has(x+1,z), south=has(x,z+1), corner=east&&south&&has(x+1,z+1);
 out.push({...b,key:`${x};${z}:cell`});
 if(east)out.push({...b,minX:b.maxX+1,maxX:b.minX+c.gridSize-1,key:`${x};${z}:east`});
 if(south)out.push({...b,minZ:b.maxZ+1,maxZ:b.minZ+c.gridSize-1,key:`${x};${z}:south`});
 if(corner)out.push({minX:b.maxX+1,maxX:b.minX+c.gridSize-1,minZ:b.maxZ+1,maxZ:b.minZ+c.gridSize-1,key:`${x};${z}:corner`});
 }return out;
}
export function rings(bounds){
 const inside=(x,z)=>bounds.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ);
 const out=[];
 for(const b of bounds) for(const [axis,fixed,start,end,dx,dz] of [["x",b.minX,b.minZ,b.maxZ,-1,0],["x",b.maxX,b.minZ,b.maxZ,1,0],["z",b.minZ,b.minX,b.maxX,0,-1],["z",b.maxZ,b.minX,b.maxX,0,1]]){
 let first;
 for(let n=start;n<=end+1;n++){
 const x=axis==="x"?fixed:n,z=axis==="x"?n:fixed;
 const edge=n<=end&&!inside(x+dx,z+dz);
 if(edge&&first===undefined)first=n;
 if(!edge&&first!==undefined){out.push(axis==="x"?{minX:fixed,maxX:fixed,minZ:first,maxZ:n-1}:{minX:first,maxX:n-1,minZ:fixed,maxZ:fixed});first=undefined;}
 }
 }return out;
}
