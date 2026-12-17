import React from 'react';
import * as BookTitles from '~/models/book-titles';
import retry from './retry';
import urlFromSlug from './url-from-slug';

type TypeAndValue = {
    type: string;
    value: string;
};

export type Json =
    | boolean
    | string
    | number
    | null
    | Json[]
    | {[key: string]: Json};

export function transformData(data: Record<string, Json>) {
    Object.keys(data).forEach((prop) => {
        if (Array.isArray(data[prop])) {
            const arr = data[prop] as TypeAndValue[];
            const contentItem =
                arr.filter((e) => e.type === 'content').length === 1;

            if (contentItem) {
                data[prop] = {};
                arr.forEach((v) => {
                    (data[prop] as Record<string, string>)[v.type] = v.value;
                });
            } else {
                data[prop] = arr.map((item) => {
                    if (item.value) {
                        return item.value;
                    }
                    return item;
                });
            }
        }
    });

    return data;
}

export async function getUrlFor(initialSlug: string) {
    let apiUrl = urlFromSlug(initialSlug);

    // A little magic to handle book titles
    if (initialSlug.startsWith('books/') && initialSlug.length > 6) {
        const strippedSlug = initialSlug.substring(6);

        const bookList = await BookTitles.getBookTitles();
        const bookEntry = bookList.find(
            (e) => e.meta.slug === strippedSlug
        );

        if (bookEntry) {
            apiUrl = bookEntry.meta.detail_url;
        }
    }

    const qsChar = (/\?/).test(apiUrl) ? '&' : '?';
    const draftParams = new URLSearchParams(window.location.search).has('preview')
        ? `&draft=${Date.now()}`
        : '';

    return `${apiUrl}${qsChar}format=json${draftParams}`;
}

function camelCase(underscored: string) {
    return underscored.replace(/_+([a-z0-9])/g, (_, chr: string) =>
        chr.toUpperCase()
    );
}

export function camelCaseKeys(obj?: Json): Json | undefined {
    if (!(obj instanceof Object)) {
        return obj;
    }

    if (obj instanceof Array) {
        return obj.map((v) => camelCaseKeys(v)) as Json;
    }

    return Object.keys(obj).reduce((result, k) => {
        result[camelCase(k)] = camelCaseKeys(obj[k]) as Json;
        return result;
    }, {} as Record<string, Json>);
}

export async function fetchFromCMS(slug: string, preserveWrapping = false) {
    const apiUrl = await getUrlFor(slug);
    let data;

    // A network failure is retried, like cmsFetch does. That also keeps a
    // request that the browser aborts at page unload from being reported:
    // the retry timer never fires on a page that has gone.
    try {
        data = await retry(() => fetch(apiUrl)).then((response) => {
            if (response.status === 404) {
                return {error: new Error('page not found')};
            }

            return response.json();
        });
    } catch (err) {
        const failure = new Error(`Failed to fetch ${slug}: ${err}`);

        console.warn(failure.message);
        data = {error: failure};
    }

    data.slug = slug;
    return preserveWrapping || data.error ? data : transformData(data);
}

export function useTextFromSlug(slug: string) {
    const [text, setText] = React.useState<string | Error>();
    const [head, setHead] = React.useState<{
        title?: string | null;
        description?: string | null;
    }>();

    React.useEffect(() => {
        const url = urlFromSlug(slug);

        fetch(url)
            .then((r) => {
                if (r?.ok) {
                    r.text().then((pageHtml) => {
                        const parser = new window.DOMParser();
                        const newDoc = parser.parseFromString(
                            pageHtml,
                            'text/html'
                        );

                        setText(newDoc.body.innerHTML);
                        setHead({
                            title: newDoc.head.querySelector('title')
                                ?.textContent,
                            description: newDoc.head
                                .querySelector('[name="description"]')
                                ?.getAttribute('content')
                        });
                    });
                } else {
                    setText(
                        new Error(r?.statusText || `Failed to load ${slug}`)
                    );
                }
            })
            .catch((err) => setText(err));
    }, [slug]);

    return {head, text};
}

export function useDataFromPromise<T = Json>(
    promise: Promise<T> | null,
    defaultValue?: T
) {
    const [data, setData] = React.useState<T | null | undefined>(defaultValue);

    React.useEffect(() => {
        let cancelled = false;

        if (promise) {
            // Swallow rejections; a failed fetch reads the same as "no data"
            promise.then(
                (resolved) => {
                    if (!cancelled) {
                        setData(resolved);
                    }
                },
                () => {
                    if (!cancelled) {
                        setData(null);
                    }
                }
            );
        } else {
            setData(null);
        }

        return () => {
            cancelled = true;
        };
    }, [promise]);

    return data;
}

export function useDataFromSlug<T = Json>(
    slug: string | null,
    preserveWrapping = false
) {
    const promise = React.useMemo(
        () => (slug ? fetchFromCMS(slug, preserveWrapping) : null),
        [slug, preserveWrapping]
    );

    return useDataFromPromise<T>(promise);
}
