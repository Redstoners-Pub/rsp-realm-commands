import { ActionFormData } from '@minecraft/server-ui';
import { system } from '@minecraft/server';
import { registerSettingsCategory, tr, showSettings } from '../registry.js';
import { setUiTheme } from '../../ui/theme.js';
registerSettingsCategory({id:'appearance',title:'rsp.settings.appearance.title',settings:[{
    id:'theme',type:'action',title:'rsp.settings.appearance.theme',
    async open(player,back){
        const result=await new ActionFormData().title(tr('rsp.settings.appearance.theme'))
            .button(tr('rsp.settings.appearance.modern')).button(tr('rsp.settings.appearance.ore'))
            .button(tr('rsp.settings.back')).show(player);
        if(result.canceled)return;
        if(result.selection===2)return system.run(back);
        if(result.selection===0 || result.selection===1){setUiTheme(player,result.selection===0?'modern':'ore');system.run(()=>showSettings(player));}
    }
}]});
