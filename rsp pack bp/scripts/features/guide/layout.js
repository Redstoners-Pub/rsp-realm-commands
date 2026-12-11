import { metrics } from './font_metrics.js';
import { translations } from './generated_translations.js';
export function translateGuide(player,key) {
    const available = Object.keys(translations);
    let locale = 'en_US';
    for (const candidate of [player.getDynamicProperty('bedrock_core:i18n_locale'),player.clientSystemInfo?.locale]) {
        if (typeof candidate !== 'string' || !candidate) continue;
        const match = available.includes(candidate) ? candidate : available.filter(l=>l.startsWith(candidate.split('_')[0]+'_')).sort()[0];
        if (match) { locale=match; break; }
    }
    return translations[locale]?.[key] ?? translations.en_US?.[key] ?? key;
}
// Formatting is carried across independently transported lines.
export function wrapGuide(text, budget=235, scale=0.85) {
    const lines=[]; let line='', width=0, colour='', styles='', bold=false;
    const prefix=()=>colour+styles;
    const flush=()=>{lines.push(line.trimEnd() || ' ');line=prefix();width=0;};
    const advance=c=>(metrics.glyphWidths[c.codePointAt(0)] ?? (c.codePointAt(0)>0x2fff?12:metrics.fallbackWidth))+(bold?metrics.boldOffset:0);
    const format=token=>{const c=token[1].toLowerCase();if(c==='r'){colour='';styles='';bold=false;}else if(c==='l'||c==='o'||c==='k'){if(!styles.includes(token))styles+=token;if(c==='l')bold=true;}else {colour=token;styles='';bold=false;}line+=token;};
    for(const word of text.replace(/\r/g,'').match(/\n|[^\S\n]+|[^\s]+/gu) ?? []) {
        if(word==='\n'){flush();continue;}
        if(/^\s+$/u.test(word)){if(width && width+advance(' ')*scale<=budget){line+=' ';width+=advance(' ')*scale;}continue;}
        const tokens=word.match(/§[^\n]|[\s\S]/gu) ?? [];
        let b=bold, w=0;
        for(const t of tokens){if(t.startsWith('§')&&t.length===2){const c=t[1].toLowerCase();if(c==='l')b=true;else if(c!=='o'&&c!=='k')b=false;}else w+=(metrics.glyphWidths[t.codePointAt(0)] ?? (t.codePointAt(0)>0x2fff?12:metrics.fallbackWidth))+(b?metrics.boldOffset:0);}
        if(width && (width+w*scale>budget || line.length+word.length>120))flush();
        for(const t of tokens){if(t.startsWith('§')&&t.length===2){if(line.length+t.length>120)flush();format(t);continue;}const a=advance(t)*scale;if(width && (width+a>budget||line.length+t.length>120))flush();line+=t;width+=a;}
    }
    if(width || !lines.length)flush();return lines;
}
export function articleLines(player,keys){
    const result=[];
    for(const key of keys){if(result.length && result.length%6!==0)result.push(' ');result.push(...wrapGuide(translateGuide(player,key)));}
    // Do not begin a page with a paragraph separator.
    for(let i=6;i<result.length;i+=6)if(result[i]===' ')result.splice(i,1);
    return result;
}
