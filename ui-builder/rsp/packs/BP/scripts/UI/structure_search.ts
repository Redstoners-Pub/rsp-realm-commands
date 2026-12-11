import { render } from '@bedrock-core/ui';
import { system, Player } from '@minecraft/server';
import StructureSearch from './screens/structure_search.screen';

system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity:player})=>{
    if(id!=='rspui:structuresearch' || !(player instanceof Player))return;
    const cancel=()=>{if(player.isValid)player.runCommand('scriptevent rspui:structuresearchresult %7B%7D');};
    try {
        Promise.resolve(render(StructureSearch,player)).then(ok=>{if(!ok)cancel();}).catch(error=>{console.warn(`[Ore structure search] ${error}`);cancel();});
    }catch(error){console.warn(`[Ore structure search] ${error}`);cancel();}
});
