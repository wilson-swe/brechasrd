import { expect, test } from '@playwright/test';

type MetricKey = 'navigation' | 'lcp' | 'cls';

interface NavigationRecord {
  name: string;
  entryType: string;
  startTime: number;
  duration: number;
  type: string;
  responseStart: number;
  responseEnd: number;
  domContentLoadedEventEnd: number;
  loadEventEnd: number;
  transferSize: number;
  encodedBodySize: number;
  decodedBodySize: number;
}

interface LcpRecord {
  entryType: string;
  startTime: number;
  renderTime: number;
  loadTime: number;
  size: number;
  url: string | null;
  element: { tagName: string; id: string | null } | null;
}

interface LayoutShiftRecord {
  entryType: string;
  startTime: number;
  value: number;
  hadRecentInput: boolean;
}

interface RawLabState {
  supported: Record<MetricKey, boolean>;
  navigation: NavigationRecord[];
  lcp: LcpRecord[];
  layoutShifts: LayoutShiftRecord[];
  observerErrors: { metric: string; message: string }[];
}

interface LabReport {
  kind: 'medicion-laboratorio-local';
  note: string;
  route: string;
  project: string;
  viewport: { width: number; height: number } | null;
  supported: Record<MetricKey, boolean>;
  observerErrors: { metric: string; message: string }[];
  navigation: { available: boolean; entry: NavigationRecord | null };
  lcp: { available: boolean; valueMs: number | null; entry: LcpRecord | null; entriesObserved: number };
  cls: { available: boolean; value: number | null; entriesObserved: number };
}

const LAB_NOTE =
  'Medición de laboratorio local en Chromium; LCP y CLS son observaciones de laboratorio y no Core Web Vitals de campo. No se estima INP sin interacciones representativas.';

function installPerformanceCollector() {
  const supportedEntryTypes = typeof PerformanceObserver === 'undefined'
    ? []
    : PerformanceObserver.supportedEntryTypes ?? [];
  const supported = {
    navigation: supportedEntryTypes.includes('navigation'),
    lcp: supportedEntryTypes.includes('largest-contentful-paint'),
    cls: supportedEntryTypes.includes('layout-shift'),
  };
  let resolveLcp: (() => void) | undefined;
  let resolveNavigation: (() => void) | undefined;
  const lcpReady = new Promise<void>(resolve => { resolveLcp = resolve; });
  const navigationReady = new Promise<void>(resolve => { resolveNavigation = resolve; });
  const state = {
    supported,
    navigation: [] as NavigationRecord[],
    lcp: [] as LcpRecord[],
    layoutShifts: [] as LayoutShiftRecord[],
    observerErrors: [] as { metric: string; message: string }[],
    lcpReady,
    navigationReady,
  };
  (window as unknown as { __perfLab?: typeof state }).__perfLab = state;
  if (!supported.lcp) resolveLcp?.();
  if (!supported.navigation) resolveNavigation?.();

  const observe = (metric: MetricKey, type: string, handle: (entry: any) => void) => {
    if (!supported[metric]) return;
    try {
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) handle(entry);
      });
      observer.observe({ type, buffered: true } as PerformanceObserverInit);
    } catch (error) {
      state.observerErrors.push({ metric, message: error instanceof Error ? error.message : String(error) });
      if (metric === 'lcp') resolveLcp?.();
      if (metric === 'navigation') resolveNavigation?.();
    }
  };

  observe('navigation', 'navigation', (entry: PerformanceNavigationTiming) => {
    state.navigation.push({
      name: entry.name,
      entryType: entry.entryType,
      startTime: entry.startTime,
      duration: entry.duration,
      type: entry.type,
      responseStart: entry.responseStart,
      responseEnd: entry.responseEnd,
      domContentLoadedEventEnd: entry.domContentLoadedEventEnd,
      loadEventEnd: entry.loadEventEnd,
      transferSize: entry.transferSize,
      encodedBodySize: entry.encodedBodySize,
      decodedBodySize: entry.decodedBodySize,
    });
    if (entry.loadEventEnd > 0) resolveNavigation?.();
  });

  observe('lcp', 'largest-contentful-paint', (entry: LargestContentfulPaint) => {
    const element = entry.element;
    state.lcp.push({
      entryType: entry.entryType,
      startTime: entry.startTime,
      renderTime: entry.renderTime,
      loadTime: entry.loadTime,
      size: entry.size,
      url: typeof entry.url === 'string' && entry.url.length > 0 ? entry.url : null,
      element: element
        ? { tagName: String(element.tagName ?? '').toLowerCase(), id: element.id ? String(element.id) : null }
        : null,
    });
    resolveLcp?.();
  });

  observe('cls', 'layout-shift', (entry: PerformanceEntry & { value: number; hadRecentInput: boolean }) => {
    state.layoutShifts.push({
      entryType: entry.entryType,
      startTime: entry.startTime,
      value: entry.value,
      hadRecentInput: entry.hadRecentInput,
    });
  });
}

function summarize(raw: RawLabState, context: { route: string; project: string; viewport: { width: number; height: number } | null }): LabReport {
  const hasError = (metric: MetricKey) =>
    raw.observerErrors.some(error => error.metric === metric || error.metric === ({
      navigation: 'navigation',
      lcp: 'largest-contentful-paint',
      cls: 'layout-shift',
    } satisfies Record<MetricKey, string>)[metric]);

  const navigationEntry = raw.navigation.filter(entry => entry.entryType === 'navigation').at(-1) ?? null;
  const lcpEntries = [...raw.lcp].sort((a, b) => a.startTime - b.startTime);
  const lcpEntry = lcpEntries.at(-1) ?? null;

  let clsValue = 0;
  let sessionValue = 0;
  let sessionStart = 0;
  let previousStart = 0;
  for (const entry of [...raw.layoutShifts].sort((a, b) => a.startTime - b.startTime)) {
    if (entry.hadRecentInput) continue;
    if (sessionValue > 0 && entry.startTime - previousStart < 1000 && entry.startTime - sessionStart < 5000) {
      sessionValue += entry.value;
    } else {
      sessionValue = entry.value;
      sessionStart = entry.startTime;
    }
    previousStart = entry.startTime;
    clsValue = Math.max(clsValue, sessionValue);
  }

  const navigationAvailable = raw.supported.navigation && !hasError('navigation') && navigationEntry !== null;
  const lcpAvailable = raw.supported.lcp && !hasError('lcp') && lcpEntry !== null;
  const clsAvailable = raw.supported.cls && !hasError('cls');

  return {
    kind: 'medicion-laboratorio-local',
    note: LAB_NOTE,
    route: context.route,
    project: context.project,
    viewport: context.viewport,
    supported: raw.supported,
    observerErrors: raw.observerErrors,
    navigation: { available: navigationAvailable, entry: navigationAvailable ? navigationEntry : null },
    lcp: {
      available: lcpAvailable,
      valueMs: lcpAvailable && lcpEntry ? lcpEntry.startTime : null,
      entry: lcpAvailable ? lcpEntry : null,
      entriesObserved: raw.lcp.length,
    },
    cls: {
      available: clsAvailable,
      value: clsAvailable ? clsValue : null,
      entriesObserved: raw.layoutShifts.length,
    },
  };
}

async function readBrowserLabState(waitForLcp: boolean): Promise<RawLabState> {
  const lab = (window as unknown as {
    __perfLab?: RawLabState & { lcpReady?: Promise<void>; navigationReady?: Promise<void> };
  }).__perfLab;
  if (!lab) throw new Error('La instrumentación PerformanceObserver no se registró antes de la navegación');
  if (waitForLcp && lab.supported.lcp && lab.lcp.length === 0 && lab.lcpReady) await lab.lcpReady;
  if (waitForLcp && lab.supported.navigation && !lab.navigation.some(entry => entry.loadEventEnd > 0) && lab.navigationReady) {
    await lab.navigationReady;
  }
  await document.fonts.ready;
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  return {
    supported: { ...lab.supported },
    navigation: [...lab.navigation],
    lcp: [...lab.lcp],
    layoutShifts: [...lab.layoutShifts],
    observerErrors: [...lab.observerErrors],
  };
}

const publicRoutes = ['/', '/alertas/'] as const;

for (const route of publicRoutes) {
  test(`laboratorio local en ${route}: Navigation Timing, LCP y CLS observables`, async ({ page, baseURL }, testInfo) => {
    await page.addInitScript(installPerformanceCollector);
    const expectedUrl = new URL(route, baseURL).href;
    await page.goto(route, { waitUntil: 'load' });
    const raw = await page.evaluate(readBrowserLabState, true);
    const report = summarize(raw, { route, project: testInfo.project.name, viewport: page.viewportSize() });
    await testInfo.attach(`perf-lab-${testInfo.project.name}-${route === '/' ? 'home' : 'alertas'}.json`, {
      body: JSON.stringify(report, null, 2),
      contentType: 'application/json',
    });

    expect(report.observerErrors).toEqual([]);
    expect(report.supported.navigation).toBe(true);
    expect(report.navigation.available).toBe(true);
    expect(report.navigation.entry).not.toBeNull();
    const navigation = report.navigation.entry!;
    expect(navigation.name).toBe(expectedUrl);
    expect(navigation.entryType).toBe('navigation');
    expect(navigation.type).toBe('navigate');
    expect(navigation.duration).toBeGreaterThan(0);
    expect(navigation.domContentLoadedEventEnd).toBeGreaterThan(0);
    expect(navigation.loadEventEnd).toBeGreaterThanOrEqual(navigation.domContentLoadedEventEnd);
    expect(navigation.responseEnd).toBeLessThanOrEqual(navigation.loadEventEnd);

    expect(report.supported.lcp).toBe(true);
    expect(report.lcp.available).toBe(true);
    expect(report.lcp.entriesObserved).toBeGreaterThan(0);
    expect(report.lcp.valueMs).not.toBeNull();
    expect(report.lcp.valueMs!).toBeGreaterThan(0);
    expect(report.lcp.entry).not.toBeNull();
    expect(report.lcp.entry!.size).toBeGreaterThan(0);

    expect(report.supported.cls).toBe(true);
    expect(report.cls.available).toBe(true);
    expect(report.cls.value).not.toBeNull();
    expect(report.cls.value!).toBeGreaterThanOrEqual(0);
  });
}

test('el observador de layout-shift registra un desplazamiento sintético y calcula CLS', async ({ page }) => {
  await page.addInitScript(installPerformanceCollector);
  await page.goto('/alertas/', { waitUntil: 'load' });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) throw new Error('Falta el contenido principal');
    const spacer = document.createElement('div');
    spacer.style.height = '120px';
    spacer.setAttribute('data-perf-lab-fixture', '');
    document.body.insertBefore(spacer, main);
  });
  await page.waitForFunction(() => {
    const lab = (window as unknown as { __perfLab?: RawLabState }).__perfLab;
    return Boolean(lab && lab.supported.cls && lab.layoutShifts.some(entry => entry.value > 0));
  });
  const raw = await page.evaluate(readBrowserLabState, false);
  const report = summarize(raw, { route: '/alertas/', project: 'instrumentación', viewport: page.viewportSize() });
  expect(raw.layoutShifts.some(entry => entry.value > 0)).toBe(true);
  expect(report.cls.available).toBe(true);
  expect(report.cls.entriesObserved).toBe(raw.layoutShifts.length);
  expect(report.cls.value).toBeGreaterThanOrEqual(0);
});

test('el reporte calcula CLS por ventana de sesión e ignora entradas con input reciente', () => {
  const report = summarize({
    supported: { navigation: true, lcp: true, cls: true },
    navigation: [],
    lcp: [],
    layoutShifts: [
      { entryType: 'layout-shift', startTime: 100, value: 0.1, hadRecentInput: false },
      { entryType: 'layout-shift', startTime: 200, value: 0.05, hadRecentInput: true },
      { entryType: 'layout-shift', startTime: 500, value: 0.2, hadRecentInput: false },
      { entryType: 'layout-shift', startTime: 2000, value: 0.25, hadRecentInput: false },
    ],
    observerErrors: [],
  }, { route: '/', project: 'desktop', viewport: null });

  expect(report.cls.available).toBe(true);
  expect(report.cls.entriesObserved).toBe(4);
  expect(report.cls.value).toBeCloseTo(0.3, 10);
});

test('el reporte declara métricas no disponibles sin inventar valores', () => {
  const report = summarize({
    supported: { navigation: false, lcp: false, cls: false },
    navigation: [],
    lcp: [],
    layoutShifts: [],
    observerErrors: [],
  }, { route: '/', project: 'desktop', viewport: null });

  expect(report.navigation).toEqual({ available: false, entry: null });
  expect(report.lcp).toEqual({ available: false, valueMs: null, entry: null, entriesObserved: 0 });
  expect(report.cls).toEqual({ available: false, value: null, entriesObserved: 0 });
  expect(report.note).toBe(LAB_NOTE);
  expect(report.note).toContain('no Core Web Vitals de campo');
});
