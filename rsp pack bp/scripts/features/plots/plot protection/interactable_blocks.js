import { matchesBlock } from "../flags/block_groups.js";

const GROUPS = ["#buttons", "#levers", "#doors", "#trapdoors", "#fence_gates",
    "#containers", "#redstone", "#signs", "#beds", "#workstations"];
const EXTRA = new Set(`redstone_wire noteblock note_block bell lectern jukebox
    ender_chest beacon respawn_anchor cake candle_cake flower_pot decorated_pot
    chiseled_bookshelf bookshelf composter cauldron lava_cauldron water_cauldron
    powder_snow_cauldron campfire soul_campfire dragon_egg command_block
    chain_command_block repeating_command_block structure_block jigsaw
    crafter trial_spawner vault suspicious_sand suspicious_gravel sweet_berry_bush
    cave_vines cave_vines_body_with_berries cave_vines_head_with_berries
    beehive bee_nest candle turtle_egg end_portal_frame lodestone
    item_frame glow_frame frame glow_item_frame big_dripleaf
    daylight_detector daylight_detector_inverted copper_golem_statue
    shelf`.split(/\s+/));
const vanilla = id => id?.startsWith("minecraft:") ? id.slice(10) : "";
export function isInteractableBlock(block) {
    const id = vanilla(block.typeId);
    // Unknown custom blocks are protected by default.
    if (!id) return true;
    return matchesBlock(GROUPS, block.typeId) || EXTRA.has(id) ||
        /(?:_candle(?:_cake)?|_shelf|_copper_golem_statue|_hanging_sign|_wall_sign|_standing_sign)$/.test(id);
}

export function isModifyingInteraction(block, itemStack) {
    if (!itemStack) return false;
    const item = vanilla(itemStack.typeId), id = vanilla(block.typeId);
    if (!item) return true; // Custom item behaviour is unknown.
    // Broad checks for items which can modify the clicked or adjacent block.
    if (/(?:^bucket$|_bucket$)/.test(item) ||
        ["bone_meal", "flint_and_steel", "fire_charge", "end_crystal", "armor_stand",
         "glow_ink_sac", "ink_sac", "brush", "lead", "painting", "name_tag"].includes(item) ||
        /(?:_spawn_egg|_boat|_raft|minecart)$/.test(item)) return true;
    if (item.endsWith("_axe")) return /(?:log|wood|stem|hyphae)$/.test(id) || id.includes("copper") || id === "bamboo_block" || id === "stripped_bamboo_block";
    if (item.endsWith("_shovel")) return /^(grass|grass_block|dirt|coarse_dirt|podzol|mycelium|rooted_dirt|dirt_with_roots|campfire|soul_campfire)$/.test(id);
    if (item.endsWith("_hoe")) return /^(grass|grass_block|dirt|coarse_dirt|rooted_dirt|dirt_with_roots|dirt_path|grass_path)$/.test(id);
    if (item === "honeycomb") return id.includes("copper");
    if (item === "shears") return /pumpkin|beehive|bee_nest|growing|vines|tripwire/.test(id);
    if (item.endsWith("_dye")) return /sign|shulker_box/.test(id);
    // Adding contents to these blocks can bypass the normal placement event.
    if (/^(flower_pot|decorated_pot|chiseled_bookshelf|composter|cake|cauldron|respawn_anchor|end_portal_frame|beehive|bee_nest)$/.test(id)) return true;
    return false;
}
