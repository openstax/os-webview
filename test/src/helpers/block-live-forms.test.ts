import blockLiveForms from '~/helpers/block-live-forms';

describe('block-live-forms', () => {
    const {submit} = HTMLFormElement.prototype;
    const nativeSubmit = jest.fn();
    const warn = jest.spyOn(console, 'warn').mockImplementation();

    beforeAll(() => {
        HTMLFormElement.prototype.submit = nativeSubmit;
        blockLiveForms();
    });
    beforeEach(() => jest.clearAllMocks());
    afterAll(() => {
        HTMLFormElement.prototype.submit = submit;
        warn.mockRestore();
    });

    function makeForm(action?: string) {
        const form = document.createElement('form');

        if (action !== undefined) {
            form.setAttribute('action', action);
        }
        // Pages stop some events before they bubble, which must not get past the guard
        form.addEventListener('submit', (event) => {
            event.stopPropagation();
            event.preventDefault();
        });
        document.body.append(form);
        return form;
    }

    it.each([
        'https://www2.openstax.org/l/218812/2022-06-14/zldbyb',
        'https://hooks.zapier.com/hooks/catch/1/2/',
        'https://openstax.org/apps/cms/api/errata/',
        'https://staging.openstax.org/apps/cms/api/errata/'
    ])('blocks %s', (action) => {
        const submitted = makeForm(action);
        const sentByScript = makeForm(action);

        submitted.requestSubmit();
        expect(submitted.getAttribute('action')).toBe('about:blank');

        sentByScript.submit();
        expect(sentByScript.getAttribute('action')).toBe('about:blank');
        expect(nativeSubmit).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining(action));
    });
    it.each([
        undefined,
        '/apps/cms/api/mail/send_mail',
        'about:blank',
        'https://dev.openstax.org/apps/cms/api/salesforce/form-test/renewal/',
        'https://test.salesforce.com/servlet/servlet.WebToLead'
    ])('leaves %s alone', (action) => {
        const form = makeForm(action);

        form.requestSubmit();
        form.submit();
        expect(form.getAttribute('action')).toBe(action ?? null);
        expect(warn).not.toHaveBeenCalled();
    });
});
