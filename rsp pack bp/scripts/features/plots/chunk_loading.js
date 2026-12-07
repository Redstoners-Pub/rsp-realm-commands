import { system } from "@minecraft/server";
import { PLOT_CONFIG as c } from "./config.js";
let sequence = 0;
export function loaded(d,b) {
    try {
        for(let x=Math.floor(b.minX/16);x<=Math.floor(b.maxX/16);x++)
            for(let z=Math.floor(b.minZ/16);z<=Math.floor(b.maxZ/16);z++)
                if(!d.getBlock({x:x*16,y:c.surfaceY,z:z*16})) return false;
        return true;
    } catch { return false; }
}
export async function withLoadedRegions(d, bounds, action, validate=()=>true) {
    for(const b of bounds) {
        for(let x=Math.floor(b.minX/128);x<=Math.floor(b.maxX/128);x++)
            for(let z=Math.floor(b.minZ/128);z<=Math.floor(b.maxZ/128);z++) {
                const part={...b,minX:Math.max(b.minX,x*128),maxX:Math.min(b.maxX,x*128+127),minZ:Math.max(b.minZ,z*128),maxZ:Math.min(b.maxZ,z*128+127)};
                let name;
                try {
                    if(!loaded(d,part)) {
                        const candidate=`rsp_load_${system.currentTick}_${++sequence}`;
                        const result=d.runCommand(`tickingarea add ${Math.floor(part.minX/16)*16} ${c.surfaceY} ${Math.floor(part.minZ/16)*16} ${Math.floor(part.maxX/16)*16+15} ${c.surfaceY} ${Math.floor(part.maxZ/16)*16+15} ${candidate} true`);
                        if(!result.successCount) throw new Error("Could not add ticking area");
                        name=candidate;
                        for(let i=0;i<100&&!loaded(d,part);i++) await new Promise(r=>system.runTimeout(r,2));
                    }
                    if(!loaded(d,part)) throw new Error("Plot chunks not loaded");
                    if(!validate()) throw new Error("Plot permissions changed");
                    await action(part);
                } finally {
                    if(name) try { d.runCommand(`tickingarea remove ${name}`); } catch(e) { console.warn(`[Plots] Could not remove ${name}: ${e}`); }
                }
            }
    }
}
