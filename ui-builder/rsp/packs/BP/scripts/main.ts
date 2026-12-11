import { render } from '@bedrock-core/ui';
import { system, Player, world } from '@minecraft/server';
import VirtualSettings, { pages, listeners, type Page } from './UI/screens/virtual_settings.screen';
import VirtualGuideArticle from "./UI/screens/virtual_guide_article.screen";
import VirtualGuide from "./UI/screens/virtual_guide.screen";
import "./i18n";
import "./UI/ping_editor";
system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity,message})=>{
    if(id!=='rspui:virtualpage'||!(sourceEntity instanceof Player))return;
    const player=sourceEntity;
    try {
        const page=JSON.parse(decodeURIComponent(message)) as Page;
        if(!page.token || !Array.isArray(page.rows) || page.rows.length>(page.screen==='guide_article'?6:4))return;
        pages.set(player.id,page);
        const update=listeners.get(player.id);
        if(update){update(page);player.runCommand(`scriptevent rspui:virtualack ${page.token}`);}
        else Promise.resolve(render(page.screen==='guide_article'?VirtualGuideArticle:page.screen==='guide'?VirtualGuide:VirtualSettings,player,{debug:true})).catch(error=>{pages.delete(player.id);console.warn(`[Ore settings] ${error}`);});
    }catch(error){console.warn(`[Ore settings] ${error}`);}
});
world.afterEvents.playerLeave.subscribe(({playerId})=>{pages.delete(playerId);listeners.delete(playerId);});

import "./UI/structure_search";
