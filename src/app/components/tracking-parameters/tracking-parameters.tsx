import React from 'react';

export default function TrackingParameters({source='OS Web', url=window.location.href}) {
    return (
        <React.Fragment>
            <input type="hidden" name="application_source" value={source} />
            <input type="hidden" name="tracking_parameters" value={url} />
        </React.Fragment>
    );
}
