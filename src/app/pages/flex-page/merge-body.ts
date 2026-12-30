import {blockMap} from './block-map';
import {interpolateHtml, interpolateText, TagLookup} from '~/helpers/merge-tags';

type Field = {name: string; type: string; fields?: Field[]};
type BlockConfig = {field?: Field; fields?: Field[]};
type Obj = Record<string, unknown>;

const configs = Object.fromEntries(
    Object.entries(blockMap).map(([type, def]) => [type, def.config as unknown as BlockConfig])
);

// Where the renderer's field types don't say what gets rendered: quote text is
// typed long-text but drawn as HTML, and our FAQ block declares no fields.
const overrides: Record<string, BlockConfig> = {
    quote: {
        fields: (configs.quote.fields as Field[]).map(
            (field) => field.name === 'content' ? {...field, type: 'rich-text'} : field
        )
    },
    faq: {
        field: {name: 'value', type: 'list', fields: [
            {name: 'value', type: 'group', fields: [
                {name: 'question', type: 'rich-text'},
                {name: 'answer', type: 'rich-text'},
                {name: 'content', type: 'blocks'}
            ]}
        ]}
    }
};

// The helpers below return their input when nothing in it changed
function mapArray(value: unknown, map: (item: unknown) => unknown) {
    if (!Array.isArray(value)) {
        return value;
    }
    const result = value.map(map);

    return result.some((item, i) => item !== value[i]) ? result : value;
}

function patch(object: Obj, key: string, value: unknown) {
    return object[key] === value ? object : {...object, [key]: value};
}

function mapFields(value: unknown, fields: Field[], lookup: TagLookup) {
    if (!(value instanceof Object)) {
        return value;
    }
    return fields.reduce(
        (result, field) => field.name in result
            ? patch(result, field.name, mapField(result[field.name], field, lookup))
            : result,
        value as Obj
    );
}

// The table's empty message is the one config value that readers see
function mapConfigEntry(entry: unknown, lookup: TagLookup) {
    const {type, value} = entry as {type: string; value: unknown};

    return type === 'empty_message' && typeof value === 'string'
        ? patch(entry as Obj, 'value', interpolateText(value, lookup))
        : entry;
}

type Mapper = (value: unknown, field: Field, lookup: TagLookup) => unknown;

// Anything not listed (links, images, selects, raw html) is left alone
const mappers: Record<string, Mapper> = {
    'rich-text': (value, _, lookup) => typeof value === 'string' ? interpolateHtml(value, lookup) : value,
    // `id` fields are anchor targets
    text: (value, field, lookup) => typeof value === 'string' && field.name !== 'id'
        ? interpolateText(value, lookup)
        : value,
    blocks: (value, _, lookup) => mapArray(value, (block) => mapBlock(block, lookup)),
    list: (value, field, lookup) => mapArray(value, (item) => mapFields(item, field.fields as Field[], lookup)),
    group: (value, field, lookup) => mapFields(value, field.fields as Field[], lookup),
    configs: (value, _, lookup) => mapArray(value, (entry) => mapConfigEntry(entry, lookup))
};

function mapField(value: unknown, field: Field, lookup: TagLookup): unknown {
    return mappers[field.type]?.(value, field, lookup) ?? value;
}

function mapBlock(block: unknown, lookup: TagLookup): unknown {
    const {type, value} = block as {type: string; value: unknown};
    const config = overrides[type] ?? configs[type];

    if (!config) {
        return block;
    }
    return patch(
        block as Obj,
        'value',
        config.field ? mapField(value, config.field, lookup) : mapFields(value, config.fields ?? [], lookup)
    );
}

export default function mergeBody<T>(body: T, lookup: TagLookup): T {
    return mapArray(body, (block) => mapBlock(block, lookup)) as T;
}

export function tagsIn(body: unknown) {
    const found = new Set<string>();

    mergeBody(body, (name) => {
        found.add(name);
        return undefined;
    });
    return found;
}
