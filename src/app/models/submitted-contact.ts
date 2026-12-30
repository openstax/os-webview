/* eslint-disable camelcase */
// What the visitor just typed into a form, for merge tags on the next page.
// Memory only: names must not reach router state, storage or analytics.
export type SubmittedContact = {
    first_name?: string;
    last_name?: string;
    school?: string;
};

let submitted: SubmittedContact = {};

function read(data: FormData, name: string) {
    const value = data.get(name);

    return typeof value === 'string' ? value.trim() : '';
}

export function rememberSubmittedContact(form: HTMLFormElement) {
    const data = new FormData(form);

    submitted = {
        first_name: read(data, 'first_name'),
        last_name: read(data, 'last_name'),
        school: read(data, 'school')
    };
}

export function getSubmittedContact() {
    return submitted;
}

export function forgetSubmittedContact() {
    submitted = {};
}
