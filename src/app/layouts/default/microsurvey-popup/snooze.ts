const STORAGE_KEY = 'renewal_popup_snoozed_until';
const DISMISSAL_MS = 21 * 24 * 60 * 60 * 1000;

// localStorage rather than a cookie: Safari expires script-set cookies after 7 days
export function isSnoozed() {
    try {
        return Number(localStorage.getItem(STORAGE_KEY)) > Date.now();
    } catch {
        return false;
    }
}

function snoozeUntil(time: number) {
    try {
        localStorage.setItem(STORAGE_KEY, time.toString());
    } catch {
        // Without storage the popup returns on the next page load
    }
}

export function snoozeForNow() {
    snoozeUntil(Date.now() + DISMISSAL_MS);
}

// School years roll over on July 1
export function snoozeForSchoolYear(baseYear: number) {
    snoozeUntil(new Date(baseYear + 1, 6, 1).getTime());
}
