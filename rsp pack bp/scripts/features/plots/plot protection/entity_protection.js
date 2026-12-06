import { system, world } from "@minecraft/server";
import { canBuild } from "../permissions.js";

const TAG = "rsp:no_entity_push";

const MINECART_TYPE = "minecraft:minecart";
const STATIONARY_THRESHOLD = 0.01;
const TRACKING_RADIUS = 3;
const COLLISION_RADIUS = 1.2;

const protectedMinecarts = new Map();

function captureState(minecart) {
    return {
        location: { ...minecart.location },
        rotation: { ...minecart.getRotation() }
    };
}

function angleDifference(a, b) {
    return Math.abs(((a - b + 540) % 360) - 180);
}

system.runInterval(() => {
    const tracked = new Map();

    for (const player of world.getAllPlayers()) {
        const blocked = !canBuild(
            player,
            player.location,
            player.dimension.id
        );

        if (blocked && !player.hasTag(TAG))
            player.addTag(TAG);
        else if (!blocked && player.hasTag(TAG))
            player.removeTag(TAG);

        if (!blocked) continue;

        const minecarts = player.dimension.getEntities({
            type: MINECART_TYPE,
            location: player.location,
            maxDistance: TRACKING_RADIUS
        });

        for (const minecart of minecarts) {
            const location = minecart.location;

            const dx = player.location.x - location.x;
            const dy = player.location.y - location.y;
            const dz = player.location.z - location.z;

            const colliding =
                Math.hypot(dx, dz) <= COLLISION_RADIUS &&
                Math.abs(dy) <= 1;

            const existing = tracked.get(minecart.id);

            tracked.set(minecart.id, {
                minecart,
                colliding: colliding || existing?.colliding || false
            });
        }
    }

    for (const [id, { minecart, colliding }] of tracked) {
        const location = minecart.location;
        const rotation = minecart.getRotation();
        const velocity = minecart.getVelocity();

        const speed = Math.hypot(
            velocity.x,
            velocity.y,
            velocity.z
        );

        if (!protectedMinecarts.has(id)) {
            if (speed > STATIONARY_THRESHOLD)
                continue;

            protectedMinecarts.set(id, captureState(minecart));
        }

        if (!colliding) {
            if (speed > STATIONARY_THRESHOLD)
                protectedMinecarts.delete(id);
            else
                protectedMinecarts.set(id, captureState(minecart));

            continue;
        }

        const anchor = protectedMinecarts.get(id);

        const displacement = Math.hypot(
            location.x - anchor.location.x,
            location.y - anchor.location.y,
            location.z - anchor.location.z
        );

        const rotationChanged =
            angleDifference(rotation.x, anchor.rotation.x) > 0.01 ||
            angleDifference(rotation.y, anchor.rotation.y) > 0.01;

        minecart.clearVelocity();

        if (displacement > 0.001 || rotationChanged) {
            minecart.teleport(anchor.location, {
                rotation: anchor.rotation,
                keepVelocity: false
            });
        }
    }

    for (const id of protectedMinecarts.keys()) {
        if (!tracked.has(id))
            protectedMinecarts.delete(id);
    }
}, 1);