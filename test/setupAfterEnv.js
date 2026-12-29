import {resetRoutes, takeUnmatched} from './helpers/fetch-mocker';

// eslint-disable-next-line no-undef
afterEach(() => {
    resetRoutes();
    const urls = takeUnmatched();

    if (urls.length > 0) {
        throw new Error(`No fetch route matches:\n${urls.join('\n')}`);
    }
});
