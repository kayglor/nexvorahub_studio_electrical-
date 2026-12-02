// Headless test of load-designer.html calculations and view rendering (no browser needed): node test-app.js
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/../load-designer.html', 'utf8');
const data = html.match(/<script type="application\/json" id="dd">([\s\S]*?)<\/script>/)[1];
const aidc = html.match(/<script type="application\/json" id="aidc">([\s\S]*?)<\/script>/)[1];
const access = html.match(/<script type="application\/json" id="access">([\s\S]*?)<\/script>/)[1];
const coverage = html.match(/<script type="application\/json" id="coverage">([\s\S]*?)<\/script>/)[1];
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const el = () => ({ innerHTML: '', textContent: '', hidden: true, value: '', dataset: {}, classList: { remove() {}, add() {} }, addEventListener() {}, click() {}, focus() {} });
const els = {};
const document = { getElementById: (id) => id === 'dd' ? { textContent: data } : id === 'aidc' ? { textContent: aidc } : id === 'coverage' ? { textContent: coverage } : id === 'access' ? { textContent: access } : (els[id] = els[id] || el()), querySelector: (s) => (els[s] = els[s] || el()), addEventListener() {}, activeElement: null, createRange() { return { selectNodeContents() {} }; } };
const sandbox = { document, window: {}, location: { hash: '' }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, scrollTo() {}, getSelection: () => ({ removeAllRanges() {}, addRange() {} }), navigator: {}, setTimeout, clearTimeout, console };
const test = fs.readFileSync(__dirname + '/test-cases.js', 'utf8');
new Function(...Object.keys(sandbox), code + '\n' + test)(...Object.values(sandbox));
const failed = globalThis.__TEST_FAILURES || ['test cases did not finish'];
// legal pages published with the site: present, cross-linked, marked as draft until approved, not indexed while draft
const legal = ['terms.html', 'privacy.html', 'refunds.html'].map(f => [f, fs.existsSync(__dirname + '/../../site/' + f) ? fs.readFileSync(__dirname + '/../../site/' + f, 'utf8') : '']);
const legalErr = legal.flatMap(([f, h]) => !h ? [f + ' missing'] : [
  ...['terms.html', 'privacy.html', 'refunds.html', './'].filter(u => !h.includes(`href="${u}"`)).map(u => `${f}: no link to ${u}`),
  ...(/Draft – not yet in force/.test(h) && !/name="robots" content="noindex"/.test(h) ? [f + ': draft page must be noindex'] : []),
  ...(/<title>[^<]+<\/title>/.test(h) && /<html lang="en">/.test(h) ? [] : [f + ': title or lang missing'])]);
console.log('legalPages =', JSON.stringify(legalErr.length ? legalErr : 'all passed'));
if (legalErr.length) failed.push('legalPages');
// verdict after any asynchronous checks (e.g. saving files) have finished
setTimeout(() => { if (failed.length) { console.error('TESTS FAILED:', failed.join(', ')); process.exitCode = 1; } else console.log('ALL TESTS PASSED'); }, 2500); // long enough for the asynchronous file checks
