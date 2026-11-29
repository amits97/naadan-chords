import React, { useEffect } from "react";
import ReactGA from "react-ga4";

const MEASUREMENT_ID = "G-010SJNDMCP";

let lastTrackedPage;

export const initAnalytics = () =>
  ReactGA.initialize(MEASUREMENT_ID, {
    gtagOptions: { send_page_view: false },
  });

export const trackPageView = () => {
  const page = `${window.location.pathname}${window.location.search}`;

  if (page === lastTrackedPage) {
    return;
  }

  lastTrackedPage = page;
  // Helmet writes document.title in a requestAnimationFrame callback
  requestAnimationFrame(() =>
    ReactGA.send({ hitType: "pageview", page, title: document.title }),
  );
};

export const withPageView = (Page) => (props) => {
  useEffect(trackPageView);
  return <Page {...props} />;
};
