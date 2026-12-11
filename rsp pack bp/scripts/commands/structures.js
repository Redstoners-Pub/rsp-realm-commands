import { Player, system, CustomCommandStatus } from '@minecraft/server';
import { showStructures } from '../features/structures/browser.js';
export function handleStructuresCommand(origin) {
    const player=origin.sourceEntity;
    if (!(player instanceof Player)) return {status:CustomCommandStatus.Failure};
    system.run(()=>showStructures(player));
    return {status:CustomCommandStatus.Success};
}
