// What the harness asks the browser and the machine rather than the studio: memory, versions and hardware. It comes
// over the DevTools protocol, from Node, or from a second page that is not the studio.
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const quietly = (command, args, options) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...options }).trim();
  } catch {
    return null;
  }
};

// Private memory of every browser process, by process id. The protocol's own process list (SystemInfo.getProcessInfo)
// carries no memory, so this takes one of the browser's memory dumps, the kind chrome://tracing records, and reads the
// totals out of it. Returns an empty map if the browser will not give one.
async function privateMemory(client) {
  const events = [];
  const collect = (chunk) => events.push(...chunk.value);
  client.on('Tracing.dataCollected', collect);
  try {
    const complete = new Promise((resolve) => client.once('Tracing.tracingComplete', resolve));
    await client.send('Tracing.start', {
      transferMode: 'ReportEvents',
      traceConfig: {
        includedCategories: ['disabled-by-default-memory-infra'],
        excludedCategories: ['*'],
        memoryDumpConfig: { triggers: [] },
      },
    });
    await client.send('Tracing.requestMemoryDump', { levelOfDetail: 'light' });
    await client.send('Tracing.end');
    await complete;
  } catch {
    return new Map();
  } finally {
    client.off('Tracing.dataCollected', collect);
  }
  const bytes = new Map();
  for (const event of events) {
    const total = event.args?.dumps?.process_totals?.private_footprint_bytes;
    if (event.ph === 'v' && total) bytes.set(event.pid, parseInt(total, 16));
  }
  return bytes;
}

// The page's memory after a forced collection, and the private memory of the two processes that do the studio's work:
// the renderer process the page lives in, and the GPU process. A process the browser gives no figure for is null.
//
// The JavaScript heap holds objects, and not the numbers a build is drawn from: where every piece stands, its colour
// and the shape of every part are typed arrays, whose bytes the browser keeps outside the heap and counts as backing
// stores, together with the text of the scripts. So the heap alone hardly moves with the build, and a leak of those
// arrays would not show in it. The embedder's heap is the browser's own objects for the page, such as its canvases.
export async function memory(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('HeapProfiler.enable');
  await session.send('HeapProfiler.collectGarbage');
  const heap = await session.send('Runtime.getHeapUsage');
  await session.send('HeapProfiler.disable');
  await session.detach();

  const client = await page.context().browser().newBrowserCDPSession();
  const { processInfo } = await client.send('SystemInfo.getProcessInfo');
  const bytes = await privateMemory(client);
  await client.detach();
  // A browser keeps a spare renderer process or two. The page's is the one that has done the work.
  const renderers = processInfo.filter((p) => p.type === 'renderer').sort((a, b) => b.cpuTime - a.cpuTime);
  const gpu = processInfo.find((p) => p.type.toLowerCase() === 'gpu');
  return {
    jsHeapUsedBytes: heap.usedSize,
    jsHeapTotalBytes: heap.totalSize,
    backingStoreBytes: heap.backingStorageSize ?? null,
    embedderHeapUsedBytes: heap.embedderHeapUsedSize ?? null,
    jsHeapAndBuffersBytes: heap.backingStorageSize == null ? null : heap.usedSize + heap.backingStorageSize,
    rendererPrivateBytes: bytes.get(renderers[0]?.id) ?? null,
    gpuPrivateBytes: bytes.get(gpu?.id) ?? null,
  };
}

// The machine and the browser the numbers were taken on. No host or user names: the file may be passed around.
export async function environment(page) {
  const client = await page.context().browser().newBrowserCDPSession();
  const version = await client.send('Browser.getVersion');
  const system = await client.send('SystemInfo.getInfo');
  await client.detach();
  const mac = process.platform === 'darwin';
  const model = (mac && quietly('sysctl', ['-n', 'hw.model'])) || `${system.modelName} ${system.modelVersion}`.trim();
  return {
    hardware: {
      model: model || null,
      cpu: os.cpus()[0]?.model ?? null,
      cores: os.cpus().length,
      memoryBytes: os.totalmem(),
      architecture: os.arch(),
      gpu: system.gpu.devices.map((device) => device.deviceString),
    },
    os: {
      platform: process.platform,
      version: (mac && quietly('sw_vers', ['-productVersion'])) || os.release(),
    },
    browser: { product: version.product, userAgent: version.userAgent },
    viewport: {
      ...page.viewportSize(),
      deviceScaleFactor: await page.evaluate(() => window.devicePixelRatio),
    },
    // Whether the page was served so that the browser gives it a fine clock: see serve.mjs.
    crossOriginIsolated: await page.evaluate(() => window.crossOriginIsolated),
    node: process.version,
  };
}

// Which studio was measured, and the graphics hardware as each API names it. The studio's page never says what
// version it is: the only file of a build that does is its service worker, so that is opened in a second page, which
// is then at the studio's address without being the studio and can ask about graphics without disturbing it. Ask
// last all the same. A local run also names the commit it served.
export async function identity(page, local) {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const other = await page.context().newPage();
  const response = await other.goto('sw.js');
  const source = response.ok() ? await response.text() : '';
  const graphics = await other.evaluate(async () => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    const adapter = await navigator.gpu?.requestAdapter();
    return {
      webgl: gl
        ? {
            vendor: gl.getParameter(names ? names.UNMASKED_VENDOR_WEBGL : gl.VENDOR),
            renderer: gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
          }
        : null,
      webgpu: adapter
        ? {
            vendor: adapter.info.vendor,
            architecture: adapter.info.architecture,
            device: adapter.info.device,
            description: adapter.info.description,
          }
        : null,
    };
  });
  await other.close();
  // What git has to say about dist/, or null where there is no git to ask.
  const changes = local ? quietly('git', ['status', '--porcelain', '--', 'dist'], { cwd: root }) : null;
  return {
    studio: {
      version: /\bVERSION\s*=\s*['"]([^'"]+)['"]/.exec(source)?.[1] ?? null,
      url: new URL('.', page.url()).href,
      three: await page.evaluate(() => window.__THREE__ ?? null),
      commit: local ? quietly('git', ['rev-parse', 'HEAD'], { cwd: root }) : null,
      modified: changes === null ? null : changes !== '',
    },
    graphics,
  };
}
