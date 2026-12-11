import { system, world, Player } from '@minecraft/server';
const sessions = new Map();
const SIZE = 4;
const pageSize = (config, view) => config.pageSize?.(view) ?? SIZE;
const screenFor = (config, view) => config.screenFor?.(view) ?? config.screen;
let serial = 0;
export function openOreMenu(player, config, stack=[{kind:'root',offset:0}]) {
    try { page(player,stack,true,config); }
    catch(error) { sessions.delete(player.id); console.warn(`[Ore navigation] ${error}`); config.fallback(player); }
}
function page(player, stack, initial=false, config) {
    const view=stack[stack.length-1];
    const [title,entries,subtitle]=config.build(player,view);
    const size=pageSize(config,view);
    const offset=Math.max(0,Math.min(view.offset??0,Math.floor(Math.max(0,entries.length-1)/size)*size));
    stack=[...stack.slice(0,-1),{...view,offset}];
    const selected=entries.slice(offset,offset+size),token=String(++serial);
    const rows=selected.map(({action,label,toggle=false,on=false,editor=false,indicator,readOnly=false})=>({label,toggle,on,editor:editor || !!(action?.view && screenFor(config,action.view)!==screenFor(config,view)),indicator,readOnly}));
    const payload={pageNumber:Math.floor(offset/size)+1,pageCount:Math.max(1,Math.ceil(entries.length/size)),token,title,rows: view.kind==='article' && screenFor(config,view)==='guide_article' ? rows.map(({label})=>({label})) : rows,subtitle,screen:screenFor(config,view),prev:offset>0,next:offset+size<entries.length,back:stack.length>1};
    const session={token,stack,config,selected,prev:payload.prev,next:payload.next,ack:false};
    sessions.set(player.id,session);
    player.runCommand('scriptevent rspui:virtualpage '+encodeURIComponent(JSON.stringify(payload)));
    if(initial)system.runTimeout(()=>{if(sessions.get(player.id)===session && !session.ack){sessions.delete(player.id);config.fallback(player);}},40);
}
world.afterEvents.playerLeave.subscribe(({playerId})=>{sessions.delete(playerId);});
system.afterEvents.scriptEventReceive.subscribe(({id,sourceEntity:player,message})=>{
    if(!(player instanceof Player) || !['rspui:virtualselect','rspui:virtualack','rspui:virtualclose'].includes(id))return;
    const [token,choice] = message.split(':');
    const s = sessions.get(player.id);
    if(!s || s.token!==token)return;
    if(id==='rspui:virtualack'){s.ack=true;return;}
    if(id==='rspui:virtualclose'){sessions.delete(player.id);return;}
    if(!s.ack)return;
    try {
        const config=s.config, stack=s.stack, view=stack[stack.length-1];
        const size=pageSize(config,view);
        const navigate=next=>{
            if(screenFor(config,next[next.length-1])===screenFor(config,view))return page(player,next,false,config);
            sessions.delete(player.id);
            system.runTimeout(()=>{if(player.isValid && !sessions.has(player.id))openOreMenu(player,config,next);},5);
        };
        if(choice==='prev' && s.prev)return page(player,[...stack.slice(0,-1),{...view,offset:view.offset-size}],false,config);
        if(choice==='next' && s.next)return page(player,[...stack.slice(0,-1),{...view,offset:view.offset+size}],false,config);
        if(choice==='back' && stack.length>1)return navigate(stack.slice(0,-1));
        if(!/^[0-3]$/.test(choice))return;
        const entry=s.selected[Number(choice)];
        if(!entry || entry.readOnly)return;
        const action=entry.action;
        if(action.view)return navigate([...stack,{...action.view,offset:0}]);
        if(entry.editor){
            sessions.delete(player.id);
            const back=()=>page(player,stack,true,config);
            system.runTimeout(()=>{
                if(!player.isValid)return;
                try {
                    if(action.edit)Promise.resolve(action.edit(back)).catch(error=>{console.warn(`[Ore editor] ${error}`);back();});
                    else if(action.run()?.modern)config.fallback(player);
                }catch(error){console.warn(`[Ore editor] ${error}`);back();}
            },5);
            return;
        }
        const result=action.run?.();
        if(result?.view)return page(player,[...stack,{...result.view,offset:0}],false,config);
        if(result?.back && stack.length>1)return navigate(stack.slice(0,-Math.min(stack.length-1,typeof result.back==='number'?result.back:1)));
        return page(player,stack,false,config);
    }catch(error){console.warn(`[Ore navigation] ${error}`);}
});

