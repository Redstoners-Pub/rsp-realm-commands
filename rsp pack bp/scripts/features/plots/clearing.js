import { system, world, BlockVolume } from "@minecraft/server";
import { PLOT_CONFIG as c } from "./config.js";
import { plotBounds } from "./geometry.js";

// Each fill is at most 16 * 16 * 128 = 32768 blocks.
function fill(dimension, b, minY, maxY, type) {
    for (let x=b.minX; x<=b.maxX; x+=16)
        for (let z=b.minZ; z<=b.maxZ; z+=16)
            for (let y=minY; y<=maxY; y+=128)
                dimension.fillBlocks(new BlockVolume({x,y,z},{x:Math.min(x+15,b.maxX),y:Math.min(y+127,maxY),z:Math.min(z+15,b.maxZ)}),type);
}
function loaded(dimension,b) {
    try {
        for(let x=Math.floor(b.minX/16);x<=Math.floor(b.maxX/16);x++)
            for(let z=Math.floor(b.minZ/16);z<=Math.floor(b.maxZ/16);z++)
                if(!dimension.getBlock({x:x*16,y:c.surfaceY,z:z*16})) return false;
        return true;
    } catch { return false; }
}
function restore(dimension,b) {
    fill(dimension,b,c.surfaceY+1,319,"minecraft:air");
    fill(dimension,b,c.foundationY,c.surfaceY-1,c.blocks.foundation);
    fill(dimension,b,c.surfaceY,c.surfaceY,c.blocks.ground);
    const w=c.groundRingWidth;
    if(w>0) for(const ring of [
        {...b,maxX:b.minX+w-1}, {...b,minX:b.maxX-w+1},
        {...b,maxZ:b.minZ+w-1}, {...b,minZ:b.maxZ-w+1}
    ]) fill(dimension,ring,c.surfaceY,c.surfaceY,c.blocks.groundRing);
    for(const entity of dimension.getEntities({location:{x:b.minX,y:dimension.heightRange.min,z:b.minZ},volume:{x:b.maxX-b.minX+1,y:dimension.heightRange.max-dimension.heightRange.min,z:b.maxZ-b.minZ+1}})) {
        if(entity.typeId==="minecraft:player") continue;
        const {x,z}=entity.location;
        if(x>=b.minX && x<b.maxX+1 && z>=b.minZ && z<b.maxZ+1) entity.remove();
    }
}
export async function clearPlotGroup(group,stillAllowed) {
    const dimension=world.getDimension(c.dimension);
    const bounds=group.cells.map(cell=>plotBounds(cell.x,cell.z));
    if(!bounds.length) throw new Error("Empty plot group");
    const areas=[];
    try {
        // Split temporary ticking areas into <= 8 x 8 chunks (64 chunks each).
        for(const b of bounds) {
            if(loaded(dimension,b)) continue;
            for(let x=Math.floor(b.minX/16);x<=Math.floor(b.maxX/16);x+=8)
                for(let z=Math.floor(b.minZ/16);z<=Math.floor(b.maxZ/16);z+=8) {
                    const name=`rsp_clear_${system.currentTick}_${areas.length}`;
                    const endX=Math.min(x+7,Math.floor(b.maxX/16));
                    const endZ=Math.min(z+7,Math.floor(b.maxZ/16));
                    const result=dimension.runCommand(`tickingarea add ${x*16} ${c.surfaceY} ${z*16} ${endX*16+15} ${c.surfaceY} ${endZ*16+15} ${name} true`);
                    if(!result.successCount) throw new Error("Could not add ticking area");
                    areas.push(name);
                }
        }
        for(let i=0;i<100 && !bounds.every(b=>loaded(dimension,b));i++)
            await new Promise(resolve=>system.runTimeout(resolve,2));
        if(!bounds.every(b=>loaded(dimension,b))) throw new Error("Plot chunks not loaded");
        if(!stillAllowed()) throw new Error("Plot permissions changed");
        // All terrain writes happen synchronously, after loading and validation.
        for(const b of bounds) restore(dimension,b);
    } finally {
        for(const name of areas) try { dimension.runCommand(`tickingarea remove ${name}`); }
        catch(error) { console.warn(`[Plots] Could not remove ${name}: ${error}`); }
    }
}
