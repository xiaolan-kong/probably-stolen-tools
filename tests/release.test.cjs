const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.env.RELEASE_ROOT || path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'release-manifest.json'), 'utf8'));
const actual = fs.readdirSync(dist, {recursive:true}).filter(f=>fs.statSync(path.join(dist,f)).isFile()).map(f=>f.replaceAll('\\','/')).sort();
assert.deepEqual(actual, Object.keys(manifest.files).sort(), 'Only reviewed files belong in dist');
for (const file of actual) {
  const content = fs.readFileSync(path.join(dist, file));
  assert.equal(crypto.createHash('sha256').update(content).digest('hex'), manifest.files[file], `Changed after packaging: ${file}`);
  if (/\.(html|js|css|svg|json)$/.test(file)) {
    assert(!/(?:[C-F]:[\\/]|file:\/\/\/|gh[pousr]_[A-Za-z0-9]{20}|github_pat_|BEGIN .*PRIVATE KEY)/.test(content.toString()), `Private path or credential in ${file}`);
  }
}
for (const page of actual.filter(f=>f.endsWith('.html'))) {
 const pageHtml=fs.readFileSync(path.join(dist,page),'utf8');
 for (const [,attribute,ref] of pageHtml.matchAll(/(src|href)="([^"]+)"/g)) {
  if(attribute==='href'&&ref.startsWith('https://'))continue;
  if(attribute==='src' && /^steam-news(?:-\d+)?\.html$/.test(page) &&
    /^https:\/\/clan\.fastly\.steamstatic\.com\/images\/[0-9]+\/[0-9a-f]{40}\.(?:png|gif|jpe?g|webp)$/i.test(ref)) continue;
  if (ref.startsWith('#')) {assert(pageHtml.includes(`id="${ref.slice(1)}"`), `Missing anchor ${ref}`);continue;}
  if (ref === './') continue;
  assert(!/^(?:https?:|\/|data:)/.test(ref), `Resource must work under a repository subpath: ${ref}`);
  assert(fs.existsSync(path.join(dist, ref.split(/[?#]/)[0])), `Missing resource ${ref}`);
 }
}
const archive=JSON.parse(fs.readFileSync(path.join(dist,'steam-news.json'),'utf8'));
assert.equal(archive.appId,4348910);
assert.equal(archive.clanId,'46226174');
assert(archive.items.length>0);
assert(actual.includes('steam-news.html'));
for(const item of archive.items) {
  assert.equal(typeof item.id,'string');
  assert(actual.includes('steam-news-'+item.id+'.html'));
}
assert(html.includes('name="description"'));
assert(html.includes('1.0.1 Rev5 · Build 27316719'));
assert(html.includes('id="fixer-tier"'));
assert(fs.readFileSync(path.join(dist,'assembler.html'),'utf8').includes('101-Rev5 支持 14 类原版机器'));
assert(fs.readFileSync(path.join(dist,'guides.html'),'utf8').includes('正式版更正')); 
assert(html.includes('id="feedback-dialog"'));
assert(fs.readFileSync(path.join(dist,'assets/feedback.js'),'utf8').includes('id="feedback-form"'));
assert(html.includes('仅在提交时发送') || fs.readFileSync(path.join(dist,'assets/feedback.js'),'utf8').includes('仅在提交时发送'));
assert(!/本地 Demo|本地预览|尚未发布|已记入 Notion/.test(html));
const local=manifest.kind==='local';
if(local){
 assert.match(manifest.sourceHash,/^[a-f0-9]{64}$/);
 assert.equal(manifest.version,'local-'+manifest.sourceHash.slice(0,12));
 assert(html.includes('本机开发版 · '+manifest.sourceHash.slice(0,12)));
 assert(!fs.existsSync(path.join(root,'.github')),'No active workflows in a local candidate');
 const info=JSON.parse(fs.readFileSync(path.join(dist,'version.json')));
 for(const k of ['kind','baseVersion','version','gameBuild'])assert.equal(info[k],manifest[k]);
 assert.equal(info.feedback,'loopback');
 assert(!actual.some(n=>/^(?:\.local|tools|tests|scripts|docs|knowledge|backend|packaging)\/|\.(?:sqlite|es3|cs|dll|py|log|yml)$/i.test(n)));
 for(const n of ['items.html','mechanics.html','questions.html'])assert(actual.includes(n));
}else assert(html.includes(`试用版 v${manifest.version}`));
const config=fs.readFileSync(path.join(dist,'assets/feedback-config.js'),'utf8');
assert(config.includes('https://qeidtbijsdfbkcpwxmfa.supabase.co/functions/v1/feedback'));
for (const file of actual.filter(f=>f.endsWith('.js'))) {
 const source=fs.readFileSync(path.join(dist,file),'utf8');
 assert(!/(?:sb_secret_|service_role|SUPABASE_SERVICE_ROLE_KEY|FEEDBACK_ADMIN_IDS)/.test(source),`Server credentials/config in ${file}`);
 if(file!=='assets/feedback-common.js'&&!/^assets\/planner\/_framework\/dotnet(?:\.[a-z0-9]+)*\.js$/.test(file))assert(!/\b(fetch\s*\(|XMLHttpRequest|sendBeacon\s*\(|WebSocket\s*\()/.test(source),`Unexpected network code in ${file}`);
}
const runtime=fs.readFileSync(path.join(dist,'assets/planner/_framework/dotnet.js'),'utf8');
const runtimeConfig=JSON.parse(runtime.split('/*json-start*/')[1].split('/*json-end*/')[0]);
for(const group of Object.values(runtimeConfig.resources))if(Array.isArray(group))for(const asset of group){
 assert.equal(path.basename(asset.name),asset.name);
 const bytes=fs.readFileSync(path.join(dist,'assets/planner/_framework',asset.name));
 if(asset.hash)assert.equal('sha256-'+crypto.createHash('sha256').update(bytes).digest('base64'),asset.hash,`Runtime integrity: ${asset.name}`);
}
for(const page of ['admin.html','feedback.html'])assert(fs.readFileSync(path.join(dist,page),'utf8').includes('content="noindex"'));
const workflow = fs.readFileSync(local ? path.join(__dirname,'../packaging/workflows/pages.yml') : path.join(root,'.github/workflows/pages.yml'),'utf8');
assert(workflow.includes('workflow_dispatch:') && !/^\s+(push|pull_request):/m.test(workflow));
assert(workflow.includes('needs: check') && workflow.includes('path: dist'));
assert(workflow.includes('feedback-origin.test.cjs') && workflow.includes('feedback-api.test.mjs'));
console.log(`PASS: ${actual.length} files, hashes, links, privacy and ${local?'local-only package with inactive workflow reference':'production origin and deployment gates'}.`);
