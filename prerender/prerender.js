import { success, failure, redirect, custom } from "./libs/response-lib";
import * as dynamoDbLib from "./libs/dynamodb-lib";

const axios = require("axios").default;
const { XMLParser } = require("fast-xml-parser");

function lessThanOneDayAgo(date) {
  date = parseInt(date);
  const DAY = 1000 * 60 * 60 * 24;
  const aDayAgo = Date.now() - DAY;
  return date > aDayAgo;
}

async function dynamoDbCache(targetUrl) {
  const params = {
    TableName: "NaadanChordsPrerender",
    Key: {
      url: targetUrl,
    },
  };

  try {
    let result = await dynamoDbLib.call("get", params);
    if (result.Item) {
      if (lessThanOneDayAgo(result.Item.timestamp)) {
        // Return cache only if fresh
        return result.Item.html;
      }
    }
  } catch (e) {
    // Do nothing for now
  }
}

async function writeDynamoDbCache(url, html) {
  const params = {
    TableName: "NaadanChordsPrerender",
    Item: {
      url: url,
      html: html,
      timestamp: Date.now(),
    },
  };

  try {
    await dynamoDbLib.call("put", params);
    return params.Item;
  } catch (e) {
    // Do nothing for now
  }
}

function trimUrl(targetUrl) {
  //Remove query parameters
  let cleanUrl = targetUrl.split("?")[0];

  //Remove trailing slashes
  return cleanUrl.replace(/\/$/, "");
}

const VIEWPORT = {
  deviceScaleFactor: 1,
  hasTouch: false,
  height: 1080,
  isLandscape: true,
  isMobile: false,
  width: 1920,
};

// ESM-only packages: Lambda's Node runtime cannot require() them
async function launchBrowser() {
  const [{ default: chromium }, { default: puppeteer }] = await Promise.all([
    import("@sparticuz/chromium"),
    import("puppeteer-core"),
  ]);

  return puppeteer.launch({
    args: chromium.args,
    defaultViewport: VIEWPORT,
    executablePath: await chromium.executablePath(),
    headless: "shell",
  });
}

const AD_HOSTS = [
  "googlesyndication.com",
  "doubleclick.net",
  "googleadservices.com",
  "adtrafficquality.google",
];

const isAdRequest = (requestUrl) => {
  const { hostname } = new URL(requestUrl);
  return AD_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
};

async function blockAds(page) {
  await page.setRequestInterception(true);
  page.on("request", (request) =>
    isAdRequest(request.url()) ? request.abort() : request.continue()
  );
}

const HOSTNAME = "https://www.naadanchords.com";
const API_URL = "https://api.naadanchords.com";
const NOT_FOUND_URL = `${HOSTNAME}/page/not/found`;
const NOT_FOUND_CACHE_KEY = "not-found";
const ALLOWED_HOSTNAMES = [
  "www.naadanchords.com",
  "naadanchords.com",
  "www.nadanchords.com",
  "nadanchords.com",
];
const ALLOWED_TAB_NAMES = ["chords", "tabs", "video"];
const SLUG_PATH = /^\/([a-z0-9-]{3,200})$/;
const SITEMAP_TTL = 5 * 60 * 1000;
const API_TIMEOUT = 5000;

let sitemap = { urls: [], fetchedAt: 0 };

async function getSitemapUrls() {
  if (Date.now() - sitemap.fetchedAt < SITEMAP_TTL) {
    return sitemap.urls;
  }

  const { data } = await axios.get(`${HOSTNAME}/sitemap.xml`);
  const urls = new XMLParser().parse(data).urlset.url.map((item) => item.loc);
  sitemap = { urls, fetchedAt: Date.now() };
  return urls;
}

const findSitemapUrl = (sitemapUrls, url) =>
  sitemapUrls.find((loc) => loc === url || loc === `${url}/`);

const withTab = (url, tabName) => {
  const urlWithTab = new URL(url);
  if (tabName) {
    urlWithTab.searchParams.append("tab", tabName);
  }
  return urlWithTab.href;
};

export async function findRedirectUrl(sitemapUrls, targetUrl) {
  const [, slug] = new URL(targetUrl).pathname.match(SLUG_PATH) ?? [];
  if (!slug) {
    return undefined;
  }

  try {
    const { data } = await axios.get(
      `${API_URL}/posts/${encodeURIComponent(slug)}`,
      { timeout: API_TIMEOUT },
    );
    return findSitemapUrl(sitemapUrls, `${HOSTNAME}/${data.postId}`);
  } catch (e) {
    return undefined;
  }
}

async function renderPage(url) {
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    await blockAds(page);
    await page.goto(url, { waitUntil: "networkidle2" });

    await page.evaluate(() => {
      const script = document.createElement("script");
      script.innerHTML = "window.isPrerendered = true;";
      document.head.prepend(script);
    });

    await page.evaluate(() => {
      document.querySelectorAll("script").forEach((element) => {
        if (element.src.includes("googlesyndication")) {
          element.remove();
        }
      });
    });

    await page.evaluate((selector) => {
      document.querySelectorAll(selector).forEach((element) => element.remove());
    }, ".ad, .google-auto-placed");

    const readMeta = (name) =>
      page
        .$eval(`head > meta[name='${name}']`, (element) => element.content)
        .catch(() => undefined);

    return {
      html: await page.content(),
      status: await readMeta("prerender-status-code"),
      location: await readMeta("prerender-header"),
    };
  } finally {
    await browser.close();
  }
}

async function notFoundResponse() {
  let html = await dynamoDbCache(NOT_FOUND_CACHE_KEY);

  if (!html) {
    ({ html } = await renderPage(NOT_FOUND_URL));
    await writeDynamoDbCache(NOT_FOUND_CACHE_KEY, html);
  }

  return custom(404, html);
}

async function pageResponse(url) {
  const { html, status, location } = await renderPage(url);

  if (status === "301" && location) {
    return redirect(location);
  }
  if (status === "501") {
    return custom(404, html);
  }
  if (status && status !== "301") {
    return custom(parseInt(status), html);
  }

  await writeDynamoDbCache(url, html);
  return success(html);
}

export async function handler(event) {
  const rawUrl = event.queryStringParameters?.url;
  if (!rawUrl) {
    return failure("No query parameter given!");
  }

  const targetUrl = trimUrl(rawUrl);
  const parsedUrl = new URL(targetUrl);
  if (!ALLOWED_HOSTNAMES.includes(parsedUrl.hostname)) {
    return failure("Invalid URL!");
  }

  const rawTabParam = new URL(rawUrl).searchParams.get("tab");
  const tabName = ALLOWED_TAB_NAMES.find((name) => name === rawTabParam);

  const cachedHtml = await dynamoDbCache(withTab(targetUrl, tabName));
  if (cachedHtml) {
    return success(cachedHtml);
  }

  try {
    const sitemapUrls = await getSitemapUrls();
    const sitemapUrl = findSitemapUrl(sitemapUrls, targetUrl);

    if (sitemapUrl) {
      return await pageResponse(withTab(sitemapUrl, tabName));
    }

    const redirectUrl = await findRedirectUrl(sitemapUrls, targetUrl);
    if (redirectUrl) {
      return redirect(withTab(redirectUrl, tabName));
    }

    return await notFoundResponse();
  } catch (e) {
    return failure(e);
  }
}
