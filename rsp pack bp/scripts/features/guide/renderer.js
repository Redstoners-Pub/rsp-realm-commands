import { system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { getGuideCategories } from "./registry.js";
import "./categories/index.js";
import { getUiTheme } from "../../ui/theme.js";
import { openOreMenu } from "../../ui/ore_navigation.js";

import { articleLines, translateGuide, wrapGuide } from "./layout.js";

const tr = translate => ({ translate });

export function showGuide(player, firstJoin = false, retries = 10) {
    if (getUiTheme(player) === 'ore') {
        return openOreMenu(player, {screen:'guide',screenFor:view=>view.kind==='article'?'guide_article':'guide',pageSize:view=>view.kind==='article'?6:3,build:buildGuide,fallback:p=>showModernGuide(p,firstJoin,retries)}, [{kind:'root',firstJoin,offset:0}]);
    }
    return showModernGuide(player,firstJoin,retries);
}
function buildGuide(player, view) {
    const categories=getGuideCategories();
    const category=categories.find(c=>c.id===view.categoryId);
    const article=category?.pages.find(p=>p.id===view.pageId);
    const read=key=>({label:tr(key),readOnly:true,indicator:' '});
    const link=(key,next)=>({label:tr(key),action:{view:next}});
    if(article)return [tr(article.title),articleLines(player,article.lines).map(label=>({label,readOnly:true}))];
    if(category)return [tr(category.title),category.pages.map(p=>link(p.title,{kind:'article',categoryId:category.id,pageId:p.id})),wrapGuide(translateGuide(player,category.description),240,0.7)];
    const prefix=view.firstJoin?'rsp.guide.welcome':'rsp.guide';
    return [tr(prefix+'.title'),categories.map(c=>link(c.title,{kind:'category',categoryId:c.id})),wrapGuide(translateGuide(player,prefix+'.description'),240,0.7)];
}
async function showModernGuide(player, firstJoin = false, retries = 10) {
    try {
        let category;
        let page;
        while (player.isValid) {
            const categories = getGuideCategories();
            const form = new ActionFormData();
            if (page) {
                form.title(tr(page.title)).body({ rawtext: page.lines.flatMap((key, i) => [
                    ...(i ? [{ text: "\n\n" }] : []), tr(key)
                ]) }).button(tr("rsp.guide.back"));
            } else if (category) {
                form.title(tr(category.title)).body(tr(category.description));
                for (const entry of category.pages) form.button(tr(entry.title));
                form.button(tr("rsp.guide.back"));
            } else {
                form.title(tr(firstJoin ? "rsp.guide.welcome.title" : "rsp.guide.title"))
                    .body(tr(firstJoin ? "rsp.guide.welcome.description" : "rsp.guide.description"));
                for (const entry of categories) form.button(tr(entry.title));
                form.button(tr("rsp.guide.close"));
            }
            const response = await form.show(player);
            if (response.canceled) {
                if (firstJoin && !category && response.cancelationReason === "UserBusy" && retries > 0) {
                    system.runTimeout(() => showModernGuide(player, true, retries - 1), 20);
                }
                return;
            }
            if (page) page = undefined;
            else if (category) {
                page = category.pages[response.selection];
                if (!page) category = undefined;
            } else {
                category = categories[response.selection];
                if (!category) return;
                firstJoin = false;
            }
        }
    } catch (error) {
        console.warn(`[RSP Guide] ${error}`);
    }
}
