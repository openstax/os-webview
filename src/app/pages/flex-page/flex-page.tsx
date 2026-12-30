import React from 'react';
import {useLocation} from 'react-router-dom';
import {LoadedPage} from '~/components/jsx-helpers/loader-page';
import useLayoutContext, {LayoutName} from '~/contexts/layout';
import {ContentBlockRoot, BlockData} from '@openstax/flex-page-renderer/ContentBlockRoot';
import {blockMap} from './block-map';
import usePortalContext, {SchoolData} from '~/contexts/portal';
import {assertNotNull} from '~/helpers/data';
import useAudienceConditions from '~/helpers/use-audience-conditions';
import LoadingPlaceholder from '~/components/loading-placeholder/loading-placeholder';
import useMergedBody from './use-merged-body';
import {formConditionsFromState, withAnswers} from '~/helpers/form-conditions';
import './flex-page.scss';

export type FlexPageData = {
    meta?: {type: string};
    layout?: [{type: LayoutName}?];
    body: BlockData<typeof blockMap>;
    schoolData: SchoolData | null;
};

export const isFlexPage = (
    data?: {meta?: FlexPageData['meta']}
): data is {meta: {type: 'pages.FlexPage' | 'pages.RootPage'}} =>
    typeof data?.meta?.type === 'string' &&
    ['pages.FlexPage', 'pages.RootPage'].includes(data.meta.type);

// `body` is null while merge tags wait for the visitor's details
function FlexPageBody({body, activeConditions}: {body: FlexPageData['body'] | null; activeConditions?: string[]}) {
    if (!body) {
        return <LoadingPlaceholder />;
    }
    return <ContentBlockRoot data={body} blocks={blockMap} activeConditions={activeConditions} />;
}

// The viewer's audience, plus what they just answered on a form
function useActiveConditions() {
    const audience = useAudienceConditions();
    const {state} = useLocation();

    return React.useMemo(() => {
        const answered = formConditionsFromState(state);

        return answered.length ? withAnswers(audience, answered) : audience;
    }, [audience, state]);
}

function warnAndUseDefault() {
    console.warn('No layout set for page');
    return 'default' as LayoutName;
}

export function LayoutUsingData({
    data,
    children
}: {
    data: FlexPageData;
    children: React.ReactNode;
}) {
    const {layoutParameters, setLayoutParameters} = useLayoutContext();
    const layoutName = data.layout?.[0]?.type || warnAndUseDefault();

    if (layoutParameters.name !== layoutName) {
        setLayoutParameters({
            data,
            name: layoutName
        });
        return null;
    }
    return children;
}

export default function FlexPage({data}: {data: FlexPageData}) {
    const ref = React.useRef<HTMLElement>(null);
    const {rewriteLinks} = usePortalContext();
    const activeConditions = useActiveConditions();
    const body = useMergedBody(data.body);

    // Blocks mount or change once the audience and merge tags are known, so rewrite again then
    React.useLayoutEffect(() => {
        rewriteLinks(assertNotNull(ref.current));
    }, [body, rewriteLinks, activeConditions]);

    return (
        <main className="flex-page page flex-structure-container" ref={ref}>
            <LoadedPage
                data={data}
                Child={FlexPageBody}
                doDocumentSetup
                noCamelCase={true}
                props={{activeConditions, body}}
            />
        </main>
    );
}
