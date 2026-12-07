import ReactGA from "react-ga4";

const FLEXCHORDS_ORIGIN = "https://www.flexchords.com";

export const FLEXCHORDS_LOGO_URL = `${FLEXCHORDS_ORIGIN}/logo.svg`;

export const flexChordsUrl = (path, medium) =>
  `${FLEXCHORDS_ORIGIN}${path}?utm_source=naadanchords&utm_medium=${medium}&utm_campaign=promotion`;

export function trackFlexChordsClick(location, label) {
  window.gtag?.("event", "flex_chords_click", { location });
  ReactGA.event({
    category: "Outbound",
    action: "Click",
    label: `FlexChords ${label}`,
  });
}
