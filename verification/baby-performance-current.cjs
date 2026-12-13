const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(c => c.pages()).find(p => /localhost:8089\/app.html/.test(p.url()));
    if (!page) throw new Error('Current noname page missing');
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const cdp = await page.context().newCDPSession(page);
    const events = [];
    cdp.on('Tracing.dataCollected', e => events.push(...e.value));
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    await cdp.send('Profiler.start');
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.invalidationTracking', transferMode: 'ReportEvents' });
    await new Promise(resolve => setTimeout(resolve, 8000));
    const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
    await cdp.send('Tracing.end');
    await done;
    const { profile } = await cdp.send('Profiler.stop');
    const nodes = new Map(profile.nodes.map(n => [n.id, n]));
    const costs = new Map();
    profile.samples?.forEach((id, i) => {
      const frame = nodes.get(id).callFrame;
      const key = `${frame.functionName || '(anonymous)'} ${decodeURI(frame.url)}:${frame.lineNumber + 1}`;
      costs.set(key, (costs.get(key) || 0) + (profile.timeDeltas[i] || 0) / 1000);
    });
    const groups = {};
    for (const e of events) if (e.ph === 'X' && /^(Layout|UpdateLayoutTree|Paint|FunctionCall|MinorGC|MajorGC|RunTask)$/.test(e.name)) {
      const group = groups[e.name] ||= { count: 0, ms: 0, maxMs: 0 };
      group.count++;
      group.ms += (e.dur || 0) / 1000;
      group.maxMs = Math.max(group.maxMs, (e.dur || 0) / 1000);
    }
    const parents = new Map();
    for (const n of profile.nodes) for (const child of n.children || []) parents.set(child, n.id);
    const readers = new Map();
    profile.samples?.forEach((id, i) => {
      if (!/getBoundingClientRect|pose/.test(nodes.get(id).callFrame.functionName)) return;
      const stack = [];
      for (let n = id; n && stack.length < 7; n = parents.get(n)) {
        const f = nodes.get(n).callFrame;
        stack.push(`${f.functionName || '(anonymous)'} ${decodeURI(f.url)}:${f.lineNumber + 1}`);
      }
      const key = stack.join(' <- ');
      readers.set(key, (readers.get(key) || 0) + (profile.timeDeltas[i] || 0) / 1000);
    });
    const invalidations = new Map();
    for (const e of events) if (/Invalidation/.test(e.name)) {
      const d = e.args?.data || {};
      const key = JSON.stringify({ type:e.name, reason:d.reason, node:d.nodeName, attribute:d.changedAttribute, stack:d.stackTrace?.slice(0,3) });
      invalidations.set(key, (invalidations.get(key) || 0) + 1);
    }
    const result = { url: page.url(), errors, groups,
      readers: [...readers].sort((a,b)=>b[1]-a[1]).slice(0,12),
      invalidations: [...invalidations].sort((a,b)=>b[1]-a[1]).slice(0,18),
      top: [...costs].sort((a, b) => b[1] - a[1]).slice(0, 35),
      slowLayouts: events.filter(e => e.name === 'Layout' && e.dur > 1000).sort((a,b) => b.dur-a.dur).slice(0, 12),
      largeRecalcs: events.filter(e => e.name === 'UpdateLayoutTree' && e.args?.elementCount > 100).slice(0, 12),
    };
    const label = process.argv.includes('--after') ? 'after' : 'before';
    fs.writeFileSync(path.join(__dirname, `baby-performance-current-${label}.json`), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    await cdp.detach();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
