'use strict';
// Rendering and lookups shared by the atlas, mechanics and answers. Works with a static subpath.
(() => {
  const data = window.PS_LIBRARY;
  if (!data) return;
  const idMap = rows => new Map(rows.map(r => [r.id, r]));
  const items = idMap(data.items), people = idMap(data.people), topics = idMap(data.articles), answers = idMap(data.faq);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s_\-.,，。?？!！·/()【】「」《》：:、%“”'"]/gu, '');
  const unique = rows => Array.from(new Set(rows));
  const number = n => n == null ? '待核实' : n.toLocaleString('zh-CN', {maximumFractionDigits:4});
  const area = i => i.shape.join('').split('#').length - 1;
  const storageArea=i=>i.fields.storageGrid?(i.fields.storageGrid[2]??i.fields.storageGrid[0]*i.fields.storageGrid[1]):0;
  const price = i => i.price == null ? '待核实' : number(i.price) + ' ¢';
  const size = i => `${i.shape[0].length} × ${i.shape.length} · ${area(i)} 格`;
  const url = (kind,id) => ({item:'items.html?id=', person:'mechanics.html?person=', topic:'mechanics.html?id=', answer:'questions.html?id=', ask:'questions.html?item='}[kind]) + encodeURIComponent(id);
  const ref = (kind,id,label,extra='') => `<a href="${esc(url(kind,id))}" ${extra}>${esc(label)}</a>`;
  const itemLink = id => ref('item', id, items.get(id).name);
  // Public profile IDs, creation codes and translated names are three different keys.
  const visitorAliases={
    'visit-ulDiscerningShopper':['品味不凡','品味不凡的上层区访客','上层区访客品味不凡'],
    jackson:['杰克逊','杰克逊博士'],
    'visit-foodBankBuyer':['粮站'],'stock-CreateRetiredChemist':['化学家'],
    'visit-merchant':['普通商人'],'visit-shadyMerchant':['黑市商人','可疑商人'],
    'stock-CreateMiner':['普通矿工','随机矿工','矿工随机买卖'],'visit-minerMinor':['特殊矿工','一次性矿工'],
    'stock-CreateLowerLevelChemist':['化学家','普通化学家','下层区化学家买卖','买卖化学家','化学家以物易物','下层区化学家以物易物'],
    'stock-CreateRareLowerLevelChemist':['稀有药剂师','稀有货物药剂师'],'visit-pharmacist':['医疗短缺药剂师','医疗物资短缺药剂师'],
    'visit-cluelessTouristBuyer':['普通游客','邮轮游客'],'visit-touristJunkSouvenirBuyer':['废品游客','废品纪念品游客'],
    'visit-spacerFood':['普通食物星际客','星际客普通食物','随机食物星际客'],
    'visit-spacerFoodVariety':['不同食物星际客','星际客不同食物','星际客不同食品','多样食物星际客'],
    'visit-spacerAmenityVariety':['不同日用品星际客','星际客不同日用品','多样日用品星际客'],
    'visit-spacerFoodStory':['序章第一位星际客','第一位星际客','序章第1位星际客'],
    'visit-spacerFoodStory2':['序章第二位星际客','第二位星际客','序章第2位星际客'],
    'visit-serpico':['塞尔皮科','实习警员'],'visit-wanted8':['约翰史密斯','史密斯'],
    'buyer-annoyedEngineer':['工程师'],
    'shopper-stationEngineer':['工程师','普通空间站工程师','随机空间站工程师','普通工程师','随机工程师'],
    'visit-stationEngineerMinor':['工程师','一次性空间站工程师','一次性工程师'],
    'buyer-story_water_buyer':['剧情买水客1','第一位剧情买水客','第一个剧情买水客','剧情买水客'],
    'buyer-story_water_buyer2':['剧情买水客2','第二位剧情买水客','第二个剧情买水客','剧情买水客'],
    'buyer-waterSpace2':['普通居民','普通水客','买水居民'],'buyer-waterStockpiler':['囤水客','囤水人'],
    'buyer-panicBuyer':['恐慌客'],'buyer-corporateBuyer':['采购代表'],'buyer-scavWaterShopper':['寻水者']
  };
  const personWords=new Map(data.people.map(p=>[p.id,unique([
    p.name,p.id,p.market?.name,data.water.buyers[p.buyer]?.name,...p.appearance.codes,
    ...(visitorAliases[p.id]||[]),...(p.stages||[]).flatMap(s=>[...s.names,...s.aliases]),
    ...Object.values(p.offers||{}).flatMap(r=>r.names),...(p.appearance.stock||[]).map(s=>s.name)
  ].map(norm).filter(Boolean))]));
  const personLabel=p=>p.name+(p.route?' · '+p.route:'');
  const askPerson=id=>'questions.html?person='+encodeURIComponent(id);
  const personLink = id => {
    const p=people.get(id);
    return ref('person',id,p.name+(p.route&&(p.stages||p.stockViews||p.delivery)?' · '+p.route:'')+(p.pendingVisit?'（入口待核）':''));
  };
  const shopperLeads=i=>i.shoppers.filter(id=>!people.get(id).pendingVisit);
  const topicLink = id => ref('topic',id,topics.get(id).title);
  const answerLink = id => ref('answer',id,answers.get(id).question);
  const guideNames = {
    'assembler.html':'模块组装器', 'index.html':'犯罪金额计算器', 'guides.html':'攻略手册', 'steam-news.html':'官方公告',
    'guide-water-formal.html':'水商买家速查', 'guide-crime-cleanup.html':'善后与清证攻略', 'guide-crime-visual.html':'犯罪清理一图流'
  };
  const guideLink = link => `<a href="${esc(link)}">${esc(guideNames[link.split('#')[0]] || link)} ↗</a>`;
  // Resolve the requested preset first. The factory item always stays immutable.
  const presetWords=new Map(), presets=data.presets||{};
  for(const [id,p] of Object.entries(presets)){
    const names=[id];
    if(id.startsWith('full_'))names.push(p.label,'装满的'+items.get(p.id).name,'满装'+items.get(p.id).name);
    if(id.startsWith('loot_crate_'))names.push('随机'+items.get(p.id).name);
    if(id==='full_beer')names.push('装满的啤酒箱','满啤酒箱','整箱啤酒','满箱啤酒','满装啤酒','满装的啤酒箱');
    if(id.startsWith('random_')||id.endsWith('_used'))names.push(p.label);
    for(const name of names)presetWords.set(norm(name),id);
  }
  const lookupPreset = q => presetWords.get(norm(q));
  // Display names can change while the inventory identifier stays the same.
  function chooseForm(id,input,prior='base'){
    const forms=data.trade.forms[id];
    if(!forms)return 'base';
    const q=norm(input),old=Object.hasOwn(forms,prior)?prior:'base';
    if(id==='wine_bottle'){
      if(/仿品|仿制|红标|阴光莓/.test(q))return 'red';
      if(/空瓶|空酒瓶/.test(q))return 'base';
      if(/发酵中|正在发酵/.test(q))return 'ferment';
      const level=data.processing.wine.findIndex(t=>q.includes(t.name));
      if(level>=0)return 'wine'+level;
      const score=q.match(/(\d+)分/);
      if(/[-−]\s*\d+\s*分/.test(input))return 'wine0';
      return score?'wine'+[0,1,2,3,3,4,5][Math.min(6,Number(score[1]))]:old;
    }
    if(forms.fertilized)return /未受精|没(?:有)?受精|无受精|未授精|受精前|授精前/.test(q)?'base':/受精|授精/.test(q)?'fertilized':old;
    const scale=/巨大|特大|超大/.test(q)?'_xl':/小份|小号|小型|小梦帽菇/.test(q)?'_s':/大份|大号|大型|大梦帽菇/.test(q)?'_l':
      /普通大小|中份|正常大小/.test(q)?'':old.match(/_(?:s|l|xl)$/)?.[0]||'';
    if(forms.meal_cap){
      const ready=/没(?:有)?中和|未中和|不中和|中和前|原版梦帽菇/.test(q)?false:
        /中和|食用帽菇/.test(q)||old.startsWith('meal_cap');
      return ready?'meal_cap'+scale:scale?'dream_cap'+scale:'base';
    }
    const prefix=id==='kotton_fiber'?'kotton_plant':id;
    return scale?prefix+scale:'base';
  }
  function formSearch(input){
    const q=norm(input);
    const wineGrade=data.processing.wine.some(t=>q===t.name||q==='酒瓶'+t.name||q===t.name+'果酿');
    if(wineGrade||/酒瓶|果酿|红标/.test(q)&&/^(?:(?:阴光莓|荧光莓)?果酿|酒瓶|仿品|红标|仿制|发酵中|正在发酵|已完成|成品|[0-9]+分|的)+$/.test(q)){
      const v=chooseForm('wine_bottle',input);
      if(v!=='base')return [viewOf('wine_bottle',v)];
    }
    if(!/中和|食用帽菇|受精|授精|小份|大份|巨大|特大|超大/.test(q))return [];
    const result=[];
    for(const id of Object.keys(data.trade.forms)){
      const i=items.get(id);
      const name=norm(i.name),edible=id==='dream_cap'&&q.includes('食用帽菇');
      const eggs=id.endsWith('_roe')&&/^(?:已|未)?(?:受精|授精)(?:的?鱼卵|卵)?$/.test(q);
      if(!eggs&&!edible&&!q.includes(name))continue;
      const rest=q.replace(edible?'食用帽菇':name,'');
      if(!eggs&&!/^(?:已|未|没|没有|的|中和|水培|前|后|受精|授精|小份|大份|巨大|普通|特大|超大)*$/.test(rest))continue;
      const state=chooseForm(id,q);
      if(!Object.hasOwn(data.trade.forms[id],state))continue;
      result.push(viewOf(id,state));
    }
    return result.sort((a,b)=>b.name.length-a.name.length);
  }
  function viewOf(item, key, options={}) {
    const preset=typeof item==='string'&&lookupPreset(item);
    const p=presets[preset];
    const base=typeof item==='string'?items.get(p?.id||item):item;
    if(!base)return;
    const requested=String(options.charge);
    const reading=base.cellValue&&/^\d{1,5}$/.test(requested)&&+requested<=base.fields.charge?
      window.PSWork?.cellPrice(base.id,+requested):null;
    const s=base.view?.states.find(v=>v.key===(key||p?.view||reading?.view))||base.view?.states[0];
    const active=p&&(!s||s.key===p.view);
    const fields={...base.fields,...s?.fields};
    for(const k of Object.keys(fields))if(fields[k]==null)delete fields[k];
    let shape=s?.shape||base.shape;
    const turn=[1,2,3].includes(Number(options.turn))?Number(options.turn):0, flip=options.flip===true;
    if(flip)shape=shape.map(row=>[...row].reverse().join(''));
    for(let n=0;n<turn;n++)shape=[...shape[0]].map((_,i)=>shape.map(r=>r[r.length-i-1]).join(''));
    const overlay=data.overlays?.[base.overlay];
    const mark=overlay?.options.find(o=>o[0]===options.mark)?.[0]||'off';
    // Vessels with changing artwork use the actual view. A static tank only preselects the grade.
    const sampleGrade=base.waterTrade&&(!base.view||!base.waterVessel&&s.key==='base')&&/^[0-5]$/.test(String(options.grade))?Number(options.grade):undefined;
    const sampleCharge=reading&&reading.view===s?.key&&(!key||key===s.key)?Number(requested):undefined;
    const form=data.trade.forms[base.id]?.[s?.key];
    const label=form?.name?{name:form.name,en:form.en,loc:[...base.loc,form.loc],text:form.text??base.text}:{};
    const broken=s?.key==='broken'&&['furnace','moisture_farm'].includes(base.id);
    return {...base,...label,broken,variant:s,shape,fields,turn,flip,mark,sampleGrade,sampleCharge,sprite:s?.sprite||base.sprite,layers:s?.layers??base.layers,
      price:s?.price??base.price,path:s?.path??base.path,tags:s?.tags||base.tags,
      preset:active?p:null,lookup:active?preset:base.id};
  }
  function viewOptions(q){
    return {turn:q.get('turn'),flip:q.get('flip')==='1',mark:q.get('mark'),grade:q.get('grade'),charge:q.get('charge')};
  }
  function appendView(q,i){
    if(i.sampleGrade!=null)q.set('grade',i.sampleGrade);
    if(i.sampleCharge!=null)q.set('charge',i.sampleCharge);
    if(i.turn)q.set('turn',i.turn);
    if(i.flip)q.set('flip','1');
    if(i.mark&&i.mark!=='off')q.set('mark',i.mark);
  }
  function viewURL(i){
    const q=new URLSearchParams({id:i.lookup||i.id});
    if(i.variant&&i.variant.key!=='base'&&!i.preset)q.set('view',i.variant.key);
    appendView(q,i);
    return 'items.html?'+q;
  }
  const sprite = ({sprite:base,layers=[],turn=0,flip=false,mark='off',overlay}, limit=48) => {
    const [,,w,h]=base, scale=Math.min(limit/Math.max(w,h),limit>64?4:2);
    // Resolve all offsets in the source grid before scaling, including a 15 px battery and 3 px lamps.
    const rect=([x,y,a,b])=>`width:${a}px;height:${b}px;background-position:${-x}px ${-y}px`;
    const foreground=layers.map(l=>`<i class="ls-sprite" style="${rect(l.sprite)};left:${l.x||0}px;top:${l.y||0}px"></i>`).join('');
    const ui=mark==='off'?'':overlay==='tape'?`<i class="ls-tape" style="opacity:${mark==='pause'?.45:1}"></i>`:
      overlay==='mark'?`<i class="ls-mark" style="background:#${esc(mark)}"></i>`:'';
    return `<i class="ls-sprite" aria-hidden="true" style="${rect(base)};transform:translate(-50%,-50%) scale(${scale}) rotate(${-turn*90}deg) scaleX(${flip?-1:1})">${foreground}${ui}</i>`;
  };
  function artNotice(i) {
    if(!i.uniform)return '';
    if(i.uniform==='000000ff')return '纯黑';
    return parseInt(i.uniform.slice(-2),16)<10?'近透明':'单色';
  }
  const tile = (item,limit) => {
    const note=artNotice(item);
    return `<span class="ls-icon" data-item="${esc(item.id)}" data-view="${esc(item.variant?.key||'base')}">${sprite(item,limit)}${note?`<span class="ls-art-note" title="原版底图${note}">${note}</span>`:''}</span>`;
  };
  const portrait = (key,label='') => {
    if(!key)return '';
    const n=data.portraits[key];
    if(!Number.isInteger(n))return '';
    return `<span class="ls-portrait" data-face="${esc(key)}" ${label?'role="img" aria-label="'+esc(label)+'"':'aria-hidden="true"'}><i style="background-position:${n%8/7*100}% ${Math.floor(n/8)/(data.portraitRows-1)*100}%;background-size:800% ${data.portraitRows*100}%"></i></span>`;
  };
  const clientArt = p => p.appearance.example?portrait(p.appearance.example,p.name+' · '+p.appearance.mode):
    p.appearance.mode==='沿用成交记录'?'<span class="ls-register ls-from-sale">沿用上次<br>成交人像</span>':
    `<span class="ls-register" aria-label="多条柜台记录"><b>${p.appearance.codes.length}</b>分支</span>`;
  function viewName(it) {
    if(it.preset)return it.lookup.startsWith('loot_crate_')?'随机'+it.name:it.preset.label;
    if(!it.variant?.key||it.variant.key==='base'||it.variant.key==='fertilized')return it.name;
    return unique([it.name,...it.variant.label.split(' · ')]).join(' · ');
  }
  const pictureLink = it => `<a class="ls-chip" href="${esc(viewURL(it))}">${tile(it,28)}<span>${esc(viewName(it))}</span></a>`;
  const illustrated = id => pictureLink(items.get(id));
  // Ordinary counter visits can have several routes. Link to the exact invitation and lamp face.
  const counterInvites=[
    ['black_lamp','2','stock-CreateFoodThief','foodThief','食物窃贼','五种食物合抽 20 次，再加一份营养果。'],
    ['black_lamp','3','stock-CreatePettyThief','pettyThief','扒手','查随身杂货、单件机会与整批价。'],
    ['black_lamp','1','stock-CreateThief','thief','小偷','查普通带货和声望限制。品类灯牌另有货单。'],
    ['scav_token','base','stock-AddScavGeneralStock','scavGeneral','拾荒客 · 普通带货','查各天能带的物品，不走食品等品类灯牌的货单。'],
    ['sign_ruined_machine','base','visit-rm_scav','rm_scav','拾荒客 · 报废机器','按拆解等级备货。找工具要看退休废料客。']
  ];
  function displayCalls(i){
    if(i.id==='sign_water'){
      const {week,owners}=data.water.supply;
      return unique(week).map(code=>{
        const pid=owners[code],p=people.get(pid),days=week.flatMap((c,n)=>c===code?[n]:[]);
        return {pid,code,label:p.route.split(' · ').at(-1)+' · '+p.name,
          note:(code==='honestBadWaterSeller'?'未解锁时也选这位。':'')+'解锁后余 '+days.join(' 或 ')+'。',href:url('person',pid)};
      });
    }
    const active=i.variant?.key||'base';
    return counterInvites.filter(([id,view])=>id===i.id&&(active==='base'||id!=='black_lamp'||view===active))
      .map(([,,pid,code,label,note])=>({pid,code,label,note,href:url('person',pid)+'#offer-'+code}));
  }
  function stockLink(row,key){
    const forms=row.stockForms?.[key];
    if(forms)return forms.map(state=>stockLink({stockState:{[key]:state}},key)).join('');
    const state=row.stockState?.[key];
    if(state){
      const v=viewOf(key,state);
      if(state==='base')return `<a class="ls-chip" href="${esc(viewURL(v))}">${tile(v,28)}<span>${esc(v.name+' · '+v.variant.label)}</span></a>`;
      return pictureLink(v);
    }
    const choices=row.stockViews?.[key];
    if(choices)return choices.map(id=>pictureLink(viewOf(id))).join('');
    if(row.filledWater?.includes(key)){
      const g=data.water.buyers[row.buyer]?.grades[0];
      if(g==null)return ref('item',key,items.get(key).name+' · 装水','class="ls-chip" data-filled="water"');
      // The buyer accepts several grades. Show one accepted sample, never the empty sprite.
      const vessel=viewOf(key,'water_'+g,{grade:g});
      const photo=vessel.variant?.grade===g?tile(vessel,28):'';
      return `<a class="ls-chip" data-filled="water" data-sample="${g}" href="${esc(viewURL(vessel))}">${photo}<span>${esc(vessel.name)} · 装水示例（${esc(data.water.bands[g].name)}）</span></a>`;
    }
    return illustrated(key);
  }
  // No representative is implied by list order or by a mention in an example.
  function subjectItem(row){
    if(row.visual)return row.visual;
    if(row.subject?.startsWith('item:'))return viewOf(row.subject.slice(5),row.subjectView);
  }
  function subjectArt(row,limit=46){
    if(!row||row.type==='choice'||row.type==='unknown')return '';
    const it=subjectItem(row);
    if(it)return tile(it,limit);
    const p=row.subject?.startsWith('person:')&&people.get(row.subject.slice(7));
    if(p&&row.face){
      const group=p.appearance.groups.find(g=>(!row.visitCode||g.codes.includes(row.visitCode))&&data.portraitPools[g.pool].includes(row.face));
      if(group)return portrait(row.face,data.portraitPools[group.pool].length>1?group.label+' · 随机外观示例':p.name);
    }
    return p?clientArt(p):'';
  }
  const tapes=data.tapeIds.map(k=>items.get(k));
  const tapeTime=ms=>{
    const sec=Math.round(ms/1000);
    return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
  };
  const tapeTitle=({tape:t})=>t.no+' · '+t.condition+' · '+t.title;
  function tapeShelf(ids,selected){
    const subset=new Set(ids);
    const sets=new Map();
    for(const it of tapes)if(subset.has(it.id)){
      const {no}=it.tape;
      if(!sets.has(no))sets.set(no,[]);
      sets.get(no).push(it);
    }
    const line=it=>{
      const {id,tape:t}=it;
      const body=`<b>${esc(t.condition)}</b><span>${tapeTime(t.ms)}</span><small>${price(it)}</small>`;
      return selected===id?`<span aria-current="true">${body}</span>`:
        `<a href="${url('item',id)}" aria-label="${esc(tapeTitle(it))}，约 ${tapeTime(t.ms)}，基础价 ${price(it)}">${body}</a>`;
    };
    return `<div class="ls-tape-list">${[...sets].map(([n,rows])=>{
      const sample=rows.find(i=>i.id===selected)||rows[0],t=sample.tape;
      return `<div class="ls-record" data-tune="${n}">${selected?'':`<div>${tile(sample,36)}
        <span><b>${String(n).padStart(2,'0')}　${esc(t.title)}</b><small>${esc(t.artist)}</small></span></div>`}
        <div class="ls-formats">${rows.map(line).join('')}</div></div>`;
    }).join('')}</div>`;
  }
  function tapeMatches(text){
    const q=norm(text).replaceAll('卡带','磁带');
    const nr=q.match(/(?:磁带第?)(\d{1,2})(?!\d)|(?:第)?(\d{1,2})(?:号磁带|首)/);
    const suffix=q.match(/^磁带(\d+)([ld])$/);
    const rank=suffix?(suffix[2]==='l'?'受损':'损坏'):['完好','受损','损坏'].find(x=>q.includes(x));
    const n=nr?Number(nr[1]||nr[2]):null;
    const hit=tapes.filter(({id,tape:t})=>q===norm(id)||q.includes(norm(t.title))||q.includes(norm(t.en))||
      q.includes(norm(t.artist))||n===t.no||n===null&&/^(?:音乐)?磁带(?:完好|受损|损坏)$|^(?:完好|受损|损坏)(?:音乐)?磁带$/.test(q));
    return rank?hit.filter(i=>i.tape.condition===rank):hit;
  }
  function pictureGroup(heading,ids,row={}){
    if(!ids?.length)return '';
    const main=subjectItem(row),distinct=unique(ids),draw=k=>main?.id===k?pictureLink(main):stockLink(row,k);
    if(distinct.length<=8)return links(heading,distinct,draw);
    const groups=new Map();
    for(const id of distinct){
      const group=items.get(id).group;
      if(!groups.has(group))groups.set(group,[]);
      groups.get(group).push(id);
    }
    const lines=[...groups].map(([title,keys])=>{
      const body=title==='磁带'&&keys.length>=6&&keys.length%3===0&&keys.every(k=>items.get(k).tape&&
        tapes.filter(i=>i.tape.no===items.get(k).tape.no).every(i=>distinct.includes(i.id)))?
        tapeShelf(keys):`<div class="ls-pieces">${keys.map(draw).join('')}</div>`;
      return groups.size===1?body:`<div class="ls-part"><h4>${esc(title)} <small>${keys.length}</small></h4>${body}</div>`;
    }).join('');
    return `<section class="ls-links ls-chip-groups"><h3>${esc(heading)} · ${distinct.length}</h3>${lines}</section>`;
  }
  function sameDirectory(url,base){
    const dest=new URL(url),here=new URL(base,location.href);
    return dest.origin===here.origin&&dest.pathname===here.pathname&&!dest.searchParams.has('id')&&
      !dest.searchParams.has('person')&&!dest.searchParams.has('item')&&dest.searchParams.get('tab')===here.searchParams.get('tab');
  }
  function backToList(e){
    if(e.button||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
    const a=e.target.closest('a[data-directory]'),n=window.navigation;
    if(!a||!n?.canGoBack||n.currentEntry.index<1)return;
    const prev=n.entries()[n.currentEntry.index-1];
    if(prev?.url&&sameDirectory(prev.url,a.href)){
      e.preventDefault();
      history.back();
    }
  }
  // A selected exercise can print links to the same objects as the static directory.
  // Keep both descriptions but leave a single active link, including after changing inputs.
  function syncLinks(container){
    const hot=new Set([...container.querySelectorAll('.ls-outcome a,[data-trial-source] a')].filter(a=>!a.closest('details:not([open])')).map(a=>a.getAttribute('href')));
    for(const area of container.querySelectorAll('.ls-links')){
      const links=[...area.querySelectorAll('a[href]')];
      if(!links.length)continue;
      for(const link of links)link.hidden=hot.has(link.getAttribute('href'));
      for(const part of area.querySelectorAll('.ls-part'))part.hidden=!part.querySelector('a:not([hidden])');
      area.hidden=links.every(a=>a.hidden);
    }
  }
  function followExercise(target){
    const article=target.closest('article');
    if(!article)return;
    const sync=()=>syncLinks(article);
    sync();
    target.closest('details')?.addEventListener('toggle',sync);
    target.addEventListener('input',sync);
    target.addEventListener('click',e=>{if(e.target.closest('[data-farm]'))sync();});
  }
  const links = (heading,rows,fn,style='') => rows?.length ?
    `<section class="ls-links ${style}"><h3>${esc(heading)}</h3><div>${unique(rows).map(fn).join('')}</div></section>` : '';
  const evidence = (rows,hint='原版代码核对与离线推算。随机结果和 Mod 改动请以本局为准。') => `<details class="ls-evidence">
    <summary>依据与适用版本</summary><p>原版 ${esc(data.version)} · Build ${data.build}</p>
    <p>${esc(hint)}</p><ul>${unique(rows).map(row=>`<li><code>${esc(row)}</code></li>`).join('')}</ul></details>`;
  const corresponding = (list,key,id) => list.filter(row => row[key]?.includes(id)&&
    (key!=='people'||!row.contextPeople?.includes(id))).map(row=>row.id);
  // Only seed a trial when that input has the same meaning on both pages.
  const furnaceExamples={
    common_ore:{ore:2,scrap:0}, scrap_metal:{ore:0,scrap:2}, compacted_scrap_metal:{ore:0,scrap:2},
    furnace_module_blast:{blast:true,ore:2,scrap:1}, flux_agent:{flux:1,ore:2,scrap:0},
    advanced_flux_agent:{flux:2,ore:2,scrap:0}
  };
  function machineTrial(topic,i){
    if(!i||i.preset||i.broken)return;
    const {id,variant}=i;
    if(topic==='recycle'){
      if(id==='wine_bottle'&&variant&&variant.key!=='base')return;
      if(data.materials.intake.includes(id))return {material:id==='compacted_junk'?'junk':id};
    }
    if(topic==='smelt'){
      if(['junk','compacted_junk','furnace_module_junk'].includes(id))return {ore:0,scrap:0,convert:true,junk:6};
      if(Object.hasOwn(furnaceExamples,id))return furnaceExamples[id];
    }
    if(topic==='programmer'&&['module_programmer','module_programmer_hypertech'].includes(id))
      return {model:Number(id==='module_programmer_hypertech'),step:1,stored:0};
    if(topic==='rewrite'){
      const key=variant?.module||id;
      if(data.processing.programming.modules.includes(key))return {item:key};
    }
    if(topic==='modules'){
      if(i.generalSlot&&id!=='security_alarm')return {machine:id,performance:0,efficiency:0,quality:0};
      if(['system_module_efficiancy','system_module_performance','system_module_quality'].includes(id)){
        const {performance,efficiency,quality}=i.fields;
        return {performance,efficiency,quality};
      }
    }
  }
  // Send items that cannot use the example to the rule that applies to them.
  function readingContext(topic,i){
    if(!i||i.preset)return;
    const {id,variant}=i;
    if(topic==='lottery'&&['lottery_ticket','lottery_ticket_old'].includes(id)){
      const old=id==='lottery_ticket_old',miss=variant?.key==='changed';
      const hint=old?'同名的独立条目没有可核实的中奖记录。下方只查另一张当期票。':
        miss?'这张票没有中奖。下方只查另一张当期票。':'外观不能判断命中数。请核对这张票是否属于当期。';
      return {part:old||miss?2:0,hint,visual:true,blank:['matches']};
    }
    if(topic==='lottery-visit'){
      if(id==='lottery_info')return {part:2,hint:'首次说明是赠品。以下只算买票。',initial:{tickets:0,cards:0}};
      if(id==='scratcher')return {hint:'以买 1 张刮刮乐为例，不会自动补货。',initial:{tickets:0,cards:1}};
      if(id==='lottery_ticket')return {hint:'按向代表买 1 张新彩票举例。兑奖另看原票。',initial:{tickets:1,cards:0}};
    }
    if(topic==='scratch'&&id==='scratcher_stack')return {part:4,hint:'整叠先拆开。试算只填其中 1 张的图案。'};
    if(topic==='perfume'&&['neuroactive_perfume','pheromone_perfume'].includes(id))
      return {part:2,visual:true,hint:'这一款不能自动恢复。下方只算自动补充型「同步」。',blank:['uses','elapsed']};
    if(topic==='backpacks'&&id==='satchel')return {part:2,hint:'小挎包单独判断，不参与下方三款背包的抽取。'};
  }
  // A topic may explain how a second item consumes this one. Keep the reverse
  // reference in the index without promoting the other item's whole guide here.
  function itemReading(i){
    if(i.broken)return {topics:[],focus:[],questions:[]};
    const key=i.id,subject='item:'+key;
    const matches=row=>row.items?.includes(key);
    const packet=data.processing.packages[key];
    const topicsForItem=data.articles.filter(matches).filter(row=>{
      if(row.id==='package')return !!packet;
      if((row.id==='recycle'&&key==='compacted_junk')||
          (row.id==='smelt'&&['compacted_scrap_metal','junk','compacted_junk'].includes(key)))return true;
      if(row.subject.startsWith('item:')&&row.subject!==subject){
        const other=row.subject.slice(5);
        return i.related.includes(other)||(i.peers||[]).includes(other)||i.madeBy.includes(other)||
          (row.id==='tape-player'&&i.tape)||['vending','fountain','cell','scratch','lottery','coin'].includes(row.id);
      }
      return true;
    });
    const questions=data.faq.filter(matches).filter(q=>q.subject===subject||q.subject==='question'||
      (i.name.length>1&&q.question.includes(i.name))).map(q=>q.id);
    // Only promote links with an explicit subject, a matching workflow or a
    // directly selectable lab input. Other applicable articles stay available.
    const focus=topicsForItem.filter(row=>row.subject===subject||readingContext(row.id,i)?.part||
      (i.waterTrade&&['buyers','water-looks'].includes(row.id))||
      (i.programmable&&row.id==='modules')||
      (i.group==='水培与种子'&&['grow','seedback'].includes(row.id))||
      ['ice-cargo','clinic-offers','lottery-visit'].includes(row.id)
    ).map(r=>r.id);
    return {topics:topicsForItem.map(a=>a.id),focus,questions};
  }
  function atlasHeading(section){
    const active=section==='people';
    const part=(on,label,target)=>on?`<h1>${label}</h1>`:`<a href="${target}">${label}</a>`;
    const count=active?data.people.length+' 组人物与柜台':data.items.length+' 件物品 · '+new Set(data.items.map(i=>i.group)).size+' 个分类';
    return `<div class="ls-heading ls-atlas-heading">
      <nav aria-label="图鉴分类" class="ls-books">${part(!active,'物品图鉴','items.html')}${part(active,'人物图鉴','mechanics.html?tab=people')}</nav>
      <p>${count}<small>正式版 ${esc(data.version)} · Build ${data.build}</small></p></div>`;
  }
  const heading = (title,label,summary) => `<div class="ls-heading"><div>
    <p class="eyebrow">深空当铺 <span>${esc(label)}</span></p><h1>${esc(title)}</h1>
    </div><p>${esc(summary)}<small>正式版 ${esc(data.version)} · Build ${data.build}</small></p></div>`;
  const opt = (value,label) => `<option value="${esc(value)}">${esc(label)}</option>`;
  const empty = (summary,action='') => `<div class="ls-empty"><img src="assets/cat-mark.png" width="64" height="64" alt="">
    <p>${esc(summary)}</p>${action}</div>`;
  const mounts = {UNIVERSAL:'通用', HYDROPONIC:'水培', DNA_MANIPULATOR:'DNA 编辑', PRINTER:'打印',
    FURNACE:'熔炉', ALARM:'警报', CHEM:'化学设备', EVAPORATOR:'蒸发器'};
  const labels = {
    storageGrid:'内部格位',energy:'基础耗电',capacity:'容积',vesselPrice:'容器底价',uses:'最多使用次数',calories:'热量',charge:'储电上限',contraband:'违禁等级',
    copies:'每批份数',durability:'基础耐久',effect:'附加效果',efficiency:'效率',efficiencyRatio:'效率系数',grow:'基础进度',
    harvest:'收获物',mount:'模组类型',nutrientRange:'营养容差参数',nutrientTarget:'营养目标',nutrients:'营养消耗参数',output:'额定输出',
    performance:'性能', performanceRatio:'性能系数', pore:'过滤尺寸', prints:'打印产物', quality:'质量',qualityRatio:'质量系数',
    reducesPower:'性能降低耗电',requires:'每批材料',requiresModule:'产物所需模组',speed:'基础处理速度',tier:'初始等级',water:'基础用水量',yeast:'酵母强度',yield:'基础收获量'
  };
  function fieldValue(key,v) {
    if (key === 'storageGrid') return (v[3]?v[3]+' 页，每页 ':'')+v.slice(0,2).join(' × ')+' · '+
      (v[3]?'共 ':v.length===3?'可用 ':'')+number(v[2]??v[0]*v[1])+' 格';
    if (key === 'requires') return Object.entries(v).map(([k,n]) => items.get(k).name + ' × ' + n).join('、');
    if (['requiresModule','harvest','prints'].includes(key)) return items.get(v).name;
    if (key === 'mount') return mounts[v] || v;
    if (key === 'water') return number(v)+' mL';
    if (key === 'nutrients') return number(v)+' µL / 进度';
    if (key === 'nutrientTarget'||key === 'nutrientRange') return (v/100).toFixed(2)+'%';
    if (key === 'calories') return number(v)+' 千卡';
    if (key === 'capacity') return number(v/1000)+' mL';
    if (key === 'vesselPrice') return number(v)+' ¢';
    if (['performance','quality','efficiency'].includes(key)) return (v > 0 ? '+' : '') + number(v) + '%';
    if (typeof v === 'boolean') return v ? '是' : '否';
    return typeof v==='number' ? number(v) : v;
  }
  // Include ID so homonyms remain addressable even when their translated labels match.
  const words = new Map(data.items.map(i=>[i.id,unique([i.name,i.en,i.id,...i.alias].map(norm).filter(Boolean))]));
  function findItems(query) {
    const q = norm(query);
    if (!q) return data.items;
    if(q==='卡带')return tapes;
    const preset=lookupPreset(query);
    if(preset)return [items.get(presets[preset].id)];
    const found=tapeMatches(query);
    if(found.length&&(/^(?:音乐)?(?:磁|卡)带第?\d|^第?\d+号(?:磁|卡)带/.test(q)||items.get(q)?.tape))return found;
    const hits = [];
    for(const row of data.items) {
      const names = words.get(row.id);
      const rank = names.includes(q) ? 0 : names.some(n=>n.startsWith(q)) ? 1 : names.some(n=>n.includes(q)) ? 2 : -1;
      if(rank !== -1||found.includes(row)) hits.push({row,rank:rank===-1?3:rank});
    }
    return hits.sort((a,b)=>a.rank-b.rank||(a.row.tape&&b.row.tape?tapes.indexOf(a.row)-tapes.indexOf(b.row):0)).map(r=>r.row);
  }
  // A form must satisfy the entire search on its own. A capacity describes
  // the container, whereas a size such as 3×2 is the current outer footprint.
  const searchParts=value=>String(value||'').normalize('NFKC').toLowerCase().trim()
    .replace(/([lcths])\s*[型形]/g,'$1形').replace(/([0-9])\s*[×x*]\s*(?=\d)/g,'$1×')
    .replace(/(\d)\s+(ml|l|毫升|升|格|瓶|点|%)(?![a-z])/g,'$1$2');
  let catalogIndex;
  function indexCatalog(){
    const all=window.PSWork.tradeGoods;
    return data.items.filter(i=>all.has(i.id)).map(item=>{
      const names=[...words.get(item.id)];
      if(item.paperAction==='literacy')names.push('需要识字','文盲不能看');
      if(item.paperAction==='visible')names.push('文盲也能看','不要求识字');
      if(item.paperAction==='owned')names.push('需要自有','先拥有');
      if(item.requests)names.push('市场委托','委托留货',...item.requests.map(r=>norm(r.title)));
      if(item.summons)names.push(norm(item.name.replace('霓虹','')));
      const matchForms=[],pack=data.processing.packages[item.id];
      // Only use specific, unambiguous state names. Avoid broad labels such as
      // "state 2" and thresholds that represent many different fill levels.
      for(const s of item.view?.states||[]){
        const first=norm(s.label.split(' · ')[0]);
        const full=pack&&data.presets[pack.preset].view===s.key;
        const selectors=[];
        if(full)selectors.push('满装','装满');
        if(pack&&s.key==='base')selectors.push('空','空包装');
        if(s.grade!=null)selectors.push(first);
        if(data.processing.fish[item.id]&&/^age[345]$/.test(s.key))selectors.push(first);
        if(item.id==='beerCase'){
          selectors.push((s.key==='base'?'0':s.key)+'瓶');
          if(full)selectors.push('满箱');
        }
        if(/^(?:[ctlhs]形|原形|空|空瓶|空箱|已受精|未受精|普通|小份|大份|巨大|破损品|待机|发酵中|未解锁|已解锁|已装入内容|空槽|打印中|开关开启|开关关闭|只剩底座|未装容器|已装容器|幼鱼|亚成体|无液体|有液体)$/.test(first))selectors.push(first);
        if(selectors.length)matchForms.push({state:s.key,selectors:unique(selectors),preset:full?pack.preset:''});
      }
      if(item.waterTrade&&(!item.waterVessel||!item.view))data.water.bands.forEach((b,grade)=>matchForms.push({selectors:[norm(b.name)],grade}));
      return {item,names,matchForms};
    });
  }
  // Exact item names only surface reviewed relations, never passing mentions.
  let topicIndex;
  function findTopics(input,group='',focus=''){
    const q=norm(input),parts=unique(input.trim().split(/[\s，、,]+/u).map(norm).filter(Boolean));
    const chosen=row=>(!group||row.group===group)&&(!focus||row.focus===focus);
    if(!q)return data.articles.filter(chosen);
    if(!topicIndex)topicIndex=data.articles.map(row=>{
      const direct=(row.people||[]).filter(k=>!row.contextPeople?.includes(k));
      const title=norm(row.title),tags=(row.words||[]).map(norm);
      const names=[...row.items.flatMap(k=>words.get(k)),...direct.flatMap(k=>personWords.get(k)||[])];
      const lead=[row.short,...row.sections.map(s=>s.heading)].map(norm);
      const body=row.sections.flatMap(s=>s.blocks).map(norm);
      return {row,title,tags,names,lead,body};
    });
    const key=lookupPreset(q),ids=key?[data.presets[key].id]:q.length>1?
      [...words].filter(([,names])=>names.includes(q)).map(([id])=>id):[];
    const results=[];
    for(const {row,title,tags,names,lead,body} of topicIndex){
      if(!chosen(row))continue;
      if(ids.length&&!ids.some(k=>row.items.includes(k))&&title!==q&&!tags.includes(q))continue;
      const weight=s=>norm(row.id)===s||title===s?120:
        tags.includes(s)?43:title.includes(s)?36:names.includes(s)?30:
        tags.some(t=>t.includes(s))?22:names.some(t=>t.includes(s))?17:
        lead.some(t=>t.includes(s))?13:body.some(t=>t.includes(s))?5:
        norm(row.group).includes(s)||norm(row.focus).includes(s)?2:0;
      const joint=weight(q);
      const scores=parts.length>1?parts.map(weight):[];
      const score=scores.length&&scores.every(Boolean)?scores.reduce((a,b)=>a+b,0)/scores.length+joint:joint;
      if(score||ids.length){
        const subject=row.subject.startsWith('item:')&&ids.includes(row.subject.slice(5))?45:
          row.subject.startsWith('person:')&&norm(people.get(row.subject.slice(7))?.name)===q?15:0;
        results.push({row,score:score+subject});
      }
    }
    return results.sort((a,b)=>b.score-a.score).map(x=>x.row);
  }
  function catalogFind(query){
    let value=searchParts(query);
    // An event is a price filter on initial items. It never selects a different grade or a preset.
    const eventKeys=[];
    value=value.split(/\s+/).filter(t=>{
      const n=data.rumours.findIndex(r=>r.name===(t==='医疗物资短缺'?'医疗用品短缺':t));
      if(n<0)return true;
      eventKeys.push(n);return false;
    }).join(' ');
    if(eventKeys.length){
      const result=value?catalogFind(value):data.items;
      return result.filter(i=>i.priceEvents&&!i.preset&&(!i.variant||i.variant.key==='base')&&i.sampleGrade==null&&
        eventKeys.every(n=>i.priceEvents.cases.some(([v])=>n===v)));
    }
    if(/模组|模块|module/.test(value)){
      value=value.replace(/(^|\s)([cthsl])(?=\s|$)/g,'$1$2形');
    }
    if(!value)return data.items;
    const preset=lookupPreset(value);
    if(preset)return [viewOf(preset)];
    if(['荧光莓果酿','果酿'].includes(norm(value)))return [items.get('wine_bottle')];
    const special=formSearch(value),exact=findItems(value);
    const direct=new Map(special.map(i=>[i.id,i]));
    for(const x of exact)if(!direct.has(x.id))direct.set(x.id,x);
    if(special.length||exact.some(i=>i.tape))return [...direct.values()];
    if(!window.PSWork)return [...direct.values()];
    const size=value.match(/(?:^|\s|(?<=[\u3400-\u9fff]))(\d{1,2})×(\d{1,2})(?:格)?(?!\d)/);
    const areaKey=!size&&value.match(/(?:占格?\s*|(?<![\d×]))(\d{1,3})格(?!位)/);
    const volume=value.match(/(?<![\d.\-])(\d+(?:\.\d+)?)\s*(ml|l|毫升|升)(?![a-z])/);
    const charge=value.match(/(?<![\d.\-])(\d{1,5})(?:点|[％%])/)||
      (/电池/.test(value)&&value.match(/\s(\d{1,5})$/));
    if([size,areaKey,volume,charge].filter(Boolean).length>1)return [...direct.values()];
    const units=size||areaKey||volume||charge,plain=units?value.replace(units[0],' '):value;
    const split=plain.split(/[\s,，、]+/g).map(norm).filter(Boolean);
    if(!units&&!split.length)return [...direct.values()];
    const named=exact.some(r=>words.get(r.id).includes(norm(value)));
    const added=[];
    for(const {item,names,matchForms} of (catalogIndex||=indexCatalog())){
      const fields=item.fields;
      if(named&&!direct.has(item.id))continue;
      if(volume&&fields.capacity!==Math.round(Number(volume[1])*(/^(l|升)$/.test(volume[2])?1000000:1000)))continue;
      if(charge&&!item.cellValue)continue;
      const okay=t=>names.some(a=>a.includes(t))||item.tags.includes(t)||item.group===t||
        (t==='有内部格位'&&storageArea(item)>0)||
        (split.length>1&&item.group.split('与')[0]===t);
      // Intersect state selectors before accepting an alias. “纯水” also
      // occurs in “纯水桶”, but it cannot describe the 幽灵水 sample.
      let candidates=matchForms,selected=false;
      const pass=split.every(t=>{
        let best=0;
        const states=[];
        if(!charge)for(const f of matchForms)for(const word of f.selectors){
          if(word.length<best||!(t.startsWith(word)||t.endsWith(word)))continue;
          const remainder=(t.startsWith(word)?t.slice(word.length):t.slice(0,-word.length)).replace(/^的|的$/g,'');
          if(remainder&&!names.some(n=>n.includes(remainder))&&!item.tags.includes(remainder))continue;
          if(!remainder&&split.length===1&&!/^(?:[ctlhs]形|满装|装满)$/.test(word)&&f.grade==null&&!item.waterTrade)continue;
          if(word.length>best){best=word.length;states.length=0;}
          states.push(f);
        }
        if(!best)return okay(t);
        selected=true;
        candidates=candidates.filter(f=>states.includes(f));
        return candidates.length>0;
      });
      if(!pass)continue;
      const match=selected&&candidates[0];
      let picked=item;
      if(charge){
        let n=Number(charge[1]);
        if(charge[0].endsWith('%')){
          if(n>100)continue;
          n=Math.ceil(fields.charge*n/100);
        }
        if(n>fields.charge)continue;
        const reading=window.PSWork.cellPrice(item.id,n);
        picked=viewOf(item,reading.view,{charge:n});
      }else if(match)picked=match.preset?viewOf(match.preset):viewOf(item,match.state,{grade:match.grade});
      if(size&&(picked.shape[0].length!==+size[1]||picked.shape.length!==+size[2]))continue;
      if(!size&&areaKey&&area(picked)!==+areaKey[1])continue;
      if(direct.has(item.id)){
        if(match||charge)direct.set(item.id,picked);
      }else if(units||match||split.length>1||names.includes(norm(value))||!direct.size)added.push(picked);
    }
    if(added.length>1&&split.length){
      const rank=i=>split.includes(norm(i.name))?0:split.some(t=>words.get(i.id).includes(t))?1:2;
      added.sort((a,b)=>rank(a)-rank(b));
    }
    return [...direct.values(),...added];
  }
  // Verify names and variants against the same rules as the item page.
  // Merely appearing on a related-items list does not prove either direction.
  let visitorSupply;
  function hasSupply(row,id){
    if(!visitorSupply){
      visitorSupply=new Map();
      for(const p of data.people){
        const stock=Object.entries(p.offers||{}).flatMap(([code,r])=>Object.keys(r.lines).filter(k=>
          items.get(k).offerRoutes?.some(([person,visit])=>person===p.id&&visit===code)));
        if(p.supplier||p.delivery||p.farmStock||p.eventStock||p.id===data.weeklyStock.person)stock.push(...p.items);
        if(stock.length)visitorSupply.set(p.id,new Set(stock));
      }
    }
    return id?!!visitorSupply.get(row.id)?.has(id):visitorSupply.has(row.id);
  }
  // Carry only attributes whose meanings agree on both records. A level
  // threshold is an illustration, not an exact charge typed by a player.
  function peerView(item,id){
    const target=items.get(id),key=item.variant?.key;
    const grade=item.variant?.grade??item.sampleGrade;
    if(item.waterTrade&&target.waterTrade&&grade!=null)return viewOf(target,'water_'+grade,{grade});
    if(item.waterTrade&&target.waterTrade&&waterExample(item).component&&target.view?.states.some(s=>s.key===key))return viewOf(target,key);
    if(item.cellValue&&target.cellValue){
      const n=item.sampleCharge;
      if(n!=null&&n<=target.fields.charge)return viewOf(target,window.PSWork.cellPrice(id,n).view,{charge:n});
      if(n==null&&key)return viewOf(target,key);
    }
    const same=key&&key!=='base'&&target.view?.states.find(s=>s.key===key);
    if(same&&(key==='fertilized'||/^age\d+$/.test(key)&&same.label.split(' · ')[0]===item.variant.label.split(' · ')[0]||
        item.programmable&&target.programmable&&/^[clths]$/.test(key)))return viewOf(target,key);
    return viewOf(target);
  }
  const compareFamily=i=>data.processing.crops[i.id]?'seed':i.feeding?'meal':data.storage.bags[i.id]?'bag':'';
  const peerKey=i=>i.id+':'+(i.variant?.key||'base');
  let choices;
  function peerOptions(item,curated=[]){
    const family=compareFamily(item);
    if(!family)return [];
    if(!choices){
      choices={seed:[],meal:[],bag:[]};
      for(const row of data.items){
        const k=compareFamily(row);
        if(!k||!window.PSWork.tradeGoods.has(row.id))continue;
        const variants=k==='meal'&&data.stories.mealForms[row.id];
        for(const form of variants?Object.keys(variants):['base']){
          const v=viewOf(row,form);
          const name=keyLabel(v,!!variants);
          choices[k].push({name,value:peerKey(v),item:v});
        }
      }
      for(const group of Object.values(choices))group.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
    }
    const used=new Set([peerKey(item),...curated.map(k=>peerKey(peerView(item,k)))]);
    return choices[family].filter(r=>!used.has(r.value));
  }
  function keyLabel(item,forms){
    return forms&&item.variant?.key==='base'?item.name+' · '+item.variant.label.split(' · ')[0]:viewName(item);
  }
  function visitLink(row,i,role){
    const query=new URLSearchParams({[role]:i.lookup||i.id});
    if(!i.preset&&i.variant&&(role!=='good'||i.variant.key!=='base'))query.set('state',i.variant.key);
    appendView(query,i);
    query.set('person',row.id);
    return 'mechanics.html?'+query;
  }
  // The atlas records the ingredient in a single-component example. It cannot
  // be recovered from a player's bottle colour. The number is one sample in the band.
  function waterExample(i){
    if(!i||!i.waterTrade)return;
    const model=i.id,capacity=i.fields.capacity,grade=i.variant?.grade??i.sampleGrade;
    if(grade!=null)return {model,ml:capacity/1000,grade};
    const match=i.variant?.key.match(/^(blue|red|dark)(?:_(10|25|50|75|100))?$/);
    if(!match)return {model,ml:0,grade:-1};
    const component={blue:'water',red:'organic_waste',dark:'heavy_metal'}[match[1]];
    const pct=Number(match[2]||100),ml=capacity*pct/100000;
    return {model,ml,component,pct,grade:component==='water'?0:6};
  }
  function visitTrade(i,who){
    const W=window.PSWork;
    if(!W.tradeGoods.has(i.id)||!W.tradeById.has(who))return;
    if((i.preset||i.variant&&i.variant.key!=='base')&&
       !data.processing.packages[i.id]&&!data.trade.forms[i.id]&&!i.waterTrade)return;
    const grade=i.waterTrade?waterExample(i).grade:-1;
    const variant=data.trade.forms[i.id]?i.variant?.key||'base':'base';
    const fill=data.processing.packages[i.id]?i.variant?.content?.[1]||0:0;
    return W.shopOffers({item:i.id,variant,grade,fill,who})[0];
  }
  function visitProduct(value){
    const q=norm(value);
    if(!q||q.length<2)return [];
    if(q==='荧光莓果酿'||q==='果酿')return data.processing.wine.map((t,n)=>viewOf('wine_bottle','wine'+n));
    const grade=data.water.bands.findIndex(b=>norm(b.name)===q);
    if(grade>=0)return data.items.filter(i=>i.waterVessel).map(i=>viewOf(i,'water_'+grade,{grade}));
    const found=catalogFind(value).filter(i=>window.PSWork.tradeGoods.has(i.id));
    const exact=found.filter(i=>i.preset||words.get(i.id).includes(q));
    if(exact.length)return exact;
    const parts=value.trim().split(/\s+/).map(norm);
    const forms=found.filter(i=>i.variant||i.sampleGrade!=null);
    if(forms.length){
      const named=forms.filter(i=>parts.some(t=>words.get(i.id).includes(t)));
      return named.length?named:forms;
    }
    if(found.length<=12&&(parts.length>1||found.some(i=>i.summons&&norm(i.name.replace('霓虹',''))===q)))return found;
    return [];
  }
  function visitRequest(input){
    const value=input.trim(),tokens=value.split(/\s+/);
    const goods=visitProduct(value);
    const grade=data.water.bands.findIndex(b=>norm(b.name)===norm(value));
    if(goods.length||tokens.length<2)return {goods,grade};
    // Either name or product can be written first. Do not treat a partial ID
    // as a person name on its own.
    for(const end of [false,true]){
      const name=norm(end?tokens.at(-1):tokens[0]);
      if(name.length<2)continue;
      const ids=new Set(data.people.filter(p=>personWords.get(p.id).some(t=>t.includes(name))||
        [p.kind,p.route].some(t=>norm(t).includes(name))).map(p=>p.id));
      if(!ids.size)continue;
      const term=(end?tokens.slice(0,-1):tokens.slice(1)).join(' ');
      const hits=visitProduct(term);
      if(hits.length)return {goods:hits,ids,term,name,grade:data.water.bands.findIndex(b=>norm(b.name)===norm(term))};
    }
    return {goods:[],grade:-1};
  }
  function visitSource(row,i){
    const key=i.variant?.key;
    const grade=i.variant?.grade??i.sampleGrade;
    if(i.id==='rat'&&key?.endsWith('_d'))return;
    const confirmedPreset=i.preset&&row.stockViews?.[i.id]?.includes(i.lookup);
    if(i.preset?!confirmedPreset:!hasSupply(row,i.id))return;
    const paths=offerPaths(i).filter(p=>p.pid===row.id);
    const constrained=key!=null||grade!=null;
    if(!constrained||i.preset)return {item:i,paths};
    // Only prove a specific form from a matching stock record. An empty
    // container is not a water sample, even when sold by a water buyer.
    const accepted=paths.filter(p=>{
      if(p.other)return false;
      const rule=row.offers[p.code],states=rule.forms?.[i.id]||row.stockForms?.[i.id];
      if(states)return states.includes(key);
      if(i.waterTrade)return grade==null&&key==='base'&&!!rule.emptyBuyer;
      if(data.processing.packages[i.id])return false;
      if(data.trade.forms[i.id])return key==='base';
      return true;
    });
    const ice=row.eventStock==='ice'&&grade===1;
    const specific=!!(i.waterTrade||data.processing.packages[i.id]||data.trade.forms[i.id]);
    if(!accepted.length&&(paths.length||specific)&&!ice)return;
    return {item:i,paths:accepted,unconfirmed:!specific};
  }
  function invitationFor(row,item){
    const pair=item.summons?.find(([pid])=>pid===row.id);
    if(pair){
      const code=pair[1];
      return {item,code,href:url('person',row.id)+'#offer-'+code,label:row.offers[code].title};
    }
    if(row.id==='estimates'&&data.processing.appraisal.ranks.some(r=>r.certificateId===item.id))
      return {item,code:'scavAppraisalRandom',href:url('person',row.id),label:'随机鉴定委托'};
    const call=displayCalls(item).find(t=>t.pid===row.id);
    if(call)return {item,...call};
  }
  function visitPair(row,request){
    if(request.ids&&!request.ids.has(row.id))return;
    let seller,buyer,clearance,invitation,related=false;
    if(request.goods.length===1)invitation=invitationFor(row,request.goods[0]);
    for(const item of request.goods){
      seller||=visitSource(row,item);
      const offer=visitTrade(item,row.id);
      if(offer?.accepted){
        const match={item,offer};
        if(offer.code==='merchant'&&!(item.waterTrade&&waterExample(item).ml)&&!request.ids)clearance||=match;
        else buyer||=match;
      }
      if(!item.variant&&item.sampleGrade==null&&!item.preset&&row.items.includes(item.id))related=true;
    }
    return {seller,buyer,clearance,invitation,related};
  }
  function formMatches(offer){
    const changed=id=>Object.entries(data.trade.forms[id]).find(([,s])=>s.clients);
    const roe=Object.keys(data.trade.forms).filter(k=>k.endsWith('_roe'));
    const links=[],id='dream_cap',match=changed(id);
    if(match){
      const [,s]=match;
      const ok=s.clients.includes(offer.rule.code);
      if(ok!==offer.inventory.has(id))links.push(ok?
        '中和后收 '+pictureLink(viewOf(id,'meal_cap'))+'，未中和的不收。':
        '只收未中和的梦帽菇。中和后改按食物验货。');
    }
    if(roe.some(k=>offer.inventory.has(k)&&!changed(k)?.[1].clients.includes(offer.rule.code)))
      links.push('可收列表中的罗非鱼卵限未受精。受精后本分支不收。');
    if(offer.rule.code==='merchant')links.push('三种罗非鱼卵受精后仍可清仓出售。');
    const wine=data.trade.forms.wine_bottle;
    const buys=key=>wine[key].clients?.includes(offer.rule.code);
    const drink=buys('wine1'),high=buys('wine4'),red=buys('red');
    if(drink||high||red){
      const html=[];
      if(drink)html.push('普通果酿 1 分起可收');
      else if(high)html.push('普通果酿需 5 分起，按奢侈品验货');
      if(buys('ferment'))html.push('发酵中和最低档也能清仓');
      if(red)html.push('红标仿品'+(wine.red.conditional?.includes(offer.rule.code)?'还要看本次是否拒收违禁品':'可过品类检查'));
      links.push(html.join('。')+'。'+pictureLink(viewOf('wine_bottle',drink?'wine1':high?'wine4':'red')));
    }else if(offer.inventory.has('wine_bottle'))links.push('列表中的酒瓶指空瓶。开始发酵后不再按日用品验货。');
    return links.length?'<div data-form-matches>'+links.map(s=>'<p>'+s+'</p>').join('')+'</div>':'';
  }
  function wineState(i){
    const key=i.variant?.key;
    if(i.id!=='wine_bottle'||!key||key==='base')return;
    if(key==='ferment')return {use:'发酵已经开始。当前不能再装水，也不能靠催陈器提速。此时只有普通商人通过验货。',
      obtain:'在瓶内开始发酵后进入此状态。普通果酿至少放一颗荧光莓，瓶内液体达到 749 mL。',step:'剩余进度从 4 开始。无酵母通常等 4 个周期，普通酵母和酵母生物反应器等 2 个，超级酵母等 1 个。'};
    if(key==='red')return {use:'红标仿品，基础价 44 ¢，带有 2 级违禁品标记。不随夜间陈化涨价，催陈器也不接收。',
      obtain:'这是合成酵母对应的独立成品。普通果酿得 3 分时不会生成红标。',step:'普通商人不收。按当前仿品标记验货，部分来客当次会拒收违禁品。'};
    const n=Number(key.slice(-1)),tier=data.processing.wine[n];
    return {use:tier.name+'。'+(n===0?'只可按普通商人清仓分支验货。自有瓶可倒空再用。':
      n>=4?'同时按酒精、物质和奢侈品验货。若要等奢侈品买家，先留意当次预算。':'可按酒精和物质验货，尚未到奢侈品档。'),
      obtain:'普通果酿完成发酵时，酒分达到本档（'+i.variant.label.split(' · ')[1]+'）。',
      step:'完工单位值 100 ¢，品质修正 '+(tier.mod>0?'+':'')+tier.mod+'%。普通成品每次陈化给单位值加 3 ¢，再看品质、行情和议价。'+(n?'用完会重置为空瓶。':'该档不启用普通饮用操作。')};
  }
  const fishByItem=new Map(Object.values(data.processing.fish).flatMap(s=>s.ids.map(k=>[k,s])));
  function fishState(i){
    const s=fishByItem.get(i?.id);
    if(!s)return;
    const species=s.ids.at(-1),key=i.variant?.key||'base';
    const stage=i.id===species?({age3:3,age4:4,age5:5}[key]||2):s.ids.indexOf(i.id);
    const age=s.stageStartDays[stage],water=s.stageWaterNeedMl[stage],fertilized=key==='fertilized';
    const label=['鱼卵','鱼苗','幼鱼','亚成体','成体','老年'][stage];
    const next=s.stageStartDays[stage+1],breed=s.maxHunger*s.breedHungerRatio;
    let use,route='';
    if(stage===0){
      if(fertilized){
        use='已受精，下次成长检查可孵化为鱼苗。虽然仍有热量数值，受精后已移除食物'+(i.id==='graft_tilapia_roe'?'和医疗':'')+'分类，不能再按未受精的鱼卵卖给专门买家。';
        route='未受精卵在成长检查时遇到同缸、同种、饱食至少 '+breed+' 的存活成年或老年雄鱼，就会受精。';
      }else{
        use=i.detail.use;
        route='同缸的'+items.get(species).name+'中，每尾存活且饱食至少 '+breed+' 的成年或老年雌鱼，在本轮水质检查后各有 '+s.breedChancePercent+'% 机会产一组未受精卵。产卵不要求雄鱼，格子不够可能留不下。';
      }
    }else if(stage===1){
      use='一组 '+s.groupCount+' 尾共用 '+water+' mL。到 '+next+' 日龄会拆成单尾。鱼苗离开养殖缸过夜会整组消失。';
    }else{
      const role=s.power?'这一阶段每晚可供 '+s.power[stage]+' 点电。已死亡或带挨饿标记时不发电。':
        s.eggGramsPerNight?stage>=4?'生命至少 '+number(s.maxHealth*s.eggRegrowHealthRatio)+' 才能积卵。每推进 1 日龄最多加 '+s.eggGramsPerNight+' 克，当前目标 '+number(window.PSWork.roeJars({stage}).target)+' 克。':
          '到 '+s.stageStartDays[4]+' 日龄才开始检查积卵。养殖户带来的是 10 日龄亚成体。':
        s.skinGraftGrams?'按实际体重每满 '+s.skinGraftGrams+' 克可多得一片植皮片。':
        s.ignoresWaste?'忽略有机废物伤害，也不受污泥饲料粒的劣质判定影响。缺水仍会掉生命。':
        s.groupCount?stage>=4?'可以留作繁殖。产卵看雌鱼，受精另看同种雄鱼。':'想留种，养到 '+s.stageStartDays[4]+' 日龄再查饱食。':
        '普通鳗鱼不发电，可产鳗鱼肉片。';
      use=label+' · '+(s.diet==='Omnivore'?'杂食':'肉食')+'，每尾需水 '+number(water)+' mL。'+role;
      if(species==='sturgeon'&&stage===2)route='这里只展示幼鱼的属性。暂未核实正常取得幼年鲟鱼的途径。';
      if(stage>=3)route='在循环水养殖系统中养到 '+age+(next?' 至 '+(next-1)+' 日龄':' 日龄或以上')+'。鱼龄按成长推进，不等同于开店天数。';
    }
    return {s,species,stage,age,water,label,next,breed,fertilized,use,route};
  }
  function animalUse(i){
    if(i.id==='rat'){
      const n=area(i);
      return i.variant?.key.endsWith('_d')?'已死亡，不再吃食或成长。图示占 '+n+' 格，仍计入拥挤和卫生，两项都要算。':
        '图示占 '+n+' 格，计入笼内拥挤。夜间扣掉消耗后，饱食低于 375 / 500 才会找食物。';
    }
    if(i.id==='mouse_trap'){
      const key=i.variant?.key;
      if(key==='cheese')return '已放合成奶酪。本晚有 50% 机会捕到老鼠，12.5% 只损失奶酪，37.5% 保留奶酪。';
      if(key==='m'||key==='f')return '槽里已有'+(key==='m'?'雄':'雌')+'鼠。本晚不再抽取，想继续捕鼠要先腾空槽位。';
      return '空槽每晚有 1% 机会捕到老鼠。放入合成奶酪后变成 50%，有鼠占槽时停止抽取。';
    }
  }
  // The selected form determines some inputs. Unobserved conditions remain editable examples.
  const yeasts={wine_yeast:1,wine_superyeast:2,wine_yeast_infinite:3};
  function farmTrial(lab,i){
    if(!i||i.preset)return;
    const {id,variant,fields}=i;
    if(lab==='vintage'&&Object.hasOwn(yeasts,id))return {yeast:yeasts[id]};
    if(lab==='ageWine'&&id==='wine_bottle')return {count:Number(/^wine[0-5]$/.test(variant?.key)),quality:0};
    if(['cropCycle','cropNutrients','harvest'].includes(lab)){
      const crop=k=>Object.hasOwn(data.processing.crops,k);
      const module=fields.mount==='HYDROPONIC'&&id.startsWith('farm_module_');
      const seed=crop(id)?id:id==='hydroponic'?variant?.crop:module?i.related.find(crop):null;
      if(!seed||!crop(seed))return;
      if(lab==='harvest'){
        const nightmare=id==='farm_module_nightmare_cap';
        return {seed,modules:Number(module&&!nightmare),nightmare,fertile:id==='nutrifruit_seed'&&variant?.key==='modified'};
      }
      const stats={seed,performance:module?fields.performance:0};
      if(lab==='cropCycle')stats.efficiency=module?fields.efficiency:0;
      return stats;
    }
    if(i?.id==='rat'&&lab==='cage'){
      const dead=i.variant?.key.endsWith('_d'),size=area(i);
      return {live:dead?0:size,dead:dead?size:0,waste:0,health:100};
    }
    const f=fishState(i);
    if(!f)return;
    const {s,species,age,stage,fertilized}=f;
    if(lab==='tank')return {species,age,count:1,other:0};
    if(lab==='hatch'&&s.groupCount){
      if(stage===0)return {species,females:0,males:fertilized?0:1,eggs:fertilized?0:1,fertilized:fertilized?1:0};
      const mature=Number(stage>=4);
      return {species,females:mature,males:mature,eggs:0,fertilized:0};
    }
    if(lab==='growth'&&stage>0)return {species,industrial:s.diet==='Carnivore'?0:100,meat:s.diet==='Carnivore'?100:0};
    if(lab==='fishParts'&&stage>=2)return {species};
    if(lab==='roeJars'&&s.eggGramsPerNight)return stage<4?{stage,grams:0,history:0}:
      {stage,grams:window.PSWork.roeJars({stage}).target,history:0};
    if(lab==='ras'&&s.power)return {juvenile:+(stage===2),adolescent:+(stage===3),adult:+(stage>=4)};
  }
  function useEvidence(i) {
    const note=(basis,text)=>({basis,text});
    if(i.broken)return note('形态判定','破损品不会在夜间'+(i.id==='furnace'?'炼锭或处理垃圾':'收集水')+'。装上电池也不会恢复生产。');
    const d=i.detail,f=i.fields;
    const wine=wineState(i);
    if(wine)return note('形态判定',wine.use);
    if(i.id==='lottery_ticket'&&i.variant?.key==='changed')
      return note('形态判定','这张彩票已经核对，命中不足两个号码，不能兑奖。1 ¢ 是未中奖后留下的物品价值。');
    if(i.id==='tutorial_book'&&i.variant?.key==='changed')
      return note('形态判定','里面至少有 1 张教学页。封面看不出装了多少张，取出最后一张才恢复空书外观。');
    if(i.id==='water_test_strip'&&i.variant&&i.variant.key!=='base')
      return note('形态判定','检测时显示「'+i.variant.label.split(' · ')[0]+'」，纯度'+i.variant.label.split(' · ')[1]+'。可打开记录核对原容器。试纸已经用过，基础价 0 ¢。');
    if(i.id==='portable_water_purifier'&&i.variant?.key==='used')
      return note('形态判定','柜台的用过预设只剩 15–50 点耐久。满标准瓶需 8 点，满水桶需 60 点，整桶处理不了。对自己的非空容器使用，目标为 98%。');
    if(i.id==='nutrifruit_seed'&&i.variant?.key==='modified')
      return note('形态判定','可育种子的图示基础价是 8 ¢。按解放后新建种子的默认特性，采收返 3 粒。改变过返种特性时要另算。');
    if(i.id==='hydroreed_seed'&&i.variant?.key==='growing')
      return note('形态判定','这是正在生长的芦苇，仍是同一粒种子。产不产滤芯取决于开工时装入的专用模组。');
    if(i.variant?.key==='changed'&&data.equipment.components[i.id]?.removable)
      return note('形态判定','这里只剩底座。拆解机会跳过，既不再占处理名额，也不会再给一份材料。');
    if(i.variant?.key==='vessel'){
      const tip={
        evaporator:'图里只确认装了输入容器。液体里要有可蒸发成分才运行，想回收还要检查接收槽和质量加成。',
        heating_plate:'已装容器不代表在加热。容器里要有液体，还得开启加热档。当前温度和目标值要分开看。',
        blender:'容器已就位。还要看剩余容量和原料类型，容器已满时停止搅拌。放入的原料可能立即被消耗。',
        chem_finisher:'槽里已有容器。若仍无法出货，先看是否选了产品、容器是否为空，以及当前内容能否满足所选配方。'
      }[i.id];
      if(tip)return note('形态判定',tip);
    }
    const fish=fishState(i),animal=animalUse(i);
    if(fish||animal)return note('养殖',fish?.use||animal);
    if(i.id==='dream_cap'&&i.variant?.key.startsWith('meal_cap'))return note('形态判定','水培中和后的食用帽菇。收成仍用梦帽菇编号，按食物验货，没有普通梦帽菇的违禁品标记。');
    if (d?.use) return note('专门说明',d.use);
    if (f.prints) return note('打印配方',`打印产物为${items.get(f.prints).name}，每批 ${f.copies} 份。`);
    if (f.harvest) return note('水培收成',`在水培系统中种植，产物为${items.get(f.harvest).name}。${f.requiresModule?'需要'+items.get(f.requiresModule).name+'。':''}`);
    if (f.mount) return note('模组属性',`${mounts[f.mount]}类模组。${f.effect || i.text || '实际属性看当前等级、形状与词条。'}`);
    if (i.text) return note('原版说明',i.text);
    if (f.capacity) return note('容量',`可容纳 ${fieldValue('capacity',f.capacity)} 液体。实际内容物另计。`);
    if (f.calories) return note('热量',`带有热量数值（${number(f.calories)}）。加工条件或其他效果待核实。`);
    if (i.tape) {
      const t=i.tape;
      return note('磁带曲目',`第 ${t.no} 首《${t.title}》的${t.condition}版，约 ${tapeTime(t.ms)}。${t.rank===2?'损坏版也能播。':''}自有磁带放入播放器的「磁带」区才会加入播放列表。`);
    }
    const leads=shopperLeads(i);
    if (leads.length) {
      const demand=unique(leads.flatMap(id=>people.get(id).route.split('、')).filter(t=>i.tags.includes(t)));
      return note('初始收购','按原版初始状态，可作为'+(demand.join('或')||'柜台')+'商品出售。已有 '+leads.length+' 条收购分支，成交还要看验货和预算。');
    }
    if (i.group==='打印芯片') return note('目录类型','3D 打印机的蓝图载体。');
    return note('无说明','');
  }
  const useOf=i=>useEvidence(i).text;
  function tapeCounter(id){
    if(id===data.tapeSupply.sellers[0])return '内部第 7 天首次介绍，此后每 7 天一次，对话结束才摆货。普通抽取会尝试一盘损坏版。受损看天数百分比，完好看天数减 20 的百分比，最低 0%，最高 100%。另有 20% 尝试补受损、10% 尝试补完好。普通抽取会重复。';
    if(id===data.tapeSupply.sellers[1])return '常规来店在第一句开始时摆货，夜访的常规库存也尝试补缺。损坏 8%、受损 4%、完好 2%。损坏版全齐会改为随机。第 6 天的序章介绍、扩建推销和夜间「特别供货」不套用这组数。';
    return '';
  }
  function tapeSources(i){
    if(!i.tape)return [];
    const rank=i.tape.rank;
    const seller=['普通抽取用内部天数减 20 的百分比，另有 10% 尝试补缺','普通抽取用内部天数的百分比，另有 20% 尝试补缺','普通抽取尝试一盘，不排除已持有的曲目'][rank];
    return [i.detail?.obtain,
      '供应商从内部第 7 天起每 7 天来一次，'+seller+'。'+(rank!==2?'普通概率最低 0%，最高 100%。':'')+
      '杰克逊常规库存有 '+[2,4,8][rank]+'% 尝试补缺。均为该品相总机会，选曲和摆放另算。',
      rank===2?'垃圾场成功生成战利品有 1% 尝试。后勤服务部物资箱、治安部物证柜的随机填充在幸运 0 时分别有 20%、15% 尝试。神秘仰慕者除内部第 2 天外，判定送礼后再以 15% 尝试。':'',
      '补缺优先整首没收过的曲目。'+(rank===2?'损坏版全齐后改为 14 首随机。':'已拥有这一版时跳过它，普通随机仍能重复。')].filter(Boolean);
  }
  const tapeEvidence=i=>i.tape?[...data.tapeSupply.refs,...(i.tape.rank===2?data.tapeSupply.damagedRefs:[])]:[];
  const weeklyRows=new Map(data.weeklyStock.lines.map(line=>[line.item,line]));
  const weeklyGate=key=>data.weeklyStock.gates.find(g=>g.key===key);
  function weeklyDetail(id){
    const pack=data.processing.packages[id];
    if(pack)return '每件装 '+pack.count+' 份'+items.get(pack.product).name;
    if(id==='large_bottled_water')return '每瓶装 2,000 mL 基础水，配比随机';
    if(id==='energy_credit')return '满电 100 点';
    if(id==='water_filter')return '每件耐久 400';
    if(['mini_bottle','water_pitcher','wine_bottle','50ml_cylinder'].includes(id))return '空容器';
    return '';
  }
  function retiredValue(i){
    const r=data.retiredStock;
    if(r.species.includes(i.id))return (i.id==='sturgeon'?'10 日龄雌鱼':'0 日龄幼鱼')+' · '+r.unit[i.id]+' ¢';
    if(i.id==='rat')return '5 龄 · 固定 '+r.unit.rat+' ¢，额外 '+r.unit.extra+' ¢';
    return '';
  }
  function weeklySource(i){
    const row=weeklyRows.get(i.id);
    if(!row||i.preset&&data.processing.packages[i.id]?.preset!==i.lookup)return '';
    const gate=weeklyGate(row.gate),note=weeklyDetail(i.id);
    return '供应商从内部第 7 天起每 7 天一次，'+(gate?'解锁「'+gate.title+'」后':'每次')+
      '尝试摆出 '+row.n+' 件'+(note?'（'+note+'）':'')+'。';
  }
  function crateLabel(box,id){
    const row=data.crateContents[box].goods[id];
    const rate=n=>number(n)+'%';
    if(row.food)return '食品表抽两次，每次约 '+rate(row.rates[0]);
    if(row.charges)return row.charges.map(([lo,hi],i)=>{
      const p=i<(row.fixed||0)?'固定尝试':rate(row.rates[i-(row.fixed||0)]);
      return p+' '+lo+(lo===hi?'':'–'+hi)+' 点';
    }).join('、');
    let desc=row.rates.length?row.rates.map(rate).join('、'):'固定尝试';
    if(row.wine)desc='解锁酿酒后，'+desc;
    if(row.life)desc+='，耐久 '+row.life;
    if(row.real!=null)desc+=row.real?'，真品':'，仿冒品';
    if(row.plain)desc+='，原形，无随机词条';
    if(row.preset){
      const n=data.processing.packages[id]?.count;
      desc+=n?'，满装 '+n+' 份':id==='node_medium'?'，固定辅助节点':'，随机形状';
    }
    return desc;
  }
  function crateSources(i){
    return i.crates.filter(box=>!i.preset||data.crateContents[box].goods[i.id].preset===i.lookup);
  }
  function crateOrigin(i){
    const entries=crateSources(i);
    if(!entries.length)return '';
    const rows=entries.map(k=>items.get(k).name+'（'+crateLabel(k,i.id)+'）');
    return '随机箱线索为'+rows.join('、')+'。以上按幸运 0 列出放入前的尝试，实际入箱还要看空间。';
  }
  function cratePicture(box,id){
    const row=data.crateContents[box].goods[id];
    const state=row.charges&&data.crateContents[box].examples[box==='eng_box'?'high':'low'].placed.find(t=>t.id===id);
    const it=viewOf(row.preset||id,state?.view);
    let label=viewName(it);
    if(state)label=it.name+' · 图为 '+state.charge+' 点';
    if(row.preset?.startsWith('random_')&&id!=='node_medium')label+=' · 图为原形';
    if(row.plain)label+=' · 原形';
    if(row.real!=null)label+=row.real?' · 真品':' · 仿冒品';
    return `<a class="ls-chip" data-crate-good="${id}" href="${esc(viewURL(it))}">${tile(it,28)}<span>${esc(label)}</span></a>`;
  }
  // A named supplier may have several unrelated encounters. Always carry the code.
  function offerURL(item,path){
    const rule=people.get(path.pid).offers[path.code];
    const specific=item.sampleCharge!=null||item.sampleGrade!=null||item.turn||item.flip||
      item.mark&&item.mark!=='off'||!item.preset&&item.variant&&item.variant.key!=='base';
    const target=Object.keys(rule.lines).length>1||specific?visitLink(people.get(path.pid),item,'good'):url('person',path.pid);
    return target+'#offer-'+encodeURIComponent(path.code);
  }
  function offerPaths(i){
    return (i.offerRoutes||[]).filter(([pid])=>!i.preset||i.preset.sources?.[pid]).map(([pid,code])=>{
      const rule=people.get(pid).offers[code];
      const gift=!!(rule.gift||rule.giftItems?.includes(i.id));
      const states=rule.forms?.[i.id]||people.get(pid).stockForms?.[i.id];
      const ranges=rule.chargeRanges?.[i.id];
      const misses=i.sampleCharge!=null&&ranges&&!ranges.some(([lo,hi])=>i.sampleCharge>=lo&&i.sampleCharge<=hi);
      const other=misses||i.broken||states&&i.variant&&!states.includes(i.variant.key)||!!wineState(i)||i.id==='rat'&&i.variant?.key.endsWith('_d');
      const packed=!!rule.packed?.includes(i.id);
      const line=(misses?'不供应当前所选电量。':other?'不供应当前所选形态。':'')+(packed?'随包出售。':'')+rule.lines[i.id];
      return {pid,code,title:rule.title,line,other,gift,packed,inventory:rule.inventory,accept:!!rule.accept,emptyStock:!!rule.emptyBuyer&&!rule.isMinor,exchange:!!rule.exchange,install:!!rule.install,settlement:!!rule.settlement,sale:!(other||gift||rule.exchange||rule.install||rule.settlement)};
    });
  }
  const couriersByItem=new Map(Object.values(data.delivery).map(order=>[order.id,order]));
  // Only classify an actual offer, order, reward or transfer. Related NPCs also include buyers.
  function originFacts(i){
    const paths=offerPaths(i),tape=i.tape,order=couriersByItem.get(i.id);
    const includes=pid=>!i.preset||!!i.preset.sources?.[pid];
    const doctor=includes('jackson')&&data.jackson.stock[i.id];
    const stock=paths.find(r=>r.sale);
    const delivery=paths.find(r=>r.gift||r.exchange||r.install||r.settlement);
    const lesson=!i.preset&&['gift','furnace'].includes(doctor?.lesson);
    const offers=(stock?.packed?stock.title+' · 随包出售':stock?.title)||(order&&includes(order.paid)?order.name+' · 电话订货':
      doctor?.regular||doctor?.special?'杰克逊博士':weeklySource(i)||tape?'供应商':'');
    const handover=delivery?.title||(order&&includes(order.free)?order.name+' · 电话赠品':
      lesson?'杰克逊博士 · 教学赠品':tape?.rank===2?'神秘仰慕者 · 随机赠品':'');
    return {
      vendors:i.preset?Object.keys(i.preset.sources||{}).length:i.vendors.length||paths.length,
      offers,handover,loot:!i.preset&&(i.loot||tape?.rank===2),crates:crateSources(i).length||tape?.rank===2,
      madeBy:!i.preset&&i.madeBy.length,obtain:!i.preset&&i.detail?.obtain
    };
  }
  // Item-level verdict. A transaction for one form does not establish the others.
  const linkedOnly=new Set(['界面选项','委托人带来','店内常设','机内构件','开局障碍','随设备生成']);
  function sourceReview(i){
    const kind=i.accessKind;
    if(!window.PSWork.tradeGoods.has(i.id))return {level:'内容范围限制',basis:'保留登记与已有线索'};
    if(linkedOnly.has(kind))return {level:'独立取得不适用',basis:kind};
    if(kind==='已查路径未启用')return {level:'已查路径未启用',basis:kind};
    if(kind==='同名异项')return {level:'同名实物另列',basis:kind};
    if(kind==='仅核到定义')return {level:'尚待研究',basis:kind};
    if(kind==='其他系统有记录'||kind==='前置入口待证')return {level:'仅有线索',basis:kind};
    const f=originFacts(i);
    const basis=[i.checkedRoute&&(i.detail.access||'已核发放或产出'),f.offers&&(offerPaths(i).find(p=>p.sale)?.packed?'包内物品':'出售或订货'),f.handover&&'赠品或交付',
      f.loot&&'垃圾场抽取',f.crates&&'物资箱抽取',f.madeBy&&'种植或打印'].filter(Boolean);
    if(basis.length)return {level:'已核取得途径',basis:basis.join('、')};
    if(f.vendors||f.obtain)return {level:'仅有线索',basis:f.vendors?'柜台记录':'产物记录'};
    return {level:'尚待研究',basis:'入口待核'};
  }
  function canStock(i){
    return sourceReview(i).level==='已核取得途径';
  }
  function sources(i,showBoxes=true) {
    const wine=wineState(i);
    if(wine)return wine.obtain+'已核进货记录和打印配方均指空瓶。';
    if(i.tape)return tapeSources(i).join('');
    const paths=offerPaths(i);
    const details=paths.length?[...paths.map(r=>r.title+'，'+r.line),...(i.offerLimits||[]),...(paths.some(r=>r.sale)?['出售的商品还要看柜台空间。']:[])]:[];
    if(i.preset&&paths.length){
      const more=unique(Object.keys(i.preset.sources||{}).filter(id=>!paths.some(r=>r.pid===id)).map(id=>people.get(id).name));
      return details.join('')+(more.length?weeklySource(i)+'另有生成记录涉及'+more.join('、')+'，请按来访分支核对。':'')+(showBoxes?crateOrigin(i):'');
    }
    if(i.preset){
      if(i.lookup==='full_beer')return '红魔鬼电话介绍有 1 满箱赠品。常规小单为 1 满箱，累计消费达到 400 ¢ 后可订大单 2 满箱，每箱 8 瓶。';
      const keys=Object.keys(i.preset.sources||{});
      if(!keys.length)return crateSources(i).length?(showBoxes?crateOrigin(i):''):'还没有核实这个预设的获取途径。';
      const who=unique(keys.map(x=>people.get(x).name));
      return weeklySource(i)+'查到直接生成这项预设的柜台记录，涉及'+who.join('、')+'。要看对应来访分支和实际抽取。'+(showBoxes?crateOrigin(i):'');
    }
    const parts = [];
    const fish=fishState(i);
    if(fish?.route)parts.push(fish.route);
    if(i.id==='rat'&&i.variant?.key.endsWith('_d'))parts.push('所选为死亡状态。下面的开局、捕获和商人记录指活体。');
    if (i.detail?.obtain) parts.push(i.detail.obtain);
    if(weeklySource(i))parts.push(weeklySource(i));
    if (i.madeBy.length) parts.push('产出线索为'+i.madeBy.map(k=>items.get(k).name).join('、')+'。');
    if(i.crates.length)parts.push(crateOrigin(i));
    if (i.loot) parts.push('垃圾场的抽取表中有记录，出现与否看本次抽取。');
    parts.push(...details);
    const other=i.vendors.filter(pid=>!paths.some(r=>r.pid===pid));
    if (other.length) parts.push('柜台物品记录涉及'+other.map(k=>people.get(k).name).join('、')+'。可能是顾客自带物品或随机库存，不能保证买到。');
    if (i.eventVessels)parts.push('供水危机生效时，'+i.eventVessels.map(k=>people.get(k).name).join('、')+'会各自尝试带来一只空的'+i.name+'。事件每轮只选这两位采购者中的一位。');
    const others=i.buyerStock?.filter(k=>!i.eventVessels?.includes(k));
    if (others?.length) parts.push(others.map(k=>people.get(k).name).join('、')+'还会尝试摆出空容器。');
    return parts.join('');
  }
  const withUnits=text=>esc(text).replace(/(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)? (?:¢|mL|µL|L|点|千卡)/g,'<span class="ls-unit">$&</span>');
  function boardDiagram(t){
    const rows=t.grid.map(row=>row.map(n=>n<0?'×':n||'·').join(' '));
    return `<div class="ls-board" role="img" aria-label="${esc(rows.join(' / '))}" style="--cols:${t.grid[0].length}">${t.grid.flat().map(n=>
      `<span class="${n===-1?'locked':n?'part part-'+n%4:'free'}">${n<0?'×':n||'·'}</span>`).join('')}</div>`;
  }
  window.PSL = {readingContext,machineTrial,counterInvites,displayCalls,waterExample,farmTrial,fishState,wineState,boardDiagram,itemReading,formMatches,chooseForm,formSearch,offerURL,offerPaths,originFacts,crateSources,crateLabel,cratePicture,retiredValue,weeklyGate,weeklyRows,weeklySource,weeklyDetail,tapeCounter,tapeSources,tapeEvidence,tapes,tapeTime,tapeTitle,tapeMatches,tapeShelf,personWords,personLabel,askPerson,data,items,people,topics,answers,withUnits,esc,norm,unique,number,area,storageArea,price,size,url,ref,itemLink,personLink,shopperLeads,topicLink,answerLink,
    guideLink,sprite,tile,artNotice,viewOf,viewOptions,viewURL,viewName,lookupPreset,portrait,clientArt,subjectArt,subjectItem,pictureLink,pictureGroup,backToList,followExercise,illustrated,stockLink,links,evidence,corresponding,heading,atlasHeading,opt,empty,labels,fieldValue,words,findItems,catalogFind,findTopics,compareFamily,peerOptions,peerView,peerKey,visitLink,visitTrade,visitRequest,hasSupply,visitPair,useOf,useEvidence,sourceReview,canStock,sources};
})();
