import { world, system, Player } from '@minecraft/server';
import { ActionFormData, ModalFormData, MessageFormData } from '@minecraft/server-ui';
import { openOreMenu } from '../../ui/ore_navigation.js';
import { getUiTheme } from '../../ui/theme.js';
const tr=(key,...args)=>({translate:'rsp.structures.'+key,...(args.length?{with:args.map(String)}:{})});
const name=id=>id.slice(id.indexOf(':')+1);
const ids=()=>world.structureManager.getWorldStructureIds().sort((a,b)=>a.localeCompare(b));
const manage=p=>p.hasTag('plot_admin');
const pending=new Map();
function mutate(p,id,remove=false){
    if(!manage(p)){p.sendMessage(tr('denied'));return false;}
    try {
        if(!ids().includes(id))throw new Error('Structure no longer exists');
        if(remove){world.structureManager.delete(id);console.warn(`[Structures] ${p.name} deleted ${id}`);p.sendMessage(tr('deleted',name(id)));}
        else {const {x,y,z}=p.location;const pos={x:Math.floor(x),y:Math.floor(y),z:Math.floor(z)};world.structureManager.place(id,p.dimension,pos);p.sendMessage(tr('loaded',name(id),pos.x,pos.y,pos.z));}
        return true;
    }catch(e){console.warn(`[Structures] ${e}`);p.sendMessage(tr('failed',name(id)));return false;}
}
const row=(label,action,extra={})=>({label,action,...extra});
const link=(label,view)=>row(label,{view});
const config={screen:'settings',build,fallback:modern};
function openSearch(p,back){
    const entry={back};pending.set(p.id,entry);
    try{p.runCommand('scriptevent rspui:structuresearch');}catch(e){pending.delete(p.id);back();return;}
    system.runTimeout(()=>{if(pending.get(p.id)===entry){pending.delete(p.id);if(p.isValid)back();}},20*300);
}
world.afterEvents.playerLeave.subscribe(({playerId})=>pending.delete(playerId));
system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity:p,message})=>{
    if(id!=='rspui:structuresearchresult'||!(p instanceof Player))return;
    const entry=pending.get(p.id);if(!entry)return;pending.delete(p.id);
    let query='';try{const value=JSON.parse(decodeURIComponent(message)).value;if(typeof value==='string')query=value.trim().toLowerCase().slice(0,128);}catch{}
    system.runTimeout(()=>{if(!p.isValid)return;if(!query)entry.back();else openOreMenu(p,config,[{kind:'root',offset:0},{kind:'results',query,offset:0}]);},5);
});
function build(p,v){
    if(v.kind==='detail')return [name(v.id),manage(p)?[row(tr('load'),{run:()=>{mutate(p,v.id);}}),link(tr('delete'),{kind:'confirm',id:v.id})]:[]];
    if(v.kind==='confirm')return [tr('confirm'),[row(tr('delete'),{run:()=>({back:mutate(p,v.id,true)?2:false})},{indicator:'§c×'}),row(tr('cancel'),{run:()=>({back:true})})]];
    const list=ids().filter(id=>!v.query||name(id).toLowerCase().includes(v.query));
    return [tr(v.kind==='results'?'results':'title'),[row(tr('search'),{edit:back=>openSearch(p,back)},{editor:true}),...list.map(id=>link(name(id),{kind:'detail',id}))]];
}
export function showStructures(p){if(getUiTheme(p)==='ore')openOreMenu(p,config);else void modern(p);}
async function modern(p){
    try{let query='',selected;
        while(p.isValid){
            if(selected){const f=new ActionFormData().title(name(selected)).body(selected);const allowed=manage(p);if(allowed)f.button(tr('load')).button(tr('delete'));f.button(tr('back'));const a=await f.show(p);if(a.canceled||!allowed||a.selection===2){selected=undefined;continue;}if(a.selection===0){mutate(p,selected);return;}if(a.selection===1){const c=await new MessageFormData().title(tr('confirm')).body(selected).button1(tr('delete')).button2(tr('cancel')).show(p);if(!c.canceled&&c.selection===0){mutate(p,selected,true);selected=undefined;}}continue;}
            const list=ids().filter(id=>!query||name(id).toLowerCase().includes(query));const f=new ActionFormData().title(tr(query?'results':'title')).button(tr('search'));for(const id of list)f.button(name(id));const a=await f.show(p);if(a.canceled)return;if(a.selection===0){const s=await new ModalFormData().title(tr('search')).textField(tr('name'),'').show(p);if(!s.canceled)query=String(s.formValues?.[0]??'').trim().toLowerCase();}else selected=list[a.selection-1];
        }
    }catch(e){console.warn(`[Structures] ${e}`);}
}
