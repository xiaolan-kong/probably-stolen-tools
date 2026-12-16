'use strict';
(() => {
  if(!window.PSL)return;
  const {data,items,topics,people,esc,norm,links,unique,topicLink,answerLink,guideLink,personLink,illustrated,
    subjectArt,pictureGroup,portrait,clientArt,evidence,corresponding,heading,opt,empty,url}=window.PSL;
  const $=id=>document.getElementById(id),root=$('main'),params=new URLSearchParams(location.search);
  const type=params.has('person')?'person':'topic',person=type==='person';
  const target=params.get(person?'person':'id');
  const home=`<a href="mechanics.html" data-directory>机制百科</a>`;
  const nav=label=>`<nav class="breadcrumbs" aria-label="当前位置">${home}<span>/</span><span>${esc(label)}</span></nav>`;
  root.addEventListener('click',window.PSL.backToList);
  const pool = key=>data.portraitPools[key];
  function gallery(id,heading){
    const keys=pool(id);
    return `<details class="ls-fold ls-gallery"><summary>${esc(heading)} · ${keys.length} 种</summary>
      <div>${keys.map((k,i)=>`<figure>${portrait(k)}<figcaption>${i+1}</figcaption></figure>`).join('')}</div></details>`;
  }
  function remainingNotes(row){
    const notes=row.appearance.notes;
    if(retiree(row)||row.id===data.weeklyStock.person||row.offers?.revQuartermaster)return [];
    if(row.delivery)return notes.filter(t=>t.includes('初始预算'));
    return notes;
  }
  function appearance(row){
    if(row.appearance.mode==='沿用成交记录')return '<div class="ls-identity"><p>这类来客没有单独的头像池。请对照原交易记录。</p></div>';
    const a=row.appearance,g=a.groups[0],count=pool(g.pool).length;
    const variant=a.mode==='剧情变化',counter=a.mode==='柜台汇总',phased=a.mode==='分段外观';
    let intro='';
    if(counter&&a.example)intro=count>1?
      '这些来访编号共用 '+count+' 种候选。标题展示其中一种，实际外观会变。请按分支核对货单。':
      '这些来访编号共用这个固定形象。请按分支核对货单与出现条件。';
    else if(counter)intro='这里合并了多个来访编号。按分支查外观和随身物品，不能靠显示名认人。';
    else if(phased)intro='这里展示邀请时的一种外观。各阶段分别选择形象。';
    else if(variant)intro='这里展示初遇形象。后续外观随剧情和选择变化。';
    else if(a.fallback)intro=`简中版指定的“${esc(a.fallback)}”没有可用图片，游戏会改从拾荒客中选一张。这里展示回退示例。`;
    else if(count>1)intro=`${esc(g.label)} · ${count} 种候选。这里只展示一种，实际来访可能换人像。请结合称呼、对话和需求辨认。`;
    else intro='这个分支使用固定形象。其他来客也可能共用同一张图。';
    return `<div id="visit-notes" class="ls-identity"><p>${intro}</p>
      ${variant?`<details class="ls-fold"><summary>查看 ${a.groups.length} 种剧情外观（含剧透）</summary><div class="ls-stages">${a.groups.map(v=>`<figure>${portrait(pool(v.pool)[0])}<figcaption>${esc(v.phases.join('、'))}</figcaption></figure>`).join('')}</div></details>`:
        (counter&&!a.example)||phased?a.groups.map(v=>`<div class="ls-branch">${portrait(phased&&v===g?a.example:v.example||pool(v.pool)[0])}<div><strong>${esc(v.label)}${pool(v.pool).length>1?'示例':''}</strong>
          <small>${esc(unique(v.codes).map(c=>a.stock?.find(s=>s.code===c)?.name||row.stages?.find(s=>s.code===c)?.label||c).join('、'))}${v.fallback?' · 原版回退':''}</small>${pool(v.pool).length>1?gallery(v.pool,'可选外观'):''}</div></div>`).join(''):
        count>1?gallery(g.pool,'查看原版候选') : ''}
      ${a.aug?`<details class="ls-fold"><summary>同样的交易也可能遇到特殊来客</summary><p>改造人事件开启后，${a.eventAug?'事件安排的这位买家':'展示柜的材料或医疗分支'}可能被选来伪装。外观可沿用原样，也可换成其他群体或改造人的形象。这里只列候选，不预测本次来访。</p>${gallery(a.aug,'改造人外观')}${gallery(a.mismatch,'其他群体外观')}</details>`:''}
      ${remainingNotes(row).map(t=>`<p>${esc(t)}</p>`).join('')}
      ${row.kind==='柜台记录'&&!row.offers&&!row.draws?.length&&!a.visit&&!a.notes.length&&!a.also.length?'<p class="ls-muted">具体来访日期和触发条件待核实。</p>':''}
      </div>`;
  }
  function visitBody(row){
    const names=unique(row.stages.flatMap(x=>x.names));
    const multi=row.stages.length>1,plot=row.kind==='委托与剧情'||row.appearance.mode==='剧情变化';
    const title=multi?`查看 ${row.stages.length} 段来访${plot?'（含剧透）':''}`:'查看来访编号';
    return `<div class="ls-visits">
      ${names.length&&(names.length>1||names[0]!==row.name)?`<p><strong>游戏称呼</strong>　${esc(names.join('、'))}</p>`:''}
      ${row.chapter==='mentor'||row.delivery||Object.values(row.routeChecks||{}).includes('invite')?'':row.visitNotes.map(s=>`<p>${esc(s)}</p>`).join('')}
      <details class="ls-fold"><summary>${title}</summary>
        <dl class="ls-facts">${row.stages.map(s=>`<div id="stage-${esc(s.code)}"><dt>${esc(s.label)}</dt><dd>${esc(s.code)}<small data-route-evidence>${esc(data.visitRoutes[s.code])}</small>${s.aliases.length?`<small>另有调度名 ${esc(s.aliases.join('、'))}</small>`:''}</dd></div>`).join('')}</dl>
      </details></div>`;
  }
  function farmCounter(row){
    const s=row.farmStock,fish=s.kind==='fish',lookup=window.PSL.stockLink;
    const link=key=>lookup(row,key);
    const sizes=data.retiredStock.rats.map(k=>lookup({stockState:{rat:k}},'rat'));
    const fixed=Object.entries(s.fixed),n=fixed.reduce((n,[,x])=>n+x,0);
    const first=fish?data.retiredStock.eggs:['rat','nutrifruit'];
    const cells=keys=>`<ul class="ls-weekly-goods">${keys.map(k=>k==='rat'?
      sizes.slice(0,2).map(art=>`<li>${art}<strong>× 1</strong></li>`).join(''):
      `<li>${link(k)}<strong>× ${s.fixed[k]}</strong></li>`).join('')}</ul>`;
    const more=fish?`<h3>水产养殖 II · 另抽三条</h3>
      <p>每次三选一，可以重复。两种鳗鱼为 0 日龄，第一、三抽雄，第二抽雌。鲟鱼为 10 日龄雌鱼。</p>
      <div class="ls-quick">${s.extra.map(link).join('')}</div>`:
      `<h3>额外 0–4 只 · 每种各抽一次</h3><p>生长速度、预期产仔数各有雌雄两种。固定两只每只 120 ¢，额外每只 500 ¢，尚未计供货商加价。</p>
      <details class="ls-fold"><summary>这批老鼠的四种可能外观</summary><p>固定和额外个体都可能出现以下外观。备货时约 275–425 克，图鉴按整档标示。</p><div class="ls-quick">${sizes.join('')}</div></details>`;
    const key=fish?'stockfish':'stockrats';
    return `<section class="ls-copy" data-retired-counter data-offer="${esc(s.code)}" id="offer-${esc(s.code)}"><h2>每次固定备货 · ${n} 件</h2>
      <p>${fish?'三种卵均已受精。养殖系统自带空水箱。':'老鼠一雄一雌。下图按不足 400 克展示，两只各自的体重可能不同。'}</p>
      ${cells(first)}<details class="ls-fold"${location.hash==='#offer-'+s.code?' open':''}><summary>查看其余固定物品</summary>${cells(row.items.filter(k=>s.fixed[k]&&!first.includes(k)))}</details>
      ${more}<p><a href="${url('topic',key)}#try">算出现概率与购买价格 →</a></p>
      <p class="ls-muted">只卖货，不收购。这里按对话结束时的备货清单统计。若有“库存页码”，可用箭头翻页。</p></section>`;
  }
  const retiree=row=>row.offers&&data.processing.weekly.find(s=>s.person===row.id);
  function repeatVisits(row){
    const s=retiree(row);
    if(!s)return '';
    const dates=[s.first,s.first+7,s.first+14].map(day=>'第 '+day+' 天').join('、');
    return `<section class="ls-copy" data-return-week><h2>每周什么时候来</h2>
      <p>${esc(s.gate)}。按游戏内部天数，<strong>${dates}</strong>……每隔 7 天检查一次。缺货牌会挡住周排班。</p>
      <p><b>${s.appointment?'另外预约':'解锁时'}</b>　${esc(s.extra)}</p></section>`;
  }
  function courierBill(row){
    const key=row.delivery;
    if(!key)return '';
    const r=data.delivery[key],s=data.processing.phone[key],gift=row.id===r.free;
    const link=window.PSL.stockLink(row,r.id),pack=key==='brewer',chem=key==='chem';
    const line=(title,detail)=>`<li><b>${title}</b><div>${detail}</div></li>`;
    const shipment=tier=>{
      const order=window.PSWork.delivery({supplier:key,tier});
      const qty=order.count+' '+order.unit+(pack?'（'+order.count*8+' 瓶）':'');
      const count=order.variance?'菜单 '+order.menu+' 支，离线空柜 '+qty:qty;
      return line(tier?'大单':'小单',`${count} · 通常等 ${s.delay[tier]} 天<br>
        整批付 <strong>${order.cost} ¢</strong>，本家累计加 ${order.credit} ¢`);
    };
    const paid=gift?'':`<ul class="ls-leaves">${shipment(0)}${shipment(1)}</ul>
      <p>本家累计满 <b>${s.unlock} ¢</b> 才能下大单。名片和赠样不计入。常规订单冷却 ${s.cooldown} 天。</p>
      <p class="ls-muted">以空柜、原价、整批优惠 20% 为例。每件的优惠分别取整后计入累计，整批付款只取整一次。有对应股东升级时优惠 35%。${key==='pharma'?'大单示例按 10 支，实机净增仍待核。':''}</p>`;
    const timing=gift?'介绍电话安排次日送样。先清出连续空格，放下的赠品直接归你。放不下的不会转到库存页。':
      '放不下时请翻库存页。有供货商人脉时等待减 1 天，只有早晨下的小单能减到当天。';
    return `<section class="ls-copy" id="delivery" data-shipment="${key}"><h2>${gift?'首次赠样 · 无需付款':'到货与付款'}</h2>
      <div class="ls-quick">${link}${illustrated(s.card)}</div>
      <p>第 ${r.step[Number(gift)]} 句主对话结束时放货。${timing}</p>
      ${chem?'<p><b>先查黑市声望</b>　放货时为 −40 或更低就无法放上柜台，库存页也不会保留。</p>':''}
      ${paid}<p><a href="${url('person',gift?r.paid:r.free)}#delivery" data-other-delivery>${gift?'查看付费订货与累计门槛':'查看首次赠样 · '+r.count[2]+' '+r.unit} →</a></p></section>`;
  }
  function weeklyCounter(row){
    const groups=[{key:'',title:'固定货物'},...data.weeklyStock.gates].map(g=>{
      const list=data.weeklyStock.lines.filter(v=>v.gate===g.key);
      const total=list.reduce((n,x)=>n+x.n,0);
      return `<h3>${esc(g.title)} · ${total} 件</h3>
        <ul class="ls-weekly-goods ls-week-stock">${list.map(x=>{
          const note=window.PSL.weeklyDetail(x.item);
          return `<li id="weekly-${x.item}" tabindex="-1">${window.PSL.stockLink(row,x.item)}
            <strong>× ${x.n}</strong>${note?'<small>'+esc(note)+'</small>':''}</li>`;
        }).join('')}</ul>`;
    });
    const codes=row.appearance.stock.map(s=>esc(s.name)+' · '+esc(s.code)).join('，');
    return `<section class="ls-copy" data-weekly-counter id="weekly-counter"><h2>每周日常货单</h2>
      <p>第一次和常规供货都在主对话结束时检查解锁。先看固定货物，再加上已解锁的人脉。下列数量按整件计算，满装盒另标内容。</p>
      ${groups.join('')}<p>若看到“库存页码”，可用左右箭头翻页。下方磁带另抽。</p>
      <details class="ls-fold ls-cargo" id="cargo-supplier"><summary>查看可能带来的磁带 · ${data.tapeIds.length} 个版本</summary>
      <p>${codes}</p>${window.PSL.tapeShelf(row.items.filter(k=>items.get(k).tape))}</details></section>`;
  }
  function counterBody(row) {
    if(row.id===data.weeklyStock.person)return weeklyCounter(row);
    if(row.farmStock)return farmCounter(row);
    const a=row.appearance;
    if(row.kind!=='柜台记录')return '';
    const grouped=new Map();
    for(const s of a.stock||[]){
      const offer=row.offers?.[s.code];
      const rest=offer?s.items.filter(k=>!Object.hasOwn(offer.lines,k)):s.items;
      if(!rest.length)continue;
      const key=[...rest].sort().join('|');
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(rest.length===s.items.length?s:{...s,name:s.name+' · 其他柜台记录',items:rest});
    }
    const combined=[...grouped.values()].map(rows=>{
      const keys=rows[0].items,tapes=keys.filter(k=>items.get(k).tape),goods=keys.filter(k=>!items.get(k).tape);
      const title=rows.length>3?rows[0].name+' 等 '+rows.length+' 个分支':rows.map(s=>s.name).join('、');
      const note=rows.length>1?'<p>以下分支的物品种类相同，交易和出现条件分别判断。</p>':'';
      const ids=rows.map(s=>`<p><small>${esc(s.name)} · ${esc(s.code)}${s.pending?' · 入口待核':''}</small>${s.pending?'<br>'+esc(s.pending):''}</p>`).join('');
      const music=tapes.length?window.PSL.tapeShelf(tapes):'';
      return `<details class="ls-fold ls-cargo" id="cargo-${esc(rows[0].code)}" data-codes="${esc(rows.map(s=>s.code).join(' '))}"><summary>${esc(title)} · ${keys.length} 件${rows.some(s=>s.pending)?' · '+(rows.length>1?'含':'')+'入口待核':''}</summary>
        ${note}${ids}<div>${goods.map(k=>window.PSL.stockLink(row,k)).join('')}</div>${music}</details>`;
    }).join('');
    if(!combined)return '';
    return `<p class="ls-muted">柜台物品可能来自对话交付、顾客自带或出售的库存。清单不能当作固定货单。${a.stock?'':'来访编号为 '+esc(a.codes.join('、'))+'。'}</p>`+combined;
  }
  function bargainRule(row){
    const n=row.noBargain||[],r=data.bargains[row.id];
    if(!n.length&&!r)return '';
    const all=n.length===row.appearance.codes.length;
    const stop=n.length?(all?'这里列出的来访分支关闭议价。':
      '以下阶段关闭议价。'+n.map(code=>row.stages?.find(x=>x.code===code)?.label||code).map(esc).join('、')+'。'):'';
    const tip=!r?'':r.scene===2?'仅第 18 天的房东批发分支会固定拒绝压价，仍可能离店。':
      r.scene===3?'埃莉诺第六阶段和后续拾荒卖货时，拒绝压价也会留店。':
      r.cruise?'同一编号也会在邮轮靠港时出现。只有带邮轮事件标记时，抬价的两道门槛都加 15 点。游客没有独立店铺声望。':
      r.scene===1?'按'+esc(row.route)+'事件生成并带来源标记时，'+(r.direction===1?'压价':'抬价')+'的两道门槛都加 15 点。'+(r.noStanding?'游客没有独立店铺声望。':''):
      r.direction===2?'买卖分支可以分方向议价，卖给对方和向对方买货各用一次。':
      '只收购你的货，开放议价时可选择抬高售价或提供折扣。';
    return '<p><b>'+(row.pendingVisit?'定义中的议价限制':'议价')+'</b>　'+stop+tip+'</p>';
  }
  function poolRule(row){
    if(!row.draws?.length)return '';
    return '<section class="ls-copy"><h2>普通随机补位 · 抽选权重</h2>'+row.draws.map(code=>{
      const r=data.clientPools.entries.find(x=>x.code===code);
      const field=data.clientPools.switches[r.off];
      const more=field?'缺货牌按「'+field+'」拦截。':code==='scavStamp'?'缺货牌关掉食品券时，这条不会入选。':
        code==='scavInspectable'?'综合卖货分支还要检查已解锁种类和拒接开关。':'';
      const context=row.draws.length>1?` <a href="${url('topic','random-clients')}&amp;draw=${esc(code)}#try">算这个分支</a>`:'';
      const image=row.appearance.mode==='柜台汇总'&&!row.appearance.example?portrait(r.face,r.label+'的外观示例'):'';
      const info=`<b>${esc(r.label)}</b> · ${window.PSWork.poolNames[r.pool]}组。${image&&r.variants>1?'图为随机外观示例。':''}吸引力低于 400、400 起、650 起的权重为 ${r.weights.join(' / ')}。${r.off&&field?'':esc(more)}${context}`;
      return image?`<div class="ls-branch" data-pool-code="${esc(code)}">${image}<p>${info}</p></div>`:`<p>${info}</p>`;
    }).join('')+'</section>';
  }
  function cashRule(row){
    const r=data.purses[row.id];
    if(!r)return '';
    if(r.code==='inventor')return '<p><b>常规收购的预算</b>　你每付 1 ¢，他的收购预算就补回 1 ¢。下层区来客没有「马屁精」加成。</p>';
    if(r.code==='farmer_standard'||r.code==='farmerSeedBuyer')return `<p data-farmer-credit>这次买卖的初始预算 ${r.limits.join('–')} ¢。分两次付 3 ¢ 和 5 ¢，分别补回 ${Math.trunc(3*r.credit/100)} ¢ 和 ${Math.trunc(5*r.credit/100)} ¢。</p>`;
    if(r.code==='junker')return '<p><b>买卖分支</b>（junker）按 50–75 ¢ 加内部天数，不走常规预算加成。仅出售分支（junker2）没有这笔收购预算。</p>';
    return `<p>创建预算时按${esc(r.faction)+(r.upper?'，马屁精可加 10%':'，马屁精不加成')}。${r.credit?'若你向这位来客买货，每笔实际付款的 '+r.credit+'% 加回其预算，每次去掉小数。':''}</p>`;
  }
  function checkGoods(row){
    const W=window.PSWork,offer=W.tradeById.get(row.id);
    if(!offer||offer.water&&!offer.water.other)return '';
    const {rule:r,name}=offer,inventory=saleInventory(row);
    const note=offer.water?'':W.tradeNote(row.id);
    const risk=r.refusal?(r.refusal==='scav'?'下层区声望为 0 时有 25%':'有 35%')+' 的概率拒收违禁品，影响本表的 '+r.conditional.length+' 件货。':'';
    const guide=offer.water?`<p>另查${esc(r.route)}。${row.buyer==='OldScav1'?'七种空水容器按日用品验货，已列在水类图鉴。下表只列其他商品。':''}</p>`:
      row.market?'':`<p>${esc(name)}，收${esc(r.route)}。按商品初始状态检查，装入内容物或改变特性后还要复核。</p>`;
    const list=row.market?'':`<details class="ls-fold ls-scan" data-sale-list${inventory.size<=8?' open':''}>
      <summary>通过基础验货 · ${inventory.size} 件</summary>
      ${inventory.size>8?'<label>在可收的商品里找<input type="search" maxlength="64" placeholder="名称、别名或 ID"></label>':''}
      <p class="ls-muted" role="status"></p><div class="ls-pieces"></div></details>`;
    const changes=window.PSL.formMatches(offer);
    if(!guide&&!note&&!risk&&!changes)return '';
    return `<section class="ls-copy" data-trade="${esc(r.code)}"${!row.market&&!offer.water?' id="accepted" tabindex="-1"':''}><h2>${row.market?'本次收购条件':'你可以卖给他什么？'}</h2>${guide}
      ${note||risk?'<p>'+esc(note+risk)+'</p>':''}${changes}${list}</section>`;
  }
  function saleInventory(row){
    const offer=window.PSWork.tradeById.get(row.id);
    return offer.water?new Set(offer.water.other.filter(k=>!row.items.includes(k))):offer.inventory;
  }
  function saleList(row){
    const section=root.querySelector('[data-sale-list]');
    if(!section)return;
    if(location.hash==='#accepted')section.open=true;
    root.querySelector('[data-accepted-jump]')?.addEventListener('click',()=>{section.open=true;});
    const goods=saleInventory(row),field=section.querySelector('input');
    function refresh(){
      if(!section.open)return;
      const term=norm(field?.value);
      const matches=[...goods].filter(k=>!term||window.PSL.words.get(k).some(s=>s.includes(term)));
      const exact=matches.filter(k=>window.PSL.words.get(k).includes(term));
      const shown=exact.length?exact:matches;
      const count=section.querySelector('[role=status]');
      count.textContent=!term?'':shown.length?'匹配 '+shown.length+' 件':'没有匹配。可试物品编号或到验货表查拒收条件。';
      count.hidden=!count.textContent;
      section.querySelector('.ls-pieces').innerHTML=shown.map(k=>row.id==='jackson'&&row.items.includes(k)?
        '<span>'+esc(items.get(k).name)+' · 在下方货单也有记录</span>':illustrated(k)).join('');
    }
    section.addEventListener('toggle',refresh);
    field?.addEventListener('input',refresh);
    refresh();
  }
  function doctorCatalogue(row){
    const sections=[
      ['常规 · 水资源交易','先开通水资源交易。已持有同款时，是否补货取决于具体设备。'],
      ['常规和周一特供都有','件数、概率和持有要求可能变化。三种基础模组另有教学原形款。'],
      ['只在夜间普通营业检查的包','小挎包单独检查。三种背包依次抽，最多摆出其中一种。'],
      ['周一特供 · 常规清单没有','两种带「扩建」字样的区域还可能由博士专程上门推销。'],
      ['常规 · 其他解锁与开局条件','按物品查看人脉、剧情和开局特性。'],
      ['常规 · 其他物品','部分会查已有件数或日期。首次教学另有折扣和赠品。'],
      ['教学成交后赠送','有熔炉才多给冶金手册和两份基础助熔剂。电池送 50 点，手册和电池也会出现在常规清单。'],
      ['磁带 · 常规货单','先看曲目再选品相。周一特供不抽磁带。'],
      ['其余关联记录','这里只列出以往核实的关联。具体出现条件没有纳入本次货单试算。']
    ];
    const by=sections.map(()=>[]);
    for(const id of row.items){
      const rule=data.jackson.stock[id],r=rule?.regular;
      const group=items.get(id).tape?7:!rule?8:!r&&!rule.special?6:r?.night?2:r?.gate==='water'?0:
        rule.special?r?1:3:r.gate?4:5;
      by[group].push(id);
    }
    const parts=sections.map(([title,note],index)=>{
      const ids=by[index].sort((a,b)=>items.get(a).name.localeCompare(items.get(b).name,'zh-CN'));
      const line=id=>{
        const link=data.jackson.stock[id]?`<a class="ls-offer" aria-label="${esc(items.get(id).name)}的备货条件" href="mechanics.html?id=jackson-stock&amp;model=${encodeURIComponent(id)}#try">查条件 →</a>`:'';
        return `<li data-stock="${esc(id)}"><div>${window.PSL.stockLink(row,id)}</div>${link}</li>`;
      };
      return `<details class="ls-fold" data-stock-group="${index}" ${index===0?'open':''}><summary>${title} · <span>${ids.length}</span> 种</summary>
        <p>${note}</p>${index===7?window.PSL.tapeShelf(ids):'<ul class="ls-stock-items">'+ids.map(line).join('')+'</ul>'}</details>`;
    }).join('');
    return `<section id="doctor-list" class="ls-copy ls-stock-list"><h2>按货单找物品</h2><p>常规来店和普通夜访共用大部分清单。按物品归组，每件只列一次。图片进入图鉴，查条件可改投资和持有情况。</p>
      <label>筛选这位博士的物品<input data-catalog-search type="search" maxlength="64" placeholder="试试净水器、质量模组、储水罐" autocomplete="off"></label>
      <p data-catalog-match role="status" class="ls-muted"></p>${parts}</section>`;
  }
  function filterDoctor(){
    const form=root.querySelector('.ls-stock-list'),input=form.querySelector('[data-catalog-search]');
    const groups=[...form.querySelectorAll('details[data-stock-group]')];
    let previous;
    function update(){
      const q=window.PSL.norm(input.value);
      if(q&&!previous)previous=groups.map(g=>g.open);
      const ids=q&&new Set(window.PSL.findItems(q).map(i=>i.id));
      let total=0;
      for(const [n,g] of groups.entries()){
        let count=0;
        const rows=g.querySelectorAll('[data-stock]');
        if(rows.length){
          for(const row of rows){
            row.hidden=!!q&&!ids.has(row.dataset.stock);
            if(!row.hidden)count++;
          }
        }else{
          const tapes=window.PSL.tapes.filter(t=>!q||ids.has(t.id));
          count=tapes.length;
          const note=g.querySelector('p');
          while(note.nextSibling)note.nextSibling.remove();
          if(count)note.insertAdjacentHTML('afterend',window.PSL.tapeShelf(tapes.map(x=>x.id)));
        }
        g.hidden=count===0;
        if(q||previous)g.open=q?!!count:previous[n];
        g.querySelector('summary span').textContent=count;
        total+=count;
      }
      if(!q)previous=null;
      form.querySelector('[data-catalog-match]').textContent=total?(q?'匹配 ':'共 ')+total+' 种，含不同品相。':'没有匹配的记录，换个简称或游戏 ID。';
    }
    input.addEventListener('input',update);update();
  }
  function cabinetRules(kind,material=false){
    const water=kind==='water';
    return `<details class="ls-fold" data-arrival="${kind}"><summary>展示柜和买家推荐怎么选人</summary>
      <p><b>展示柜</b>　店铺吸引力至少 100，且要过了序章第 1 天。跳过序章时不受首日限制。柜中各类商品按议价值合计排名，只取有名额的正值类别。</p>
      <p>通常选第 1 类。使用买家推荐、两次展示柜升级各多选 1 类，最多 4 类。店铺遭破坏时只留第 1 类。</p>
      <p><b>买家推荐</b>　服务生效后，另按主库存内件数最多的类别选人，忽略文件类。${material?'主库存若以电池为主，按展示柜中的电池单独算。':''}</p>
      <p><b>两条入口都看展示柜</b>　选定类别后，按柜中这一类的当前价值合计选买家，含内容物和事件影响，不加零售加价。${material?'选中材料时也把电池算进来。工具、模组各算各的，不能混在一起凑总值。':''}${water?'密封水配给包能把水类的排名往前推，但不能凑普通水类的分档金额。水客还要看领头的水质。':''}</p>
    </details>`;
  }
  function openings(row){
    if(!row.arrival)return '';
    const {kind,codes}=row.arrival;
    if(kind==='cabinet')return '';
    if(kind==='water'||kind==='goods'){
      const water=kind==='water',basic=['scavWaterShopper','thirstySpacer'].includes(row.buyer);
      const first=basic?'让水类进入展示柜的入选类别，且没有先选中上层区囤水者或普通买水居民，才会从低阶水客中选人。':
        water?'先让水类进入展示柜前几名，再核对水质和金额。招来的人未必收同一瓶水。':'需要选中物质类。主库存中该类货多，可用买家推荐再争取一次。';
      return `<section class="ls-encounter"><h2>怎么遇到</h2><p>${first}</p>${cabinetRules(kind)}</section>`;
    }
    if(kind==='random'){
      const branches=codes.map(c=>data.clientPools.entries.find(x=>x.code===c));
      const notice=branches.map(b=>{
        const field=data.clientPools.switches[b.off];
        const info=b.cooldown===1?'下次普通来客更新时冷却可归零':'选中后，要经过 '+b.cooldown+' 次普通来客更新才有机会再抽';
        return `<li><strong>${esc(b.label)}</strong>　${esc(window.PSWork.poolNames[b.pool])}组。${info}。${field?'缺货牌拒接「'+esc(field)+'」会拦住这条随机来访。':''}</li>`;
      }).join('');
      return `<section class="ls-encounter" data-arrival="random">
        <h2>普通随机来访</h2>
        <p>正常序章从第 14 天开始补位，跳过序章从第 2 天开始。${row.offers||row.appearance.codes.length>1?'其他排期和灯牌邀请另算。':''}</p>
        <ul>${notice}</ul>
        <details class="ls-fold"><summary>为什么没轮到普通来客</summary>
          <p>店铺完好时，吸引力达到 200、250、500 各加 1 个普通名额。吸引力 250 就有 2 个基础名额。店铺遭破坏时这三项都不加。</p>
          <p>「黄金地段」和下层区「有口皆碑」各加 1，「差评」减 1。前一晚外出参加夜间活动且没有「短眠者」再减 1，最少为零。</p>
          <p>先扣掉灯牌等实际占用的名额。有通缉来客排队且还有余位时，再少补 1 人。展示柜按商品类别招来的买家另算。符合日期、冷却归零也可能抽不到。这里的冷却只限制随机补位。</p>
        </details></section>`;
    }
    const box=kind==='box',option=esc(data.opening.option);
    const label=(tag)=>data.opening.counts.filter(k=>items.get(k).tags.includes(tag)).map(illustrated).join('');
    const steps=box?[
      ['初次排队','从第 2 天起，名下钥匙卡和物资箱合计至少 2 件。可以是两张相同的卡，或一卡一箱。'],
      ['回来采购','初次排入当天加 7 天起检查一次回访。到时即使已经卖掉两件物品，也不再检查持有数量。'],
      ['错过日期','比如第 2 天排入，第 9 天起检查回访。若那天禁用了角色，恢复后仍会再查。']
    ]:[
      ['初次排队','正常序章第 13 天安排。跳过序章时不走这次排期。'],
      ['预约回访','初次主对话第 4 句结束后才安排，两次开店后回来。第 13 天聊完，通常第 15 天再见。'],
      ['推迟以后','若初次见面延到第 16 天，聊完后通常第 18 天再见。只到原定日期不会自动触发回访。']
    ];
    return `<section class="ls-encounter" data-arrival="${kind}"><h2>初访与回访</h2>
      <ol class="ls-leaves">${steps.map(([title,line],j)=>`<li${j<2?` id="step-${esc(row.arrival.codes[j])}"`:''}><b>${title}</b><span>${line}</span></li>`).join('')}</ol>
      ${box?`<details class="ls-fold" data-case-stock><summary>哪些物品算在内 · ${data.opening.counts.length} 种</summary>
        <p>一次性钥匙卡，含空白卡</p><div class="ls-quick">${label('钥匙卡')}</div>
        <p>物资箱，含物证柜</p><div class="ls-quick">${label('物资箱')}</div>
        <p>${window.PSL.itemLink('hacked_blank_keycard')}属于工具。普通空白卡算一件，已破解的空白卡不计入。</p></details>`:''}
      <p class="ls-muted">开启「${option}」会挡住这两次来访。${box?'初次检查也暂停。':''}已排队或到期的来客会暂缓，恢复后才有机会进店。</p>
    </section>`;
  }
  function arrivalEvidence(row){
    const eligible=(row.oneTime||[]).map(code=>{
      const guest=data.minorVisits[code],sale=row.offers?.[code];
      return `<div id="one-${esc(code)}" data-once="${esc(code)}">
        <div class="ls-visit-face">${portrait(guest.face,guest.label)}<div><b>${esc(guest.label)}</b>
          <p class="ls-muted">${guest.random?'随机外观示例':'固定形象'} · ${esc(code)}</p></div></div>
        ${sale?.isMinor?`<div id="offer-${esc(code)}" data-offer="${esc(code)}">
          <p>${esc(sale.offer)}</p><p class="ls-muted">${esc(sale.gate)}</p>${emptyBuyerLink(sale)}
          <div class="ls-quick">${Object.keys(sale.lines).map(k=>window.PSL.stockLink(row,k)).join('')}</div></div>`:''}
        <div class="ls-quick">
          <a href="mechanics.html?id=minor-visits&amp;guest=${encodeURIComponent(code)}#try">查来访机会 →</a>
          ${sale?.discount?`<a href="mechanics.html?id=minor-goods&amp;guest=${encodeURIComponent(code)}#try">算剩下的整批货款 →</a>`:''}
          ${!sale&&guest.sale?`<a href="${url('person',guest.sale)}#offer-${esc(code)}">看这位来客卖什么 →</a>`:''}
        </div>
      </div>`;
    }).join('');
    const pending=unique(Object.values(row.routeChecks||{})).sort((a,b)=>Number(b==='invite')-Number(a==='invite')).map(reason=>{
      const info=data.visitLimits[reason],codes=(row.stages?.map(s=>s.code)||row.appearance.codes).filter(k=>row.routeChecks[k]===reason);
      const names=pendingNames(row,codes);
      return `<div id="entry-${esc(reason)}" data-limit="${esc(reason)}" tabindex="-1"><h3>${esc(info.label)}</h3>
        ${names?`<p><b>${esc(names)}</b>${row.pendingVisit?'':'　同一人物的其他来访条件另查。'}</p>`:''}
        <p>${esc(info.text)}</p><p class="ls-muted">${esc(codes.join(' · '))}</p></div>`;
    }).join('');
    const other=row.alternatives||[];
    const thread=(row.sameStory||[]).map(personLink);
    const admission=row.admission?`<p class="ls-note" data-admission><strong>${esc(row.admission.title)}</strong>　${esc(row.admission.text)}</p>`:'';
    const contracts=row.routeChecks&&Object.values(row.routeChecks).includes('invite');
    const order=contracts?`<p data-procurement>${esc(row.visitNotes[0])}</p>`:'';
    return admission+(eligible?`<section class="ls-copy" data-once-list><h2>一次性特殊来访</h2>
      <p>非无尽新局最早第 11 天开始抽，跳过序章则是第 3 天。首批连续 5 天各抽一位，之后按天数降到 50%、25%、10%。抽中时就移出名单，此时还未进店。即使当天没见到，也不能靠重新抽这个位置等他回来。</p>
      ${eligible}</section>`:'')+(pending?`<section class="ls-copy" data-pending>
      <h2>来访入口待核</h2>${pending}${order}
      ${other.length?'<p data-alternatives>可另查已确认的分支　'+other.map(personLink).join('、')+'</p>':''}
      ${thread.length?'<p data-unlinked>同一段未接入的剧情　'+thread.join('、')+'</p>':''}</section>`:'');
  }
  function firstDays(row){
    const anchor=n=>'intro-day-'+n;
    const link=(n)=>`<a href="${url('person','visit-mentor')}#${anchor(n)}">第 ${n} 天</a>`;
    if(row.prologue){
      const byCode=new Map();
      for(const [n,k,label] of row.prologue){
        if(!byCode.has(k))byCode.set(k,{label,days:[]});
        byCode.get(k).days.push(n);
      }
      const inline=byCode.size===1;
      const rows=Array.from(byCode,([code,{label,days}])=>{
        const title=row.offers?.[code]?`<a href="#offer-${esc(code)}">${esc(label)}</a>`:esc(label);
        return `<p>${days.map(link).join('、')}　${title}</p>`;
      });
      const line=rows.join('');
      return inline?`<div class="ls-primer" data-early-route><b>正常序章</b>${line}</div>`:
        `<details class="ls-fold" data-early-route><summary>正常序章 · ${row.prologue.length} 次安排</summary>${line}</details>`;
    }
    if(row.chapter!=='mentor')return '';
    const notes={
      1:'导师第 4 段说完，领交易与食物笔记。两名星际客的收购范围不同。',
      2:'开店先发导师手册。夜间活动笔记、绷带和腰包在导师第 7 段对话结束后发。',
      3:'第 11 段后领查验笔记、鉴定指南、色卡和放大镜。选了「专家」时，只给学徒安排这次导师来访。',
      4:'开店发标签打印机。保险介绍在乔的第 11 段结束时完成。',
      5:'食品拾荒客先排入，导师第 3 段结束才给展示柜笔记和灯牌。学徒拿食品和日用两块，水商拿水牌，废料客拿破旧的废料客灯牌。',
      6:'开店有升级和以物易物两页笔记。',
      7:'导师第 7 段结束给事件笔记。乔第 8 段结束才打开人脉。',
      8:'同一天既有导师教学，也有另排的鉴定委员会和博士。',
      9:'已介绍鉴定才安排拾荒客的教学委托。',
      10:'索耶仍在且未选「索耶的伙计」时，才走当天的清洁工介绍。',
      11:'工程箱由幸运拾荒客带来。选了「被配给站拒之门外」会挡住食品券来客。',
      12:'普通拾荒客的库存和昨天的工程箱分开。',
      13:'觅食游客要聊完才有后续采购。',
      14:'情报商还要有可用消息，且未被缺货牌拒接。'
    };
    const schedule=data.prologue.map((batch,index)=>{
      const day=index+1;
      const entries=batch.map(([pid,k,label])=>{
        if(pid===row.id)return '<b>'+esc(label)+'</b>';
        const target=people.get(pid);
        const fragment=target.offers?.[k]?'#offer-'+k:'';
        return `<a href="${url('person',pid)+esc(fragment)}">${esc(label)}</a>`;
      });
      return `<li id="${anchor(day)}" tabindex="-1"><b>第 ${day} 天</b>
        <div><div class="ls-day-sequence">${entries.join('<span aria-hidden="true">›</span>')}</div><p>${esc(notes[day])}</p></div></li>`;
    });
    return `<section class="ls-copy" data-calendar="mentor"><h2>正常序章 · 按天找人</h2>
      <p>这里只排常见教学与交易，按当天的排队调用顺序列。其他来客可能穿插，跳过序章不走这条日程。</p>
      <nav class="ls-day-index" aria-label="跳至序章日期">${schedule.map((_,n)=>`<a href="#${anchor(n+1)}" aria-label="第 ${n+1} 天">${n+1}</a>`).join('')}</nav>
      <ol class="ls-leaves ls-calendar">${schedule.join('')}</ol>
      <p>第 24 天若还没有营业许可，导师会另来提醒费用。许可要另外办理。</p></section>`;
  }

  const familyOf={'visit-eleanorUncle':'eleanor','visit-eleanorBailOfficer':'eleanor',
    'visit-eleanorThreat':'eleanor','visit-serpico-officer':'serpico'};
  const customStart=()=>/^\d{1,7}$/.test(params.get('start'))&&Number(params.get('start'))<=1000000;
  const chapterStart=line=>customStart()?Number(params.get('start')):data.stories.starts[line];
  function datedLead(row){
    if(!customStart())return row.summary;
    if(row.id==='visit-eleanorUncle')return `埃莉诺线第 ${chapterStart('eleanor')+5} 天检查。无尽模式或埃莉诺已离开剧情时跳过。被捕后的称呼会改为黑市打手。`;
    if(!['georgio','serpico','lun'].includes(row.chapter))return row.summary;
    const route=window.PSWork.storyDates({line:row.chapter,start:chapterStart(row.chapter)});
    return (row.chapter==='georgio'?'第 '+route.days.first+' 天先卖废金属，第 '+route.days.second+' 天卖大号空瓶。':'')+route.summary;
  }
  function offerDate(row,code,r){
    if(row.id!=='eleanor'||!customStart())return r.when;
    const day=chapterStart('eleanor');
    if(r.stage===3)return `第 ${day+4} 天，第九段对话结束时放货。`;
    if(r.stage===5)return `第四次帮过她时，常规路线第 ${day+8} 天来访。警告或获释会改期。第十一段对话结束时放货。`;
    if(code==='eleanorWarned')return `已举报叔叔且尚未听到警告时，最早从第 ${day+6} 天起检查。`;
    return r.when;
  }
  function chapterLink(id,title,day,hash=''){
    return `<a href="${url('person',id)}${day!=null?'&amp;start='+day:''}${hash}">${esc(title)}</a>`;
  }
  function calendar(row){
    const parent=familyOf[row.id];
    if(parent){
      const [name,pid]=window.PSWork.plotRoutes[parent];
      const choice=row.id==='visit-eleanorBailOfficer'?`<section class="ls-copy" id="bail" tabindex="-1">
        <h2>保释选择</h2><p>付 500 ¢ 或用至少 40 点治安部声望担保，任选一种。担保只看门槛，这一步不扣钱也不扣声望。</p>
        <details class="ls-fold"><summary>选择后何时回来 · 含剧透</summary>
        <p>选了付款或担保，次日起才检查获释回访。选拒绝也会记下选择，这条线不会再排保释警官或获释回访。</p>
        <p>她实际回来时才记 1 次帮助。若第四次来访时被捕，再过 2 天排第五次，至少再过 4 天才查筹钱。若第五次被捕，直接从回访日加 4 天查筹钱。</p>
        <p>例如第 40 天担保，第 43 天才见到她。第四次被捕的路线在第 45 天排第五次，最早第 49 天查筹钱。第五次被捕的路线最早第 47 天查筹钱。</p>
        <p>相关物品　${window.PSL.itemLink('luxury_supply_crate')}</p></details></section>`:'';
      return choice+`<p data-chapter-parent>${chapterLink(pid,'回到'+name+'的剧情顺序',customStart()?chapterStart(parent):null,'#chapter')} →</p>`;
    }
    const line=row.chapter;
    if(!line||line==='mentor')return '';
    const start=chapterStart(line),asGiven=customStart()?start:null;
    const forecast=window.PSWork.storyDates({line,start});
    const link=(id,text,suffix='')=>chapterLink(id,text,asGiven,suffix);
    const at=(id,text)=>`<a href="#offer-${esc(id)}">${esc(text)}</a>`;
    const sequence=[];
    const entry=(day,title,body='')=>sequence.push(`<li><b>${typeof day==='number'?'第 '+day+' 天':day}</b><div><strong>${title}</strong>${body?'<p>'+body+'</p>':''}</div></li>`);
    const phase=(label,body)=>`<details class="ls-fold ls-side-path"><summary>${label}</summary>${body}</details>`;
    let paths='',caption='';
    if(line==='eleanor'){
      const code=Object.keys(row.offers).find(k=>row.offers[k].title.includes('第五次'));
      entry(start,'初遇');
      entry(start+2,'第二次来访');
      entry(start+4,at('eleanor3','第三次卖货'),'这次卖的「同步」是普通版，还没开始攒钱。');
      entry(start+5,link('visit-eleanorUncle','叔叔带慰问包裹','#offer-eleanorUncle'),'点接受交易，免费包裹才归你。');
      entry(start+6,'第四次求助','给 50 ¢ 或完成她接受的食品、零食、饮料交易可算帮助。若走警告分支，改在实际警告日后第 3 天。');
      entry(start+8,at(code,'第五次卖货'),'常规路线在第四次后 2 天。此前至少帮过一次，且未被捕。');
      entry(start+12,'最早开始攒钱','常规路线在第五次的基准日后 4 天起检查。需要帮助记录。');
      caption='以下日期按常规路线。若发生警告或保释，后面的日期会移动。';
      paths=phase('警告或保释之后，从哪天再算',`<p>举报叔叔后，从第 ${start+6} 天起检查${at('eleanorWarned','警告与回礼')}。已有警告记录才算第四次求助。</p>
        <p>第四或第五次来访时，${window.PSL.itemLink('luxury_supply_crate')} 可能让她被捕。最早两天后检查${link('visit-eleanorBailOfficer','保释来客','#bail')}。支付 500 ¢ 或用 40 点治安部声望担保，次日起查获释回访。以实际见到她回来的日期为准。第四次被捕时，再等 2 天查第五次。第五次被捕时，直接从获释来访后 4 天起查筹钱。</p>`)+
        phase('攒够 800 ¢ 后还有几步',`<p>没攒够时，从开始攒钱和最近一次拾荒卖货中较晚的日期往后数 4 天。只有筹钱阶段的成交才累计。</p>
          <p>攒够后至少等 4 天查驱动器来访，记录后次日起查${link('visit-eleanorThreat','相关来客')}，再隔至少 1 天查选择。做出选择后 2 天起，才检查${at('eleanor9','收尾赠品')}。</p>`);
    }else if(line==='georgio'){
      for(const r of forecast.rows){
        const sale=Object.keys(row.offers).find(k=>row.offers[k].offset===r.day-start);
        entry(r.day,sale?at(sale,r.title):esc(r.title),r.key==='loan'?'按当时现金的四分之一或一半借出，舍去小数。':esc(r.condition));
      }
      caption='点品名看这一批的实物。送信按另一条剧情安排。';
      paths=phase('借出后，哪天最早能拿回钱',`<p>实际借出额大于零才有还款记录。按第 ${forecast.days.loan} 天借出，从第 ${forecast.days.loan+6} 天起，若正好是交租或还贷日、店铺未付清且现金低于本期应付款，可能提前排入。</p>
        <p>普通检查从第 ${forecast.days.loan+26} 天起，要求当天不是交租日。还款对话结束时收回实际借款的 4 倍。</p>`)+
        `<p>送信看 ${chapterLink('visit-serpico','塞尔皮科的供餐日程',null,'#chapter')}，从那条线起始日另加 8 天。</p>`;
    }else if(line==='serpico'){
      caption='按没有延长供餐的情况列出。每延长一晚，最后供餐日与之后的日期一起顺延一天。';
      for(const r of forecast.rows){
        const title=r.key==='letter'?chapterLink('visit-georgio','乔治奥送信',null):
          ['warning','officer'].includes(r.key)?link('visit-serpico-officer',r.title):esc(r.title);
        const copy={
          letter:'未举报且实际送达后，当晚开始可送。3 晚内累计需要 2,000 千卡。',
          last:'当晚还没送够才可继续，达到 2,000 千卡就关闭供餐。',
          due:'当天已不能补交。之后的警官回访和文件选择要求已送信、未举报、热量达标。'
        }[r.key];
        entry(r.day,title,copy||esc(r.condition));
      }
    }else{
      caption='序章第 1、9 天是单独的介绍。下表从伦警官本人的剧情开始算。';
      for(const r of forecast.rows)entry(r.day,esc(r.title),esc(r.condition));
    }
    return `<section class="ls-copy" id="chapter" tabindex="-1" data-calendar="${line}">
      <h2>剧情顺序</h2><p>${customStart()?'本局指定':'默认'}起始日为第 ${start} 天。无尽模式跳过常规剧情。${caption}</p>
      <details class="ls-fold" data-day-list><summary>查看 ${sequence.length} 个日期与条件 · 含剧透</summary>
        <ol class="ls-leaves ls-calendar">${sequence.join('')}</ol></details>${paths}</section>`;
  }

  function scheduledOffer(row){
    const entries=Object.entries(row.offers||{}).filter(([,r])=>r.line).sort((a,b)=>a[1].offset-b[1].offset);
    if(!entries.length)return '';
    const line=entries[0][1].line;
    const custom=customStart(),start=chapterStart(line);
    const index=entries.map(([code,r])=>`<a href="#offer-${esc(code)}">第 ${start+r.offset} 天 · ${esc(r.title.split(' · ').pop())}</a>`).join('');
    return `<section class="ls-copy" data-story-offers>
      <h2>剧情货单</h2><p>按${custom?'指定':'默认'}起始日第 ${start} 天列出。无尽模式跳过，实际放货还要看前柜空间。</p>
      <div class="ls-quick"><a href="mechanics.html?id=story-dates&amp;line=${esc(line)}&amp;start=${start}#try">按本局起始日查日程 →</a></div>
      ${entries.length>2?' <nav class="ls-quick" aria-label="按日查货">'+index+'</nav>':''}
      ${entries.map(([code,r])=>`<section class="ls-copy" id="offer-${esc(code)}" data-offer="${esc(code)}">
        <h3>第 ${start+r.offset} 天 · ${esc(r.title.split(' · ').pop())}</h3>
        <p class="ls-muted">${r.offset?'起始日后 '+r.offset+' 天':'剧情起始日'}${line==='eleanor'?' · 埃莉诺仍在剧情中':''}</p>
        <p>${esc(r.offer)}</p><div class="ls-quick">${Object.keys(r.lines).map(k=>window.PSL.stockLink(row,k)).join('')}</div>
        <p class="ls-muted">${esc(r.gate)}</p>
      </section>`).join('')}
    </section>`;
  }
  function earlyOffers(row){
    const z=data.sellerReferrals[row.referral];
    const pick=z?`<section class="ls-copy" id="seller-draw"><h2>卖家推荐</h2>
      <p>推荐每次抽到这位占 ${z.slots}/401。跳过序章的首日也会用这张名单另抽一次。</p>
      <a href="mechanics.html?id=seller-referral&amp;seller=${esc(row.referral)}#try">算多次抽中这位的机会 →</a></section>`:'';
    const rows=Object.entries(row.offers||{}).filter(([,r])=>r.introDay).sort((a,b)=>a[1].introDay-b[1].introDay);
    if(!rows.length)return pick;
    return pick+`<section class="ls-copy" data-intro-offers><h2>序章 · 拾荒客的四次固定货单</h2>
      <p>启用序章来客时安排。跳过序章则跳过这四次，实际摆出数量还要看空位。</p>
      ${rows.map(([code,r])=>`<section class="ls-copy" id="offer-${esc(code)}" data-offer="${esc(code)}">
        <h3>${esc(r.title)}</h3><p>${esc(r.offer)}${esc(r.gate)}</p>
        <div class="ls-quick">${Object.keys(r.lines).map(k=>window.PSL.stockLink(row,k)).join('')}</div>
      </section>`).join('')}</section>`;
  }
  function emptyBuyerLink(r){
    return r.emptyBuyer?`<p><a href="${url('person',r.emptyBuyer)}" data-empty-buyer>查${esc(people.get(r.emptyBuyer).name)}收哪种水、预算有多少 →</a></p>`:'';
  }
  function emptySale(row){
    const sale=row.containerSale;
    if(!sale)return row.brought?.length?`<p>记录中有空容器，来访入口仍待核实。</p>`:'';
    return `<section class="ls-copy" data-empty-sale><h2>来客出售的空容器</h2>
      <p>第 ${sale.step} 段对话结束后摆货。空容器可以单买。顾客收水时另看水质和预算。</p>
      <ul class="ls-stock-lines">${Object.entries(sale.counts).map(([k,n])=>
        `<li>${illustrated(k)}<span>${n} 个 · 0 mL</span></li>`).join('')}</ul>
      <p><a href="${url('person',sale.person)}#offer-${esc(row.buyer)}" data-empty-counter>查看这次来访的货单 →</a></p></section>`;
  }
  function offerGoods(row,r,code){
    if(r.inventory&&r.inventory!==code)return `<p><a href="#offer-${esc(r.inventory)}">查看两次共用的 ${Object.keys(r.lines).length} 种商品和抽取条件 ↓</a></p>`;
    const chips=keys=>`<div class="ls-quick">${keys.map(k=>window.PSL.stockLink(row,k)).join('')}</div>`;
    const product=k=>{
      const link=window.PSL.stockLink(r.examples?.[k]?{stockState:r.examples}:row,k);
      return row.stockForms?.[k]?.length>1?`<div class="ls-stock-variants">${link}</div>`:link;
    };
    if(r.quantities)return r.groups.map(g=>`<h3>${esc(g.label)} · ${g.keys.length} 种</h3>
      <ul class="ls-stock-lines">${g.keys.map(k=>`<li>${product(k)}<span>${esc(r.quantities[k])}</span></li>`).join('')}</ul>`).join('');
    if(!r.groups)return chips(Object.keys(r.lines));
    return r.groups.map(g=>`<h3>${esc(g.label)} · ${g.keys.length} 种</h3>${chips(g.keys)}`).join('');
  }
  function signBack(row,code,r){
    const path=window.PSL.counterInvites.find(([,,pid,k])=>pid===row.id&&k===code);
    if(!path&&!r.sign)return '';
    const it=path?window.PSL.viewOf(path[0],path[1]):items.get(r.sign);
    if(path)return `<p data-summon>展示柜也能邀请这次来客　${window.PSL.pictureLink(it)}</p>`;
    return `<div class="ls-quick" data-summon>${window.PSL.pictureLink(it)}</div>`;
  }
  function offerBody(row){
    const entries=Object.entries(row.offers||{}).filter(([,r])=>!r.line&&!r.isMinor&&!r.introDay&&!r.farmStock);
    if(row.id==='eleanor')entries.sort(([a],[b])=>row.appearance.codes.indexOf(a)-row.appearance.codes.indexOf(b));
    return earlyOffers(row)+scheduledOffer(row)+entries.map(([code,r])=>`<section class="ls-copy" id="offer-${esc(code)}" data-offer="${esc(code)}">
      <h2>${esc(r.title)}</h2>${signBack(row,code,r)}${retiree(row)?'':`<p>${esc(offerDate(row,code,r))}</p>`}<p>${esc(r.offer)}</p>
      ${r.gate?`<p class="ls-muted">${esc(r.gate)}</p>`:''}
      ${offerGoods(row,r,code)}${emptyBuyerLink(r)}
      ${r.lab?`<p><a href="mechanics.html?id=${esc(r.topic)}${code==='appraisalBoardIntro2'?'&amp;postponed=1':code==='loan_shark_collect'?'&amp;ownership=1':code==='landlord'?'&amp;wallet=12000':code==='brokenMachineIntro'?'&amp;model=ruined_machine_small':r.stage?'&amp;stage='+r.stage:''}#try" data-lot="${esc(code)}">${r.lab==='bloodVisit'?'算血袋和剩余预算':r.lab==='waterBill'?'算货量和整批折扣':r.lab==='liVisit'?['查初次来访','算整批价和回访日','查交付后等几天','看收尾赠品'][r.stage]:r.lab==='shadyFarmer'?'按日期和声望查货量':r.lab==='lotteryVisit'?'查来访、补货和抽奖日':r.lab==='thiefSupplyRegular'?'查每件货、周排队和柜台补缺':r.lab==='pettySupply'?'算每种商品出现的机会和整批价':['juanSupply','thiefSupply'].includes(r.lab)?'算目标食品件数和整批价':r.lab==='boardPromotion'?'查晋级费用和对应指南':r.lab==='boardVisits'?'算回访日和入会物品':r.lab==='businessPermit'?'查办证费用和来访日期':r.lab==='propertyVisits'?'查付款条件和房契交付':r.lab==='landlordLot'?'去掉已买商品重算整批价':r.lab==='landlordVending'?'查下次提议和额外房租':r.lab==='lessonWater'?'对照试纸、标签和整批价':r.lab==='foodTrade'?'查这件食物能换哪组':r.lab==='eleanorBill'?'算这次要付多少、能否入账':['householdLot','seedLot'].includes(r.lab)?'按件数算整批价':r.lab==='junkMachines'?'查各等级机器和升级费用':r.lab==='junkTools'?'查到访、补货和单件价':'按日期算货量和整批价'} →</a></p>`:''}
      <p class="ls-muted">${esc(code)} · ${r.receipt?esc(r.receipt):r.lab==='businessPermit'?'办证后交付，和交货的选项分开。':r.settlement?'店铺付清后的凭证，不单独出售。':r.install?'设备安装，费用计入房租基数。':r.exchange?'以物易物，三组只选一组。':r.gift?'剧情赠品，无需付款。':'这里只列这次核对的货品，放上柜台还要有位置。'}</p></section>`).join('');
  }
  // Several pages can refer to the same visit. The bucket sales already have direct links.
  function otherRole(row){
    const targets=row.appearance.also.filter(id=>id!==row.containerSale?.person&&
      !Object.values(row.offers||{}).some(r=>r.emptyBuyer===id));
    if(!targets.length)return '';
    const sections=targets.map(id=>{
      const other=people.get(id),code=other.appearance.codes.find(k=>row.appearance.codes.includes(k));
      const counter=other.kind==='柜台记录',branch=other.appearance.stock?.find(s=>s.code===code);
      const anchor=other.offers?.[code]?'#offer-'+code:branch?'#cargo-'+code:'';
      const pair={
        scavAppraisal:['查第 9 天教学与随机鉴定的区别','查第 9 天的教学柜台'],
        waterScavenger:['查基础水或幽灵水的验货条件','查基础水或幽灵水分支的柜台记录'],
        scavBlood:['查收哪种水、食物和剩余预算','查这次能买几袋血袋'],
        OldScav1:['查水质、空容器和预算','查看柜台记录'],
        conspiracyMinor:['查收购类别、预算和验货清单','查看柜台记录']
      }[code];
      const text=pair?pair[Number(counter)]:other.name+' · '+other.kind;
      const pending=other.pendingCodes?.includes(code);
      return `<a href="${esc(url('person',id)+anchor)}" data-also="${esc(code)}">${esc(text)}${pending?' · 入口待核':''} →</a>`;
    });
    return `<nav class="ls-also" aria-label="同一来访的其他记录"><b>${row.appearance.codes.length>1?'按来意查对应记录':'同一次来访'}</b>
      ${sections.join('')}</nav>`;
  }
  function initialBudget(m){
    const extra=!m.perDay?'':m.divide>1?' ＋ 内部天数整除 '+m.divide:m.perDay>1?' ＋ 内部天数 × '+m.perDay:' ＋ 内部天数';
    return (m.min===m.max?m.min:m.min+'–'+m.max)+' ¢'+extra;
  }
  function shopperChoice(row){
    const choice=row.market?.choice;
    if(!choice)return '';
    const {family,limit}=choice,material=family==='材料';
    const order=data.people.filter(p=>p.market?.choice?.family===family)
      .sort((a,b)=>a.market.choice.level-b.market.choice.level||a.market.min-b.market.min);
    const line=p=>{
      const m=p.market,here=p===row;
      const condition=m.choice.level===2?'第 14 天起满 '+limit+' ¢ 优先':
        m.choice.level===1?'满 145 ¢ 或吸引力满 400'+(material?'，工具、模组也可选':''):'不足 145 ¢ 且吸引力低于 400 时三选一';
      const notes=[m.variety?'同编号只收一次':'',m.conditional.length?'有条件拒收':''].filter(Boolean);
      const inside=`<span class="ls-peer-pic">${clientArt(p)}</span><span class="ls-peer-copy"><strong>${esc(p.name)}</strong>${here?'<small>当前</small>':''}
        <span>${condition}</span><span>${initialBudget(m)}${notes.length?' · '+notes.join('，'):''}</span></span>`;
      return here?'<li><div aria-current="page">'+inside+'</div></li>':`<li><a href="${url('person',p.id)}">${inside}</a></li>`;
    };
    return `<section class="ls-chooser" data-choice="${family}">
      <p><b>来访线索</b>　${esc(row.appearance.visit)}这是选人条件，不保证到店。</p>
      ${cabinetRules('cabinet',material)}
      <details class="ls-fold ls-peer-list" data-compare-buyers>
        <summary>对照${material?'材料类':family==='医疗'?'医疗用品':family}买家 · ${order.length} 位</summary>
        <p class="ls-muted">以下按内部天数和基础预算比较。${material?'工具、模组只在发明家和工程师间选择。':''}随机人像仅作示例。</p>
        <ul>${order.map(line).join('')}</ul>
      </details></section>`;
  }
  function personBody(row) {
    if(row.stages){
      const water=window.PSWork.waterProfile(row.id)?.channel==='lamp';
      return (water?`<div class="ls-quick" data-summon>${window.PSL.illustrated('sign_water')}</div>`:'')+visitBody(row);
    }
    if(row.market){
      const m=row.market;
      const facts=[['游戏显示名',m.name],['接收类别',row.route],['拒收类别',m.blocked||'无额外类别黑名单'],
        ['初始预算',initialBudget(m)],['同一物品编号',m.variety?'每次来店只收一次':'可重复验货'],['角色 ID',m.code]];
      return `<dl class="ls-facts">${facts.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${m.conditional.length?`<p>是否拒收违禁品会影响 ${m.conditional.map(k=>esc(items.get(k).name)).join('、')}。</p>`:''}
        <p class="ls-muted">清单按初始状态验货。实际成交还看剩余预算、容器内容和物品状态。</p>`;
    }
    if(!row.buyer)return counterBody(row);
    const b=data.water.buyers[row.buyer];
    const money=window.PSPractice.personBudget(row,0)+(b.days?(b.days===1?' ＋ 内部天数':' ＋ 内部天数整除 '+b.days):'');
    const facts=[['游戏显示名',b.name],['交易分支',row.route],['普通容器水',b.grades.map(n=>data.water.bands[n].name).join('、')],
      ['初始预算',money],['水配给包与好运水',b.ration?'接受':'无独立接收分支'],['瓶装泉水',b.spring?'接受':'无独立接收分支'],
      ['自用标记',b.personal?'开启，其他条件另判':'关闭，不能触发这条化学回购'],['角色 ID',row.buyer]];
    return `<dl class="ls-facts">${facts.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${emptySale(row)}
    <p class="ls-muted">普通容器按装入后的显示水质判断，空容器按日用品。${row.buyer==='OldScav1'?'这位也收空容器。':'这位不收空容器。'}配给和泉水有独立检查。实际交易还要核对声望、事件与钱包。${b.max?"":"此分支的初始预算是零，即使验收也不能假定会付款。"}</p>`;
  }
  function relatedLink(k,row){
    let context='';
    if(person&&k==='event-traffic'&&row.eventKey)context='event='+row.eventKey;
    if(!person&&k==='event-traffic'&&['ore-lot','household-lot','ice-cargo'].includes(row.id))context='event='+({'ore-lot':'miningExpeditionReturn','household-lot':'storeroom_excavated','ice-cargo':'miner_return_ice_asteroid'}[row.id]);
    if(person&&k==='information'&&row.id==='visit-shadyCustomerInformation')context='day=14';
    if(person&&k==='sale-followup'&&row.followup)context='branch='+row.followup;
    if(person&&k==='story-dates'){
      const found=Object.entries(window.PSWork.plotRoutes).find(([,v])=>v[1]===row.id);
      if(found)context='line='+found[0];
      else if(familyOf[row.id])context='line='+familyOf[row.id];
      if(context&&customStart()&&row.chapter!=='mentor')context+='&start='+Number(params.get('start'));
    }
    if(person&&k==='retired'&&data.processing.weekly.some(x=>x.person===row.id))context='merchant='+encodeURIComponent(row.id);
    if(person&&k==='inspect-cargo')context='kind='+(row.id==='stock-AddScavGeneralStock'?1:0);
    if(person&&k==='bulk-food'&&row.id==='visit-scavCrate')context='day=20';
    if(person&&k==='seller-referral'&&row.referral)context='seller='+encodeURIComponent(row.referral);
    if(person&&k==='scalper'&&row.id==='visit-scalper')context='day=13';
    if(person&&k==='ice-cargo'&&row.eventStock==='ice')context='day=15';
    if(person&&k==='clinic-offers'&&row.eventStock==='clinic')context='standing=33';
    if(person&&k==='supplier-stock'&&row.id===data.weeklyStock.person)context='day=7';
    if(person&&k==='tape-stock'&&window.PSL.tapeCounter(row.id))context='source='+(row.id==='jackson'?'jackson':'supplier');
    if(person&&k==='water-supply'&&window.PSWork.waterProfile(row.id))context='supplier='+encodeURIComponent(row.id);
    if(person&&k==='random-clients'&&row.draws?.length===1)context='draw='+encodeURIComponent(row.draws[0]);
    if(person&&k==='display-visits')context='day=14';
    if(person&&k==='budget'&&data.purses[row.id])context='client='+encodeURIComponent(row.id);
    if(person&&(k==='market'&&window.PSWork.tradeById.has(row.id)||k==='counter-price'&&window.PSWork.saleById.has(row.id)))context='client='+encodeURIComponent(row.id);
    if(person&&k==='bargain'&&data.bargains[row.id])context='client='+encodeURIComponent(row.id);
    if(!person&&row.id==='water-kit'&&k==='pipes')context='to=1';
    return context?`<a href="${url('topic',k)}&amp;${esc(context)}#try">${esc(topics.get(k).title)}</a>`:topicLink(k);
  }
  function atlasNav(active) {
    for(const a of document.querySelectorAll('.site-header nav a[href="items.html"],.site-header nav a[href="mechanics.html"]')){
      if(a.getAttribute('href')===(active?'items.html':'mechanics.html'))a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  // A booking, the goods recorded at its counter and a proven offer are not
  // interchangeable. Where they overlap, keep the extra records addressable.
  function visitParts(row){
    const sections=[...root.querySelectorAll('article [data-offer],article .ls-cargo')];
    const findStock=code=>row.appearance.stock?.find(s=>s.code===code);
    const entries=row.encounters||[];
    const available=sections.flatMap(section=>{
      const code=section.dataset.offer||section.id.slice(6);
      const rule=section.dataset.offer&&row.offers?.[code];
      const title=rule?.title||section.querySelector('summary')?.textContent;
      if(!title||row.id===data.weeklyStock.person)return [];
      const keys=rule?Object.keys(rule.lines):[];
      const codes=rule?[code]:(section.dataset.codes||code).split(' ');
      return codes.map(k=>{
        const match=entries.find(e=>e.code===k),stored=findStock(k);
        const label=rule||codes.length===1?title:stored.name+' · '+stored.items.length+' 种';
        return {section,code:k,title:label,kind:rule?match?.kind:row.offers?.[k]?'其他柜台记录':match?.kind,
          keys:rule?keys:stored.items.filter(id=>!row.offers?.[k]?.lines[id]),rule,stored};
      });
    });
    const byCode=code=>available.filter(x=>x.code===code);
    function extra(e){
      const k=e.code;
      const index=row.arrival?.codes?.indexOf(k)??-1;
      const intro=data.prologue.findIndex(day=>day.some(([id,c])=>id===row.id&&c===k));
      const section=id=>({section:$(id),keys:[]});
      if(row.id===data.weeklyStock.person)return {section:$('weekly-counter'),keys:row.items};
      if(row.id==='jackson'){
        const keys=row.items.filter(id=>{
          const a=data.jackson.stock[id];
          if(k==='inventor')return (a?.regular&&!a.regular.night)||items.get(id).tape;
          if(k==='inventorStorage')return data.jackson.bays.includes(id);
          if(k==='inventorIntro')return ['gift','furnace','offer'].includes(a?.lesson);
          return a?.lesson==='module';
        });
        return {section:$('doctor-list'),keys};
      }
      if(row.chapter==='mentor'&&intro>=0)return section('intro-day-'+(intro+1));
      if(['food','box'].includes(row.arrival?.kind)&&index>=0)return section('step-'+k);
      if(row.chapter&&$('chapter')&&!row.pendingVisit&&k!=='georgio_nuclear_waste')return section('chapter');
      if($('stage-'+k))return section('stage-'+k);
      return section('visit-notes');
    }
    const rows=entries.length?entries.flatMap(e=>{
      const sales=byCode(e.code);
      return sales.length?sales:[{...e,...extra(e)}];
    }):available;
    return rows.map(r=>{
      const {code,rule,stored}=r;
      const stage=row.stages?.find(s=>s.code===code);
      const keys=r.keys.filter(k=>window.PSWork.tradeGoods.has(k));
      const goods=keys.map(k=>[items.get(k).name,[
        ...window.PSL.words.get(k),...(row.stockViews?.[k]||[]).flatMap(id=>[norm(id),norm(data.presets[id]?.label)])
      ]]);
      const days=data.prologue.flatMap((d,n)=>d.some(([pid,c])=>pid===row.id&&c===code)?[n+1]:[]);
      const pending=row.pendingCodes?.includes(code);
      const invite=rule?.sign||window.PSL.counterInvites.find(([,,pid,k])=>pid===row.id&&k===code)?.[0];
      const tags=[code,r.title,r.kind,data.visitRoutes[code],...(window.PSL.words.get(invite)||[]),stage?.label,stored?.name,...(stage?.aliases||[]),...(rule?.names||[]),
        ...(days.length?['序章',...days.map(n=>'第'+n+'天')]:[]),pending?'待核':''].map(norm).filter(Boolean);
      return {...r,goods,tags,pending,days};
    });
  }
  function visitExplain(row,r){
    const {days,code,stored,rule}=r;
    const day=days.length?'正常序章第 '+days.join('、')+' 天。':'';
    if(rule?.gift)return rule.accept?'点接受交易后才归你。':rule.gate||'这次有赠品，领取条件见对应货单。';
    if(rule?.emptyBuyer)return '对方带来空容器，另有买水条件。';
    if(rule?.sign)return day+'展示'+items.get(rule.sign).name+'有机会引来这次交易。';
    if(rule?.settlement||rule?.install||r.kind==='交出物品')return rule.receipt||rule.gate||'按交易条件交付。';
    if(rule)return day;
    if(stored&&row.id!==data.weeklyStock.person)return '这里只按柜台记录定位，不保证出售。';
    if(row.id===data.weeklyStock.person)return code==='supplierIntro'?'内部第 7 天首次供货。':'从内部第 14 天起，每 7 天安排一次。';
    if(row.id==='jackson')return day+({
      inventor:'常规买卖。亲自夜访和特别供货另查。',
      inventorStorage:'两种扩建各自检查，可能只推销一种，也可能都不卖。',
      inventorIntro:'熔炉摆在前柜中央，教学交付的电池和手册另算。',
      inventorModuleIntro:'性能、效率和质量模组各一件，按教学原形摆货。'
    }[code]||'');
    if(row.id==='estimates')return code==='scavAppraisal'?'正常序章第 9 天。两只仿生机械手，只交给你估价。':'从可选项目中抽一种，委托估价 2 到 4 件。';
    if(row.id==='sawyer')return code==='janitorUEIntroduction'?'到第 25 天仍未开放且索耶能出现时检查。':'销赃人开局或「索耶的伙计」另有更早安排。';
    if(row.id==='operative')return '按卢的剧情记录核对初次交谈。';
    if(row.arrival?.kind==='box'||row.arrival?.kind==='food')return row.arrival.codes[0]===code?'这次只聊，不采购。':'回访才会检查可收物品。';
    return day;
  }
  function indexVisits(row) {
    const slot=$('visit-picker'),parts=visitParts(row);
    const reveal=el=>{
      for(let node=el;node&&node!==root;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
      if(el?.id==='chapter')el.querySelector('[data-day-list]').open=true;
    };
    for(const r of parts)if(r.section?.id&&r.section.id!=='chapter'&&'#'+r.section.id===location.hash)reveal(r.section);
    if(parts.length<2)return;
    const kinds=unique(parts.map(x=>x.kind).filter(Boolean));
    const many=parts.length>=4;
    const pending=parts.some(r=>r.pending)&&!row.pendingVisit;
    const filters=many?`<div class="ls-part-filters">
      <input type="search" id="visit-find" aria-label="查这位来客的分支" placeholder="来意、物品或别名" autocomplete="off" maxlength="60">
      ${kinds.length>1||pending?`<select id="visit-kind" aria-label="筛选来意">${opt('','全部来意')}${kinds.map(k=>opt(k,k)).join('')}${pending?opt('pending','入口待核'):''}</select>`:''}</div>`:'';
    const n=row.encounters?.length||parts.length;
    slot.innerHTML=`<div class="ls-visit-jump"><label for="visit-branch">按来意查找 · ${n} 个分支</label>
      ${filters}<div class="ls-part-select"><select id="visit-branch"></select><button type="button" class="ls-button">查看</button></div>
      <p class="ls-part-info" role="status"></p></div>`;
    const picker=$('visit-branch'),input=$('visit-find'),kind=$('visit-kind'),note=slot.querySelector('[role="status"]');
    const stock=params.get('stock'),item=stock&&window.PSL.viewOf(stock,params.get('state'),window.PSL.viewOptions(params));
    if(item&&input&&window.PSWork.tradeGoods.has(item.id)&&row.items.includes(item.id))input.value=items.get(item.id).name;
    const open=slot.querySelector('button');
    let ownHash='';
    let active=parts.findIndex(r=>r.section?.id&&'#'+r.section.id===location.hash);
    const selected=()=>picker.value===''?null:parts[Number(picker.value)];
    function preview(){
      const part=selected(),query=norm(input?.value);
      if(!part){
        note.textContent='没有匹配的分支。可清空关键词或切换到全部来意。';
        open.disabled=true;
        return;
      }
      active=Number(picker.value);
      const matches=query?part.goods.filter(([,names])=>names.some(s=>s.includes(query))).map(([title])=>title):[];
      const count=input&&(input.value||kind?.value)?'找到 '+picker.options.length+' 处 · ':'';
      const role=part.pending?'入口待核':part.kind;
      const action=part.pending?data.visitRoutes[part.code]+'。查看这一段的记录。':visitExplain(row,part);
      const match=matches.length?'匹配'+matches.slice(0,3).join('、')+(matches.length>3?'等 '+matches.length+' 种':'')+'。':'';
      note.innerHTML=`<span class="ls-part-title">${esc(part.title)}</span><b>${esc(count+(role||'来访'))}</b>　${esc(match+(action||data.visitRoutes[part.code]))}`;
      open.disabled=!part.section;
    }
    function filter(){
      const q=norm(input?.value),k=kind?.value;
      const hits=parts.map((r,j)=>({r,j})).filter(({r})=>{
        if(k&&(k==='pending'?!r.pending:k!==r.kind))return false;
        return !q||r.tags.some(s=>s.includes(q))||r.goods.some(([,names])=>names.some(s=>s.includes(q)));
      });
      picker.innerHTML=hits.map(({r,j})=>opt(j,r.title+(r.pending&&!r.title.includes('待核')?' · 入口待核':''))).join('');
      if(!hits.length)picker.innerHTML=opt('','无匹配分支');
      picker.disabled=!hits.length;
      if(hits.some(v=>v.j===active))picker.value=String(active);
      preview();
    }
    function choose(){
      const r=selected();
      if(!r?.section)return;
      const section=r.section;
      reveal(section);
      let focus=section;
      if(row.id==='jackson'){
        const ids=new Set(r.keys);
        const good=[...section.querySelectorAll('li[data-stock]')].find(el=>ids.has(el.dataset.stock)&&
          (!norm(input?.value)||window.PSL.words.get(el.dataset.stock)?.some(s=>s.includes(norm(input.value)))));
        if(good){focus=good;reveal(good);}
      }
      focus.tabIndex=-1;
      focus.focus({preventScroll:true});
      focus.scrollIntoView({block:'start'});
      const next=new URL(location.href);
      next.hash=section.id;
      if(next.hash!==location.hash){ownHash=next.hash;location.replace(next.href);}
    }
    open.onclick=choose;
    picker.onchange=preview;
    if(input){input.oninput=filter;input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();choose();}};}
    if(kind)kind.onchange=filter;
    window.addEventListener('hashchange',event=>{
      // A self-initiated navigation can complete after the player has already
      // changed the next selection. Never use that stale event to reset it.
      if(event.newURL!==location.href)return;
      if(ownHash===location.hash){ownHash='';return;}
      ownHash='';
      const index=parts.findIndex(r=>r.section?.id&&'#'+r.section.id===location.hash);
      if(index<0||parts[active]?.section===parts[index].section)return;
      if(input)input.value='';
      if(kind)kind.value='';
      active=index;filter();
    });
    filter();
  }
  // Store reading position and in-page filters only in this history entry.
  // Never copy free-text searches to a link or into shared storage.
  function keepPerson(row){
    const search=root.querySelector('[data-catalog-search]'),sale=root.querySelector('[data-sale-list] input');
    const fields=[$('visit-find'),$('visit-kind'),$('visit-branch'),search,sale];
    const panels=()=>[...root.querySelectorAll('article details')];
    const prior=history.state?.visit;
    if(prior?.id===row.id){
      for(const [n,el] of fields.entries()){
        const val=prior.fields[n];
        if(!el||val==null||el.tagName==='SELECT'&&![...el.options].some(o=>o.value===val))continue;
        el.value=val;
        el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
      }
      panels().forEach((el,n)=>{el.open=prior.open.includes(n);});
      requestAnimationFrame(()=>scrollTo(0,prior.top));
    }
    function save(){
      const visit={id:row.id,top:scrollY,open:panels().flatMap((p,n)=>p.open?[n]:[]),fields:fields.map(e=>e?.value??null)};
      history.replaceState({...history.state,visit},'');
    }
    root.addEventListener('click',e=>{if(e.target.closest('a[href]'))save();},true);
    window.addEventListener('pagehide',save);
  }
  function directoryCheck(row){
    const id=params.get('check');
    if(!id)return '';
    const item=window.PSL.viewOf(id,params.get('state'),window.PSL.viewOptions(params));
    if(!item)return '';
    const offer=window.PSL.visitTrade(item,row.id);
    if(!offer)return '';
    const label=visitLabel(item);
    const status=!offer.accepted?offer.reason:offer.code==='merchant'?'按清仓折扣收购':offer.conditional?'符合基础条件，仍可能拒收':'通过基础验货';
    const notes=offer.accepted?[
      row.pendingVisit?'正常来访入口待核。':'',
      !offer.range[1]?'初始预算为零。':'成交还看本次余额。',
      item.variant?.content?'包装和原装物分别检查。':'',
      item.waterTrade?'按所选水质验货，图示不代表实际装量。':''
    ].join(''):'';
    return `<div class="ls-requested" data-visit-trade="${esc(item.id)}"><a class="ls-chip" href="${esc(window.PSL.viewURL(item))}">${window.PSL.tile(item,34)}<span>${esc(label)} →</span></a>
      <p><strong>${esc(status)}</strong>。${esc(notes)}</p></div>`;
  }
  function showRequestedGood(row){
    const key=params.get('good');
    if(!key)return;
    const item=window.PSL.viewOf(key,params.get('state'),window.PSL.viewOptions(params));
    if(!item)return;
    const paths=window.PSL.offerPaths(item).filter(p=>p.pid===row.id);
    function mark(){
      root.querySelector('[data-requested]')?.remove();
      root.querySelector('[data-return-good]')?.remove();
      for(const old of root.querySelectorAll('[data-match-good]'))old.removeAttribute('data-match-good');
      const path=paths.find(p=>'#offer-'+p.code===location.hash);
      if(!path)return;
      const section=$('offer-'+path.code);
      if(!section)return;
      const goods=$('offer-'+(path.inventory||path.code));
      const original=window.PSL.viewURL(item);
      const links=[...goods.querySelectorAll('a[href^="items.html?"]')];
      const exact=links.find(a=>a.getAttribute('href')===original);
      const link=exact||links.find(a=>{
        const id=new URL(a.href).searchParams.get('id');
        return id&&window.PSL.viewOf(id)?.id===item.id;
      });
      const selected=link?.closest('li')||link;
      if(selected)selected.setAttribute('data-match-good','');
      const box=document.createElement('div');
      box.className='ls-requested';box.dataset.requested=item.id;
      const name=item.sampleCharge!=null||item.sampleGrade!=null?visitLabel(item):window.PSL.viewName(item);
      // A stock example can differ from the player's chosen item. Keep both links truthful.
      const back=document.createElement('a');
      back.href=original;back.textContent='返回所选物品';
      box.innerHTML=`<strong>${esc(name)}</strong><p>${esc(path.line)}</p>`;
      if(!exact){
        box.append(back);
        if(link){
          const local=back.cloneNode(true);
          local.dataset.returnGood='';
          local.textContent='← 返回所选的'+name;
          link.after(local);
        }
      }
      if(link){
        const button=document.createElement('button');
        button.className='ls-goto-good';button.type='button';button.textContent='定位这件物品 ↓';
        button.addEventListener('click',()=>{
          for(let p=link.parentElement;p&&p!==goods;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
          link.focus({preventScroll:true});
          selected.scrollIntoView({block:'center'});
        });
        if(!exact)box.append('　');
        box.append(button);
      }
      const h=section.querySelector(':scope>h2,:scope>h3');
      if(h)h.after(box);else section.prepend(box);
    }
    mark();
    window.addEventListener('hashchange',mark);
  }
  function pendingNames(row,codes){
    if(row.pendingVisit&&codes.length===row.appearance.codes.length)return '';
    return unique((row.encounters||[]).filter(r=>codes.includes(r.code)).map(r=>r.title)).map(name=>'「'+name+'」').join('、');
  }
  function readingNav(row){
    if(!row.sections?.length)return '';
    const links=row.sections.map((s,i)=>`<li><a href="#part-${i+1}">${esc(s.heading)}</a></li>`).join('');
    return `<nav class="ls-topic-nav" aria-label="专题内导航"><details>
      <summary>本篇目录 · ${row.sections.length} 节</summary><ol>${links}</ol>
      </details>${row.lab?'<button type="button" data-skip-lab>跳过试算，先看规则 ↓</button>':''}
      <a href="mechanics.html?focus=${encodeURIComponent(row.focus)}">${esc(row.focus)} →</a>
      ${row.id==='unconfirmed-visits'?'<a href="mechanics.html?tab=people&amp;pending=all" data-check-routes>按原因查待核来访 →</a>':''}</nav>`;
  }
  function storyTransfer(lab){
    const raw=params.get('start'),later=params.get('extra')??'0';
    const valid=n=>/^\d{1,7}$/.test(n)&&+n<=1000000;
    if(params.get('from')!=='story'||!valid(raw))return;
    const start=+raw;
    if(lab==='georgioLoan'){
      const day=window.PSWork.storyDates({line:'georgio',start}).days.loan;
      return {line:'georgio',initial:{day},blank:['cash'],
        hint:'第 '+day+' 天是借款安排。请核对实际借出日、当时现金和借出比例。'};
    }
    if(lab==='eleanorDays')return {line:'eleanor',initial:{day:start},blank:['at'],
      hint:'已填剧情起始日。请选是否举报叔叔。若从后来的记录起算，请另填发生日。'};
    if(lab==='foodRun'&&valid(later)){
      const extra=+later,{letter,last,due}=window.PSWork.storyDates({line:'serpico',start,extra}).days;
      return {line:'serpico',initial:{start,extra,units:0,more:0},blank:['day','already'],
        hint:'第 '+letter+' 天送信，最后可送到第 '+last+' 天，第 '+due+' 天结算。请填离开日和此前已计千卡。'};
    }
  }
  function followStory(row,story){
    const parent=$('try'),form=parent.querySelector('form');
    if(story){
      const q=new URLSearchParams({id:'story-dates',line:story.line,start:params.get('start')});
      if(story.line==='serpico')q.set('extra',story.initial.extra);
      form.querySelector('h3').insertAdjacentHTML('afterend',
        `<p data-trial-source class="ls-muted">来自 <a href="mechanics.html?${esc(q.toString())}#try">本局剧情日程</a> · ${esc(story.hint)}</p>`);
      if(story.line==='serpico')form.querySelector('.ls-food-more').open=true;
      if(story.line==='eleanor'){
        const {at,day}=form.elements;
        at.addEventListener('input',()=>{day.value=at.value==='0'||at.value==='1'?story.initial.day:'';});
      }
    }
    const links=root.querySelectorAll('.ls-related a[href^="mechanics.html?id="]');
    const update=()=>{
      const selected=story?'story-dates':parent.querySelector('[data-story-next]')?.dataset.storyNext;
      for(const link of links)link.hidden=new URL(link.href).searchParams.get('id')===selected;
    };
    form.addEventListener('input',update);update();
  }
  function followFarmArt(row,origin){
    if(!['cropCycle','cropNutrients','harvest','ageWine','roeJars'].includes(row.lab))return;
    const form=$('try').querySelector('form'),id=row.subject.slice(5),model=items.get(id);
    const head=root.querySelector('.ls-story-head'),e=form.elements;
    const update=()=>{
      let key;
      if(id==='hydroponic'){
        const seed=e.seed.value;
        key=origin?.variant?.crop===seed?origin.variant.key:model.view.states.find(s=>s.crop===seed&&s.key.endsWith('-on'))?.key;
      }else if(id==='wine_rack'){
        if(!e.count.value||!e.count.validity.valid)return;
        key=+e.count.value?e.count.value:'base';
      }else if(id==='sturgeon')key=Number(e.stage.value)===2?'base':'age'+e.stage.value;
      if(!key||head.firstElementChild.dataset.view===key)return;
      const item=window.PSL.viewOf(model,key);
      head.firstElementChild.outerHTML=window.PSL.tile(item,58);
      const link=root.querySelector('.ls-links .ls-chip [data-item="'+id+'"]')?.closest('a');
      if(link)link.outerHTML=window.PSL.pictureLink(item);
    };
    form.addEventListener('input',update);update();
  }
  function farmHint(lab,origin,values){
    if(lab==='ageWine'){
      if(origin.id==='wine_rack')return values.count?'假设架上都是合格成品。请扣掉发酵中和红标的瓶数。':'空架不触发催陈。';
      return values.count?'按自有成品一瓶、原机质量计算。':'这个状态不参加催陈。';
    }
    if(lab==='vintage')return '已选酵母。水和莓果先用示例，请改成瓶内实际用料。';
    if(lab==='hatch'){
      const f=window.PSL.fishState(origin);
      if(!f.stage)return f.fertilized?'按已有一组受精卵算，孵化不再需要雄鱼。':'按一组未受精卵和一尾合格同种雄鱼算。';
      return f.stage<4?'还不能当种鱼。养到 '+f.s.stageStartDays[4]+' 日龄再核对饱食。':'按同种合格雌雄各一尾举例，请按实际数量调整。';
    }
    if(lab==='roeJars')return values.stage<4?'未满 18 日龄，不能积卵。长到成体后再选阶段和卵重。':'按这条鱼第一次取卵、满卵举例，请核对卵重和历史罐数。';
    if(lab==='tank')return '选用当前阶段起始日龄，单尾或一组。请补上同缸其他鱼的用水量。';
    if(lab==='growth')return '已选鱼种。饱食和最近吃过的食物按示例填写。';
    if(lab==='fishParts')return '只带入鱼种。分配热量看实际养成情况。';
    if(lab==='ras')return '按一尾对应阶段的电鳗计算，发电还要看是否挨饿。';
    if(lab==='cage')return '只带入这一只占用的格数。请补上其他老鼠和污物。';
    if(origin.id.startsWith('farm_module_'))return '按这块模组单独启用、种对应作物计算。';
    if(origin.id==='hydroponic'){
      const off=origin.variant.key.endsWith('-off');
      return (off?'断供时不能正常推进。以下按恢复供给后计算。':'已按图示选择作物。')+
        (lab==='cropCycle'?'按完整周期计算，图中看不出剩余进度。':'请另填本局数值。');
    }
    if(values.fertile)return '已选可育种子，旧库存请再核对不育特性。';
    return '按这类种子的初始特性计算。';
  }
  function showEntry(row) {
    if(!row){root.innerHTML=nav('未收录')+empty('当前版本没有对应条目。',home);return;}
    const label=person?row.kind:row.group,title=person?row.name:row.title;
    const related=person?unique([...(row.topics||[]),...corresponding(data.articles,'people',row.id)]).filter(k=>!Object.values(row.offers||{}).some(r=>r.topic===k&&r.lab)&&!(k==='seller-referral'&&row.referral)&&!(row.delivery&&k==='delivery')&&!(['minor-visits','minor-goods'].includes(k)&&row.oneTime?.length)&&(k!=='random-clients'||!(row.draws?.length>1))&&
      !(row.id==='jackson'&&['jackson-visit','jackson-night','jackson-stock','crate-stock','budget'].includes(k))):
      (row.topics||[]).filter(k=>k!==row.id);
    const questions=person?corresponding(data.faq,'people',row.id):
      data.faq.filter(q=>q.topics[0]===row.id&&!q.help).map(q=>q.id);
    const selected=new Set(Object.values(data.faqDirectory.sections).flat());
    const picks=person?[]:questions.filter(id=>selected.has(id)).slice(0,3);
    const otherQuestions=questions.filter(id=>!picks.includes(id));
    const model=params.get('model'),view=params.get('view'),i=row.lab&&items.get(model);
    const rack=row.lab==='ageWine'&&model==='wine_rack'&&/^[0-6]$/.test(params.get('count'));
    const sourceView=rack?(+params.get('count')?params.get('count'):'base'):view;
    const origin=i&&row.items?.includes(model)&&(!sourceView||i.view?.states.some(s=>s.key===sourceView))&&window.PSL.viewOf(i,sourceView);
    const context=window.PSL.readingContext(row.id,origin);
    if(context?.visual)row={...row,visual:origin};
    const farmInput=rack?{count:+params.get('count'),quality:0}:window.PSL.farmTrial(row.lab,origin);
    const art=person?clientArt(row):subjectArt(row,58);
    const what=row.eventStock==='ice'?'可能摆出的优质水':row.eventStock==='clinic'?'免费货物 · 普通品价格另计':row.market?'通过基础收购检查':person&&row.kind==='柜台记录'?'柜台物品':row.buyer?'按上述条件验收的商品':'相关物品';
    atlasNav(person);
    document.title=title+(person&&row.route?' · '+row.route:'')+(person?' · 人物图鉴':' · 机制百科')+' · 深空当铺工具站';
    root.innerHTML=(person?`<nav class="breadcrumbs"><a href="mechanics.html?tab=people" data-directory>← 人物图鉴</a><span>/</span><span>${esc(label)}</span></nav>`:nav(label))+`<div class="ls-reading">
      <article class="ls-paper">
        <div class="ls-story-head">${art}<div><p class="eyebrow">${esc(label)}${person?' · '+esc(row.appearance.mode):''} <span>原版 ${esc(data.version)}</span></p><h1>${esc(title)}</h1></div></div>
        ${row.stages||row.pendingCodes||row.delivery?`<p class="ls-route">${row.stages||row.delivery?esc(row.route):row.pendingVisit?'入口待核':'含入口待核的货单'}${row.pendingVisit?' · 暂不计入常规来客':''}</p>`:''}
        ${row.short||row.summary?`<p class="ls-lead">${esc(row.short||(person?datedLead(row):row.summary))}</p>`:''}
        ${person?`${directoryCheck(row)}${otherRole(row)}<div id="visit-picker"></div><div class="ls-quick">${window.PSWork.saleById.has(row.id)?`<a href="#accepted" data-accepted-jump>查验货清单 · ${window.PSWork.saleById.get(row.id).inventory.size} 件 ↓</a>`:''}<a href="${window.PSL.askPerson(row.id)}" data-ask-person>问这位来客${row.kind==='柜台记录'?'的柜台':''} →</a>${row.visitLink?`<a href="${url('person',row.visitLink)}" data-visit-link>${esc(people.get(row.visitLink).route)} →</a>`:''}${row.delivery?`<a data-delivery-order href="mechanics.html?id=delivery&amp;supplier=${row.delivery}&amp;tier=${row.id===data.delivery[row.delivery].free?2:0}#try">${row.id===data.delivery[row.delivery].free?'查赠品空位':'查空位和批发价'} →</a>`:''}</div>`:''}
        ${person&&row.id==='jackson'?'<div class="ls-quick" data-jackson-shortcuts><a href="mechanics.html?id=jackson-stock#try">按物品查货单</a><a href="mechanics.html?id=crate-stock#try">物资箱补货</a><a href="mechanics.html?id=jackson-visit#try">上门与扩建</a><a href="mechanics.html?id=jackson-night#try">夜访与折扣</a><a href="mechanics.html?id=budget&amp;client=jackson#try">算收购预算</a></div>':''}
        ${person?firstDays(row)+calendar(row)+openings(row)+arrivalEvidence(row)+courierBill(row)+repeatVisits(row)+offerBody(row)+shopperChoice(row)+appearance(row)+personBody(row)+checkGoods(row)+cashRule(row)+bargainRule(row)+poolRule(row):''}
        ${person&&window.PSL.tapeCounter(row.id)?'<section class="ls-copy" data-tape-counter><h2>磁带货单</h2><p>'+esc(window.PSL.tapeCounter(row.id))+'</p></section>':''}
        ${person?'':readingNav(row)}
        ${row.lab?'<div id="try"></div>':''}
        ${(row.sections||[]).map((s,k)=>`<section class="ls-copy" id="part-${k+1}"><h2>${esc(s.heading)}</h2>${s.blocks.map(t=>`<p>${esc(t)}</p>`).join('')}</section>`).join('')}
        ${person&&row.id==='jackson'?doctorCatalogue(row):row.market?`<div id="accepted" tabindex="-1">${pictureGroup(what,row.items,row)}</div>`:(person&&(row.appearance.stock||row.farmStock||row.delivery))||['supplierPlan','jacksonStock'].includes(row.lab)?'':pictureGroup(what,row.offers?row.items.filter(k=>!Object.values(row.offers).some(r=>r.lines[k])):row.items,row)}
        ${row.filledWater?`<p class="ls-muted">${row.buyer?'装水示例取上表可收的一种水质，点进容器可换水样。储水罐只带入水质，不另画水色。':'“装水”按实际水质和成分判断。链接指向容器图鉴，液面和颜色以本局为准。'}</p>`:''}
        ${pictureGroup('文中举例',row.examples,row)}
        ${links('人物与交易分支',row.people,personLink)}
        ${links('相关问答',picks,answerLink,'ls-stack')}
        ${otherQuestions.length?`<details class="ls-links ls-stack ls-fold ls-reading-extra" ${person?'data-person-faq':'data-topic-faq'}>
          <summary>${picks.length?'更多问答':'相关问答'} · ${otherQuestions.length}</summary><div>${unique(otherQuestions).map(answerLink).join('')}</div></details>`:''}
        ${evidence(row.refs,person?'根据原版人物创建方法、放货调用或验货函数核对。仅列可追溯线索。':'代码核对与离线计算。案例按所列条件复算，实机状态、随机结果及模组改动会影响结果。')}
      </article>
      <aside class="ls-paper ls-related">
        ${links('攻略与工具',row.guides,guideLink,'ls-stack')}
        ${links('继续查机制',related,k=>relatedLink(k,row),'ls-stack')}
        <section class="ls-links ls-stack"><h3>继续查找</h3><div>${home}
          <a href="mechanics.html?tab=people">人物与柜台记录</a>${person?'':'<a href="questions.html">问个问题 →</a>'}</div></section>
      </aside></div>`;
    if(!person)root.querySelector('.ls-topic-nav')?.addEventListener('click',e=>{
      const a=e.target.closest('a[href^="#part-"],[data-skip-lab]');
      if(!a||e.button||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
      const hash=a.hash||'#part-1',section=$(hash.slice(1));
      if(!section)return;
      e.preventDefault();
      a.closest('.ls-topic-nav').querySelector('details').open=false;
      history.replaceState(history.state,'',hash);
      section.tabIndex=-1;section.focus({preventScroll:true});section.scrollIntoView({block:'start'});
    });
    if(person){saleList(row);indexVisits(row);showRequestedGood(row);}
    if(person&&row.id==='jackson')filterDoctor();
    if(person)keepPerson(row);
    if(row.lab){
      const initial={...context?.initial},machine=params.get('machine'),code=params.get('module');
      if(row.lab==='storage'&&items.get(model)?.fields.storageGrid){
        initial.a=model;
        const peers={machine_bay:'machine_bay_ext',machine_bay_ext:'machine_bay',storage_bay:'storage_bay_large',
          storage_bay_large:'storage_bay',storage_bay_chem:'storage_bay_large',hypertech_bay:'storage_bay_large',
          evidence_box:'lou_locker',lou_locker:'evidence_box',backpack_medium:'backpack_large',
          satchel:'fanny_pack',fanny_pack:'satchel',kids_backpack:'kids_backpack_large',kids_backpack_large:'kids_backpack'};
        initial.b=peers[model]||(data.storage.bags[model]?'backpack_medium':'storage_bay');
      }
      const machineInput=window.PSL.machineTrial(row.id,origin);
      if(machineInput)Object.assign(initial,machineInput);
      if(farmInput)Object.assign(initial,farmInput);
      if(['randomOrder','jacksonStock'].includes(row.lab)){
        if(/^\d{1,6}$/.test(params.get('day'))&&+params.get('day')<=100000)initial.day=+params.get('day');
        if(/^[0-2]$/.test(params.get('investment')))initial.investment=+params.get('investment');
        if(params.get('skip')==='1')initial.skip=true;
      }
      if(row.lab==='randomOrder'){
        const id=model?.split(':')[0];
        if(window.PSWork.factoryCode(id)&&(model==='node_medium'||Object.hasOwn(data.plans,model)))initial.model=model;
        if(id!=='node_medium'&&data.randomOrders.order.includes(params.get('first'))){
          initial.first=params.get('first');
          if(data.randomOrders.order.includes(params.get('second')))initial.second=params.get('second');
        }
      }
      if(row.lab==='moduleFit'){
        if(data.generalSlots.includes(machine))initial.machine=machine;
        if(Object.hasOwn(data.plans,code)){initial.model=code;initial.mode=0;}
      }else if(row.lab==='bottles'&&data.processing.bottles.some(z=>z.id===model)){
        initial.bottle=model;
      }else if(row.lab==='tapFill'&&i?.waterVessel){
        initial.capacity=i.fields.capacity/1000;
      }else if(row.lab==='buyers'&&i?.waterTrade&&/^[0-6]$/.test(params.get('grade'))){
        initial.grade=+params.get('grade');
      }else if(row.lab==='buyers'&&i?.waterKind){
        initial.grade=i.waterKind;
      }else if(row.lab==='waterLooks'&&Object.hasOwn(data.water.mix.examples,model)){
        initial.model=model;
        if(/^[0-5]$/.test(params.get('grade')))initial.grade=+params.get('grade');
        else if(params.get('view')==='base')initial.grade='dry';
        else if(i.view?.states.some(v=>v.key===params.get('view')))initial.view=params.get('view');
      }else if(row.lab==='waterQuote'&&i?.waterTrade){
        const ml=params.get('ml'),g=params.get('grade'),capacity=i.fields.capacity/1000;
        Object.assign(initial,{model,ml:ml===null?capacity:/^\d+(?:\.\d{1,3})?$/.test(ml)?+ml:''});
        if(/^[0-6]$/.test(g))initial.grade=+g;
        else if(g!==null&&initial.ml!==0)initial.grade='';
        if(['0','-50','-75'].includes(params.get('wear')))initial.wear=+params.get('wear');
      }
      else if(row.lab==='cellQuote'&&i?.cellValue){
        const points=params.get('charge');
        initial.model=model;
        initial.charge=points===null?i.fields.charge:/^\d{1,5}$/.test(points)&&+points<=i.fields.charge?+points:'';
      }
      else if(row.lab==='packValue'&&Object.hasOwn(data.processing.packages,model)){
        const n=params.get('n'),max=data.processing.packages[model].count;
        initial.model=model;
        initial.amount=n!==null&&/^\d+$/.test(n)&&+n<=max?+n:max;
      }
      if(row.lab==='foodRun'&&(Object.hasOwn(data.stories.foods,model)||Object.hasOwn(data.stories.mealForms,model))){
        const form=data.stories.mealForms[model],key=params.get('view');
        Object.assign(initial,{food:model,units:1,more:0,foodView:form&&Object.hasOwn(form,key)?key:'base'});
      }
      if(['tapeDeck','tapeStock'].includes(row.lab)&&i?.tape)initial.model=i.id;
      if(row.lab==='tapeStock'){
        const source=params.get('source');
        if(['jackson','supplier','night'].includes(source))initial.source=source;
        if(Object.hasOwn(data.tapeSupply.crates,source)){
          initial.source=source;
          if(!i?.tape)initial.model=window.PSWork.tuneRows[0][2].id;
          for(const key of ['spawn','current'])if(/^-?\d{1,5}$/.test(params.get(key))&&Math.abs(+params.get(key))<=10000)initial[key]=+params.get(key);
          for(const key of ['scanned','forced'])initial[key]=params.get(key)==='1';
        }
      }
      if(row.lab==='visits'&&data.processing.weekly.some(x=>x.person===params.get('merchant')))initial.merchant=params.get('merchant');
      if(row.lab==='fishStock'){
        if(data.retiredStock.species.includes(model))initial.species=data.retiredStock.species.indexOf(model);
        if(data.retiredStock.eggs.includes(model))initial.species=3;
      }
      if(['jacksonVisit','jacksonNight'].includes(row.lab)){
        if(/^[0-2]$/.test(params.get('standing')))initial.standing=+params.get('standing');
        if(row.lab==='jacksonNight'&&data.jackson.bays.includes(model))Object.assign(initial,{raw:i.price,level:1});
        if(row.lab==='jacksonVisit'&&model===data.jackson.bays[1])initial.cash=1200;
      }
      if(row.lab==='junkMachines'){
        if(model==='sign_ruined_machine')Object.assign(initial,{model:data.junker.machines[0],level:1});
        if(data.junker.machines.includes(model))Object.assign(initial,{model,level:data.junker.machines.indexOf(model)+1});
        if(/^[123]$/.test(params.get('level')))initial.level=+params.get('level');
      }
      if(row.lab==='junkTools'){
        if(data.junker.stock.includes(model))initial.model=model;
        if(/^[1-9]\d{0,5}$/.test(params.get('day')))initial.day=+params.get('day');
        if(['open','morning'].includes(params.get('phase')))initial.phase=params.get('phase');
      }
      if(row.lab==='shadyFarmer'){
        if(data.farmerVisits.goods.includes(model))initial.model=model;
        const key=params.get('view')||'';
        if(model==='dream_cap')initial.size=key.startsWith('meal_cap')?4:({base:2,dream_cap_s:1,dream_cap_l:3})[key]||0;
        if(model==='nutrifruit')initial.fruit=({nutrifruit_s:1,nutrifruit_l:2,nutrifruit_xl:3})[key]||0;
        for(const [k,min,max] of [['day',1,1000000],['role',0,2],['standing',-200,200],['goal',1,99]]){
          const val=params.get(k);
          if(/^-?\d{1,7}$/.test(val)&&+val>=min&&+val<=max)initial[k]=+val;
        }
      }
      if(row.lab==='displayVisit'){
        if(data.displayVisit.goods.includes(model))initial.model=model;
        for(const [k,min,max] of [['day',1,1000000],['ticks',0,5],['placement',0,2],['standing',-200,200]]){
          const n=params.get(k);
          if(/^-?\d{1,7}(?:\.\d+)?$/.test(n)&&+n>=min&&+n<=max&&(k==='standing'||Number.isInteger(+n)))initial[k]=+n;
        }
        if(params.get('skip')==='1')initial.skip=true;
      }
      if(row.lab==='bloodVisit'||row.lab==='waterBill'){
        if(row.lab==='waterBill'&&Object.hasOwn(people.get('stock-CreateWaterSeller').offers.waterSeller.lines,model))initial.model=model;
        const limits=row.lab==='bloodVisit'?[['actual',0,1],['bought',0,5],['paid',0,10000000],['spent',0,10000000],['due',0,10000000]]:
          [['goal',1,99],['exact',0,1],['bill',0,1],['sum',0,10000000],['discount',15,20]];
        for(const [k,min,max] of [['day',1,1000000],...limits]){
          const n=params.get(k);
          if(/^\d{1,8}$/.test(n)&&+n>=min&&+n<=max)initial[k]=+n;
        }
      }
      if(row.lab==='liVisit'){
        for(const [k,min,max] of [['stage',0,3],['day',1,1000000],['pool',1,7],['age',0,1000000],['skip',0,1],['unavailable',0,2],['left',0,8],['common',0,999],['restricted',0,999]]){
          const n=params.get(k);
          if(/^\d{1,7}$/.test(n)&&+n>=min&&+n<=max)initial[k]=+n;
        }
      }
      if(row.lab==='lotteryVisit'){
        for(const [k,min,max] of [['day',1,1000000],['tickets',0,10000],['cards',0,5],['met',0,1]]){
          const n=params.get(k);
          if(/^\d{1,7}$/.test(n)&&+n>=min&&+n<=max)initial[k]=+n;
        }
        if(params.get('perk')==='1')initial.perk=true;
      }
      if(row.lab==='scratchCheck'){
        for(const k of ['s1','s2','s3'])if(/^[0-5]$/.test(params.get(k)))initial[k]=+params.get(k);
      }
      if(row.lab==='pettySupply'||row.lab==='thiefSupplyRegular'){
        const choices=row.lab==='pettySupply'?data.pettyStock:window.PSL.people.get('stock-CreateThief').offers.thief.lines;
        if(Object.hasOwn(choices,model))initial.model=model;
        if(row.lab==='thiefSupplyRegular'){
          if(params.get('skip')==='1')initial.skip=true;
          if(/^[012]$/.test(params.get('check')))initial.check=+params.get('check');
          const day=params.get('day');
          if(/^\d{1,7}$/.test(day)&&+day>=1&&+day<=1000000)initial.day=+day;
        }
        const rep=params.get('standing');
        if(/^-?\d{1,3}(?:\.\d+)?$/.test(rep)&&Math.abs(+rep)<=200)initial.standing=+rep;
        for(const [k,min,max] of [['goal',1,99],['bill',0,1],['sum',0,10000000],['exact',0,1]]){
          const v=params.get(k);
          if(/^\d{1,8}$/.test(v)&&+v>=min&&+v<=max)initial[k]=+v;
        }
        if(params.get('wine')==='1')initial.wine=true;
      }
      if(['juanSupply','thiefSupply'].includes(row.lab)){
        const juan=row.lab==='juanSupply';
        if(juan?data.foodRoutes.juan.includes(model):Object.hasOwn(data.foodRoutes.thief,model))initial.model=model;
        for(const [k,min,max] of [['day',1,1000000],['goal',1,99],['standing',-200,200],['bill',0,1],['sum',0,10000000],['discount',15,20],['seen',0,2]]){
          const v=params.get(k);
          if(/^-?\d{1,8}$/.test(v)&&+v>=min&&+v<=max)initial[k]=+v;
        }
        if(params.get('skip')==='1')initial.skip=true;
      }
      if(row.lab==='boardPromotion'||row.lab==='certPlacement'){
        for(const [k,max] of [['day',1000000],['mode',3],['rank',3],['cash',10000000],['delay',10000],['choice',2],['book',3]]){
          const t=params.get(k);
          if(/^\d{1,8}$/.test(t)&&+t<=max&&(k!=='day'||+t>0))initial[k]=+t;
        }
        if(row.lab==='certPlacement')for(const k of ['zone','other']){
          const t=params.get(k);
          if(/^(?:[0-6]|11)$/.test(t))initial[k]=+t;
        }
      }
      if(row.lab==='boardVisits'){
        for(const [k,max] of [['postponed',10000],['mode',3],['cash',10000000],['profession',2],['choice',2]]){
          const t=params.get(k);
          if(/^\d{1,8}$/.test(t)&&+t<=max)initial[k]=+t;
        }
        for(const k of ['skip','expert'])if(params.get(k)==='1')initial[k]=true;
      }
      if(['businessPermit','louFirst'].includes(row.lab)){
        for(const [k,min,max] of [['day',1,1000000],['cash',0,10000000],['mode',0,3],['purchased',1,1000000],['ownership',0,2],['rent',0,1000000],['weekly',1,1000000],['debt',0,1000000]]){
          const t=params.get(k);
          if(/^\d{1,8}$/.test(t)&&+t>=min&&+t<=max)initial[k]=+t;
        }
      }
      if(row.lab==='propertyVisits'){
        for(const [k,min,max] of [['day',1,1000000],['ownership',0,2],['mode',0,3],['phase',0,2],['cash',0,10000000],['wallet',0,10000000],['left',1,520],['weekly',1,1000000]]){
          const t=params.get(k);
          if(/^\d{1,8}$/.test(t)&&+t>=min&&+t<=max)initial[k]=+t;
        }
        if(initial.cash!=null&&initial.wallet==null)initial.wallet=initial.cash;
      }
      if(['landlordVending','rentCycle'].includes(row.lab)){
        if(/^[1-9]\d{0,6}$/.test(params.get('day'))&&+params.get('day')<=1000000)initial.day=+params.get('day');
        if(row.lab==='landlordVending'&&/^[0123]$/.test(params.get('choice')))initial.choice=+params.get('choice');
      }
      if(row.lab==='wildVisits'){
        const bounded=(k,min,max)=>/^\d{1,7}$/.test(params.get(k))&&+params.get(k)>=min&&+params.get(k)<=max;
        if(bounded('day',1,1000000))initial.day=+params.get('day');
        if(bounded('start',0,initial.day||12))initial.start=+params.get('start');
        if(bounded('before',0,1000000))initial.before=+params.get('before');
      }
      if(row.lab==='lessonWater'){
        if(/^[012]$/.test(params.get('step')))initial.step=+params.get('step');
        if(/^[12]$/.test(params.get('remaining')))initial.remaining=+params.get('remaining');
      }
      if(row.lab==='foodTrade'){
        if(window.PSWork.tradeGoods.has(model)){
          initial.model=model;
          const v=params.get('view');
          if(Object.hasOwn(data.foodTrade.forms[model]||{},v))initial.variant=v;
        }
        if(/^[0-2]$/.test(params.get('reward')))initial.reward=+params.get('reward');
      }
      if(row.lab==='eleanorBill'){
        if(/^[3567]$/.test(params.get('stage')))initial.stage=+params.get('stage');
        if(/^\d{1,7}$/.test(params.get('before')))initial.before=+params.get('before');
      }
      if(row.lab==='eleanorDays'){
        if(/^[0-8]$/.test(params.get('at')))initial.at=+params.get('at');
        if(/^\d{1,7}$/.test(params.get('day'))&&+params.get('day')<=1000000)initial.day=+params.get('day');
      }
      if(row.lab==='seedLot'){
        if(/^[0-7]$/.test(params.get('units')))initial.units=+params.get('units');
        if(/^[0-2]$/.test(params.get('crop')))initial.crop=+params.get('crop');
      }
      if(row.lab==='householdLot'&&window.PSWork.householdModels.includes(model))initial.model=model;
      if(row.lab==='oreLot'&&params.get('surplus')==='1')initial.surplus=true;
      if(row.lab==='eventTraffic'&&data.rumours.some(x=>x.code===params.get('other')))initial.other=params.get('other');
      if(row.lab==='eventTraffic'&&items.get(model)?.priceEvents)initial.model=model;
      if(row.lab==='information'||row.lab==='eventTraffic'){
        const event=params.get('event'),day=params.get('day');
        if(data.rumours.some(x=>x.code===event))initial.event=event;
        if(/^\d{1,7}$/.test(day)&&+day<=1000000)initial.day=+day;
      }
      if(row.lab==='saleFollowup'&&['buyer','claim'].includes(params.get('branch')))initial.branch=params.get('branch');
      if(row.lab==='mentorGoods'){
        const W=window.PSWork,role=params.get('role'),path=params.get('path'),day=params.get('day');
        if(W.mentorModels.includes(model))Object.assign(initial,{model,role:W.mentorRole(model)});
        if(Object.hasOwn(W.mentorStarts,role))initial.role=role;
        if(['skip','intro','service'].includes(path))initial.path=path;
        if(/^\d{1,7}$/.test(day)&&+day<=1000000)initial.day=+day;
      }
      if(Object.hasOwn(window.PSWork.referralLines,row.lab)){
        const models=window.PSWork.referralLines[row.lab][1];
        if(models.length>1&&models.includes(model))initial.model=model;
        if(/^[1-9]\d{0,6}$/.test(params.get('day'))&&+params.get('day')<=1000000)initial.day=+params.get('day');
      }
      if(row.lab==='farmerLot'&&['wine_berry','nutrifruit'].includes(model))initial.lot=model==='wine_berry'?1:0;
      if(row.lab==='sellerReferral'&&Object.hasOwn(data.sellerReferrals,params.get('seller')))initial.seller=params.get('seller');
      if(row.lab==='minorBill'){
        const W=window.PSWork,key=params.get('guest');
        const matches=W.minorSellers.filter(k=>Object.hasOwn(W.minorOffer(k).units,model));
        initial.guest=W.minorSellers.includes(key)?key:matches.includes('scavHaul')?'scavHaul':matches[0]||'scavHaul';
      }
      if(row.lab==='foodBatch'&&window.PSWork.batchIds.includes(model))initial.model=model;
      if(row.lab==='inspectCargo'){
        initial.kind=Number(params.get('kind')==='1');
        const [ticket,pack,shot]=data.scavGoods.types;
        if([pack,shot,'nutrifruit'].includes(model))Object.assign(initial,{kind:1,coupon:false,smoke:model===pack,dose:model===shot,accepted:model!=='nutrifruit'});
        if(model===ticket&&initial.kind)Object.assign(initial,{coupon:true,smoke:false,dose:false});
      }
      if(row.lab==='scalperVisit'){
        if(/^\d{1,7}$/.test(params.get('first'))&&+params.get('first')<=1000000)initial.first=+params.get('first');
        if(Object.hasOwn(data.scavGoods.markup,params.get('difficulty')))initial.difficulty=params.get('difficulty');
      }
      if(['foodBatch','inspectCargo','scalperVisit','iceCargo'].includes(row.lab)&&/^\d{1,7}$/.test(params.get('day'))&&+params.get('day')<=1000000)initial.day=+params.get('day');
      if(row.lab==='clinicGifts'&&/^-?\d{1,3}$/.test(params.get('standing'))&&Math.abs(+params.get('standing'))<=200)initial.standing=+params.get('standing');
      if(['delivery','courier'].includes(row.lab)&&Object.hasOwn(data.delivery,params.get('supplier'))){
        initial.supplier=params.get('supplier');
        if(row.lab==='delivery')initial.tier=/^[0-2]$/.test(params.get('tier'))?+params.get('tier'):0;
        else initial.spent=0;
      }
      if(row.lab==='supplierPlan'&&window.PSL.weeklyRows.has(model))initial.model=model;
      if(row.lab==='crates'&&Object.hasOwn(data.crateContents,model)){
        initial.box=model;
        const key=params.get('target');
        if(Object.hasOwn(data.crateContents[model].goods,key)||key==='anyDamagedTape'&&data.tapeSupply.crates[model])initial.targetItem=key;
        const shape=params.get('shape');
        if(data.randomOrders.models.includes(key)&&window.PSL.items.get(key)?.view?.states.some(s=>s.key===shape))initial.boxShape=shape;
      }
      if(row.lab==='cardBarter'){
        if(data.barters.models.includes(model))Object.assign(initial,window.PSWork.barterPreset(model));
        if(params.get('example')==='tight')Object.assign(initial,window.PSWork.barterPreset('tight'));
      }
      if(row.lab==='crateStock'){
        Object.assign(initial,window.PSWork.reservePreset(model));
        if(data.jackson.reserve.models.includes(model)&&params.get('device')==='1')initial.device=true;
      }
      if(row.lab==='jacksonStock'&&Object.hasOwn(data.jackson.stock,model))initial.model=model;
      if(['tapeStock','supplierPlan','jacksonVisit','jacksonNight','budget','market','backpacks'].includes(row.lab)&&/^\d{1,7}$/.test(params.get('day'))&&+params.get('day')<=1000000)initial.day=+params.get('day');
      if(row.lab==='supplyPlan')Object.assign(initial,window.PSWork.waterProfile(params.get('supplier'))||{});
      if(row.lab==='market'){
        const r=window.PSWork.tradeById.get(params.get('client'));
        if(r)Object.assign(initial,{who:r.id,item:r.example,grade:r.grade??-1});
        if(window.PSWork.tradeGoods.has(model)){
          initial.item=model;
          const forms=data.trade.forms[model],key=params.get('view');
          if(forms&&Object.hasOwn(forms,key))initial.variant=key;
          if(i.waterTrade){
            const g=params.get('grade');
            initial.grade=/^(?:-1|[0-6])$/.test(g)?+g:-1;
            try{
              const text=sessionStorage.getItem('ps-water-day');
              sessionStorage.removeItem('ps-water-day');
              const prior=JSON.parse(text);
              if(prior?.to===location.href&&prior.until>Date.now()&&Number.isInteger(prior.day)&&prior.day>=0&&prior.day<=1000000)
                initial.day=prior.day;
            }catch{ /* No valid handoff. Use the normal default for a direct visit. */ }
          }
          const n=params.get('n'),pack=data.processing.packages[model];
          if(pack&&/^\d+$/.test(n)&&+n<=pack.count)initial.fill=+n;
        }
      }
      if(row.lab==='counterPrice'&&window.PSWork.saleById.has(params.get('client'))&&params.get('client')!=='visit-shadyMerchant'&&!people.get(params.get('client')).pendingVisit)
        initial.client=params.get('client');
      if(row.lab==='budget'&&Object.hasOwn(data.purses,params.get('client')))Object.assign(initial,{client:params.get('client'),attraction:250});
      if(row.lab==='bargain'&&Object.hasOwn(data.bargains,params.get('client')))initial.client=params.get('client');
      if(row.lab==='randomClients'&&data.clientPools.entries.some(r=>r.code===params.get('draw')))initial.draw=params.get('draw');
      if(row.lab==='customerFlow'&&model==='mirage_projector')Object.assign(initial,{mode:1,boost:100});
      if(row.lab==='invitationPlan'&&(window.PSWork.signKeys.includes(model)||['scav_token','black_lamp'].includes(model))){
        Object.assign(initial,{signWater:false,signFood:false});
        initial[model==='scav_token'?'token':model==='black_lamp'?'lamps':window.PSWork.signField(model)]=1;
      }
      if(row.lab==='invitationPlan'&&/^cert[1-4]$/.test(model))Object.assign(initial,{signWater:false,signFood:false,certificate:Number(model.at(-1))});
      if((row.lab==='darkChance'||initial.lamps)&&['2','3','1'].includes(params.get('view')))initial.target=['2','3','1'].indexOf(params.get('view'));
      if(row.lab==='pipeCost'&&params.get('to')==='1')Object.assign(initial,{from:0,to:1});
      if(row.lab==='minorVisits'&&Object.hasOwn(data.minorVisits,params.get('guest')))initial.guest=params.get('guest');
      if(row.lab==='storyDates'){
        const line=params.get('line');
        if(Object.hasOwn(window.PSWork.plotRoutes,line)){
          const custom=/^\d{1,7}$/.test(params.get('start'))&&+params.get('start')<=1000000;
          if(line==='serpico'&&/^\d{1,7}$/.test(params.get('extra'))&&+params.get('extra')<=1000000)initial.extra=+params.get('extra');
          Object.assign(initial,{line,start:custom?+params.get('start'):data.stories.starts[line]??(line==='smith'?'':1)});
        }
      }
      const story=storyTransfer(row.lab);
      if(story)Object.assign(initial,story.initial);
      const from=params.get('from'),blank=context?.blank||story?.blank||[];
      const inRange=(key,min,max)=>/^-?\d{1,8}$/.test(params.get(key))&&+params.get(key)>=min&&+params.get(key)<=max;
      let carried='';
      if(row.lab==='showcase'&&from==='rank'&&inRange('day',1,10000000)&&inRange('attraction',0,10000000)&&
          /^[01]$/.test(params.get('skip'))&&/^[01]$/.test(params.get('rationOnly'))){
        Object.assign(initial,{day:+params.get('day'),attraction:+params.get('attraction'),skip:params.get('skip')==='1'});
        if(params.get('rationOnly')==='1'){
          Object.assign(initial,{value:0,lead:6});
          carried='已沿用当天条件，按只摆配给或好运水计算。';
        }else{
          blank.push('value','lead');
          carried='已沿用当天条件。还需填写水类当前价值与领先标签。';
        }
      }
      if(row.lab==='tapFill'&&from==='tank'&&inRange('capacity',20000,window.PSWork.maxMl)&&+params.get('capacity')%1000===0){
        initial.capacity=+params.get('capacity');
        carried='已带入扩容后的容量。罐里有水时请另填已有液量。';
      }
      if(row.lab==='waterNights'&&['tap','purity'].includes(from)&&inRange('ul',1,window.PSWork.maxUl)&&
          inRange('impurity',0,+params.get('ul'))){
        const sample={ml:+params.get('ul')/1000,mode:1,impurity:+params.get('impurity')};
        if(from==='tap'){
          Object.assign(initial,sample);
          carried='已带入接水后的液量和杂质。机器属性为示例，请按本局调整。';
        }else if(['performance','efficiency','quality'].every(k=>inRange(k,-1000,1000))&&inRange('supply',0,1000000)){
          Object.assign(initial,sample,{performance:+params.get('performance'),quality:+params.get('quality'),
            efficiency:+params.get('efficiency'),limited:true,supply:+params.get('supply')});
          carried='从单晚试算的起点累算，包含第一晚。默认沿用所填电量，不补电。';
        }
      }
      window.PSPractice.install($('try'),row.lab,{initial,blank});
      if(carried)$('try').querySelector('h3').insertAdjacentHTML('afterend',`<p class="ls-muted" data-water-from>${esc(carried)}</p>`);
      if(machineInput||farmInput||context){
        const from=window.PSL.viewName(origin);
        const hint=context?context.hint:farmInput?farmHint(row.lab,origin,farmInput):row.id==='rewrite'?'已选模组类型。两条特性请按面板填写。':
          row.id==='modules'&&origin.programmable?'按这一块的基础属性试算，可改机型和总属性。':
          origin.id.startsWith('compacted_')?'压块按剩余份数算，请修改示例数量。':
          row.id==='recycle'&&data.materials.containers.includes(model)?'水量不影响回收进度。想留水请先倒出。':
          '已选对应示例，可按本局调整。';
        $('try').querySelector('h3').insertAdjacentHTML('afterend',
          `<p data-trial-source class="ls-muted">来自 <a href="${esc(window.PSL.viewURL(origin))}">${esc(from)}</a> · ${esc(hint)}</p>`);
      }
      if(row.lab==='randomClients'&&model==='sign_out_of_stock')$('try').querySelector('details').open=true;
      if(story||row.lab==='storyDates')followStory(row,story);
      followFarmArt(row,origin);
      window.PSL.followExercise($('try'));
      if(row.lab==='customerFlow'){
        const parent=$('try'),form=parent.querySelector('form'),e=form.elements;
        const more=document.createElement('details');
        more.className='ls-fold';more.innerHTML='<summary></summary><div></div>';
        parent.after(more);
        const update=()=>{
          const count=form.querySelector('.ls-outcome strong')&&window.PSWork.customerFlow(Object.fromEntries(
            [...e].filter(i=>i.name&&!i.disabled).map(i=>[i.name,i.type==='checkbox'?i.checked:+i.value])));
          more.hidden=!count;
          if(!count)return;
          more.querySelector('summary').textContent='用这 '+count.normal+' 个名额试算灯牌与信物';
          const second=more.querySelector('div');
          const settings={day:e.day.value,skip:e.skip.checked,wanted:e.wanted.checked,slots:count.normal};
          if(!second.firstChild){
            window.PSPractice.install(second,'invitationPlan',{initial:settings});
            return;
          }
          const other=second.querySelector('form').elements;
          for(const [key,value] of Object.entries(settings))other[key][other[key].type==='checkbox'?'checked':'value']=value;
          other.slots.dispatchEvent(new Event('input',{bubbles:true}));
        };
        form.addEventListener('input',update);update();
      }
      if(row.lab==='darkChance'){
        const form=$('try').querySelector('form'),head=root.querySelector('.ls-story-head');
        const update=()=>{
          const view=window.PSWork.darkChance({target:+form.elements.target.value}).view;
          const next=window.PSL.subjectArt({...row,subjectView:view},58);
          head.firstElementChild.outerHTML=next;
        };
        form.addEventListener('input',update);update();
      }
    }
  }
  if(target!==null){showEntry((person?people:topics).get(target));return;}
  const groups=unique(data.articles.map(a=>a.group)), types=unique(data.people.map(p=>p.kind)).sort((a,b)=>Number(a==='入口待核')-Number(b==='入口待核'));
  let tab=params.get('tab')==='people'?'people':'topics', category='',focus='',reason='';
  const pending='入口待核';
  const causes=unique(Object.values(data.visitLimits).map(r=>r.label));
  const unresolved=(row,label)=>row.pendingCodes?.filter(k=>!label||data.visitRoutes[k]===label)||[];
  const countCodes=(rows,label)=>new Set(rows.flatMap(row=>unresolved(row,label))).size;
  root.innerHTML='<div id="directory-title"></div>'+
    `<section class="ls-bar ls-directory" aria-label="查找机制和人物">
      <div class="ls-search"><label class="sr-only" for="query">搜索机制或人物</label>
      <input type="search" autocomplete="off" id="query" placeholder="搜问题、物品或人物" maxlength="96"><button type="button" class="ls-button" id="reset">重置</button></div>
      <div class="ls-options">
        <select id="direction" aria-label="按交易方向筛选"><option value="">全部来访记录</option><option value="supply">查供货与交付</option><option value="buy">查收购条件</option></select>
        <div class="ls-switch"><button data-tab="topics">机制专题</button><button data-tab="people">人物图鉴</button></div>
      </div>
      <div id="categories" class="ls-quick"></div>
      <div id="topic-narrow">
        <label><span>想查什么</span><select id="topic-focus" aria-label="按目标查专题"></select></label>
        <small>用空格组合条件，例如「普通电池 估价」</small>
      </div>
      <div id="pending-filter" hidden>
        <select aria-label="按来访待核原因筛选" id="pending-reason">${opt('','全部待核原因')}${causes.map(c=>opt(c,c+' · '+countCodes(data.people,c)+' 个编号')).join('')}</select>
        <a href="mechanics.html?id=unconfirmed-visits">如何判断来访？</a>
      </div>
      <details class="ls-find-tips" id="visitor-tips"><summary>按人物和物品一起查</summary>
        <p>用空格隔开。查供货看对方向你出售或交付的物品，查收购看你能卖给谁。记录不保证当次到店或成交。</p>
        <div class="ls-quick">${['拾荒客 医用酒精','乔治奥 好运水','游客 纯水','受精鱼卵','中和 梦帽菇'].map(t=>`<button type="button" data-visitor-example="${t}">${t}</button>`).join('')}</div>
      </details>
    </section>
    <div class="ls-match"><strong id="matches" role="status"></strong><span class="ls-muted" id="directory-note"></span></div>
    <div id="shelf"></div>`;
  function labels() {
    const isPerson=tab==='people';
    atlasNav(isPerson);
    document.title=(isPerson?'人物图鉴':'机制百科')+' · 深空当铺工具站';
    $('directory-title').innerHTML=isPerson?window.PSL.atlasHeading('people'):heading('机制百科','MECHANICS',topics.size+' 篇机制 · '+people.size+' 组人物与柜台记录');
    $('query').placeholder=isPerson?'人物、物品或两者组合':'搜专题，如 普通电池 估价';
    $('direction').hidden=!isPerson;
    $('visitor-tips').hidden=!isPerson||category===pending;
    $('topic-narrow').hidden=isPerson;
    $('pending-filter').hidden=!isPerson||category!==pending;
    $('pending-reason').value=reason;
    if(!isPerson){
      const choices=(category?[category]:groups).map(g=>{
        const entries=data.articles.filter(a=>a.group===g);
        const goals=unique(entries.map(a=>a.focus));
        return `<optgroup label="${esc(g)}">${goals.map(s=>`<option value="${esc(s)}">${esc(s)} · ${entries.filter(a=>a.focus===s).length} 篇</option>`).join('')}</optgroup>`;
      });
      $('topic-focus').innerHTML='<option value="">'+esc(category?category+'全部专题':'全部专题')+'</option>'+choices.join('');
      $('topic-focus').value=focus;
    }
    root.querySelector('[data-tab=people]').hidden=isPerson;
    $('directory-note').textContent=isPerson?'随机外观展示示例，按来访条件辨认':'原版代码核对 · 离线推算';
    root.querySelectorAll('[data-tab]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tab===tab)));
    $('categories').innerHTML=['',...(tab==='people'?types:groups)].map(k=>`<button data-category="${esc(k)}" aria-pressed="${k===category}">${esc(k||'全部')}</button>`).join('');
  }
  const {visitRequest,visitPair,hasSupply,viewName,visitLink}=window.PSL;
  function visitLabel(i){
    if(i.waterTrade)return i.name+' · '+window.PSWork.waterLabel(window.PSL.waterExample(i).grade);
    if(i.sampleCharge!=null)return i.name+' · '+i.sampleCharge+' 点';
    if(i.variant?.key==='base'&&data.processing.packages[i.id])return i.name+' · 空包装';
    return window.PSL.viewName(i);
  }
  function brief(row,pair) {
    const label=row.pendingVisit?'入口待核':row.kind||row.focus||row.group, title=row.title||row.name;
    const isPerson=!!row.kind,key=isPerson?'person':'topic';
    let description=isPerson?(row.summary||`涉及 ${row.items.length} 件物品。查看柜台库存与事件线索。`):row.short;
    const sale=window.PSWork.tradeById.get(row.id),mode=$('direction').value;
    const seller=mode!=='buy'&&pair?.seller,buyer=mode!=='supply'&&pair?.buyer;
    let href=url(key,row.id),match='';
    if(seller){
      const {item,paths,unconfirmed}=seller;
      const kinds=unique(paths.map(p=>p.sale?'有货单':p.gift?'有赠送':p.exchange?'可兑换':p.install?'可安装':'有交付记录'));
      const summary=(kinds.join('、')||'有供货或交付记录')+(paths.length>1?'，共 '+paths.length+' 条来访':'');
      match=item.preset?'柜台记录有「'+viewName(item)+'」。':'「'+(unconfirmed||!item.variant&&item.sampleGrade==null?item.name:visitLabel(item))+'」'+summary+'。';
      if(unconfirmed)match+='只核到物品，具体状态看实际货单。';
      if(paths.length===1&&(mode==='supply'||!buyer))href=window.PSL.offerURL(item,paths[0]);
      else if(paths.length>1||row.id==='jackson')href=visitLink(row,item,'stock');
    }
    if(buyer){
      const {item,offer}=buyer;
      const label=item.waterTrade&&!window.PSL.waterExample(item).ml?'空容器「'+item.name+'」':'「'+visitLabel(item)+'」';
      match+='可收'+label+(offer.code==='merchant'?'，按清仓折扣结算':'')+(offer.conditional?'，可能拒收':'')+
        (row.pendingVisit?'，来访待核':!offer.range[1]?'，初始预算为零':'')+'。';
      if(!seller)href=visitLink(row,item,'check');
    }
    const invite=!mode&&pair?.invitation;
    if(invite){
      href=invite.href;
      const {item,code}=invite;
      match=item.id==='black_lamp'?'在展示柜里把暗灯调到「'+invite.label+'」。':
        item.id==='sign_water'?'水牌按内部天数除以 7 的余数选人。':
        item.summons?'「'+item.name+'」预测选中这位时，轮到它再抽 75%。':
        code==='scavAppraisalRandom'?'陈列「'+item.name+'」有机会接到随机鉴定委托。':
        item.id==='scav_token'?'在展示柜直接放信物，每件为普通带货加 20 个百分点。':
        '陈列「'+item.name+'」可邀请这位拾荒客。';
      description=invite.note||row.offers?.[invite.code]?.offer||description;
    }
    if(!match&&pair?.related)match='有相关记录，未据此认定可交易。';
    const checking=isPerson&&category===pending;
    const flagged=checking?unresolved(row,reason):[];
    if(checking&&!pair&&!mode){
      const q=norm($('query').value);
      const code=flagged.find(k=>norm(k)===q||norm(data.visitRoutes[k])===q)||flagged[0];
      const key=row.routeChecks[code];
      href+='#entry-'+key;
      const names=pendingNames(row,flagged);
      if(names)description=names+'的入口待核。'+data.visitLimits[key].text;
    }
    const hint=isPerson?unique(row.appearance.codes.map(k=>data.visitRoutes[k])):[];
    const kinds=invite?['展示柜邀请','需有普通名额']:checking&&!pair&&!mode?
      [unique(flagged.map(k=>data.visitRoutes[k])).join('、'),row.pendingVisit?'':'另有已知来访途径'].filter(Boolean):
      isPerson?[row.pendingVisit?hint.join('、'):hint.length===1?hint[0]:'',
        (pair?seller:hasSupply(row))?'供货或交付':'',(pair?buyer:sale)?'有收购条件':'',
        row.pendingCodes&&!row.pendingVisit?'部分入口待核':''].filter(Boolean):[];
    return `<a class="ls-entry" href="${esc(href)}"><div>
      ${isPerson?clientArt(row):subjectArt(row,44)}
      <div><small>${esc(label)}${row.lab?' · 可试算':''}${row.route?' · '+esc(row.route):''}</small><h2>${esc(title)}</h2>${isPerson?`<span class="ls-role">${esc(row.appearance.mode)}${row.appearance.mode==='随机外观'?'示例':''}</span>`:''}</div></div><p>${esc(match+description)}</p>${kinds.length?`<span class="ls-coincide">${kinds.join('　·　')}</span>`:''}</a>`;
  }
  function render() {
    const value=$('query').value,q=norm(value),mode=$('direction').value;
    const preset=window.PSL.lookupPreset(q),direct=preset?[data.presets[preset].id]:q.length>1?
      [...window.PSL.words].filter(([,names])=>names.includes(q)).map(([id])=>id):[];
    const req=tab==='people'&&q?visitRequest(value):null,pairs=new Map();
    const specified=!!req?.goods.length;
    let clearance;
    if(specified){
      for(const row of data.people){
        const match=visitPair(row,req);
        if(!match)continue;
        if(match.clearance)clearance=match.clearance;
        if(match.seller||match.buyer||match.related||match.invitation)pairs.set(row.id,match);
      }
      if(clearance&&![...pairs.values()].some(m=>m.buyer&&!m.buyer.offer.pending)){
        pairs.set(clearance.offer.id,{buyer:clearance});clearance=null;
      }
    }
    const matches=tab==='topics'?window.PSL.findTopics(value,category,focus):data.people.filter(row=>{
      if(category===pending?!unresolved(row,reason).length:category&&(row.group||row.kind)!==category)return false;
      if(row.kind){
        if(specified){
          const pair=pairs.get(row.id);
          if(mode==='supply')return !!pair?.seller;
          if(mode==='buy')return !!pair?.buyer;
          return !!pair||window.PSL.personWords.get(row.id).includes(q);
        }
        if(mode==='supply'&&(!hasSupply(row)||direct.length&&!direct.some(k=>hasSupply(row,k))))return false;
        if(mode==='buy'&&!window.PSWork.tradeById.has(row.id))return false;
      }
      if(!q)return true;
      if(q===norm(pending))return !!row.pendingCodes?.length;
      if(direct.length){
        if(row.kind&&window.PSL.personWords.get(row.id).includes(q))return true;
        const sale=window.PSWork.tradeById.get(row.id);
        return sale&&sale.rule.code!=='merchant'&&direct.some(k=>sale.inventory.has(k))||row.items.some(k=>direct.includes(k))||[row.title,...row.words||[]].some(s=>norm(s)===q);
      }
      const summary=[...(window.PSL.personWords.get(row.id)||[]),row.id,row.name,row.group,row.title,row.short,row.kind,row.summary,row.route,window.PSWork.tradeById.get(row.id)?.rule.route,row.buyer,row.market?.name,...(row.appearance?.codes||[]),data.water.buyers[row.buyer]?.name,...(row.words||[]),
        ...Object.values(row.offers||{}).flatMap(r=>[...r.names,r.title]),...(row.visitNotes||[]),...(row.people||[]).map(id=>people.get(id).name),...row.items.flatMap(id=>[...window.PSL.words.get(id)])];
      if(row.market?.choice)summary.push('展示柜','买家推荐',row.appearance.visit);
      if(row.oneTime)summary.push('一次性特殊来访','特殊来客名单',...row.oneTime.map(code=>data.minorVisits[code].label));
      if(row.kind)summary.push(...row.appearance.codes.map(k=>data.visitRoutes[k]),row.admission?.title,row.admission?.text);
      if(row.routeChecks)summary.push(...Object.values(row.routeChecks).map(k=>data.visitLimits[k].label));
      if(row.buyer){
        const b=data.water.buyers[row.buyer];
        summary.push(...b.grades.map(k=>data.water.bands[k].name),...(b.spring?['瓶装泉水']:[]),...(b.ration?['水配给','好运水']:[]));
      }
      return summary.some(s=>norm(s).includes(q))||row.sections?.some(s=>[s.heading,...s.blocks].some(t=>norm(t).includes(q)));
    });
    if(tab==='people')matches.sort((a,b)=>{
      const rank=r=>{
        if(!q)return r.pendingVisit?1:0;
        if(!mode&&pairs.get(r.id)?.invitation)return 0;
        if(window.PSL.personWords.get(r.id)?.includes(q)||[r.name,r.id,r.title,r.buyer,...(r.appearance?.codes||[]),...(r.stages||[]).flatMap(s=>[...s.names,...s.aliases])].some(t=>norm(t)===q))return 0;
        if(preset&&r.stockViews?.[direct[0]]?.includes(preset))return 1;
        if(r.subject&&direct.includes(r.subject.slice(5)))return 1;
        if(r.items.some(k=>direct.includes(k))||[r.name,r.title].some(t=>norm(t).includes(q)))return 2;
        return 3;
      };
      return rank(a)-rank(b)||Number(!!a.pendingVisit)-Number(!!b.pendingVisit);
    });
    $('matches').textContent=(focus||category||'全部')+' · '+matches.length+(tab==='topics'?' 篇':' 组');
    if(tab==='people'&&category===pending)$('matches').textContent+=' · '+countCodes(matches,reason)+' 个待核编号';
    function noPeople(){
      const byName=req?.ids&&window.PSWork.tradeRoutes.filter(t=>req.ids.has(t.id)&&
        window.PSL.personWords.get(t.id).includes(req.name));
      const grade=req?.goods[0]?.variant?.grade??req?.goods[0]?.sampleGrade;
      let title=specified?'没有符合这些条件的来访记录。试试去掉人物名、装量等限定。':'没找到匹配人物。可以试试来客称呼、物品或来访编号。';
      if(grade!=null&&byName?.length===1&&mode!=='supply'){
        const who=byName[0].id;
        const valid=data.water.bands.filter((b,g)=>window.PSWork.shopOffers({item:'water_jug',who,grade:g})[0].accepted);
        if(valid.length&&!valid.includes(data.water.bands[grade])){
          title=people.get(who).name+'不收'+data.water.bands[grade].name+'。这次来访可收'+valid.map(b=>b.name).join('、')+'。';
        }
      }
      const change=mode&&(!specified||pairs.size);
      return empty(title,'<div class="ls-quick ls-recover">'+
        (change?'<button type="button" data-relax="direction">全部交易方向</button>':'')+
        (category?'<button type="button" data-relax="category">全部人物分类</button>':'')+
        (req?.ids?'<button type="button" data-relax="name">只查物品</button>':'')+
        '<button type="button" data-relax="reset">清空筛选</button></div>');
    }
    $('shelf').innerHTML=matches.map(row=>brief(row,pairs.get(row.id))).join('')||
      (tab==='people'?noPeople():empty('没有符合这些条件的专题。可试试物品名称，或用空格拆开关键词。','<div class="ls-quick ls-recover">'+
        (focus||category?'<button type="button" data-relax="category">查全部专题</button>':'')+
        '<button type="button" data-relax="reset">清空筛选</button><a href="questions.html">去玩家问答 →</a></div>'));
    if(tab==='people'){
      const note=$('directory-note');
      const supplyOnly=specified&&matches.length&&matches.every(r=>pairs.get(r.id)?.seller&&!pairs.get(r.id).buyer);
      note.textContent=!matches.length?'':mode==='supply'||supplyOnly?'按货单与交付记录筛选，具体数量看来访条件':
        req?.grade>=0?'按水质验货，容器只作示例。成交还看预算。':
        mode==='buy'||specified?'按所选状态验货，未指定时按初始状态。成交还看预算。':'随机外观展示示例，按来访条件辨认';
      if(!mode&&matches.some(r=>pairs.get(r.id)?.invitation))
        note.textContent='展示柜邀请和买卖分开列出。想找道具本身，切换到供货或收购。';
      if(clearance&&mode!=='supply'&&!category){
        const a=document.createElement('a');
        a.href=visitLink(people.get(clearance.offer.id),clearance.item,'check');
        a.textContent='另可清仓 →';note.append(' ',a);
      }
      const button=$('shelf').querySelector('[data-relax="name"]');
      if(button)button.onclick=()=>{$('query').value=req.term;render();};
      if(category===pending&&matches.length)note.textContent=mode||specified?
        '按人物组筛选，已知交易和待核来访可能分属不同分支。':
        matches.flatMap(r=>unresolved(r,reason)).length>countCodes(matches,reason)?'同一编号可见于多组档案，合计只算一次。':'';
    }
    const path=tab==='people'?'?tab=people'+(category===pending?'&pending='+encodeURIComponent(reason||'all'):''):
      focus?'?focus='+encodeURIComponent(focus):'';
    history.replaceState({query:$('query').value,category,focus,reason,direction:$('direction').value},'','mechanics.html'+path);
  }
  const prior=history.state;
  category=prior?.category||'';$('query').value=prior?.query||'';
  if(tab==='people'){
    const label=prior?.reason||params.get('pending');
    if(label==='all'||causes.includes(label)){
      category=pending;reason=label==='all'?'':label;
    }
  }
  if(tab==='topics'){
    const sample=data.articles.find(a=>a.focus===(prior?.focus||params.get('focus')));
    if(sample){focus=sample.focus;if(!prior)category=sample.group;}
  }
  if(['buy','supply'].includes(prior?.direction))$('direction').value=prior.direction;
  function saveDirectory(){
    history.replaceState({...history.state,scroll:scrollY,examples:$('visitor-tips').open},'');
  }
  root.addEventListener('click',e=>{if(e.target.closest('a[href]'))saveDirectory();},true);
  window.addEventListener('pagehide',saveDirectory);
  $('direction').addEventListener('change',render);
  $('topic-focus').addEventListener('change',e=>{focus=e.target.value;render();});
  $('pending-reason').addEventListener('change',e=>{reason=e.target.value;render();});
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.dataset.relax){
      if(b.dataset.relax==='name')return;
      if(b.dataset.relax==='direction'||b.dataset.relax==='reset')$('direction').value='';
      if(b.dataset.relax==='category'||b.dataset.relax==='reset')category='';
      if(b.dataset.relax==='reset')$('query').value='';
    }else if(b.dataset.visitorExample){$('query').value=b.dataset.visitorExample;category='';$('direction').value='';}
    else if(b.dataset.tab){tab=b.dataset.tab;category='';$('direction').value='';}
    else if('category' in b.dataset)category=b.dataset.category;
    else if(b.id==='reset'){category='';$('direction').value='';$('query').value='';$('query').focus();}
    else return;
    reason='';focus='';labels();render();
  });
  $('query').addEventListener('input',render);
  labels();render();
  if(prior?.examples)$('visitor-tips').open=true;
  if(prior?.scroll!=null)requestAnimationFrame(()=>scrollTo(0,prior.scroll));
})();
