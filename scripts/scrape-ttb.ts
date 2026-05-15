import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Locator, type Page, type Response } from "playwright";

const SOURCE_URL = "https://ttb.utoronto.ca/";
const DEFAULT_FACULTY_DIVISION = "Faculty of Arts and Science";
const DEFAULT_ACADEMIC_SESSION = "Fall-Winter 2026-2027";
const DISCOVERY_STRINGS = ["LEC", "ABP", "MP", "Faculty of Arts and Science"] as const;

type ResponseSummary = {
  url: string;
  method: string;
  status: number;
  contentType: string;
  topLevelKeys: string[];
  matchedStrings: string[];
  requestPostData?: string;
  requestPostDataJson?: unknown;
  jsonParseError?: string;
  requestPostDataParseError?: string;
};

type CandidateResponse = ResponseSummary & {
  json: unknown;
};

type ScraperConfig = {
  timestamp: string;
  outputDir: string;
  rawNetworkPath: string;
  summaryPath: string;
  searchScreenshotPath: string;
  errorScreenshotPath: string;
  facultyDivision: string;
  academicSession: string;
  headless: boolean;
  slowMo: number;
};

function buildConfig(): ScraperConfig {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputDir = path.join(process.cwd(), "data", "scrapes");

  return {
    timestamp,
    outputDir,
    rawNetworkPath: path.join(outputDir, `raw-network-${timestamp}.json`),
    summaryPath: path.join(outputDir, `debug-network-summary-${timestamp}.json`),
    searchScreenshotPath: path.join(outputDir, `debug-search-results-${timestamp}.png`),
    errorScreenshotPath: path.join(outputDir, `debug-error-${timestamp}.png`),
    facultyDivision: process.env.TTB_FACULTY_DIVISION ?? DEFAULT_FACULTY_DIVISION,
    academicSession: process.env.TTB_ACADEMIC_SESSION ?? DEFAULT_ACADEMIC_SESSION,
    headless: parseBoolean(process.env.SCRAPER_HEADLESS, false),
    slowMo: parseInteger(process.env.SCRAPER_SLOWMO_MS, 150)
  };
}

function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) {
    return defaultValue;
  }

  return ["1", "true", "yes", "y"].includes(value.trim().toLowerCase());
}

function parseInteger(value: string | undefined, defaultValue: number): number {
  if (value === undefined) {
    return defaultValue;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : defaultValue;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isJsonContentType(contentType: string): boolean {
  return contentType.toLowerCase().includes("json");
}

function getTopLevelKeys(json: unknown): string[] {
  if (Array.isArray(json)) {
    return [`[array length=${json.length}]`];
  }

  if (json !== null && typeof json === "object") {
    return Object.keys(json as Record<string, unknown>).slice(0, 50);
  }

  return [];
}

function getMatchedStrings(json: unknown): string[] {
  const serialized = JSON.stringify(json);

  return DISCOVERY_STRINGS.filter((needle) => serialized.includes(needle));
}

function getRequestPostData(response: Response): {
  requestPostData?: string;
  requestPostDataJson?: unknown;
  requestPostDataParseError?: string;
} {
  const requestPostData = response.request().postData() ?? undefined;

  if (!requestPostData) {
    return {};
  }

  try {
    return {
      requestPostData,
      requestPostDataJson: JSON.parse(requestPostData) as unknown
    };
  } catch (error) {
    return {
      requestPostData,
      requestPostDataParseError: toErrorMessage(error)
    };
  }
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function inspectResponse(
  response: Response,
  summaries: ResponseSummary[],
  candidates: CandidateResponse[]
): Promise<void> {
  const contentType = response.headers()["content-type"] ?? "";
  const requestPostData = getRequestPostData(response);
  const summary: ResponseSummary = {
    url: response.url(),
    method: response.request().method(),
    status: response.status(),
    contentType,
    topLevelKeys: [],
    matchedStrings: [],
    ...requestPostData
  };

  if (!isJsonContentType(contentType)) {
    summaries.push(summary);
    return;
  }

  try {
    const json = (await response.json()) as unknown;
    summary.topLevelKeys = getTopLevelKeys(json);
    summary.matchedStrings = getMatchedStrings(json);

    if (summary.matchedStrings.length > 0) {
      candidates.push({
        ...summary,
        json
      });
    }
  } catch (error) {
    summary.jsonParseError = toErrorMessage(error);
  }

  summaries.push(summary);
}

async function clickIfAvailable(locator: Locator, timeout = 5_000): Promise<boolean> {
  try {
    await locator.first().click({ timeout });
    return true;
  } catch {
    return false;
  }
}

async function selectOptionFromOpenDropdown(
  page: Page,
  optionText: string,
  fieldName: string
): Promise<boolean> {
  const exactOption = new RegExp(`^\\s*${escapeRegExp(optionText)}\\s*$`, "i");
  const looseOption = new RegExp(escapeRegExp(optionText), "i");

  if (await clickIfAvailable(page.getByRole("option", { name: exactOption }), 7_000)) {
    console.log(`[ttb] Selected ${fieldName} using exact role option: ${optionText}`);
    return true;
  }

  if (await clickIfAvailable(page.getByRole("option", { name: looseOption }), 7_000)) {
    console.log(`[ttb] Selected ${fieldName} using loose role option: ${optionText}`);
    return true;
  }

  if (await clickIfAvailable(page.getByText(exactOption), 7_000)) {
    console.log(`[ttb] Selected ${fieldName} using exact text option: ${optionText}`);
    return true;
  }

  if (await clickIfAvailable(page.getByText(looseOption), 7_000)) {
    console.log(`[ttb] Selected ${fieldName} using loose text option: ${optionText}`);
    return true;
  }

  return false;
}

async function attemptFieldSelection(
  description: string,
  fieldName: string,
  action: () => Promise<boolean>
): Promise<boolean> {
  try {
    const selected = await action();
    if (selected) {
      return true;
    }
  } catch (error) {
    console.warn(`[ttb] ${fieldName}: ${description} failed: ${toErrorMessage(error)}`);
  }

  return false;
}

async function selectTtbOption(
  page: Page,
  fieldName: string,
  labelPattern: RegExp,
  optionText: string,
  positionalComboboxIndex: number
): Promise<void> {
  console.log(`[ttb] Selecting ${fieldName}: ${optionText}`);

  // TTB may change labels or ARIA names. If this fails, inspect the visible browser
  // and adjust this helper before building the parser phase.
  if (
    await attemptFieldSelection("native select by accessible label", fieldName, async () => {
      await page.getByLabel(labelPattern).first().selectOption({ label: optionText }, { timeout: 5_000 });
      console.log(`[ttb] Selected ${fieldName} using native select label`);
      return true;
    })
  ) {
    return;
  }

  if (
    await attemptFieldSelection("click accessible label then option", fieldName, async () => {
      await page.getByLabel(labelPattern).first().click({ timeout: 5_000 });
      return selectOptionFromOpenDropdown(page, optionText, fieldName);
    })
  ) {
    return;
  }

  if (
    await attemptFieldSelection("click named combobox then option", fieldName, async () => {
      await page.getByRole("combobox", { name: labelPattern }).first().click({ timeout: 5_000 });
      return selectOptionFromOpenDropdown(page, optionText, fieldName);
    })
  ) {
    return;
  }

  if (
    await attemptFieldSelection("click named button then option", fieldName, async () => {
      await page.getByRole("button", { name: labelPattern }).first().click({ timeout: 5_000 });
      return selectOptionFromOpenDropdown(page, optionText, fieldName);
    })
  ) {
    return;
  }

  if (
    await attemptFieldSelection("click field label text then option", fieldName, async () => {
      await page.getByText(labelPattern).first().click({ timeout: 5_000 });
      return selectOptionFromOpenDropdown(page, optionText, fieldName);
    })
  ) {
    return;
  }

  if (
    await attemptFieldSelection("click positional combobox fallback then option", fieldName, async () => {
      await page.getByRole("combobox").nth(positionalComboboxIndex).click({ timeout: 5_000 });
      return selectOptionFromOpenDropdown(page, optionText, fieldName);
    })
  ) {
    console.warn(
      `[ttb] ${fieldName} used a positional combobox fallback. Prefer replacing it with a stable accessible selector after inspection.`
    );
    return;
  }

  throw new Error(
    `Could not select ${fieldName}. Inspect the debug screenshot and update selectors in selectTtbOption().`
  );
}

async function clickSearch(page: Page): Promise<void> {
  console.log("[ttb] Pressing Search");

  if (await clickIfAvailable(page.getByRole("button", { name: /^Search$/i }), 10_000)) {
    return;
  }

  if (await clickIfAvailable(page.getByRole("button", { name: /search/i }), 10_000)) {
    return;
  }

  if (await clickIfAvailable(page.getByText(/^Search$/i), 10_000)) {
    return;
  }

  throw new Error("Could not find the Search button. Inspect the page and update clickSearch().");
}

async function waitForNetworkToSettle(page: Page, phase: string): Promise<void> {
  try {
    await page.waitForLoadState("networkidle", { timeout: 30_000 });
  } catch {
    console.warn(`[ttb] Timed out waiting for networkidle during ${phase}; continuing with captured responses.`);
  }
}

async function saveErrorScreenshot(page: Page | undefined, config: ScraperConfig): Promise<void> {
  if (!page) {
    return;
  }

  try {
    await page.screenshot({ path: config.errorScreenshotPath, fullPage: true });
    console.log(`[ttb] Saved error screenshot: ${config.errorScreenshotPath}`);
  } catch (error) {
    console.warn(`[ttb] Could not save error screenshot: ${toErrorMessage(error)}`);
  }
}

async function main(): Promise<void> {
  const config = buildConfig();
  const summaries: ResponseSummary[] = [];
  const candidates: CandidateResponse[] = [];
  const responseTasks: Promise<void>[] = [];
  let browser: Browser | undefined;
  let page: Page | undefined;
  let searchScreenshotSaved = false;

  await mkdir(config.outputDir, { recursive: true });

  try {
    console.log(`[ttb] Launching Chromium: headless=${config.headless}, slowMo=${config.slowMo}ms`);
    console.log(`[ttb] Faculty / Division: ${config.facultyDivision}`);
    console.log(`[ttb] Academic Session: ${config.academicSession}`);

    browser = await chromium.launch({
      headless: config.headless,
      slowMo: config.slowMo
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 }
    });

    page = await context.newPage();
    page.on("response", (response) => {
      const task = inspectResponse(response, summaries, candidates);
      responseTasks.push(task);
      task.catch((error) => {
        console.warn(`[ttb] Response inspection failed: ${toErrorMessage(error)}`);
      });
    });

    console.log(`[ttb] Opening ${SOURCE_URL}`);
    await page.goto(SOURCE_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await waitForNetworkToSettle(page, "initial page load");

    await selectTtbOption(
      page,
      "Faculty / Division",
      /Faculty\s*\/?\s*Division|Faculty|Division/i,
      config.facultyDivision,
      0
    );

    await selectTtbOption(page, "Session", /Session/i, config.academicSession, 1);

    await clickSearch(page);
    await waitForNetworkToSettle(page, "search");
    await page.waitForTimeout(3_000);
    await Promise.allSettled(responseTasks);

    await page.screenshot({ path: config.searchScreenshotPath, fullPage: true });
    searchScreenshotSaved = true;
    console.log(`[ttb] Saved search screenshot: ${config.searchScreenshotPath}`);
  } catch (error) {
    process.exitCode = 1;
    console.error(`[ttb] Scraper failed: ${toErrorMessage(error)}`);
    await saveErrorScreenshot(page, config);
  } finally {
    await Promise.allSettled(responseTasks);

    const metadata = {
      capturedAt: new Date().toISOString(),
      source: SOURCE_URL,
      facultyDivision: config.facultyDivision,
      academicSession: config.academicSession
    };

    await writeJson(config.summaryPath, {
      ...metadata,
      responseCount: summaries.length,
      candidateCount: candidates.length,
      searchScreenshotPath: searchScreenshotSaved ? config.searchScreenshotPath : null,
      errorScreenshotPath: process.exitCode ? config.errorScreenshotPath : null,
      responses: summaries
    });

    await writeJson(config.rawNetworkPath, {
      ...metadata,
      candidateCount: candidates.length,
      candidateResponses: candidates
    });

    console.log(`[ttb] Captured responses: ${summaries.length}`);
    console.log(`[ttb] Relevant JSON candidates: ${candidates.length}`);
    console.log(`[ttb] Saved network summary: ${config.summaryPath}`);
    console.log(`[ttb] Saved raw candidate JSON: ${config.rawNetworkPath}`);

    await browser?.close();
  }
}

main().catch((error: unknown) => {
  process.exitCode = 1;
  console.error(`[ttb] Unhandled scraper error: ${toErrorMessage(error)}`);
});
