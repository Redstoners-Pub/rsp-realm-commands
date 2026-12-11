import { system, world, Player } from '@minecraft/server';
import { getSettingsCategories, showModernSettings } from './registry.js';
import { readSetting, writeSetting, normaliseString } from './storage.js';
import { openStringList } from './controls/string_list.js';
import { openDropdown } from './controls/dropdown.js';
import { openSlider } from './controls/slider.js';
import { openText } from './controls/text.js';
import { ModalFormData } from '@minecraft/server-ui';
import { getUiTheme, setUiTheme } from '../ui/theme.js';
import { getTranslationPreferences } from '../features/chat/translation.js';
import { languages, name } from './categories/translation.js';
import { openOreMenu } from "../ui/ore_navigation.js";
const pingEditors = new Map();
const tr = translate => ({ translate });
const editors = {stringList:openStringList, dropdown:openDropdown, slider:openSlider, text:openText};
// Each view supplies fresh rows and actions; the stack retains parent pagination.
const K = 'rsp.settings.translation.';
const P = 'rsp:translation_';
const row = (label, action, options = {}) => ({label, action, ...options});
const link = (label, view, options = {}) => row(label, {view}, options);
const toggle = (label, on, run) => row(label, {run}, {toggle:true,on});
function translationView(player) {
    const prefs = getTranslationPreferences(player);
    return [toggle(tr(K+'enabled.title'),prefs.enabled,()=>{
        if(!prefs.primary)return {view:{kind:'primary',enable:true}};
        player.setDynamicProperty(P+'enabled',!prefs.enabled);
    }),link(tr(K+'primary'),{kind:'primary'}),link(tr(K+'understood'),{kind:'understood'}),
    toggle(tr(K+'show_original.title'),prefs.showOriginal,()=>player.setDynamicProperty(P+'show_original',!prefs.showOriginal))];
}
function build(player, view) {
    const categories=getSettingsCategories();
    const category=categories.find(c=>c.id===view.categoryId);
    if(view.kind==='translation')return [tr(K+'title'),translationView(player)];
    if(view.kind==='primary' || view.kind==='addLanguage') {
        const prefs=getTranslationPreferences(player), primary=view.kind==='primary';
        return [tr(K+(primary?'primary':'add')),languages.filter(([code])=>primary || !prefs.understood.has(code)).map(([code,label])=>row(label,{run:()=>{
            const current=getTranslationPreferences(player);
            if(primary){player.setDynamicProperty(P+'primary',code);if(view.enable)player.setDynamicProperty(P+'enabled',true);}
            else player.setDynamicProperty(P+'languages',JSON.stringify([...new Set([...current.understood,code])].filter(c=>c && c!==current.primary)));
            return {back:true};
        }},{indicator:primary && prefs.primary===code?'§a✓':' '}))];
    }
    if(view.kind==='understood') {
        const prefs=getTranslationPreferences(player);
        return [tr(K+'understood'),[link(tr(K+'add'),{kind:'addLanguage'}),...([...prefs.understood].filter(c=>c && c!==prefs.primary).map(code=>row(name(code),{run:()=>{
            const current=getTranslationPreferences(player);
            player.setDynamicProperty(P+'languages',JSON.stringify([...current.understood].filter(c=>c && c!==code && c!==current.primary)));
        }},{indicator:'§c×'})))]];
    }
    if(view.kind==='theme')return [tr('rsp.settings.appearance.theme'),['modern','ore'].map(style=>row(tr('rsp.settings.appearance.'+style),{run:()=>{
        setUiTheme(player,style);
        if(style==='modern')return {modern:true};
    }},{editor:style==='modern',indicator:getUiTheme(player)===style?'§a✓':' '}))];
    if(view.kind==='list') {
        const setting=category?.settings.find(s=>s.id===view.settingId);
        if(!setting || (setting.visible && !setting.visible(player)))return [tr('rsp.settings.title'),[]];
        return [tr(setting.title),[row(tr(setting.addTitle ?? 'rsp.settings.list.add'),{edit:async back=>{
            if(category.id==='ping' && setting.id==='terms') {
                pingEditors.set(player.id,{setting,back});
                try { player.runCommand('scriptevent rspui:pingeditor'); }
                catch(error){pingEditors.delete(player.id);throw error;}
                return;
            }
            const result=await new ModalFormData().title(tr(setting.addTitle ?? 'rsp.settings.list.add')).textField(tr(setting.valueTitle ?? 'rsp.settings.list.value'),tr(setting.placeholderTitle ?? 'rsp.settings.list.placeholder')).show(player);
            if(!result.canceled){const value=normaliseString(result.formValues?.[0],setting.options);if(!value && !setting.options?.allowEmpty)player.sendMessage(tr(setting.emptyTitle ?? 'rsp.settings.list.empty'));else writeSetting(player,setting,[...readSetting(player,setting),value]);}
            system.run(back);
        }},{editor:true}),...readSetting(player,setting).map(value=>row(value,{run:()=>writeSetting(player,setting,readSetting(player,setting).filter(v=>v!==value))},{indicator:'§c×'}))]];
    }
    if(!category)return [tr('rsp.settings.title'),categories.map(c=>link(tr(c.title),{kind:'category',categoryId:c.id}))];
    return [tr(category.title),category.settings.filter(s=>!s.visible || s.visible(player)).map(s=>{
        if(s.type==='toggle')return toggle(tr(s.title),s.tag==='hideDeathMessages'||s.tag==='hideAfkMessages'?!readSetting(player,s):readSetting(player,s),()=>writeSetting(player,s,!readSetting(player,s)));
        if(category.id==='chat' && s.id==='translation')return link(tr(s.title),{kind:'translation'});
        if(category.id==='appearance' && s.id==='theme')return link(tr(s.title),{kind:'theme'});
        if(s.type==='stringList')return link(tr(s.title),{kind:'list',categoryId:category.id,settingId:s.id});
        return row(tr(s.title),{edit:back=>s.type==='action'?s.open(player,back):editors[s.type]?.(player,s,back)},{editor:true});
    })];
}
export function openOreSettings(player, categoryId, offset=0) {
    openOreMenu(player,{screen:'settings',build,fallback:showModernSettings},categoryId?[{kind:'root',offset:0},{kind:'category',categoryId,offset}]:[{kind:'root',offset}]);
}
world.afterEvents.playerLeave.subscribe(({playerId})=>pingEditors.delete(playerId));

// The UI pack owns the compiled modal; the settings pack owns persistence.
system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity:player,message})=>{
    if(!(player instanceof Player) || id!=='rspui:pingresult')return;
    const pending=pingEditors.get(player.id);
    if(!pending)return;
    pingEditors.delete(player.id);
    try {
        const result=JSON.parse(decodeURIComponent(message));
        if(typeof result.value==='string') {
            const value=normaliseString(result.value,pending.setting.options);
            if(!value && !pending.setting.options?.allowEmpty)player.sendMessage(tr(pending.setting.emptyTitle));
            else writeSetting(player,pending.setting,[...readSetting(player,pending.setting),value]);
        }
    }catch(error){console.warn(`[Ore ping editor] ${error}`);}
    finally{system.runTimeout(()=>{if(player.isValid)pending.back();},5);}
});
