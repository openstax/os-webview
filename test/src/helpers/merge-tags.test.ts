import {describe, it, expect} from '@jest/globals';
import {interpolateHtml, interpolateText, lookupIn} from '~/helpers/merge-tags';

const lookup = lookupIn({
    name: 'Ann',
    school: 'Texas A&M',
    empty: '',
    script: '<script>alert(1)</script>',
    quote: '"\'><img src=x onerror=alert(1)>',
    tag: '{{name}}'
});

function parse(html: string) {
    const div = document.createElement('div');

    div.innerHTML = html;
    return div;
}

describe('merge tags', () => {
    it('fills values, fallbacks and blanks', () => {
        expect(interpolateText('{{name}}, {{ name | x }}', lookup)).toBe('Ann, Ann');
        expect(interpolateText('Hi {{empty|there}}{{missing}}{{constructor}}!', lookup)).toBe('Hi there!');
    });

    it('leaves plain text unescaped', () => {
        expect(interpolateText('at {{school}}', lookup)).toBe('at Texas A&M');
    });

    it('does not scan substituted values again', () => {
        expect(interpolateText('{{tag}}', lookup)).toBe('{{name}}');
        expect(interpolateHtml('<p>{{tag}}</p>', lookup)).toBe('<p>{{name}}</p>');
    });

    it.each(['script', 'quote'])('writes a %s value as text, never as markup', (tag) => {
        const result = parse(interpolateHtml(`<p title="t">{{${tag}}}</p>`, lookup));

        expect(result.querySelectorAll('*')).toHaveLength(1);
        expect(result.textContent).toBe(lookup(tag));
    });

    it('shows an ampersand once', () => {
        expect(parse(interpolateHtml('<p>{{school}}</p>', lookup)).textContent).toBe('Texas A&M');
    });

    it('reads entities in the tag and fallback', () => {
        const result = interpolateHtml('{{&nbsp;empty&nbsp;|&nbsp;you &amp; yours&nbsp;}}', lookup);

        expect(parse(result).textContent).toBe('you & yours');
    });

    it('leaves attributes and raw text elements alone', () => {
        const html = '<a href="/x?{{school}}">go</a><style>{{quote}}</style>'
            + '<noscript><p>{{quote}}</p></noscript><iframe>{{quote}}</iframe>';

        expect(interpolateHtml(html, lookup)).toBe(html);
    });

    it('returns markup without tags untouched', () => {
        expect(interpolateHtml('<br/>', lookup)).toBe('<br/>');
    });
});
