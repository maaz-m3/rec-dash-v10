import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

function setup() {
  const progress = [], elements = {}, skipped = [];
  const element = id => elements[id] ??= {
    disabled: false, setAttribute() {}, removeAttribute() {},
    querySelector: () => ({replaceChildren() {}, appendChild(row) { skipped.push(row.textContent); }})
  };
  elements.cvImportBar = {set value(x) { progress.push(x); }};
  const ctx = vm.createContext({
    console, setTimeout, navigator: {hardwareConcurrency: 4},
    document: {getElementById:element, createElement:()=>({})},
    window: {addEventListener() {}}
  });
  vm.runInContext(readFileSync('js/01-core.js','utf8') + '\nthis.queue=state.uploadedCVs;', ctx);
  ctx.renderCVQueue = () => {};
  ctx.quickParse = () => ({});
  return {ctx, progress, element, skipped};
}

test('bounded import keeps selection order and counts duplicates and failures', async () => {
  const {ctx, progress, element, skipped} = setup();
  let active = 0, peak = 0;
  ctx.parseDocumentFile = async (file, update) => {
    peak = Math.max(peak, ++active);
    update('Page 1', 0.3);
    await new Promise(resolve => setTimeout(resolve, file.name === 'first.pdf' ? 24 : 1));
    active--;
    if (file.name === 'bad.pdf') throw Error('Unreadable');
    return {text:'Example resume for ' + file.name};
  };
  const run = ctx.handleCVFiles(['first.pdf','next.docx','bad.pdf','next.docx'].map(name=>({name,size:1024})));
  assert.equal(element('analyzeBtn').disabled,true);
  await run;
  assert.equal(peak,2);
  assert.deepEqual(Array.from(ctx.queue, cv=>cv.fileName),['first.pdf','next.docx']);
  assert.equal(skipped.length,2);
  assert.equal(progress[0],0);
  assert(progress.some(n=>n>0 && n<100));
  assert(progress.every((n,i)=>!i || n>=progress[i-1]));
  assert.equal(progress.at(-1),100);
  assert.equal(element('analyzeBtn').disabled,false);
});

test('OCR is serialized and the worker is reused and released', async () => {
  const {ctx} = setup();
  let created=0, closed=0, active=0;
  ctx.Tesseract = {createWorker:async () => {
    created++;
    return {
      async recognize(value) {
        assert.equal(active++,0);
        await Promise.resolve();
        active--;
        return {data:{text:value}};
      },
      terminate() { closed++; }
    };
  }};
  const batch = ctx.createBatchOCR();
  assert.deepEqual(await Promise.all([batch.read('a'),batch.read('b')]),['a','b']);
  await batch.close();
  assert.equal(created,1);
  assert.equal(closed,1);
});
