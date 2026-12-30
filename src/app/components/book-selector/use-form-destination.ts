import usePageData from '~/helpers/use-page-data';
import useLanguageContext from '~/contexts/language';
import useAudienceConditions from '~/helpers/use-audience-conditions';
import {conditionSlugs, hasActiveCondition} from '~/helpers/conditions';
import {formHeadingsSlug} from '~/components/form-header/form-header';

export type FormName = 'adoption' | 'interest';

type Routing = {
    default?: string | null;
    rules?: Array<{conditions: string; url: string}> | null;
} | null;

const FALLBACK = '/partners';
// One leading slash only: browsers read "//host" and "/\host" as another site,
// and drop tabs and newlines before deciding.
const SITE_PATH = /^\/(?![/\\])[^\\\t\r\n]*$/;

function ruleUrl(routing: Routing | undefined, activeConditions: string[] | undefined) {
    const rules = Array.isArray(routing?.rules) ? routing.rules : [];

    return rules.find((rule) => hasActiveCondition(conditionSlugs(rule?.conditions), activeConditions))?.url;
}

function destinationFor(routing: Routing | undefined, activeConditions: string[] | undefined) {
    const url = ruleUrl(routing, activeConditions) || routing?.default;

    return url && SITE_PATH.test(url) ? url : FALLBACK;
}

// Loads its own copy of the form headings: InterestForm also renders on K12
// pages that have no FormHeader.
export function useFormDestination(form: FormName) {
    const {language} = useLanguageContext();
    const data = usePageData<Partial<Record<`${FormName}Next`, Routing>>>(formHeadingsSlug(language));
    const activeConditions = useAudienceConditions();

    return destinationFor(data?.[`${form}Next`], activeConditions);
}
