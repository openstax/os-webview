import React from 'react';
import {useLocation} from 'react-router-dom';
import useUserContext from '~/contexts/user';
import settings from '~/helpers/window-settings';
import adoptionJson from '~/helpers/adoption-json';
import {captureEvent} from '~/helpers/posthog';
import useFormTarget from '~/components/form-target/form-target';
import RenewalFields from '~/components/renewal-fields/renewal-fields';
import {PutAway} from '../shared';
import {snoozeForNow, snoozeForSchoolYear} from './snooze';
import {useRenewalDue, type RenewalBook, type RenewalOffer} from './use-renewal-offer';

const FORM_TARGET = 'renewal-popup-target';
// Marks this popup's views, clicks and Salesforce adoptions apart from the full form's
const CHANNEL = 'popup-one-tap';
const MAX_BOOKS = 3;
const MAX_STUDENTS = 999;

type Counts = Record<string, number | null>;

export function isFormPage(pathname: string) {
    return pathname === '/renewal-form' || pathname === '/adoption';
}

function BookRow({book, count, setCount, readOnly}: {
    book: RenewalBook;
    count: number | null;
    setCount: (name: string, count: number | null) => void;
    readOnly: boolean;
}) {
    return (
        <div className="renewal-book">
            {book.coverUrl && <img src={book.coverUrl} alt="" />}
            <label>
                <strong>{book.title}</strong>
                <span>
                    <input
                        type="number"
                        min="0"
                        max={Math.max(MAX_STUDENTS, book.students ?? 0)}
                        value={count ?? ''}
                        readOnly={readOnly}
                        onChange={({currentTarget}) =>
                            setCount(
                                book.name,
                                currentTarget.value === '' ? null : Number(currentTarget.value)
                            )
                        }
                    />
                    {' '}students per semester
                </span>
            </label>
        </div>
    );
}

function RenewalForm({offer, submitting, onSubmit}: {
    offer: RenewalOffer;
    submitting: boolean;
    onSubmit: (counts: Counts) => void;
}) {
    const {userStatus} = useUserContext();
    const {pathname} = useLocation();
    const {books, baseYear, uuid} = offer;
    const [counts, setCounts] = React.useState<Counts>(() =>
        Object.fromEntries(books.map((b) => [b.name, b.students]))
    );
    const yesLabel = `Yes, still using ${books.length > 1 ? 'them' : 'it'}`;
    const setCount = React.useCallback(
        (name: string, count: number | null) =>
            setCounts((prev) => ({...prev, [name]: count})),
        []
    );

    return (
        <form
            action={settings().renewalEndpoint}
            method="post"
            target={FORM_TARGET}
            onSubmit={() => onSubmit(counts)}
        >
            <RenewalFields
                email={userStatus.email}
                uuid={uuid}
                source="popup"
                trackingUrl={`${window.location.origin}${pathname}?from=${CHANNEL}`}
                books={books.map(({name}) => name)}
            />
            <input
                type="hidden"
                name="adoption_json"
                value={adoptionJson(books.map(({name}) => ({
                    value: name,
                    students: counts[name],
                    baseYear
                })))}
            />
            <input type="hidden" name="first_name" value={userStatus.firstName} />
            <input type="hidden" name="last_name" value={userStatus.lastName} />
            <input type="hidden" name="school" value={userStatus.school} />
            {books.map((book) => (
                <BookRow
                    key={book.name}
                    book={book}
                    count={counts[book.name]}
                    setCount={setCount}
                    readOnly={submitting}
                />
            ))}
            <button type="submit" disabled={submitting} data-nudge-action="confirmed">
                {submitting ? 'Sending...' : yesLabel}
            </button>
        </form>
    );
}

function ThankYou({name, counts}: {name?: string; counts: Counts}) {
    const values = Object.values(counts);
    // Classes can overlap between books, so only a single book gives an honest student total
    const impact =
        values.length === 1 && values[0]
            ? `About ${values[0]} students each semester start class with a free textbook because of you.`
            : 'Your students start class with free textbooks because of you.';

    return (
        <div role="status">
            <h2>Thank you, {name}!</h2>
            <p>{impact}</p>
        </div>
    );
}

function OtherAnswers({offer: {uuid, baseYear}, oneTap, onDone}: {
    offer: RenewalOffer;
    oneTap: boolean;
    onDone: () => void;
}) {
    const {pathname} = useLocation();
    const returnTo = encodeURIComponent(`${window.location.origin}${pathname}`);
    const formHref = `/renewal-form?from=popup&year=${baseYear}&returnTo=${returnTo}`;
    const notThisYear = React.useCallback(() => {
        snoozeForSchoolYear(uuid, baseYear);
        onDone();
    }, [uuid, baseYear, onDone]);

    return (
        <div className="other-answers">
            <a
                className={oneTap ? undefined : 'btn'}
                href={formHref}
                onClick={() => snoozeForNow(uuid)}
                data-nudge-action="interacted"
            >
                {oneTap ? 'Something changed' : 'Yes, update my books'}
            </a>
            <button
                type="button"
                className="text-button"
                onClick={notThisYear}
                data-nudge-action="not-this-year"
            >
                Not this year
            </button>
        </div>
    );
}

// The popup reports every book as English, so other editions need the full form
function isEnglishOnly({languages}: RenewalBook) {
    return languages.every((language) => language === 'English');
}

function canAnswerInPopup(books: RenewalBook[], email?: string) {
    return (
        books.length > 0 &&
        books.length <= MAX_BOOKS &&
        books.every(isEnglishOnly) &&
        Boolean(email)
    );
}

function Question({offer, submitting, onSubmit, onDone}: {
    offer: RenewalOffer;
    submitting: boolean;
    onSubmit: (counts: Counts) => void;
    onDone: () => void;
}) {
    const {userStatus} = useUserContext();
    const {books} = offer;
    const oneTap = canAnswerInPopup(books, userStatus.email);
    const subject = books.length === 1 ? books[0].title : 'OpenStax';

    return (
        <React.Fragment>
            <h2>Hi, {userStatus.firstName}! Still teaching with {subject} this year?</h2>
            <p>Our books are free, so hearing from you is how we fund the next one.</p>
            {oneTap && (
                <RenewalForm offer={offer} submitting={submitting} onSubmit={onSubmit} />
            )}
            {!submitting && (
                <OtherAnswers offer={offer} oneTap={oneTap} onDone={onDone} />
            )}
        </React.Fragment>
    );
}

function useSubmission({uuid, baseYear, books}: RenewalOffer) {
    const bookCount = books.length;
    const [posted, setPosted] = React.useState<Counts>();
    // Must keep its identity: a new one would remount the iframe being posted to
    const afterSubmit = React.useCallback(
        () => {
            captureEvent('renewal_submitted', {'book_count': bookCount});
            snoozeForSchoolYear(uuid, baseYear);
        },
        [uuid, baseYear, bookCount]
    );
    const {onSubmit: startSubmit, submitting, FormTarget} = useFormTarget(afterSubmit);
    const onSubmit = React.useCallback(
        (counts: Counts) => {
            setPosted(counts);
            startSubmit();
        },
        [startSubmit]
    );

    return {onSubmit, submitting, FormTarget, sentCounts: submitting ? undefined : posted};
}

// The queue holds on to an offer, so check that it still fits whoever is logged in now
function useOfferExpired(offer: RenewalOffer, sent: boolean) {
    const {uuid} = useUserContext();
    const {pathname} = useLocation();
    const due = useRenewalDue();

    return uuid !== offer.uuid || isFormPage(pathname) || !(due || sent);
}

export default function RenewalContent({offer, onDone}: {
    offer: RenewalOffer;
    onDone: () => void;
}) {
    const {userStatus} = useUserContext();
    const {onSubmit, submitting, FormTarget, sentCounts} = useSubmission(offer);
    const expired = useOfferExpired(offer, Boolean(sentCounts));
    const [dismissed, setDismissed] = React.useState(false);
    const closed = dismissed || expired;
    const dismiss = React.useCallback(() => {
        if (!sentCounts) {
            snoozeForNow(offer.uuid);
        }
        setDismissed(true);
    }, [sentCounts, offer.uuid]);

    // Unmounting the iframe can cancel the post, so a popup closed while sending only hides
    React.useEffect(() => {
        if (closed && !submitting) {
            onDone();
        }
    }, [closed, submitting, onDone]);

    return (
        <div
            className="microsurvey-content"
            hidden={closed}
            data-analytics-view
            data-analytics-nudge="adoption"
            data-nudge-placement={CHANNEL}
        >
            <PutAway onClick={dismiss} />
            <FormTarget id={FORM_TARGET} />
            {sentCounts ? (
                <ThankYou name={userStatus.firstName} counts={sentCounts} />
            ) : (
                <Question
                    offer={offer}
                    submitting={submitting}
                    onSubmit={onSubmit}
                    onDone={onDone}
                />
            )}
        </div>
    );
}
