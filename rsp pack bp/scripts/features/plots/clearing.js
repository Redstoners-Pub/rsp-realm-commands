import { world, BlockVolume } from "@minecraft/server";
import { PLOT_CONFIG as c } from "./config.js";
import { regions,rings } from "./merge_geometry.js";

// Each fill is at most 16 * 16 * 128 = 32768 blocks.
export function fill(dimension, b, minY, maxY, type) {
    for (let x=b.minX; x<=b.maxX; x+=16)
        for (let z=b.minZ; z<=b.maxZ; z+=16)
            for (let y=minY; y<=maxY; y+=128)
                dimension.fillBlocks(new BlockVolume({x,y,z},{x:Math.min(x+15,b.maxX),y:Math.min(y+127,maxY),z:Math.min(z+15,b.maxZ)}),type);
}
import { withLoadedRegions } from "./chunk_loading.js";
export { loaded } from "./chunk_loading.js";
function restore(dimension,b) {
    fill(dimension,b,c.surfaceY+1,319,"minecraft:air");
    fill(dimension,b,c.foundationY,c.surfaceY-1,c.blocks.foundation);
    fill(dimension,b,c.surfaceY,c.surfaceY,c.blocks.ground);
    for(const entity of dimension.getEntities({location:{x:b.minX,y:dimension.heightRange.min,z:b.minZ},volume:{x:b.maxX-b.minX+1,y:dimension.heightRange.max-dimension.heightRange.min,z:b.maxZ-b.minZ+1}})) {
        if(entity.typeId==="minecraft:player") continue;
        const {x,z}=entity.location;
        if(x>=b.minX && x<b.maxX+1 && z>=b.minZ && z<b.maxZ+1) entity.remove();
    }
}
export async function clearPlotGroup(group,stillAllowed) {
    const dimension=world.getDimension(c.dimension);
    const bounds=regions(group.cells);
    if(!bounds.length) throw new Error("Empty plot group");
    await withLoadedRegions(dimension,bounds,b=>restore(dimension,b),stillAllowed);
    await withLoadedRegions(dimension,rings(bounds),b=>fill(dimension,b,c.surfaceY,c.surfaceY,c.blocks.groundRing),stillAllowed);
}
