import { system, world } from "@minecraft/server";
import { canBuild } from "../permissions.js";

const TAG = "rsp:no_entity_push";

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        const blocked = !canBuild(player, player.location, player.dimension.id);
        if (blocked && !player.hasTag(TAG)) player.addTag(TAG);
        else if (!blocked && player.hasTag(TAG)) player.removeTag(TAG);
    }
}, 1);
