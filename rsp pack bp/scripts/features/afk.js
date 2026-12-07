import { system, world } from "@minecraft/server";

const afkTimer = 20 * 60 * 5;
const lastRotations = new Map();

world.afterEvents.playerButtonInput.subscribe(event => {
    resetAfkTimer(event.player);
});

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        if (hasCameraMoved(player)) {
            resetAfkTimer(player);
            continue;
        }

        const currentTimer =
            player.getDynamicProperty("rsp:afkTimer") ?? 0;

        if (currentTimer < afkTimer) {
            player.setDynamicProperty("rsp:afkTimer", currentTimer + 1);
        } else if (!player.hasTag("afk")) {
            player.addTag("afk");
            broadcastAfkMessage(player, "rsp.nowAfk");
        }
    }
}, 1);

function broadcastAfkMessage(player, translationKey) {
    for (const recipient of world.getAllPlayers()) {
        if (recipient.hasTag("hideAfkMessages")) continue;

        recipient.sendMessage({
            translate: translationKey,
            with: [player.name]
        });
    }
}

function hasCameraMoved(player) {
    const current = player.getRotation();
    const previous = lastRotations.get(player.id);

    lastRotations.set(player.id, current);

    if (!previous) return false;

    return current.x !== previous.x ||
        current.y !== previous.y;
}

function resetAfkTimer(player) {
    player.setDynamicProperty("rsp:afkTimer", 0);

    if (player.hasTag("afk")) {
        player.removeTag("afk");
        broadcastAfkMessage(player, "rsp.noLongerAfk");
    }
}

world.afterEvents.playerLeave.subscribe(event => {
    lastRotations.delete(event.playerId);
});

world.afterEvents.playerSpawn.subscribe(event => {
    if (!event.initialSpawn) return;

    const player = event.player;

    player.removeTag("afk");
    player.setDynamicProperty("rsp:afkTimer", 0);
    lastRotations.set(player.id, player.getRotation());
});