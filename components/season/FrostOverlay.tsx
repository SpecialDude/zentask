import React from 'react';

/**
 * Full-viewport frost veil. Intensity comes from html.christmas-frost-N; the
 * thaw sweep plays when the hook marks html.season-thawing.
 */
const FrostOverlay: React.FC<{ level: number }> = ({ level }) => (
  <div className="season-frost" data-frost={level} aria-hidden="true">
    <div className="season-thaw" />
  </div>
);

export default FrostOverlay;
