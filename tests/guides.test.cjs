const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dist = path.join(__dirname, '../dist');
const script = fs.readFileSync(path.join(dist, 'assets/guides.js'), 'utf8');
// Exercise the distributed markup, including both languages. Real compact and
// desktop breakpoints, scrolling and keyboard operation run in reading-browser.test.cjs.
vm.runInNewContext(script, {document:{querySelector:()=>null}});
let directories=0;
for(const name of fs.readdirSync(dist).filter(n=>/^(?:guide-.*|steam-news-\d+)\.html$/.test(n))) {
 const html=fs.readFileSync(path.join(dist,name),'utf8');
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 assert.match(html,/<script defer src="assets\/guides\.js(?:\?[^"]*)?"><\/script>/,name+' reader');
 for(const [,nav] of html.matchAll(/<aside class="article-sidebar"><details open><summary>[^<]+<\/summary><nav[^>]*>(.*?)<\/nav>/gs)) {
   directories++;
   const targets=[...nav.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
   assert(targets.length>=2,name+' meaningful chapter list');
   assert.equal(new Set(targets).size,targets.length,name+' unique chapters');
   for (const id of targets) assert(ids.has(id),name+' missing '+id);
 }
}
assert(directories>=3,'Technical guides include chapter navigation.');
const article = fs.readFileSync(path.join(dist, 'guide-return-customers.html'), 'utf8');
const gallery = fs.readFileSync(path.join(dist, 'guide-water-recipes.html'), 'utf8');
const directory = fs.readFileSync(path.join(dist, 'guides.html'), 'utf8');
assert.equal((article.match(/class="guide-section"/g)||[]).length, 8);
assert.equal((article.match(/<figure /g)||[]).length, 4);
assert.equal((article.match(/<table>/g)||[]).length, 4);
assert.equal((gallery.match(/<figure /g)||[]).length, 4);
assert(directory.includes('id="technical"') && directory.includes('id="visual"'));
assert(directory.includes('href="guide-water-recipes.html"'));
assert(gallery.includes('href="guide-return-customers.html"'));
assert(!/src="assets\/guides\/return-customers\/(09|10|11|12)\.png/.test(article));
for (const id of ['section-9','recipe-1','recipe-2','recipe-3','recipe-4']) {
  assert(article.includes(`id="${id}"`), 'Preserve previously shared article anchors');
  if (id.startsWith('recipe-')) assert(gallery.includes(`id="${id}"`) && gallery.includes(`href="#${id}"`));
}
for (const page of ['index.html','assembler.html','guides.html','guide-return-customers.html','guide-water-recipes.html']) {
  assert(fs.readFileSync(path.join(dist,page),'utf8').includes('href="guides.html"'));
}
assert(article.includes('https://www.xiaoheihe.cn/app/bbs/link/193981053'));
assert(!/imgheybox|看评论区/.test(article));
console.log('PASS: separate article/image guides, eight chapters, four native tables, reciprocal links, preserved anchors and chapter targets.');

// Follow real local links, including cross-page fragments and the preserved historical anchors.
const guidePages=['guides.html','guide-return-customers.html','guide-water-recipes.html','guide-crime-cleanup.html','guide-water-formal.html','guide-crime-visual.html'];
for(const page of guidePages) {
 const html=fs.readFileSync(path.join(dist,page),'utf8');
 assert(html.includes('data-feedback>反馈问题</button>') && html.includes('id="feedback-dialog"') && html.includes('assets/feedback.js'),page+' feedback');
 assert(html.includes(`href="guides.html" aria-current="${page==='guides.html'?'page':'location'}"`),page+' directory link');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,`${page}: duplicate anchors`);
 for(const [,ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if(ref.startsWith('https://')||ref==='./')continue;
  const [file,anchor]=ref.split('#'),target=path.join(dist,(file||page).split('?')[0]);
  assert(fs.existsSync(target),`${page}: missing ${ref}`);
  if(anchor)assert(fs.readFileSync(target,'utf8').includes(`id="${anchor}"`),`${page}: broken ${ref}`);
 }
}
for(const page of ['guide-crime-cleanup.html','guide-water-formal.html','guide-crime-visual.html']) {
 const html=fs.readFileSync(path.join(dist,page),'utf8');
 assert(directory.includes(`href="${page}"`)||directory.includes(`href="${page}#`));
 assert(html.includes('未完成实机验收')&&html.includes('27316719'));
}
assert(article.includes('href="guide-water-formal.html"')&&gallery.includes('href="guide-water-formal.html"'));
const assembler=fs.readFileSync(path.join(dist,'assembler.html'),'utf8');
assert(assembler.includes('v2.7.0')&&assembler.includes('Build 27316719'));
assert(assembler.includes('本页尚不支持')&&assembler.includes('需要实时游戏规则'));
assert(!assembler.includes('2.0.0 已公开')&&!assembler.includes('搜索源码已同步当前'));
console.log('PASS: current and historical guide links/resources/anchors, evidence boundaries and dated assembler snapshot.');
