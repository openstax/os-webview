import React from 'react';
import usePageData from '~/helpers/use-page-data';
import useLanguageContext from '~/contexts/language';
import useAudienceConditions from '~/helpers/use-audience-conditions';
import {conditionSlugs, hasActiveCondition} from '~/helpers/conditions';
import {withAnswers} from '~/helpers/form-conditions';
import {formHeadingsSlug} from '~/components/form-header/form-header';

export type FormName = 'adoption' | 'interest';

// Each entry is a comma-separated group: any slug in a group, and every group
type Rule = {conditions: string[]; url: string};

type Routing = {
    default?: string | null;
    rules?: Array<Rule | null> | null;
} | null;

const FALLBACK = '/partners';
// One leading slash only: browsers read "//host" and "/\host" as another site,
// and drop tabs and newlines before deciding.
const SITE_PATH = /^\/(?![/\\])[^\\\t\r\n]*$/;

function matches(rule: Rule | null, active: string[]) {
    const groups = rule?.conditions;

    return Array.isArray(groups) && groups.length > 0 &&
        groups.every((group) => hasActiveCondition(conditionSlugs(group), active));
}

function ruleUrl(routing: Routing | undefined, active: string[]) {
    const rules = Array.isArray(routing?.rules) ? routing.rules : [];

    return rules.find((rule) => rule?.url && matches(rule, active))?.url;
}

function destinationFor(routing: Routing | undefined, active: string[]) {
    const url = ruleUrl(routing, active) || routing?.default;

    return url && SITE_PATH.test(url) ? url : FALLBACK;
}

// Loads its own copy of the form headings: InterestForm also renders on K12
// pages that have no FormHeader. Account conditions may still be loading at
// submit, but what the form answered is always known.
export function useFormDestination(form: FormName) {
    const {language} = useLanguageContext();
    const data = usePageData<Partial<Record<`${FormName}Next`, Routing>>>(formHeadingsSlug(language));
    const accountConditions = useAudienceConditions();
    const routing = data?.[`${form}Next`];

    return React.useCallback(
        (answered: string[]) => destinationFor(routing, withAnswers(accountConditions, answered)),
        [routing, accountConditions]
    );
}
