export function conditionSlugs(condition: string | undefined): string[] {
    if (typeof condition !== 'string') {
        return [];
    }
    return condition
        .split(',')
        .map((slug) => slug.trim())
        .filter((slug) => slug.length > 0);
}

export function hasActiveCondition(slugs: string[], activeConditions: string[] | undefined) {
    return slugs.some((slug) => activeConditions?.includes(slug));
}
