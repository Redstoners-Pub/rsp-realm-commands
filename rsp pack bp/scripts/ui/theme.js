const ORE = 'rsp:ui_theme:ore';
const CHEST = 'rsp:ui_theme:chest';
export function getUiTheme(player){return player.hasTag(ORE)?'ore':player.hasTag(CHEST)?'chest':'modern';}
export function setUiTheme(player,theme){
    if(!['modern','ore','chest'].includes(theme))throw new RangeError('Unknown UI theme');
    player.removeTag(ORE);player.removeTag(CHEST);
    if(theme==='ore')player.addTag(ORE);
    if(theme==='chest')player.addTag(CHEST);
}
