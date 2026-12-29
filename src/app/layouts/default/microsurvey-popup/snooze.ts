const STORAGE_KEY = 'renewal_popup_snoozed_until';
const DISMISSAL_MS = 21 * 24 * 60 * 60 * 1000;

function storageKey(uuid: string) {
    return `${STORAGE_KEY}:${uuid}`;
}

// localStorage rather than a cookie: Safari expires script-set cookies after 7 days
export function isSnoozed(uuid: string) {
    try {
        return Number(localStorage.getItem(storageKey(uuid))) > Date.now();
    } catch {
        return false;
    }
}

function snoozeUntil(uuid: string, time: number) {
    try {
        localStorage.setItem(storageKey(uuid), time.toString());
    } catch {
        // Without storage the popup returns on the next page load
    }
}

export function snoozeForNow(uuid: string) {
    snoozeUntil(uuid, Date.now() + DISMISSAL_MS);
}

// School years roll over on July 1
export function snoozeForSchoolYear(uuid: string, baseYear: number) {
    snoozeUntil(uuid, new Date(baseYear + 1, 6, 1).getTime());
}
