/** @jsxImportSource @bedrock-core/ui */
import { Panel, Text, useExit, type JSX } from '@bedrock-core/ui';
import { Form, Input, Card, Divider, theme } from '@bedrock-core/ui/ore-styled';
import { system, type Player } from '@minecraft/server';

export default function StructureSearch(): JSX.Element {
    const exit = useExit();
    const finish = (player: Player, value?: string) => {
        exit();
        system.run(() => {
            if (player.isValid) player.runCommand('scriptevent rspui:structuresearchresult ' + encodeURIComponent(JSON.stringify({value})));
        });
    };
    return <Form onSubmit={({player, values}) => finish(player, String(values.term ?? ''))}
                 onCancel={({player}) => finish(player)}>
        <Panel width={300} height={150} padding={theme.tokens.spacing.md} gap={theme.tokens.spacing.md}
               flexDirection="column" background="textures/ui/dialog_background_opaque">
            <Card>
                <Text width={268}>{{translate:'rsp.structures.search'}}</Text>
                <Divider/>
                <Text width={268}>{{translate:'rsp.structures.name'}}</Text>
                <Input name="term" width={268} height={24} defaultValue="" />
                <Form.Button type="submit" width={268} height={24} justifyContent="center" alignItems="center">
                    <Text width={252} height={12} textAlign="center">{{translate:'rsp.structures.search'}}</Text>
                </Form.Button>
            </Card>
            <Form.Button type="exit" variant="primary" width={284} height={24} justifyContent="center" alignItems="center">
                <Text width={268} height={12} textAlign="center">{{translate:'rsp.settings.cancel'}}</Text>
            </Form.Button>
        </Panel>
    </Form>;
}
