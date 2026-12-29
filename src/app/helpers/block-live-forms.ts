// For `script/dev` only (see main.js). Most forms post to the same live Pardot and Zapier
// addresses in every environment, so a form submitted from localhost would be a real one.
const SAFE_HOSTS = ['localhost', 'dev.openstax.org', 'test.salesforce.com'];

function blockIfLive(form: HTMLFormElement) {
    const {protocol, hostname, href} = new URL(
        form.getAttribute('action') ?? '',
        window.location.href
    );

    if (protocol === 'about:' || SAFE_HOSTS.includes(hostname)) {
        return;
    }
    console.warn(`Development build: form not sent to ${href}`);
    form.setAttribute('action', 'about:blank');
}

export default function blockLiveForms() {
    const nativeSubmit = HTMLFormElement.prototype.submit;

    window.addEventListener(
        'submit',
        ({target}) => blockIfLive(target as HTMLFormElement),
        true
    );
    // submit() sends the form without firing a submit event
    HTMLFormElement.prototype.submit = function () {
        blockIfLive(this);
        Reflect.apply(nativeSubmit, this, []);
    };
}
