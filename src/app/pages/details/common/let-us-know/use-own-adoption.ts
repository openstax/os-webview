import usePersonalization from '~/contexts/personalization';
import useDetailsContext from '~/pages/details/context';
import $ from '~/helpers/$';

// The visitor's own adoption of the book on this page. Undefined when they have
// none on record, and until sfapi answers.
export function useOwnAdoption() {
    const {data} = usePersonalization();
    const {salesforceAbbreviation, title} = useDetailsContext();
    const adoption = data?.adoption;

    // Salesforce lists the books by the name the CMS calls the abbreviation
    if (!adoption?.books.includes(salesforceAbbreviation) || $.isPolish(title)) {
        return undefined;
    }
    return {
        baseYear: adoption.base_year,
        confirmed: adoption.state === 'current'
    };
}

export function useOffersAssignable() {
    const {has} = usePersonalization();
    const {assignableBook} = useDetailsContext();

    return Boolean(assignableBook) && has('role:instructor') &&
        has('school:assignable') && !has('assignable:user');
}
