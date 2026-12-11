/** @jsxImportSource @bedrock-core/ui */
import { Container, Panel, Text, useState, useExit, type JSX } from '@bedrock-core/ui';
import { Button, Card, Divider, theme } from '@bedrock-core/ui/ore-styled';
import type { Player } from '@minecraft/server';
import {i18n} from "../../i18n";
type Label = string | {translate:string};
interface Row { label:Label; toggle:boolean; on:boolean; editor:boolean; indicator?:string; readOnly?:boolean }
export interface Page { pageNumber?:number; pageCount?:number; subtitle?:string[]; screen?:string; token:string; title:Label; rows:Row[]; prev:boolean; next:boolean; back:boolean }
import { pages, listeners } from "./virtual_settings.screen";
const pending = new Map<string,string>();
const blank:Row={label:' ',toggle:false,on:false,editor:false};
const initial:Page={token:'',title:{translate:'rsp.settings.title'},rows:[],prev:false,next:false,back:false};
const {spacing}=theme.tokens;
export default function VirtualGuide(): JSX.Element {
    const [page,setPage]=useState<Page>(initial);
    const [indicators, setIndicators] = useState({
        on: "",
        off: ""
    });
    const exit=useExit();
    const send=(player:Player,choice:string)=>{
        const current=pages.get(player.id);
        if(!current || current.token!==page.token)return;
        player.runCommand(`scriptevent rspui:virtualselect ${current.token}:${choice}`);
    };
    return <Container virtual={true} title="RSP Guide" onOpen={({ player }) => {
        const current = pages.get(player.id);

        if (!current) {
            exit();
            return;
        }

        const translation = i18n.forPlayer(player);

        setIndicators({
            on: "§a" + translation.display({
                translate: "rsp.settings.state.on"
            }),
            off: "§c" + translation.display({
                translate: "rsp.settings.state.off"
            })
        });

        listeners.set(player.id, setPage);
        setPage(current);

        player.runCommand(
            `scriptevent rspui:virtualack ${current.token}`
        );
    }} onClose={({player})=>{
        const current=pages.get(player.id);
        const choice=pending.get(player.id);
        pending.delete(player.id);listeners.delete(player.id);pages.delete(player.id);
        if(current)player.runCommand(choice===undefined?`scriptevent rspui:virtualclose ${current.token}`:`scriptevent rspui:virtualselect ${current.token}:${choice}`);
    }}>
        <Panel width={300} padding={spacing.md} gap={spacing.md} flexDirection="column" background="textures/ui/dialog_background_opaque">
            <Card><Panel width={268} height={14} flexDirection="row" alignItems="center" gap={4}><Text width={196} height={14} maxLength={96}>
                {page.title}
            </Text><Text width={68} height={14} scale={0.75} textAlign="right" maxLength={32}>{(page.pageCount ?? 1) > 1 ? `${page.pageNumber ?? 1} / ${page.pageCount}` : " "}</Text></Panel><Divider/>
                <Panel width={268} height={22} flexDirection="column" gap={0}>
                    {[0,1].map(i=><Text key={i} width={268} height={11} scale={0.7} maxLength={128}>{page.subtitle?.[i] ?? ' '}</Text>)}
                </Panel>
                {[0, 1, 2].map(i => {
                    const row = page.rows[i] ?? blank;

                    return (
                        <Panel key={i} width={268} height={22}>
                            <Button
                                width={268}
                                height={22}
                                enabled={i < page.rows.length && !row.readOnly}
                                onPress={({ player }) => {
                                    if (!page.rows[i] || row.readOnly) return;

                                    if (row.editor) {
                                        pending.set(player.id, String(i));
                                        exit();
                                    } else {
                                        send(player, String(i));
                                    }
                                }}
                            />

                            <Panel
                                position="absolute"
                                left={8}
                                top={2}
                                width={252}
                                height={18}
                                flexDirection="row"
                                alignItems="center"
                                gap={4}
                                zIndex={100}
                            >
                                <Text width={210} height={18} scale={0.7} wordBreak="break-word" maxLength={128}>
                                    {row.label}
                                </Text>

                                <Text
                                    width={38}
                                    height={12}
                                    maxLength={32}
                                    textAlign="right"
                                >
                                    {!page.rows[i]
                                        ? " "
                                        : row.toggle
                                            ? row.on
                                                ? indicators.on
                                                : indicators.off
                                            : (row.indicator ?? "›")}
                                </Text>
                            </Panel>
                        </Panel>
                    );
                })}
                <Panel flexDirection="row" gap={4}>
                    <Button width={87} enabled={page.prev} onPress={({player})=>{if(page.prev)send(player,'prev');}}><Text>‹</Text></Button>
                    <Button width={86} enabled={page.back} onPress={({player})=>{if(page.back)send(player,'back');}}><Text width={76} textAlign="center">
                        {{translate: 'rsp.guide.back'}}
                    </Text></Button>
                    <Button width={87} enabled={page.next} onPress={({player})=>{if(page.next)send(player,'next');}}><Text>›</Text></Button>
                </Panel>
            </Card>
            <Button onPress={exit}><Text>{{translate:'rsp.guide.close'}}</Text></Button>
        </Panel>
    </Container>;
}
