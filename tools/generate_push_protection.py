"""Generate RSP entity overrides from Mojang's vanilla behaviour pack."""
import argparse
import copy
import json
import re
from pathlib import Path

KEY = 'minecraft:pushable_by_entity'
BLOCK = 'minecraft:pushable_by_block'
LEGACY = 'minecraft:pushable'
FILTER = {'test': 'has_tag', 'subject': 'other', 'value': 'rsp:no_entity_push'}
PRESET = {'filters': FILTER, 'push_mode': 'none'}
MIN_VERSION = (1, 26, 30)


def read(path):
    s = re.sub(r'"(?:\\.|[^"\\])*"|//[^\n]*|/\*[\s\S]*?\*/', lambda m: m[0] if m[0].startswith('"') else '', path.read_text(encoding='utf-8-sig'))
    s = re.sub(r'"(?:\\.|[^"\\])*"|,\s*(?=[}\]])', lambda m: m[0] if m[0].startswith('"') else '', s)
    return json.loads(s)


def protect(component):
    presets = component.setdefault('presets', [])
    if not presets:
        presets.append({'push_mode': 'default'})
    first = presets[0]
    if first.get('push_mode') == 'none' and set(first) <= {'filters', 'push_mode'}:
        original = first.get('filters')
        if not original or original == FILTER:
            return
        if set(original) == {'any_of'}:
            if FILTER not in original['any_of']:
                original['any_of'].append(copy.deepcopy(FILTER))
        else:
            first['filters'] = {'any_of': [original, copy.deepcopy(FILTER)]}
    else:
        presets.insert(0, copy.deepcopy(PRESET))


def patch(data):
    before = copy.deepcopy(data)
    entity = data.get('minecraft:entity', {})
    if entity.get('description', {}).get('identifier') == 'minecraft:player':
        return False
    groups = [entity.get('components', {}), *entity.get('component_groups', {}).values()]
    touched = False
    for group in groups:
        if LEGACY in group:
            legacy = group.pop(LEGACY)
            if legacy.get('is_pushable', True):
                group.setdefault(KEY, {})
            if legacy.get('is_pushable_by_piston', True):
                group.setdefault(BLOCK, {})
            touched = True
        if KEY in group:
            protect(group[KEY])
            touched = True
    if touched and tuple(map(int, data.get('format_version', '0.0.0').split('.'))) < MIN_VERSION:
        data['format_version'] = '.'.join(map(str, MIN_VERSION))
    return data != before


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('vanilla', type=Path, help='Mojang behaviour_pack/entities directory')
    parser.add_argument('--pack', type=Path, default=Path(__file__).resolve().parent.parent)
    args = parser.parse_args()
    if not args.vanilla.is_dir():
        parser.error('vanilla entities directory not found')
    dest = args.pack / 'entities'
    dest.mkdir(parents=True, exist_ok=True)
    def ident(data):
        return data.get('minecraft:entity', {}).get('description', {}).get('identifier')
    existing = {ident(read(p)): p for p in dest.rglob('*.json')}
    seen = set()
    count = 0
    for source in sorted(args.vanilla.rglob('*.json')) + list(existing.values()):
        data = read(source)
        name = ident(data)
        if not name or name in seen:
            continue
        seen.add(name)
        target = existing.get(name)
        if target is not None:
            data = read(target)
        else:
            target = dest / source.relative_to(args.vanilla)
            if target.exists():
                raise ValueError(f'Filename conflict: {target}')
        if patch(data):
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(json.dumps(data, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
            print(f'Patched {name}')
            count += 1
    print(f'Updated {count} entities.')


if __name__ == '__main__':
    main()
