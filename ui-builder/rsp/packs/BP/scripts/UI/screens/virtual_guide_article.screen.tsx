/** @jsxImportSource @bedrock-core/ui */
import { Container, Panel, Text, useState, useExit, type JSX } from '@bedrock-core/ui';
import { Button, Card, Divider, theme } from '@bedrock-core/ui/ore-styled';
import type { Player } from '@minecraft/server';
import { pages, listeners, type Page } from './virtual_settings.screen';

const initial: Page = { token:'', title:' ', rows:[], prev:false, next:false, back:false };
const pending = new Map<string,string>();
const { spacing } = theme.tokens;

export default function VirtualGuideArticle(): JSX.Element {
    const [page,setPage] = useState<Page>(initial);
    const exit = useExit();
    const send = (player:Player, choice:string) => {
        const current = pages.get(player.id);
        if (current?.token === page.token) player.runCommand(`scriptevent rspui:virtualselect ${current.token}:${choice}`);
    };
    return <Container virtual={true} title="RSP Guide" onOpen={({player})=>{
        const current=pages.get(player.id);
        if(!current){exit();return;}
        listeners.set(player.id,setPage);
        setPage(current);
        player.runCommand(`scriptevent rspui:virtualack ${current.token}`);
    }} onClose={({player})=>{
        const current=pages.get(player.id);
        const choice=pending.get(player.id);
        pending.delete(player.id);
        listeners.delete(player.id);
        pages.delete(player.id);
        if(current)player.runCommand(choice===undefined?`scriptevent rspui:virtualclose ${current.token}`:`scriptevent rspui:virtualselect ${current.token}:${choice}`);
    }}>
        <Panel width={300} padding={spacing.md} gap={spacing.md} flexDirection="column" background="textures/ui/dialog_background_opaque">
            <Card>
                <Panel width={268} height={14} flexDirection="row" alignItems="center" gap={4}><Text width={196} height={14} maxLength={96}>{page.title}</Text><Text width={68} height={14} scale={0.75} textAlign="right" maxLength={32}>{(page.pageCount ?? 1) > 1 ? `${page.pageNumber ?? 1} / ${page.pageCount}` : " "}</Text></Panel>
                <Divider/>
                <Panel width={268} height={100} flexDirection="column" gap={2}>
                    {[0,1,2,3,4,5].map(i=><Text key={i} width={268} height={14} scale={0.85} maxLength={128}>{page.rows[i]?.label ?? ' '}</Text>)}
                </Panel>
                <Panel flexDirection="row" gap={4}>
                    <Button width={87} enabled={page.prev} onPress={({player})=>{if(page.prev)send(player,'prev');}}><Text>‹</Text></Button>
                    <Button width={86} enabled={page.back} onPress={({player})=>{if(page.back){pending.set(player.id,'back');exit();}}}><Text width={76} textAlign="center">{{translate:'rsp.guide.back'}}</Text></Button>
                    <Button width={87} enabled={page.next} onPress={({player})=>{if(page.next)send(player,'next');}}><Text>›</Text></Button>
                </Panel>
            </Card>
            <Button onPress={exit}><Text>{{translate:'rsp.guide.close'}}</Text></Button>
        </Panel>
    </Container>;
}
