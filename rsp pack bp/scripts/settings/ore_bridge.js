import { system, world, Player } from '@minecraft/server';
import { getSettingsCategories, showModernSettings } from './registry.js';
import { readSetting, writeSetting } from './storage.js';
import { openStringList } from './controls/string_list.js';
import { openDropdown } from './controls/dropdown.js';
import { openSlider } from './controls/slider.js';
import { openText } from './controls/text.js';
const sessions = new Map();
const SIZE = 4;
let serial = 0;
const tr = translate => ({ translate });
const editors = {stringList:openStringList, dropdown:openDropdown, slider:openSlider, text:openText};
function page(player, categoryId, offset = 0, initial = false) {
    const categories = getSettingsCategories();
    const category = categories.find(c => c.id === categoryId);
    const entries = category ? category.settings.filter(s => !s.visible || s.visible(player)) : categories;
    offset = Math.max(0, Math.min(offset, Math.floor(Math.max(0, entries.length-1)/SIZE)*SIZE));
    const selected = entries.slice(offset,offset+SIZE);
    const token = String(++serial);
    const rows = selected.map(s => {
        const toggle = !!category && s.type === 'toggle';
        const on = toggle && (s.tag === "hideDeathMessages" || s.tag === "hideAfkMessages" ? !readSetting(player,s) : readSetting(player,s));
        return {label:tr(s.title), toggle, on, editor:!!category && !toggle};
    });
    const payload = {token,title:tr(category?.title ?? 'rsp.settings.title'),rows,prev:offset>0,next:offset+SIZE<entries.length,back:!!category};
    const session = {token,categoryId:category?.id,offset,selected,prev:payload.prev,next:payload.next,ack:false};
    sessions.set(player.id,session);
    player.runCommand('scriptevent rspui:virtualpage '+encodeURIComponent(JSON.stringify(payload)));
    if(initial) system.runTimeout(()=>{
        if(sessions.get(player.id)===session && !session.ack){sessions.delete(player.id);showModernSettings(player);}
    },40);
}
export function openOreSettings(player, categoryId, offset=0) {
    try { page(player,categoryId,offset,true); } catch(error){sessions.delete(player.id);console.warn(`[Ore settings] ${error}`);showModernSettings(player);}
}
world.afterEvents.playerLeave.subscribe(({playerId})=>sessions.delete(playerId));
system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity:player,message})=>{
    if(!(player instanceof Player) || !['rspui:virtualselect','rspui:virtualack','rspui:virtualclose'].includes(id))return;
    const [token,choice] = message.split(':');
    const s = sessions.get(player.id);
    if(!s || s.token!==token)return;
    if(id==='rspui:virtualack'){s.ack=true;return;}
    if(id==='rspui:virtualclose'){sessions.delete(player.id);return;}
    if(!s.ack)return;
    try {
        if(choice==='prev' && s.prev)return page(player,s.categoryId,s.offset-SIZE);
        if(choice==='next' && s.next)return page(player,s.categoryId,s.offset+SIZE);
        if(choice==='back' && s.categoryId)return page(player,undefined);
        if(!/^[0-3]$/.test(choice))return;
        const entry=s.selected[Number(choice)];
        if(!entry)return;
        if(!s.categoryId)return page(player,entry.id);
        const category=getSettingsCategories().find(c=>c.id===s.categoryId);
        const setting=category?.settings.find(x=>x.id===entry.id);
        if(!setting || (setting.visible && !setting.visible(player)))return page(player,s.categoryId,s.offset);
        if(setting.type==='toggle'){
            writeSetting(player,setting,!readSetting(player,setting));
            return page(player,s.categoryId,s.offset);
        }
        sessions.delete(player.id);
        const back=()=>openOreSettings(player,s.categoryId,s.offset);
        system.runTimeout(()=>{
            if(!player.isValid)return;
            try { Promise.resolve(setting.type==='action'?setting.open(player,back):editors[setting.type]?.(player,setting,back)).catch(error=>console.warn(`[Ore editor] ${error}`)); }
            catch(error){console.warn(`[Ore editor] ${error}`);}
        },5);
    }catch(error){console.warn(`[Ore settings] ${error}`);}
});
