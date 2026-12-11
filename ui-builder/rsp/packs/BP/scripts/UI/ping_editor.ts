import { render } from '@bedrock-core/ui';
import { system, Player } from '@minecraft/server';
import PingTermEditor from './screens/ping_term_editor.screen';

system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity:player})=>{
    if(id!=='rspui:pingeditor' || !(player instanceof Player))return;
    const cancel=()=>{if(player.isValid)player.runCommand('scriptevent rspui:pingresult %7B%7D');};
    try {
        Promise.resolve(render(PingTermEditor,player)).then(ok=>{if(!ok)cancel();}).catch(error=>{console.warn(`[Ore ping editor] ${error}`);cancel();});
    }catch(error){console.warn(`[Ore ping editor] ${error}`);cancel();}
});
