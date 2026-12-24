import React from 'react';
import './LazyExampleContent.css';

interface LazyExampleContentProps {
  widgetType?: string;
}

/**
 * Heavier content for the example plugin, loaded lazily via dynamic import.
 * Importing the CSS here ensures it travels with this chunk and
 * is injected only once the chunk is loaded.
 */
function LazyExampleContent({
  widgetType = 'unknown',
}: LazyExampleContentProps): React.ReactElement {
  return (
    <div className="dh-example-plugin-card">
      <h3 className="dh-example-plugin-card__title">Lazy-loaded content</h3>
      <p>
        This component and its styling were dynamically imported. The widget
        type is: <strong>{widgetType}</strong>
      </p>
    </div>
  );
}

export default LazyExampleContent;
