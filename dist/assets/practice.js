'use strict';
// Browser forms call the same pure functions used by the local answer resolver.
(() => {
  const {data,items,esc,price,opt,personLink,number}=window.PSL;
  const W=window.PSWork, {bands,buyers}=data.water;
  const input=(id,label,v,min=0,max=10000000,step=1)=>`<label>${esc(label)}<input type="number" name="${id}" value="${v}" inputmode="${min<0?'text':step===1?'numeric':'decimal'}" min="${min}" max="${max}" step="${step}" required></label>`;
  const stat=(id,label,v=0)=>input(id,label+'（%）',v,-1000,1000);
  const choose=(id,label,rows,init)=>`<label>${esc(label)}<select name="${id}">${rows.map(([v,label])=>opt(v,label).replace('<option ',v===init?'<option selected ':'<option ')).join('')}</select></label>`;
  const check=(id,label)=>`<label class="ls-check"><input name="${id}" type="checkbox">${esc(label)}</label>`;
  const gradeOptions=bands.map((v,k)=>[k,v.name]);
  const outcome=(title,detail='',more='')=>`<strong>${esc(title)}</strong>${detail?`<p>${esc(detail)}</p>`:''}${more}`;
  const buyerDesc=code=>data.people.find(p=>p.buyer===code);
  const buyerList=rows=>rows.map(p=>personLink(p.id)).join('、');
  const ml=n=>number(n/1000)+' mL';
  const farm=(i,p=0,q=0,room=6000)=>`<div class="ls-farm"><strong>${i} 号</strong>${stat('p'+i,'性能',p)}${stat('q'+i,'质量',q)}${input('r'+i,'空位 mL',room,0,W.maxMl)}</div>`;
  const money=([lo,hi])=>number(lo)+(hi===lo?'':'–'+number(hi))+' ¢';
  const personBudget=(person,day=0)=>money(W.budget(person.buyer,day));
  const tradeArt=p=>window.PSL.subjectArt({subject:'person:'+p.id,face:W.routeFace(p.id)});
  const seeds=id=>choose('seed','初始种子',Object.keys(data.processing.crops).map(k=>[k,items.get(k).name]),id);
  const onlyWhen=(field,enabled)=>{field.disabled=!enabled;field.parentElement.hidden=!enabled;};
  const chart=data.processing.appraisal;
  const rankFields=choose('rank','当前证书',chart.ranks.map((r,i)=>[i,r.name]),0);
  const difficultyFields=choose('difficulty','难度',['cozy','normal','hard','challenge'].map(k=>[k,chart.difficulty[k].mode]),'normal');
  const appraisalFields=rankFields+input('quote','试报 ¢（0 按真值）',0);
  const valuation=(v,r,parts)=>{
    const bill=W.appraise({truth:r.truth,quote:v.quote||r.truth,rank:v.rank});
    const note=`${bill.name}报 ${number(v.quote||r.truth)} ¢，${bill.label}，${bill.accepted?'可得 '+bill.fee+' ¢':bill.reason}。完美区间 ${money(bill.perfect)}。`;
    return outcome('真值 '+number(r.truth)+' ¢',parts,`<p>${esc(note)}</p>`);
  };
  const lookup=(name,label,options,init=0)=>choose(name,label,options.map((s,i)=>[i,s]),init);
  const moduleOptions=data.items.filter(i=>i.tags.includes('模组')&&!['printer_module_melee_batch','printer_module_cnc'].includes(i.id)).map(i=>[i.id,i.name]);
  const caseBoxes=Object.entries(data.crateContents);
  const caseItems=[...new Set(caseBoxes.flatMap(([,r])=>Object.keys(r.goods)))].sort((a,b)=>items.get(a).name.localeCompare(items.get(b).name,'zh-CN'));
  const chance=n=>number(Math.round(n*10000)/10000)+'%';
  const boxDefaults={service_box:'toilet_paper',med_box:'energy_credit',eng_box:'energy_credit_ext',sec_box:'energy_credit',evidence_box:'large_purple_injector'};
  function crateSetup(form){
    const e=form.elements,box=e.box.value,sel=e.targetItem,allowed=data.crateContents[box]?.goods;
    if(!allowed)return;
    const valid=k=>k==='anyDamagedTape'?Object.hasOwn(data.tapeSupply.crates,box):Object.hasOwn(allowed,k);
    for(const opt of sel.options)opt.hidden=opt.disabled=!valid(opt.value);
    if(!valid(sel.value))sel.value=boxDefaults[box];
    const id=sel.value,row=allowed[id],battery=!!row?.charges;
    const shapes=(row?.plain||row?.preset?.startsWith('random_'))&&id!=='node_medium'?items.get(id).view.states:[];
    onlyWhen(e.energyRule,battery);
    onlyWhen(e.boxShape,shapes.length>0);
    if(form.dataset.target!==id){
      if(form.dataset.target){
        e.energyTarget.value='0';e.energyRule.value='any';e.boxShape.value='any';
        e.boxEffect.value='any';e.boxOnly.checked=false;
      }
      form.dataset.target=id;
    }
    const canRoll=shapes.length>0&&!row.plain,hasFx=e.boxEffect.value!=='any';
    onlyWhen(e.boxEffect,canRoll);
    onlyWhen(e.boxDay,canRoll&&hasFx);
    onlyWhen(e.boxSkip,canRoll&&hasFx);
    onlyWhen(e.boxOnly,canRoll&&data.randomOrders.order.includes(e.boxEffect.value));
    onlyWhen(e.energyTarget,battery&&e.energyRule.value!=='any');
    if(battery)e.energyTarget.max=items.get(id).fields.charge;
    for(const opt of e.boxShape.options)opt.hidden=opt.disabled=opt.value!=='any'&&!shapes.some(s=>s.key===opt.value);
    if(e.boxShape.selectedOptions[0]?.disabled||!e.boxShape.value)e.boxShape.value='any';
    onlyWhen(e.wine,box==='evidence_box');
    if(form.dataset.filling!==box){
      form.dataset.filling=box;
      form.dataset.sample=box==='med_box'?'tight':'low';
    }
  }
  function readCrate(form){
    const e=form.elements;
    return {box:e.box.value,targetItem:e.targetItem.value,spawn:+e.spawn.value,current:+e.current.value,
      boxDay:e.boxDay.disabled?21:+e.boxDay.value,boxSkip:!e.boxSkip.disabled&&e.boxSkip.checked,
      boxOnly:!e.boxOnly.disabled&&e.boxOnly.checked,boxEffect:e.boxEffect.disabled?'any':e.boxEffect.value,
      boxShape:e.boxShape.disabled?'any':e.boxShape.value,energyRule:e.energyRule.disabled?'any':e.energyRule.value,energyTarget:+e.energyTarget.value,
      scanned:e.scanned.checked,forced:e.forced.checked,wine:!e.wine.disabled&&e.wine.checked};
  }
  const sampleLabels={
    med_box:{tight:'只剩一格',space:'少一瓶酒精',low:'多件 · 25 点',high:'多件 · 50 点'},
    eng_box:{low:'L 形模组',high:'换原形与电量'},
    service_box:{low:'两份能量饮料',high:'两份汽水'},
    evidence_box:{low:'损坏磁带 1',high:'损坏磁带 14'},
    sec_box:{low:'电池 50 点',high:'电池 100 点'}
  };
  function crateSample(box,which){
    const L=window.PSL,labels={...sampleLabels[box],empty:'幸运判定全落空'};
    const row=data.crateContents[box].examples[which];
    const control=Object.entries(labels).map(([k,name])=>
      `<button type="button" data-example-box="${k}" aria-pressed="${k===which}">${esc(name)}</button>`).join('');
    const one=t=>{
      const rule=data.crateContents[box].goods[t.id],v=L.viewOf(t.id,t.view,t);
      const state=t.charge!=null?t.charge+' 点':rule?.real!=null?(rule.real?'真品':'仿冒品'):
        rule?.preset?.startsWith('full_')?'满装 '+data.processing.packages[t.id].count+' 份':
        rule?.life?'耐久 '+rule.life:rule?.preset?.startsWith('random_')&&t.id!=='node_medium'?v.variant.label.split(' · ')[0]:'';
      return [v.name,state,...(t.tags||[]).map(k=>W.fxNames[k])].filter(Boolean).join(' · ');
    };
    const empty=new Set(Array.from({length:35},(_,i)=>i));
    for(const t of row.placed){
      const v=L.viewOf(t.id,t.view,t);
      v.shape.forEach((line,y)=>[...line].forEach((bit,x)=>{if(bit==='#')empty.delete((t.y+y)*7+t.x+x);}));
    }
    const gaps=[...empty].map(n=>`<i class="ls-crate-gap" style="left:${n%7*16}px;top:${Math.floor(n/7)*16}px"></i>`).join('');
    const pieces=row.placed.map(t=>{
      const v=L.viewOf(t.id,t.view,t);
      return `<span style="left:${t.x*16}px;top:${t.y*16}px;width:${t.w*16}px;height:${t.h*16}px" data-box-item="${t.id}" data-view="${t.view||'base'}" title="${esc(one(t))}">${L.sprite(v,Math.max(...v.sprite.slice(2)))}</span>`;
    }).join('');
    const note=which==='tight'?'医用酒精先横放到最后一排。剩下一格，电池需要相邻的两格。':
      which==='space'?'其他判定相同，医用酒精落空，电池刚好横放在原来的位置。':
      which==='empty'?(box==='service_box'?'即使所有幸运判定落空，仍然抽两次食品。本例两次都是繁星果糊。':'只看不需要幸运判定的放入请求。'):
      box==='eng_box'?'两例命中项目相同。换了模组形状后，剩下的空间也不同。电量和词条不会改变占格。':
      box==='evidence_box'?'示例已解锁酿酒。后来的钥匙卡放不进剩余空位，更窄的合成酵母仍能放入。':
      box==='service_box'?'食品表可以抽中重复商品。前面装不下的东西也不会挡住后面的尝试。':
      box==='med_box'?'先前较大的物品放不下，仍会尝试更小的药片。':'看电量变化时，电池外形和位置保持不变。';
    const list=rows=>{
      const counts=new Map();
      for(const item of rows){const name=one(item);counts.set(name,(counts.get(name)||0)+1);}
      return [...counts].map(([name,n])=>esc(name)+(n>1?' × '+n:'')).join('、');
    };
    return `<section class="ls-crate-preview" data-layout="${which}"><h4>原版装箱示例 · 7 × 5 格</h4>
      <p class="ls-muted">这里固定了抽取结果，改上方幸运值不会改变示例。</p>
      <div class="ls-quick">${control}</div><div class="ls-crate-show">
      <div class="ls-crate-pane"><div class="ls-crate-map" role="img" aria-label="${esc(labels[which])}，已放入 ${row.placed.length} 件，占 ${row.used} 格">${gaps}${pieces}</div></div>
      <div><b>装入 ${row.placed.length} 件 · 余 ${35-row.used} 格</b><p>${esc(note)}</p>
      ${row.skipped.length?' <p class="ls-note">未放入　'+list(row.skipped)+'</p>':''}</div></div>
      ${row.placed.length?' <details class="ls-fold"><summary>看本例放入顺序和状态</summary><p>'+row.placed.map(one).map(esc).join(' → ')+'</p></details>':''}</section>`;
  }
  function crateTable(report){
    const rates=report.rows.map(row=>{
      const name=items.get(row.id).name;
      const text=row.locked?'需解锁酿酒':W.rollPct(row.prob);
      return `<li><button type="button" data-in-crate="${row.id}">${esc(name)}</button><span>${esc(text)}</span><span>${row.landed==null?'—':esc(W.rollPct(row.landed))}</span></li>`;
    });
    if(report.tape)rates.push(`<li><button type="button" data-in-crate="anyDamagedTape">任意损坏磁带</button><span>${esc(W.rollPct(report.tape.prob))}</span><span>—</span></li>`);
    return `<details class="ls-fold ls-crate-rates"><summary>查同箱 ${report.rows.length} 种商品${report.tape?'和磁带':''}</summary>
      <p class="ls-muted">点名称换算。两列都按至少一件计算，横线表示还没核实空间影响。</p>
      <ul><li><b>商品</b><b>命中</b><b>入箱</b></li>${rates.join('')}</ul></details>`;
  }
  function crateOutcome(_,form){
    const L=window.PSL,v=readCrate(form),r=W.crateRolls(v);
    const id=v.targetItem,row=id==='anyDamagedTape'?r.tape:r.rows.find(a=>a.id===id);
    let top='',detail='',next='';
    if(row===r.tape){
      top='损坏版磁带 · 合计一次判定';
      detail='基准 '+chance(row.rates[0])+'。先判定，再按持有情况选曲。损坏版全齐时仍能抽到重复的磁带。';
      const arg=new URLSearchParams({source:v.box,spawn:v.spawn,current:v.current,scanned:+v.scanned,forced:+v.forced});
      next='<p><a href="mechanics.html?id=tape-stock&amp;'+esc(arg.toString())+'#try">按我的收藏算选曲</a></p>';
    }else{
      top=L.cratePicture(v.box,id);
      if(row.food)detail='食品表独立抽两次，可以重复。每次约 '+chance(row.rates[0])+'，不随幸运改变。两次都排在其他物品后面。';
      else if(row.locked)detail='没有解锁酿酒，这两次判定通过也不生成合成酵母。';
      else{
        detail='幸运 0 时为 '+W.crateLabel(v.box,id)+'。';
        if(row.rates.length&&r.luck!==0)detail+='按本次幸运，'+row.rates.length+' 次独立判定为 '+row.thresholds.map(chance).join('、')+'。';
        if(row.preset?.startsWith('random_')){
          detail+=id==='node_medium'?'不受第 21 天的门槛影响。':'跳过序章或从第 21 天起，才会抽取随机词条。';
          next='<p><a href="mechanics.html?id=random-orders&amp;model='+encodeURIComponent(id==='node_medium'?id:id+':base')+'#try">算形状与出厂词条</a></p>';
        }
      }
    }
    const match=W.crateMatch(v,row),fitted=row.landed!=null;
    if(match){
      top=match.view?L.pictureLink(L.viewOf(id,match.view)):esc(items.get(id).name+' · '+match.label);
      if(row.preset?.startsWith('random_')){
        const args=new URLSearchParams({model:id+':'+(v.boxShape==='any'?'base':v.boxShape),day:v.boxDay,skip:+v.boxSkip});
        if(data.randomOrders.order.includes(v.boxEffect))args.set('first',v.boxEffect);
        next='<p><a href="mechanics.html?id=random-orders&amp;'+esc(args.toString())+'#try">对照单件出厂与词条顺序</a></p>';
      }
    }
    const numbers=`<dl class="ls-facts ls-crate-prob"><div><dt>至少命中一次</dt><dd>${esc(W.rollPct(row.prob))}</dd></div>
      <div><dt>至少装入一件</dt><dd>${fitted?esc(W.rollPct(row.landed)):'待核实'}</dd></div></dl>`;
    const extras=fitted?'<p>平均命中 '+number(row.expected)+' 次，平均装入 '+number(row.mean)+' 件。'+
      (r.box==='med_box'?'按顺序计算先前物品的占位，幸运增加也可能挤掉后面的商品。':'已逐一核对放电池之前的全部判定组合。')+'</p>'+
      (row.amounts.length>2?'<p>装入件数　'+row.amounts.map((p,i)=>i+' 件 '+esc(W.rollPct(p))).join('　')+'</p>':''):
      '<p>平均命中 '+number(row.expected)+' 次。还要给它留出空位，不能把命中率当成到手率。</p>';
    const counts=row.drawAmounts.length>2&&!match?'<p>命中件数　'+row.drawAmounts.map((p,i)=>i+' 件 '+esc(W.rollPct(p))).join('　')+'</p>':'';
    return outcome((r.refill?'重新抽取':'保留原内容')+' · 幸运 '+r.luck,
      r.refill?'旧内容全部清掉，按开箱时的幸运重来一次。':'只按生成时的幸运计算，开箱不会再多抽一次。',
      '<div class="ls-crate-choice">'+top+'</div>'+
      (match?'<p class="ls-note" data-crate-match><b>'+esc(W.matchLine(match))+'</b><br>'+esc(match.reason)+'</p><p>该型号不限定'+(row.charges?'电量':'形状与词条')+'时</p>':'')+
      numbers+'<p>'+esc(detail)+'</p>'+counts+extras+next+
      crateTable(r)+crateSample(v.box,form.dataset.sample));
  }
  const pipe=data.processing.plumbing;
  const services=pipe.upgrades.map((r,i)=>[i+1,r.name]);
  const waterNext=(id,values,title)=>`<p><a data-water-next="${id}" href="mechanics.html?id=${id}&amp;${esc(new URLSearchParams(values).toString())}#try">${esc(title)}</a></p>`;
  const purityInputs=input('ml','总量 mL',6000,.001,W.maxMl,.001)+choose('mode','起始条件',[[0,'按纯度估算'],[1,'按杂质微升数']])+input('purity','起始纯度 %',98,0,100,.01)+
    input('impurity','杂质 µL',120000,0,W.maxUl)+stat('quality','质量',200)+stat('performance','性能')+stat('efficiency','效率');
  function puritySetup(form){
    onlyWhen(form.elements.purity,form.elements.mode.value!=='1');
    onlyWhen(form.elements.impurity,form.elements.mode.value==='1');
  }
  const quoteGrades=[...gradeOptions,[6,'未知的水（低于 35%）']];
  const choices=flag=>data.items.filter(i=>i[flag]).map(i=>[i.id,i.name]);
  const maxButton=txt=>`<button type="button" data-fill-max class="ls-button">${txt}</button>`;
  function quoteSetup(f){
    const e=f.elements, i=items.get(e.model.value);
    const amount=e.charge||e.ml;
    amount.max=i?(e.charge?i.fields.charge:i.id==='water_tank'?W.maxMl:i.fields.capacity/1000):e.charge?1000:W.maxMl;
    const btn=f.querySelector('[data-fill-max]');
    btn.disabled=!i;
    btn.innerHTML=(e.charge?'满电':i?.id==='water_tank'?'扩至上限后满装':'满装')+(i?' · '+window.PSL.withUnits(number(+amount.max)+(e.charge?' 点':' mL')):'');
    if(e.grade){
      const empty=e.ml.value!==''&&+e.ml.value===0;
      for(const k of ['grade','actual'])onlyWhen(e[k],!empty);
    }
  }
  function quoteCalc(v,f){
    const r=W.quoteBill({...v,model:f.elements.model.value});
    const icon=r.view?window.PSL.tile(window.PSL.viewOf(f.elements.model.value,r.view),40):'';
    const {withUnits}=window.PSL;
    const model=f.elements.model.value;
    function line(g){
      const list=W.shopOffers({item:model,grade:g});
      const water=list.filter(r=>r.special).length;
      const extra=list.filter(r=>!r.special).map(r=>r.code==='cluelessTouristBuyer'?'普通游客':r.name);
      const summary=g===-1?'按日用品，'+list.length+' 条可查':water+' 位专门水客 · '+extra.join('、');
      return `<p><a href="mechanics.html?id=market&amp;model=${encodeURIComponent(model)}&amp;grade=${g}#try">查${esc(W.waterLabel(g))} · ${esc(summary)}</a></p>`;
    }
    const matches=!items.get(model).waterTrade?'':line(v.ml?v.grade:-1)+(r.revealed!=null?line(v.actual):'')+
      '<p class="ls-muted">按当前显示验货，只列有来访线索的分支。预算、待查特性和实际成交另看。普通商人按清仓价。</p>';
    return `<strong>${withUnits(r.title)}</strong><div class="ls-compare-icon">${icon}<p>${withUnits(r.detail)}</p></div>${matches}`;
  }
  const slotChoices=data.generalSlots.map(k=>[k,items.get(k).name+(k==='deal_maker'?'（来源待核）':'')]);
  const shapeChoices=Object.keys(data.plans).map(k=>{
    const m=W.moduleOf(k),suffix=m.variant?.key&&m.variant.key!=='base'?m.variant.label.split(' · ')[0]:'原形';
    return [k,m.name+(m.view?' · '+suffix:'')];
  });
  function fitSetup(f){
    const e=f.elements,mode=+e.mode.value;
    const fixed=items.get(e.machine.value)?.boards?.length===1;
    if(fixed)e.stage.value='0';
    onlyWhen(e.stage,!fixed);
    onlyWhen(e.quantity,mode===0);
    for(const key of ['performance','quality','efficiency'])onlyWhen(e[key],mode===0);
    const mix=mode===2;
    for(const k of ['model','rival']){
      const el=e[k];
      if(mix&&el.value){
        if(!el.value.endsWith(':base'))el.dataset.single=el.value;
        el.value=el.value.split(':')[0]+':base';
      }else if(!mix&&el.dataset.single){
        if(el.value===el.dataset.single.split(':')[0]+':base')el.value=el.dataset.single;
        delete el.dataset.single;
      }
      for(const o of el.options){
        o.disabled=o.hidden=!!(mix&&o.value&&!o.value.endsWith(':base'));
        if(o.value)o.textContent=mix?items.get(o.value.split(':')[0]).name:shapeChoices.find(([id])=>id===o.value)[1];
      }
    }
    const duplicate=mix&&e.model.value===e.rival.value;
    const prompt=f.querySelector('[data-fit-label]');
    prompt.textContent=mode===0?'空板只检查新增模组能否摆放。填已有加成时，请另核对旧模组占格。':
      mix?'按空板混用同款的不同形状，优先提高这款的主属性。其他属性可能降低。':'只在空板上重复放同一形状，取能放下的最大数量。';
    if(duplicate)prompt.textContent+=' 两套为同款，混排时只显示一次。';
  }
  function fitCalc(v,f){
    const get=k=>f.elements[k].value;
    const r=W.modulePreview({...v,machine:get('machine'),model:get('model'),rival:get('rival')});
    const {withUnits,tile}=window.PSL;
    const diagram=window.PSL.boardDiagram;
    const panel=t=>{
      const head=`<strong>${esc(t.title)}</strong>`;
      if(!t.fits)return `<div class="ls-board-run">${head}<p>请减少数量，或另选形状。没有按最大数替你重算。</p></div>`;
      const pieces=t.pieces.map(({item,n,numbers})=>`<span>${tile(item,28)}<span>${esc(item.variant?.label.split(' · ')[0]||item.name)} × ${n} <small>（${numbers.join('、')}）</small></span></span>`).join('');
      return `<div class="ls-board-run">${head}${v.mode===0?`<p>${esc(t.totalsLabel)}</p>`:''}<p>${withUnits(t.after.reading)} · 耗电 ${t.after.power}</p>
        <p>${esc(t.summary)}${v.mode===2?'按'+esc(t.goal)+'最高混排。':'同形最多 '+t.limit+' 块。'}</p>
        <div class="ls-board-view">${diagram(t)}<div class="ls-board-pieces">${pieces}<small>占用 ${t.filled} / ${t.room} 格</small></div></div></div>`;
    };
    return `<strong>${esc(r.machine.name+' · '+r.main.boardLabel)}</strong>
      ${r.baseline?`<p>装入前　${withUnits(r.baseline.reading)} · 耗电 ${r.baseline.power}</p>`:''}
      ${r.configs.map(panel).join('')}
      ${r.baseline?'<p>同一数字表示同一块模组，× 为遮挡，· 为空格。可旋转、翻面。</p>':''}
      <p>${esc(W.effects[r.machine.id])}</p>`;
  }
  const mealForms=data.stories.mealForms;
  const mealChoices=Object.entries({...data.stories.foods,dream_cap:0}).sort((a,b)=>b[1]-a[1])
    .map(([k])=>[k,k==='dream_cap'?'梦帽菇（含中和收成）':k==='meal_cap'?'食用帽菇（独立条目）':items.get(k).name]);
  const mealViews=[...new Set(Object.values(mealForms).flatMap(g=>Object.keys(g)))].map(k=>[k,k]);
  function setupMeal(f,key,self){
    const e=f.elements,id=e[key].value,choices=mealForms[id],select=e[key+'View'];
    if(f.dataset[key]!==id){
      const before=f.dataset[key]?null:select.value;
      select.innerHTML=choices?Object.keys(choices).map(k=>{
        const i=window.PSL.viewOf(id,k);
        const title=k==='base'&&id.endsWith('_roe')?'未受精':k==='fertilized'?'已受精':i.variant.label;
        return opt(k,title+' · '+(choices[k].kcal?choices[k].kcal+' 千卡':'不计入'));
      }).join(''):'';
      if(choices&&before&&Object.hasOwn(choices,before))select.value=before;
      f.dataset[key]=id;
    }
    onlyWhen(select,self&&!!choices);
  }
  const flowDay=input('day','游戏内部日',14,1)+check('skip','跳过序章开局');
  const flowWant=check('wanted','今天已排入通缉来客');
  const lampTarget=lookup('target','暗灯目标',['食物窃贼','扒手','小偷']);
  const blackRep=input('black','黑市声望（取整数）',0,-1000000,1000000);
  const moreInputs=(title,fields)=>`<details class="ls-quote-factors ls-invite"><summary>${title}</summary><div class="ls-inputs">${fields}</div></details>`;
  const displayPercent=p=>p>0&&p<.0000005?'不足 0.0001%':p<1&&p>.9999995?'超过 99.9999%':chance(100*p);
  const tapeSources=[['supplier','供应商 · 普通货单'],['jackson','杰克逊 · 来店'],['night','夜访杰克逊'],
    ['scavenge','垃圾场 · 成功搜寻'],['gift','神秘仰慕者 · 开店'],['service_box','后勤服务部物资箱'],['evidence_box','治安部物证柜']];
  // Reuse the catalogue's local atlas. Multiply the liquid layer only, in source pixels.
  let waterSheet;
  async function paintLiquid(canvas,r){
    const plain=r.sample.layers?.[0]?.plain;
    if(!waterSheet){
      const img=new Image();
      img.src=new URL('assets/item-atlas.png',document.baseURI).href;
      waterSheet=img.decode().then(()=>img).catch(err=>{waterSheet=null;throw err;});
    }
    const img=await waterSheet;
    if(!canvas.isConnected)return;
    const ctx=canvas.getContext('2d');
    const draw=(c,rect)=>c.drawImage(img,...rect,0,0,rect[2],rect[3]);
    draw(ctx,r.sample.sprite);
    if(plain){
      const layer=document.createElement('canvas');
      layer.width=plain[2];layer.height=plain[3];
      const c=layer.getContext('2d');
      draw(c,plain);
      const pixels=c.getImageData(0,0,plain[2],plain[3]),a=pixels.data;
      for(let i=0;i<a.length;i+=4)for(let j=0;j<3;j++)a[i+j]=Math.round(a[i+j]*r.bytes[j]/255);
      c.putImageData(pixels,0,0);
      ctx.drawImage(layer,0,0);
      for(const next of r.sample.layers.slice(1))draw(ctx,next.sprite);
    }
    canvas.dataset.painted=r.color;
  }
  function installLiquid(target,{model='water_jug',grade=2,view}={}){
    const {components,examples}=data.water.mix;
    const {viewURL,viewOf}=window.PSL;
    if(!Object.hasOwn(examples,model))model='water_jug';
    const range=Object.keys(examples).sort((a,b)=>items.get(a).fields.capacity-items.get(b).fields.capacity);
    const names=range.map(id=>[id,items.get(id).name+' · '+ml(items.get(id).fields.capacity)]);
    target.innerHTML=`<form class="ls-practice ls-mixture" novalidate autocomplete="off"><h3>水样配色与液面</h3>
      <p>选择一组原版水样，或填入实测成分。1 mL = 1,000 µL。只适用于下列七种成分，其他液体不能合并到“水”里。</p>
      <div class="ls-inputs">${choose('model','初始容器',names,model)}${choose('grade','满装水样',[...gradeOptions,['dry','全部清空'],['own','自填成分']],grade)}
      </div>
      <label class="ls-other-sample"><input name="second" type="checkbox"> 对照同档另一份原版配比</label>
      <div class="ls-mixture-parts">${components.map(c=>input(c.key,c.name+' · µL',0,0,20000000)).join('')}
        <button type="button" class="ls-button" data-add-water>用水补满</button></div>
      <div class="ls-outcome" role="status"></div></form>`;
    const form=target.querySelector('form'),e=form.elements,out=form.querySelector('.ls-outcome');
    const keys=components.map(c=>e[c.key]);
    function fill(){
      e.second.disabled=!/^[0-5]$/.test(e.grade.value);
      if(e.second.disabled)e.second.checked=false;
      const list=(e.second.checked?data.water.mix.second:examples)[e.model.value];
      keys.forEach((el,j)=>{el.value=list[e.grade.value]?.[j]??0;});
    }
    function refresh(){
      try{
        if(!keys.every(el=>el.validity.valid))throw Error('请用整数微升填写七项，没有的成分填 0。');
        const id=e.model.value,container=items.get(id);
        const r=W.waterLook(id,keys.map(el=>el.valueAsNumber));
        const [,,w,h]=r.sample.sprite;
        const bar=r.assigned?(!r.pct?(r.volume?'不足 1%，仍显示空图':'空图'):r.single?'只显示颜色':'液面图 '+({10:'1%–15%',25:'16%–35%',50:'36%–65%',75:'66%–90%',100:'91%–100%'})[r.level]):'储水罐外观固定';
        const label=r.volume?W.waterLabel(r.grade)+' · '+(r.purity/100).toFixed(2)+'%':'空容器';
        const money=container.waterTrade?W.vesselQuote(id,r.volume/1000,r.grade):null;
        const preset=e.grade.value,loaded=/^[0-5]$/.test(preset);
        const mismatch=loaded&&r.grade!==+preset?`<p>按${bands[preset].name}档生成。水成分向上取整到微升，这个样本实际达到${W.waterLabel(r.grade)}。</p>`:'';
        const matching=loaded&&container.view&&container.waterVessel&&!e.second.checked;
        const example=view&&viewOf(id,view),spec=window.PSL.waterExample(example);
        const samePart=spec?.component&&id===model&&spec.ml*1000===r.volume&&keys[components.findIndex(c=>c.key===spec.component)].valueAsNumber===r.volume;
        const go=viewURL(samePart?example:viewOf(id,matching?'water_'+preset:'base',{grade:loaded?r.grade:undefined}));
        out.innerHTML=`<div class="ls-mixture-result"><span class="ls-icon"><canvas width="${w}" height="${h}" style="width:${Math.min(4,88/Math.max(w,h))*w}px" aria-label="${esc(container.name+' · '+bar)}"></canvas></span>
            <div><strong>${esc(label)}</strong><p>${ml(r.volume)} / ${ml(r.capacity)} · ${r.pct}%</p>
            <p>${bar}${r.volume&&r.assigned&&r.pct?' · <code>#'+r.color.toUpperCase()+'</code>':''}</p></div></div>
          ${mismatch}
          <p>剩余 ${number(r.capacity-r.volume)} µL。${money?'按实测水质和完好外壳估值 '+number(money.value)+' ¢，未计行情、特性和议价。':''}</p>
          <p><a href="${esc(go)}">看${esc(container.name)}${matching?'满装示例':'图鉴'}</a>
          ${money?' · <a href="mechanics.html?id=water-value&amp;model='+encodeURIComponent(id)+'&amp;ml='+(r.volume/1000)+'&amp;grade='+r.grade+'#try">带入装量与水质估值</a>':''}</p>`;
        const canvas=out.querySelector('canvas');
        paintLiquid(canvas,r).catch(()=>{if(canvas.isConnected)canvas.replaceWith('图像未载入');});
      }catch(err){out.textContent=err.message;}
    }
    form.addEventListener('submit',ev=>ev.preventDefault());
    form.addEventListener('input',ev=>{
      if(keys.includes(ev.target))e.grade.value='own';
      if(e.grade.value!=='own')fill();
      else{e.second.disabled=true;e.second.checked=false;}
      refresh();
    });
    form.querySelector('[data-add-water]').addEventListener('click',()=>{
      const rest=keys.slice(1);
      if(!rest.every(el=>el.validity.valid))return refresh();
      const max=items.get(e.model.value).fields.capacity;
      const left=max-rest.reduce((n,el)=>n+el.valueAsNumber,0);
      if(left<0){out.textContent='其他成分已超过容器上限，请先减少装量。';return;}
      e.grade.value='own';e.second.disabled=true;e.second.checked=false;e.water.value=left;refresh();
    });
    const sample=view&&window.PSL.waterExample(viewOf(model,view));
    if(sample?.component){
      e.grade.value='own';fill();
      e[sample.component].value=Math.round(sample.ml*1000);
    }else fill();
    refresh();
  }
  function installSupplier(target,initial={}){
    const L=window.PSL,S=data.weeklyStock,person=L.people.get(S.person);
    const choices=[['','查看整张货单'],...S.lines.map(k=>[k.item,items.get(k.item).name])];
    target.innerHTML=`<form class="ls-practice ls-weekly" novalidate autocomplete="off"><h3>哪天能买到？</h3>
      <p>选好想找的货，再勾选当前已解锁的人脉。没有勾选的按未解锁试算。</p>
      <div class="ls-inputs">${input('day','内部第几天',Number.isInteger(initial.day)?initial.day:7,0,1000000)}
        ${choose('model','要找的货物',choices,initial.model||'')}</div>
      <div class="ls-inputs">${S.gates.map(g=>check(g.key,g.title)).join('')}</div>
      <div class="ls-quick"><button type="button" data-gates="on">四项全开</button>
        <button type="button" data-gates="off">只看固定货物</button></div>
      <div class="ls-outcome" role="status"></div><div data-weekly-list></div></form>`;
    const form=target.querySelector('form'),e=form.elements,out=form.querySelector('.ls-outcome');
    const list=form.querySelector('[data-weekly-list]');
    for(const g of S.gates)e[g.key].checked=!!initial[g.key];
    function redraw(){
      try{
        const day=e.day.valueAsNumber,model=e.model.value;
        const flags=Object.fromEntries(S.gates.map(g=>[g.key,e[g.key].checked]));
        const r=W.supplierPlan({model,day,...flags}),when=r.date.supplier?'当天':'第 '+r.next+' 天';
        const title=!r.date.supplier?'第 '+day+' 天没有周供，下一次在第 '+r.next+' 天':
          '第 '+day+' 天 · '+(r.date.first?'首次介绍':'常规供货');
        const detail=when+'按这些选项尝试 '+r.planned+' 件，共 '+r.kinds+' 种，磁带另抽。';
        const chosen=r.selected,gate=L.weeklyGate(chosen?.gate);
        const line=chosen?`<p class="ls-weekly-hit"><strong>${esc(items.get(model).name)}</strong> ${r.chosen?
          when+'预计尝试 '+chosen.n+' 件。':'需解锁「'+esc(gate.title)+'」，当前货单不含这件。'}${esc(L.weeklyDetail(model))}</p>`:'';
        const tape=r.next<=1000000?`<a data-next-tapes href="mechanics.html?id=tape-stock&amp;source=supplier&amp;day=${r.next}#try">查第 ${r.next} 天的磁带</a>`:'';
        out.innerHTML=outcome(title,detail,line+`<p>${tape}</p>`);
        list.innerHTML=[{key:'',title:'每次固定'},...S.gates].map(g=>{
          const rows=S.lines.filter(x=>x.gate===g.key),on=!g.key||flags[g.key];
          const goods=rows.map(x=>{
            const note=L.weeklyDetail(x.item);
            return `<li${x===chosen?' class="ls-highlight"':''}>${L.stockLink(person,x.item)}<strong>× ${x.n}</strong>
              ${note?' <small>'+esc(note)+'</small>':''}</li>`;
          }).join('');
          const label=g.title+' · '+(on?'已列入':'未勾选')+' · '+rows.reduce((a,b)=>a+b.n,0)+' 件';
          return `<details class="ls-fold" data-supply-group="${g.key||'base'}" ${on||chosen?.gate===g.key?'open':''}>
            <summary>${esc(label)}</summary><ul class="ls-weekly-goods">${goods}</ul></details>`;
        }).join('')+'<p class="ls-muted">按原版摆放前的货单统计。解锁项目按当前选择试算，主对话结束后若有“库存页码”，可按箭头翻页。</p>';
      }catch(err){out.textContent=err.message;list.replaceChildren();}
    }
    form.addEventListener('input',redraw);
    form.addEventListener('submit',ev=>ev.preventDefault());
    form.addEventListener('click',ev=>{
      const button=ev.target.closest('[data-gates]');
      if(!button)return;
      for(const g of S.gates)e[g.key].checked=button.dataset.gates==='on';
      redraw();
    });
    redraw();
  }
  function installCollection(target,initial={},onTape){
    const L=window.PSL;
    const model=items.get(initial.model)?.tape?initial.model:'cassette2';
    const shop=tapeSources.some(([id])=>id===initial.source)?initial.source:'supplier';
    const num=(v,base,lo=0,hi=1000000)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:base;
    const cells=W.tuneRows.map(row=>{
      const first=row[0].tape;
      return `<li data-tune="${first.no}"><span>${L.tile(row[0],28)}<b>${first.no} · ${esc(first.title)}</b></span>
        <div>${row.map(i=>`<label><input type="checkbox" name="owned" value="${i.id}" aria-label="已拥有 ${esc(L.tapeTitle(i))}"><span>${i.tape.condition}</span></label>`).join('')}</div></li>`;
    }).join('');
    const preset=(key,label)=>`<button type="button" data-fill-tapes="${key}">${label}</button>`;
    target.innerHTML=`<form class="ls-practice ls-collection" autocomplete="off"><h3>想找哪一盘？</h3>
      <p>选好目标和来源，再勾选手上的磁带。勾选只在本页生效，未勾选的都算缺少。</p>
      <div class="ls-inputs">${choose('model','目标磁带',L.tapes.map(i=>[i.id,L.tapeTitle(i)]),model)}
        ${choose('source','从哪里找',tapeSources,shop)}
        ${input('day','内部第几天',num(initial.day,shop==='jackson'?12:28),0,1000000)}
        ${input('miss','连续未送礼次数',num(initial.miss,0),0,1000000)}
        ${check('avoided','已触发「狗嫌人厌」')}${check('story','本局启用序章来客')}${check('special','「特别供货」生效中')}
        ${input('spawn','箱子生成时幸运',num(initial.spawn,0,-10000,10000),-10000,10000)}${input('current','开箱时幸运',num(initial.current,0,-10000,10000),-10000,10000)}
        ${check('scanned','扫描过此箱')}${check('forced','走强制开启分支')}</div>
      <details class="ls-fold"><summary class="ls-owned-total"></summary>
        <p>同一盘有多份也只勾一次。开局示例假设发放都成功，会替换现有勾选。</p>
        <div class="ls-quick">${preset('defaults','普通开局示例')}${preset('bonus','磁带迷示例')}${preset('except','只缺目标')}${preset('all','全选')}${preset('empty','清空')}</div>
        <ol>${cells}</ol><button type="button" class="ls-button" data-show-tapes>收起并查看结果</button>
      </details>
      <div class="ls-outcome" role="status" aria-live="polite" tabindex="-1"></div>
      <p class="ls-muted">按各次抽签独立估算。这里只算尝试生成，不保证实际到柜或拿到。已持有状态以本次抽取前为准。</p>
    </form>`;
    const form=target.querySelector('form'),e=form.elements,output=form.querySelector('.ls-outcome'),details=form.querySelector('details');
    const boxes=[...form.querySelectorAll('[name=owned]')];
    const shown=form.querySelector('.ls-owned-total');
    for(const name of ['avoided','story','special','scanned','forced'])e[name].checked=!!initial[name];
    const heldBefore=new Set(initial.owned||[]);
    for(const node of boxes)node.checked=heldBefore.has(node.value);
    let ready=false;
    function draw(){
      const source=e.source.value,chosen=items.get(e.model.value),t=chosen.tape;
      const crate=Object.hasOwn(data.tapeSupply.crates,source);
      onlyWhen(e.day,['supplier','jackson','gift'].includes(source));
      onlyWhen(e.miss,source==='gift');
      onlyWhen(e.avoided,source==='jackson');
      onlyWhen(e.story,source==='jackson');
      onlyWhen(e.special,source==='night');
      for(const n of ['spawn','current','scanned','forced'])onlyWhen(e[n],crate);
      const held=boxes.filter(b=>b.checked).map(b=>b.value);
      shown.textContent='勾选已拥有的磁带 · '+new Set(held.map(k=>items.get(k).tape.no)).size+'/14 首 · '+held.length+'/42 版';
      for(const row of form.querySelectorAll('li[data-tune]'))row.classList.toggle('is-target',Number(row.dataset.tune)===t.no);
      const input={source,owned:held,model:chosen.id};
      for(const field of form.elements){
        if(field.disabled||!field.name||['model','source','owned'].includes(field.name))continue;
        if(!field.validity.valid){output.textContent='请检查「'+field.parentElement.firstChild.textContent+'」的范围和单位。';return;}
        input[field.name]=field.type==='checkbox'?field.checked:field.valueAsNumber;
      }
      const r=W.tapeStock(input);
      const title=r.scheduled?(r.source==='gift'?'本次开店':r.crate?'本次填箱':r.source==='scavenge'?'一次成功搜寻':'这份货单')+'抽中目标'+(r.hit?'约 '+chance(r.hit):' 0%'):'本日未安排这份常规货单';
      if(ready)onTape?.(input,r,title);
      const next=source==='supplier'?r.date.nextSupplier:source==='jackson'?
        Math.min(r.date.nextRegular??Infinity,e.story.checked?(r.day<8?8:r.day<12?12:Infinity):Infinity):Infinity;
      const go=!r.scheduled&&next<=1000000?`<button type="button" data-next-day="${next}">改算有安排的第 ${next} 天</button>`:'';
      const summary=`<div class="ls-tape-target">${L.tile(chosen,36)}<span>${esc(L.tapeTitle(chosen))}<small>${r.held?'已勾选这个版本':'尚未勾选这个版本'}</small></span></div>`;
      const noTape=t.rank!==2&&!['supplier','jackson','night'].includes(source);
      const instruct=`<p>该来源只尝试损坏版。<button type="button" data-damaged>改查这一首的损坏版</button></p>`;
      const ordinary=source==='supplier'?`<p>普通抽取　${chance(r.common)} × 1/14，命中目标约 ${chance(r.regular)}。允许重复。</p>`:'';
      const suppress=source==='supplier'&&t.rank===2||source==='night'&&e.special.checked;
      const fallback=!r.pool.candidates.length&&t.rank===2;
      const reason=!r.pool.draw.length?'已收齐这个品相，跳过对应的补缺抽取。':
        (fallback?'损坏版已齐，改在 14 盘中随机抽。':'本轮优先「'+r.pool.reason+'」，候选 '+r.pool.draw.length+' 盘。')+
        (r.chosen?'目标在内。':'目标不在本轮候选中。');
      const candidates=r.pool.draw.length&&!fallback?`<details><summary>本轮可抽到的${esc(t.condition)}版</summary><p>${r.pool.draw.map(id=>esc(items.get(id).tape.title)).join('、')}</p></details>`:'';
      const bonus=!suppress&&r.bonus?`<p>补缺抽取　${esc(reason)}</p>
        <p>先以 ${chance(r.bonus)} 尝试一次。${r.chosen?'目标占 1/'+r.pool.draw.length+'，':''}此项抽中目标约 ${chance(r.targeted)}。</p>${candidates}`:'';
      const hit=r.both?`<p>两项都抽中的概率约 ${chance(r.both)}。合计时减去这部分重叠。</p>`:'';
      output.innerHTML=outcome(title,r.gate,go+summary+(!r.scheduled?
        '<p>只按当天的参数对比，若生成一份这样的货单，抽中目标约 '+chance(r.hit)+'。</p>':'')+
        (source==='night'?'<p><a href="mechanics.html?id=jackson-night#try">按日期查休店、特供与折扣</a>。这里只按所选库存计算。</p>':'')+
        (noTape?instruct:ordinary+bonus+hit+
        (suppress&&source==='supplier'?'<p>这条损坏版抽取没有另加补缺。</p>':'')));
    }
    form.addEventListener('input',draw);
    form.addEventListener('submit',ev=>ev.preventDefault());
    form.addEventListener('click',ev=>{
      const b=ev.target.closest('button');
      if(!b)return;
      if(b.dataset.nextDay){e.day.value=b.dataset.nextDay;draw();}
      else if(b.dataset.fillTapes){
        const k=b.dataset.fillTapes;
        for(const node of boxes)node.checked=k==='all'||k==='except'&&node.value!==e.model.value||
          (k==='defaults'||k==='bonus')&&data.tapeSupply[k].includes(node.value);
        draw();
      }else if(b.hasAttribute('data-show-tapes')||b.hasAttribute('data-damaged')){
        if(b.hasAttribute('data-damaged')){
          e.model.value=W.tuneRows[items.get(e.model.value).tape.no-1][2].id;
          draw();
        }else details.open=false;
        output.focus({preventScroll:true});output.scrollIntoView({block:'center'});
      }
    });
    draw();
    ready=true;
  }
  function installDeck(target,{model}={}){
    const L=window.PSL;
    const first=items.get(model)?.tape?model:'cassette2d';
    const seed=[first,...['cassette1','cassette2','cassette14l'].filter(id=>id!==first).slice(0,2)];
    let deck={list:seed,state:0,slot:0,current:''};
    const controls=(name,label,style='')=>`<button class="ls-button ${style}" type="button" data-deck="${name}">${label}</button>`;
    target.innerHTML=`<form class="ls-practice ls-deck" autocomplete="off"><h3>试排一组磁带</h3>
      <p>这里只模拟「磁带」区的播放顺序，不输出声音。按下面的顺序循环，最多放 9 盘。</p>
      <div class="ls-deck-keys">${controls('previous','上一首')}${controls('play','播放','ls-primary')}${controls('stop','停止')}${controls('next','下一首')}</div>
      <div class="ls-outcome" role="status" aria-live="polite"></div><ol aria-label="磁带区"></ol>
      <div class="ls-deck-input">${choose('model','加到末尾',L.tapes.map(i=>[i.id,L.tapeTitle(i)]),first)}${controls('add','放入')}</div>
      <div class="ls-quick">${controls('load','模拟读档')}${controls('empty','全部取出')}${controls('reset','重置示例')}</div></form>`;
    const form=target.querySelector('form'),rows=form.querySelector('ol'),pick=form.elements.model;
    const key=id=>form.querySelector('[data-deck="'+id+'"]');
    function draw(note=''){
      const {state,slot,list}=deck;
      const total=list.reduce((sum,id)=>sum+items.get(id).tape.ms,0);
      const now=state?items.get(list[slot]):null;
      const label=state?(state===1?'播放':'暂停')+' · 第 '+(slot+1)+' 盘《'+now.tape.title+'》'+now.tape.condition:'已停止';
      key('play').textContent=['播放','暂停','继续'][state];
      for(const id of ['previous','next','stop'])key(id).disabled=!state;
      key('play').disabled=key('empty').disabled=!list.length;
      key('add').disabled=list.length>=9;
      const brief=list.length?list.length+' / 9 盘 · 一轮约 '+L.tapeTime(total):'磁带区已空。先放一盘，再按播放。';
      form.querySelector('.ls-outcome').innerHTML=outcome(label,brief,note?`<p>${esc(note)}</p>`:'');
      rows.innerHTML=list.map((id,n)=>{
        const active=state!==0&&slot===n;
        const it=L.viewOf(id,null,{mark:active?(state===1?'play':'pause'):'off'});
        return `<li${active?' aria-current="true"':''}><span>${n+1}</span>${L.tile(it,32)}
          <span><b>${esc(it.tape.title)}</b><small>${it.tape.condition} · ${L.tapeTime(it.tape.ms)}</small></span>
          <button type="button" data-drop="${n}" aria-label="取出第 ${n+1} 盘 ${esc(it.tape.title)}">取出</button></li>`;
      }).join('');
    }
    form.addEventListener('submit',e=>e.preventDefault());
    form.addEventListener('click',event=>{
      const b=event.target.closest('button');
      if(!b||b.disabled)return;
      let {deck:action,drop}=b.dataset;
      if(action==='reset'){deck={list:seed,state:0,slot:0,current:''};pick.value=first;draw();return;}
      const was=deck;
      if(action==='add'||action==='empty'||drop!==undefined){
        const list=action==='add'?[...deck.list,pick.value]:action==='empty'?[]:deck.list.filter((_,n)=>n!==+drop);
        deck=W.deckAction({...deck,list},'changed');
        const note=!list.length||!was.state?'':was.current!==deck.current?'原音轨已移除，按原序号选曲。超出末尾就播最后一盘。':
          deck.slot!==was.slot?'同音轨仍在，定位到第一盘匹配的磁带。':'';
        draw(note);
        if(drop!==undefined)(rows.querySelector('[data-drop="'+Math.min(+drop,list.length-1)+'"]')||pick).focus({preventScroll:true});
        else if(b.disabled)pick.focus({preventScroll:true});
        return;
      }
      deck=W.deckAction(deck,action);
      draw(action==='load'?(was.state===2?'暂停时读档会停止。':was.state===1?'播放时读档，优先找同一音轨。':'停止时读档，维持停止。'):'');
    });
    draw();
  }
  const retiredMarkup=choose('markup','退休商人加价',Array.from({length:13},(_,n)=>{
    const mode=['cozy','normal','hard','challenge'][n/3];
    return [n*5,(mode?chart.difficulty[mode].mode:'自定义')+' · '+n*5+'%'];
  }),15);
  const retiredTerms=input('visits','查看几份独立货单',1,1,99)+retiredMarkup;
  const stockNote='按每次备货计算，能跨次累计。报价只计放进交易区后的商人加价，未计行情、议价或其他修正。实际能否摆下与买到另看本局。';
  const distribution=(r,fish)=>`<details><summary>单份货单可能有多少${fish?'条'+esc(items.get(r.id).name):'只老鼠'}？</summary>
    <ul>${r.byCount.map((n,i)=>`<li>${fish?i+' 条':i+2+' 只'} · ${chance(n*100/(fish?27:256))}${fish?'':' · 全买 '+number(2*r.base+i*r.extra)+' ¢'}</li>`).join('')}</ul></details>`;
  const eggList=r=>r.eggs.map(x=>`<li>${window.PSL.stockLink(window.PSL.people.get(data.retiredStock.fish),x.id)}
    × ${x.n} · 每组 ${x.price} ¢</li>`).join('');
  const farmLabs={
    fishStock:{
      title:'水产养殖户会带来想要的鱼吗？',note:stockNote,
      fields:lookup('species','想买什么',['普通鳗鱼','电鳗','鲟鱼','四组受精卵'],1)+
        lookup('goal','想见到',W.stockGoal)+choose('level','水产养殖进度',[[1,'只解锁一级'],[2,'已解锁 II']],2)+retiredTerms,
      setup(f){
        const e=f.elements,fish=e.species.value!=='3';
        onlyWhen(e.goal,fish&&e.level.value==='2');
        onlyWhen(e.visits,fish&&e.level.value==='2');
        onlyWhen(e.markup,!fish||e.level.value==='2');
      },
      calc(v){
        const r=W.fishStock(v),{title,detail}=W.farmSummary(r);
        if(r.kind==='eggs')return outcome(title,detail,'<ul class="ls-buyers">'+eggList(r)+'</ul>');
        if(r.level===1)return outcome(title,detail);
        const one=window.PSL.stockLink(window.PSL.people.get(data.retiredStock.fish),r.id);
        return outcome(title,detail,`<p>${one} · 每条 ${r.unit} ¢</p>${distribution(r,true)}`);
      }
    },
    ranchStock:{
      title:'养鼠人会带来哪种额外老鼠？',note:stockNote,
      fields:lookup('trait','想找的属性',W.stockTrait)+lookup('sex','额外想见到',W.ratGoal)+retiredTerms,
      setup(f){onlyWhen(f.elements.trait,+f.elements.sex.value<4);},
      calc(v){
        const r=W.ranchStock(v),{title,detail}=W.farmSummary(r);
        return outcome(title,detail,`<p><b>固定一对</b>　${r.base} × 2 = ${r.base*2} ¢<br>
          <b>额外个体</b>　每只 ${r.extra} ¢<br>另有四份小营养果，每份 ${r.fruit} ¢。</p>${distribution(r,false)}`);
      }
    }
  };
  const standing=choose('standing','下层区声望状态',[[0,'两者都没触发'],[1,'狗嫌人厌 · −80 或更低'],[2,'下层区传奇 · 100 或更高']],0);
  const reputation=v=>({...v,pillar:v.standing===2,avoided:v.standing===1});
  const jackFunds=choose('investment','博士投资进度',[[0,'未投资'],[1,'投资 I · 额外 100 ¢'],[2,'两级都开 · 额外 300 ¢']],0);
  const bayRows=(prefix='')=>data.jackson.bays.map((id,k)=>input(prefix?['nowStorage','nowMachine'][k]:['storage','machine'][k],
    (prefix||'日初')+' · '+(k?'机器区':'储藏区')+'扩建件数',0,0,999)).join('');
  const jacksonMarkup=choose('markup','博士加价 · 难度设置',Array.from({length:31},(_,n)=>{
    const val=n*5,mode=({0:'轻松',15:'普通',50:'困难',100:'挑战'})[val];
    return [val,(mode||'自定义')+' · '+val+'%'];
  }),15);
  const plus=n=>(n>0?'+':'')+n+'%';
  const linkDoctor=path=>'<a href="mechanics.html?id='+path+'#try">';
  const jacksonChoices=Object.keys(data.jackson.stock).map(k=>[k,items.get(k).name]).sort((a,b)=>a[1].localeCompare(b[1],'zh-CN'));
  const stockChecks={
    held:'备货前已持有这一款',parked:'同一本手册寄放在藏匿处',decoder:'已有密码解序器',printer:'已有 3D 打印机',
    water:'水资源交易',farmer:'退休农夫',rancher:'养殖',chemist:'退休化学家',dna:'植物基因',wine:'退休酿酒师',
    fish:'水产养殖',scrap:'报废机器拆解 I 或以上',exchange:'地下交易所准入资格',inspect:'辨别假货',
    skip:'跳过序章',reactor:'特性 · 简易反应堆',expert:'特性 · 专家',banned:'特性 · 被配给站拒之门外',
    large:'已有大背包',medium:'已有基础背包',small:'已有小背包',injector:'免疫宁已介绍',aug:'改造体已介绍',ended:'改造体剧情已结束',
    furnace:'教学成交后能找到熔炉'
  };
  function stockSetup(form){
    const e=form.elements,select=e.model,find=form.querySelector('[data-find-jackson]');
    const query=window.PSL.norm(find.value);
    if(find.dataset.applied!==query){
      const previous=select.value;
      const opts=query?window.PSL.findItems(query).filter(i=>Object.hasOwn(data.jackson.stock,i.id)).map(i=>[i.id,i.name]):jacksonChoices;
      select.innerHTML=opts.map(([k,label])=>opt(k,label)).join('');
      if(opts.some(([k])=>k===previous)&&(!query||!window.PSL.words.get(opts[0][0]).includes(query)))select.value=previous;
      find.dataset.applied=query;
    }
    const id=select.value,entry=data.jackson.stock[id],r=entry?.regular||{},kind=r.kind;
    if(form.dataset.stock&&form.dataset.stock!==id)e.held.checked=false;
    form.dataset.stock=id;
    const enabled=new Set(['model']);
    const show=(...names)=>names.forEach(k=>enabled.add(k));
    if(r.day||['bag','projection','moduleKit','advanced','basic'].includes(kind)||r.gate==='toolbox')show('day');
    if(r.held!=null||kind==='lamp'||id==='portable_water_purifier')show('held');
    if(['bag','basic','advanced','converter','moduleKit','storageKit','tank','chem','disk'].includes(kind)||
        ['printing','glass','fence','scrap'].includes(r.gate))show('investment');
    if(kind==='bag')show('large','medium','small');
    if(kind==='lamp')show('black');
    if(['chip','blank'].includes(kind))show('decoder');
    if(['basic','advanced'].includes(kind)&&id!=='node_medium'&&e.day.valueAsNumber<21)show('skip');
    if(entry?.lesson==='module'||entry?.lesson==='offer')show('difficulty');
    if(entry?.lesson==='furnace')show('furnace');
    const gates={fence:['start'],manual:['start','chemist','parked'],printing:['wine'],glass:['printer','wine'],toolbox:['skip'],
      genes:['rancher','dna'],livestock:['rancher','fish'],aug:['aug','ended'],stamps:['banned'],
      inspect:['expert','start','inspect'],exchange:['expert','start','exchange']};
    if(r.gate)show(...(gates[r.gate]||[r.gate]));
    for(const field of e)if(field.name)onlyWhen(field,enabled.has(field.name));
  }
  const stockForm={
    title:'查一件博士的货',
    note:'按备货前的情况填写。只算已进入对应货单的机会，来访和开店时间另查。磁带按曲目和品相单独算。',
    fields:'<label class="ls-lookup">找物品<input type="search" data-find-jackson maxlength="64" placeholder="名称、别名或 ID，如黄模组" autocomplete="off"></label>'+
      choose('model','想买的物品',jacksonChoices,'system_module_quality')+
      input('day','内部第几天',12,0,100000)+choose('investment','已完成的博士投资',[[0,'未投资'],[1,'投资 I'],[2,'两级都开']],0)+
      choose('start','开局身份',[[0,'其他开局'],[1,'销赃人'],[2,'化学家'],[3,'学徒'],[4,'一贫如洗']],0)+
      input('black','黑市声望',0,-100000,100000)+
      choose('difficulty','教学折扣 · 难度',[[0,'轻松 · 减 75%'],[1,'普通 · 减 75%'],[2,'困难 · 减 35%'],[3,'挑战 · 减 10%']],1)+
      Object.entries(stockChecks).map(([k,label])=>check(k,label)).join(''),
    setup:stockSetup,
    calc(v,form){
      const model=form.elements.model.value,L=window.PSL;
      if(!model){
        const tape=/磁带|卡带|cassette/i.test(form.querySelector('[data-find-jackson]').value);
        return outcome('没有匹配的物品',tape?'磁带要按品相查。':'这组只覆盖已核实的 113 种货。请换个关键词，或清空筛选。',tape?linkDoctor('tape-stock&amp;source=jackson')+'查博士的磁带</a>':'');
      }
      const r=W.jacksonStock({...v,model}),rule=data.jackson.stock[model];
      const p=r.regular,f=r.lesson;
      const separate=r.visit!==p;
      const line=(label,result)=>'<li><b>'+label+'</b><span>'+esc(W.jacksonLine(result))+'</span></li>';
      const retail=rule.regular?line(separate?'夜访 · 普通营业':'常规来店与夜访',p):'';
      const monday=rule.special?line('周一特供时',r.special):'';
      const lesson=f?'<li><b>'+(f.type==='module'?'模组教学':f.give?'教学赠品':'熔炉教学')+'</b><span>'+
        (f.give?f.count?'赠 '+f.count+' 件':'检查时没有熔炉，不赠送':f.price+' ¢ / 件 · 教学价')+'</span></li>':'';
      const distribution=p.max>p.min&&p.weights.length>2?'<p class="ls-muted">常规货单 · '+p.weights.map((w,n)=>w?n+' 件 '+number(w*100)+'%':'').filter(Boolean).join('，')+'</p>':'';
      const needMore=rule.regular&&!rule.special?'周一特供不含这件。':rule.special&&!rule.regular?'常规货单不含这件。':'';
      const links=[];
      if(W.factoryCode(model))links.push(['random-orders&amp;model='+encodeURIComponent(W.factoryCode(model))+
        '&amp;day='+v.day+'&amp;investment='+v.investment+'&amp;skip='+Number(!!v.skip),'查形状和词条概率']);
      if(reserve.models.includes(model))links.push(['crate-stock&amp;model='+model+'&amp;device='+Number(model==='desequencer'?v.held:v.decoder??false),'算追加货']);
      if(data.jackson.bays.includes(model))links.push(['jackson-visit&amp;model='+model,'查扩建推销']);
      if(rule.regular?.kind==='bag')links.push(['backpacks&amp;day='+v.day,'比较三种背包']);
      if(rule.special&&model!=='makeshift_reactor')links.push(['jackson-night','查夜间营业和加价']);
      const label=rule.regular?.kind==='basic'&&model!=='node_medium'||rule.regular?.kind==='advanced'?'随机形状 · 示例':
        model==='portable_water_purifier'?'二手预设':model==='energy_credit'?'常规满电示例':'';
      const image=L.viewOf(model,model==='portable_water_purifier'?'used':'base');
      return '<div class="ls-compare-icon">'+L.tile(image,44)+'<div>'+outcome(items.get(model).name,label)+'</div></div>'+
        '<ul class="ls-buyers">'+retail+monday+lesson+'</ul>'+distribution+
        '<p>'+esc(r.summary+needMore)+'</p>'+(r.detail?'<p>'+esc(r.detail)+'</p>':'')+
        (f?'<p>'+esc(f.rule+(f.give?'':' 此处未计其他价格修正。'))+'</p>':'')+
        '<div class="ls-quick">'+(form.closest('#qa-result')?'':L.stockLink(L.people.get('jackson'),model))+
        links.map(([url,title])=>linkDoctor(url)+title+'</a>').join('')+'</div>';
    }
  };
  const factoryNames=data.randomOrders.order.map(k=>[k,W.fxNames[k]]);
  const randomForm={
    title:'出厂词条与属性',
    note:'先选想找的形状和完整词条。第二条留空表示只要一条。按初始等级计算，不计改写、邻接、挂载位置、损坏和行情。',
    fields:choose('model','随机款和形状',[...shapeChoices.filter(([k])=>W.factoryCode(k.split(':')[0])),['node_medium','随机节点 · 中型']],'system_module_quality:base')+
      choose('first','第一条',[['','无词条'],...factoryNames],'')+
      choose('second','第二条',[['','只要一条'],...factoryNames],'')+
      '<button type="button" class="ls-button" data-reverse-order>互换两条</button>'+
      input('uses','运行效果触发次数',0,0,100000)+
      input('day','内部第几天',21,0,100000)+check('skip','已跳过序章')+
      choose('investment','博士常规货单',[[0,'未投资'],[1,'投资 I'],[2,'两级都开']],0),
    setup(form){
      const e=form.elements,node=e.model.value==='node_medium',swap=form.querySelector('[data-reverse-order]');
      if(node)e.first.value='';
      if(!e.first.value)e.second.value='';
      onlyWhen(e.first,!node);
      onlyWhen(e.second,!!e.first.value);
      swap.hidden=!e.second.value;
      swap.onclick=()=>{
        [e.first.value,e.second.value]=[e.second.value,e.first.value];
        e.first.dispatchEvent(new Event('input',{bubbles:true}));
      };
      onlyWhen(e.uses,[e.first.value,e.second.value].some(k=>/LEARNING_ALGORITHM|DEGRADING|OVERVOLTED/.test(k)));
      onlyWhen(e.day,!node);
      onlyWhen(e.skip,!node&&e.day.valueAsNumber<21);
    },
    calc(v,form){
      const e=form.elements,L=window.PSL,pc=W.rollPct;
      const r=W.randomOrder({...v,model:e.model.value,first:e.first.value,second:e.second.value});
      const {id,shape,label,node,weight}=r.piece;
      const row=(name,value)=>'<li><b>'+esc(name)+'</b><span>'+esc(value)+'</span></li>';
      const axes=values=>values.map(n=>n>0?'+'+n:n).join(' / ');
      const visual=L.viewOf(id,shape);
      const head='<div class="ls-compare-icon">'+L.tile(visual,52)+'<div>'+outcome(visual.name+(node?'':' · '+label),r.label)+'</div></div>';
      const market='<h4>博士一单至少出一件所选款</h4><ul class="ls-buyers">'+row('常规货单',pc(r.regular))+row('周一特供',pc(r.special))+'</ul>'+
        '<p class="ls-muted">按每件独立抽取估算。特供按已开启且进入该货单计算。未计来访、摆放空间和教学。</p>';
      const quick='<div class="ls-quick">'+L.pictureLink(visual)+
        linkDoctor('jackson-stock&amp;model='+id+'&amp;day='+r.day+'&amp;investment='+r.investment+'&amp;skip='+Number(r.skip))+'核对博士货单</a>'+
        (node?'<a href="mechanics.html?id=mounts">看相邻加成</a>':linkDoctor('module-fit&amp;module='+encodeURIComponent(r.model))+'看无词条摆法</a>')+'</div>';
      const counts='<p>'+r.byCount.map((n,i)=>i+' 条 '+pc(n/r.ways)).join('，')+'。</p>';
      if(r.reason)return head+outcome('抽不到这个组合 · 0%',r.reason)+
        (r.effective.length&&r.tags[0]!==r.tags[1]?'<p>实际只能留下第一条。第二条选「只要一条」可查这类结果。</p>':'')+counts+quick;
      let body=node?'<p>随机节点必带辅助节点。每项临时加成取相邻模组对应基础值之和的五分之一，向零截断。</p>':
        '<ul class="ls-buyers">'+row('这种形状',weight+'/101 · '+pc(weight/101))+
        row('所选词条与顺序',r.paths+'/'+r.ways+' · '+pc(r.exact))+row('单件两者同时满足',pc(r.p))+'</ul>';
      if(!node){
        const any=r.tags.length===1?r.totals.find(t=>t.key===r.tags[0]).any:0;
        body+=r.reverse?'<p>不限先后，只要这两条的概率为 '+pc(r.pair)+'。算上这种形状为 '+pc(2*r.p)+'。</p>':
          any?'<p>如果还接受另一条，只要含有'+esc(r.label)+'，不限位置和形状，概率为 '+pc(any/r.ways)+'。</p>':
          !r.available?'<p>第 21 天前，未跳过序章时不抽普通词条。</p>':'';
        body+='<h4>性能 / 效率 / 质量（%）</h4><ul class="ls-buyers">'+
          row('原始值',axes(r.raw))+r.steps.map(s=>row(W.fxNames[s.tag]+' 后',axes(s.stats))).join('')+
          (r.reverse?row('互换后出厂',axes(r.reverse.stats)):'')+
          (r.learn||r.degrade?row('触发 '+r.uses+' 次后',axes(r.after)):'')+'</ul>';
        if(r.asymmetric)body+='<p>换序后有差异。每次乘完就向零取整，第一条留下的整数会带到下一步。</p>';
        if(r.learn||r.degrade)body+='<p>'+esc((r.learn?'自学习逐项向上限增长。':'退化只扣正数。')+'第 '+r.duration+' 次后不再变化。')+'</p>';
        if(r.risk)body+='<p>每次触发有 10% 销毁风险。'+r.uses+' 次后存留率约 '+esc(pc(.9**r.uses))+'。属性按仍存留计算。</p>';
      }
      body+='<p>出厂基础价 '+r.price+' ¢'+(r.price===r.piece.price?'':'，加词条前为 '+r.piece.price+' ¢')+'。</p>';
      const more=node?'':'<details><summary>查看各词条出现率</summary><p>只看词条，忽略形状。含该条包括单独出现和两条中的任意位置。</p>'+
        counts+'<ul class="ls-buyers">'+r.totals.map(t=>row(W.fxNames[t.key],'仅它 '+pc(t.one/r.ways)+' · 含它 '+pc(t.any/r.ways))).join('')+'</ul></details>';
      return head+body+more+market+quick;
    }
  };
  const serviceFields=choose('serviceMode','清洁服务',[[2,'当晚使用'],[1,'已解锁，没使用'],[0,'未解锁']],2)+
    input('standing','黑市声望',0,-200,200,'any')+check('closed','交易所未开放');
  const cleaningForm={
    title:'算这一晚的清洁费',
    note:'输入内部日和黑市声望。按原版四种难度的当晚服务报价计算，不含其他服务。',
    fields:input('day','内部第几天',28,0,1000000)+serviceFields+check('friend','有「索耶的伙计」')+check('damaged','店铺遭到破坏'),
    calc(v){
      const r=W.janitorial(v);
      const sum='（'+r.fixed+' ＋ '+r.step+'）'+(r.blocked?'× 2':'')+' ＝ '+r.fee+' ¢';
      const details=v.serviceMode===0?'':'<p>当晚标价 '+sum+'。'+(v.friend&&!v.damaged?'特长免除平时清洁费。':
        '每满 '+(v.friend?5:10)+' 天增加 1 ¢。')+(r.blocked?'黑名单使价格翻倍。':'')+'</p>';
      return outcome(r.title,r.line,details+'<div class="ls-quick"><a href="mechanics.html?id=card-barter#try">试算换卡与换箱</a></div>');
    }
  };
  const barterFields=data.barters.offers.map(({key,name,price})=>{
    const count=(prefix,what,max)=>'<td><label><span class="ls-sr">'+name+what+'</span><input type="number" aria-label="'+name+what+
      '" name="'+prefix+key+'" value="'+(key==='med'&&prefix==='loose'?4:0)+'" min="0" max="'+max+'" step="1" inputmode="numeric" required></label></td>';
    return '<tr><th scope="row">'+name+' × '+price+'</th><td>'+(key==='cmd'?'常驻':
      '<label><input type="checkbox" name="deal'+key+'" aria-label="本期有'+name+'箱"'+(key==='med'?' checked':'')+'></label>')+'</td>'+
      count('loose','一次性卡张数',9999)+count('held','已存次数',99999)+'</tr>';
  }).join('');
  function readBarter(f){
    return Object.fromEntries([...f.elements].filter(e=>e.name&&!e.disabled).map(e=>
      [e.name,e.type==='checkbox'?e.checked:e.name==='difficulty'?e.value:Number(e.value)]));
  }
  function rewardGrid(r){
    if(!r.placed||!r.paid.length)return '';
    const L=window.PSL,width=r.width;
    const rect=({id,rect})=>{
      const [x,y,w,h]=rect;
      const obj=id==='gift'?null:L.viewOf(id,'base',{turn:w===4&&h===6?3:0});
      const name=obj?.name||'随机卡，类型待抽取';
      return '<span class="ls-barter-piece" data-arrival="'+id+'" title="'+esc(name)+'" style="left:'+x*16+'px;top:'+y*16+
        'px;width:'+w*16+'px;height:'+h*16+'px">'+(obj?L.sprite(obj,Math.max(...obj.sprite.slice(2))):'<b>?</b>')+'</span>';
    };
    const all=r.kept.map(pos=>({id:'hacked_blank_keycard',rect:pos})).concat(r.placed.result.filter(t=>t.rect));
    const summary=all.map(t=>(t.id==='gift'?'随机卡':items.get(t.id).name)+'在第 '+(t.rect[0]+1)+' 列、第 '+(t.rect[1]+1)+' 行').join('。');
    const can=L.viewOf('trashcan',r.placed.view);
    return '<div class="ls-barter-delivery"><div class="ls-crate-pane"><div class="ls-crate-map ls-barter-map" role="img" aria-label="'+
      esc(summary)+'" data-width="'+width+'" style="width:'+width*16+'px;height:160px">'+all.map(rect).join('')+'</div></div><div>'+
      L.tile(can,68)+'<b>清理并放回后 · '+r.placed.used+' / '+(width*10)+' 格</b>'+
      '<p>格位从左上角开始数。'+(r.kept.length?'已破解卡留在原位。':'')+
      (all.some(t=>t.id==='gift')?'问号表示尚未抽取类型的卡。':'')+'只算这四项兑换。</p></div></div>';
  }
  const barterForm={
    title:'今晚能换到哪些箱子',
    note:'只填放进垃圾桶的卡。勾选清单上本期出现的箱子。同一笔每晚只换一次，张数和已存次数可以凑。',
    fields:'<div class="ls-reserve ls-barter"><div class="ls-counter-top"><b>卡片与清单</b><button type="button" data-barter="none">清空卡片</button></div>'+
      '<table><thead><tr><th>所需</th><th>本期</th><th>一次性卡<br>张数</th><th>已存权限<br>次数</th></tr></thead><tbody>'+barterFields+'</tbody></table>'+
      '<div class="ls-quick"><button type="button" data-barter="hacked_blank_keycard">试试指挥次数先被扣</button>'+
      '<button type="button" data-barter="tight">试试两个箱子放不下</button></div>'+
      '<div class="ls-box-tools">'+check('big','垃圾桶已升级')+check('other','留有多张卡或其他占位')+
      check('emptyCard','留一张空的已破解卡')+'</div>'+
      '<div data-barter-position hidden><p>清理后留一张已破解卡。填这张卡左上角的位置，第一格是第 1 列、第 1 行。</p>'+
      '<div class="ls-box-fields">'+input('col','第几列',1,1,9)+input('row','第几行',1,1,9)+
      '<button type="button" data-barter-corner>移到左上角</button></div></div>'+
      '<details class="ls-fold"><summary>交易条件与声望</summary><div class="ls-inputs">'+serviceFields+
      difficultyFields+check('loud','有「大嘴巴」')+'</div></details></div>',
    setup(f){
      const e=f.elements,used=data.barters.offers.some(({key})=>+e['held'+key].value>0);
      onlyWhen(e.emptyCard,!e.other.checked&&!used);
      const withCard=!e.other.checked&&(used||e.emptyCard.checked);
      f.querySelector('[data-barter-position]').hidden=!withCard;
      e.col.max=e.big.checked?16:9;
      e.row.disabled=e.col.disabled=!withCard;
      if(!f.dataset.barterBound){
        f.dataset.barterBound='1';
        if(+e.standing.value||+e.serviceMode.value!==2||e.closed.checked||e.loud.checked||e.difficulty.value!=='normal')
          f.querySelector('details').open=true;
        f.addEventListener('click',event=>{
          const b=event.target.closest('button[data-barter],button[data-barter-corner]');
          if(!b)return;
          const example=b.dataset.barter;
          if(example){
            const clear=example==='none';
            if(!clear)f.reset();
            const init={emptyCard:false,col:1,row:1,...W.barterPreset(example)};
            for(const [key,x] of Object.entries(init)){
              if(clear&&key.startsWith('deal'))continue;
              if(e[key].type==='checkbox')e[key].checked=x;else e[key].value=x;
            }
          }else e.col.value=e.row.value=1;
          b.dispatchEvent(new Event('input',{bubbles:true}));
        });
      }
    },
    calc(_,f){
      const v=readBarter(f),r=W.barterNight(v),swaps=r.paid.map(t=>{
        const reward=t.id==='gift'?'随机卡 2 张':'<a href="mechanics.html?id=crates&amp;model='+t.id+'#try">'+t.name+' · 查内容</a>';
        return '<li data-trade="'+t.key+'"><div><b>'+reward+'</b><span>'+(t.wild?'第二轮':'第一轮')+'</span><small>扣 '+t.paidWith+'</small></div></li>';
      }).join('');
      const deficit=r.missing.map(t=>t.name+'箱还差 '+t.need+' 份').join('，');
      const left=r.rows.filter(t=>t.held>0).map(t=>t.name+' '+t.held+' 次').join('、');
      const note=r.service.can?(swaps?'':'请核对促销和数量。'):(r.service.applied?'仍然会清理普通物品。':'不清理桶内物品。');
      const rep=n=>String(+n.toFixed(7));
      return outcome(r.title,note)+[r.warning,r.risk].filter(Boolean).map(t=>'<p class="ls-barter-risk">'+esc(t)+'</p>').join('')+
        (swaps?'<ul class="ls-reserve-list">'+swaps+'</ul>':'')+(deficit?'<p>'+deficit+'，每份可用同型卡或符合条件的次数。</p>':'')+
        (left?'<p>卡上还剩 '+left+'。</p>':r.rows.some(t=>v['held'+t.key])?'<p>卡上填写的次数已用完，已破解卡本身保留。</p>':'')+
        rewardGrid(r)+(r.paid.some(t=>t.key==='cmd')?'<p>指挥奖励从治安、工程、医疗卡中独立抽两次，可重复。当晚不能再拿它们换箱。</p>':'')+
        (swaps?'<p>黑市声望 '+rep(v.standing)+' → '+rep(r.after)+'（增加 '+rep(r.gain)+'）。按成交笔数累计。'+(r.lost.length?'放不下的奖励也已计入。':'')+'</p>':'')+
        '<div class="ls-quick"><a href="mechanics.html?id=exchange#try">清洁费与交易条件</a><a href="items.html?id=hacked_blank_keycard">已破解卡</a></div>';
    }
  };
  const reserve=data.jackson.reserve,chipTypes=Object.entries(reserve.types);
  const shortBox={eng_box:'工程箱',med_box:'医疗箱',sec_box:'治安箱',evidence_box:'物证柜',service_box:'后勤箱'};
  const boxFields=Object.keys(shortBox).map(k=>'<label><span>'+window.PSL.tile(items.get(k),38)+shortBox[k]+'</span>'+
    '<input type="number" name="'+W.boxField(k)+'" min="0" max="9999" required step="1" inputmode="numeric" value="0"></label>').join('');
  const reserveForm={
    title:'算博士额外带什么',
    note:'按备货前的物品填写，只计归你所有、还没开的箱子。初始值是示例。普通来店和普通夜访用同一套补货规则。',
    fields:'<div class="ls-reserve"><div class="ls-counter-top"><b>仍上锁的箱子</b><button type="button" data-reserve-reset>全部清零</button></div>'+
      '<div class="ls-box-fields">'+boxFields+'</div>'+
      '<div class="ls-box-tools">'+input('blanks','手里的普通空白卡 · 张',0,0,9999)+check('device','已有密码解序器')+'</div>'+
      check('parts','另有报废机器内的刷卡锁')+
      '<div data-slots hidden><p>只填机器里已出现且仍上锁的部件数，按实际类型分开填。不要填机器总台数。</p>'+
      '<div class="ls-box-fields">'+chipTypes.map(([k,name])=>input('slot'+k,name,0,0,9999)).join('')+'</div></div>'+
      '<p><b>已有的卡和芯片</b>　同类有一张就勾选。「已破解」只勾仍有该类次数的权限。</p>'+
      '<table><thead><tr><th>类型</th><th>一次性卡</th><th>已破解</th><th>芯片</th></tr></thead><tbody>'+
      chipTypes.map(([k,name])=>'<tr><th scope="row">'+name+'</th>'+[['card','一次性卡'],['uses','已破解卡仍有次数'],['chip','芯片']].map(([prefix,label])=>
        '<td><label><input type="checkbox" aria-label="'+name+label+'" name="'+prefix+k+'"></label></td>').join('')+'</tr>').join('')+
      '</tbody></table></div>',
    setup(form){
      const group=form.querySelector('[data-slots]'),parts=form.elements.parts.checked;
      group.hidden=!parts;
      for(const field of group.querySelectorAll('input'))field.disabled=!parts;
      const clear=form.querySelector('[data-reserve-reset]');
      if(!clear.dataset.bound){
        clear.dataset.bound='1';
        clear.addEventListener('click',()=>{
          for(const field of form.elements)if(field.name){
            if(field.type==='checkbox')field.checked=false;else field.value=0;
          }
          clear.dispatchEvent(new Event('input',{bubbles:true}));
        });
      }
    },
    calc(v){
      const L=window.PSL,r=W.crateStock(v);
      const reasons=r.rows.filter(row=>row.n).map(row=>'<li><b>'+row.type+' × '+row.n+'</b><span>'+row.action+'</span></li>').join('');
      const detail=r.missing?'普通空白卡缺口为 '+r.missing+' 减去已有的 '+r.blanks+' 张，'+(r.extra.blank_keycard?'再补 '+r.extra.blank_keycard+' 张。':'不用再补。')+
        (r.device?'已有解序器，不另补。':'还没有解序器，另补 1 台。'):'';
      const note=r.parts?'报废机器的刷卡锁按实际类型合并计算。':'';
      const breakdown=r.goods.filter(row=>row.more||['blank_keycard','desequencer'].includes(row.model)||r.rows.find(t=>'crypto_module_'+t.key===row.model&&t.n)).map(row=>{
        const unit=row.model==='desequencer'?' 台':row.model==='blank_keycard'?' 张':' 枚';
        const normal=row.normal.min===row.normal.max?'固定 '+row.normal.min+unit:'抽 1'+unit+'（'+number(row.normal.chance)+'%）';
        const label=row.model.startsWith('crypto_module_')?reserve.types[row.model.slice(14)]+'芯片':row.model==='desequencer'?'解序器':'普通空白卡';
        return '<li data-addition="'+row.model+'">'+L.tile(items.get(row.model),38)+'<div><a href="items.html?id='+row.model+'">'+label+'</a>'+
          '<b>合计 '+row.min+(row.max!==row.min?'–'+row.max:'')+unit+'</b><small>补缺 '+row.more+unit+' · 常规'+normal+'</small></div></li>';
      }).join('');
      return outcome(r.title,r.line)+'<ul class="ls-buyers">'+reasons+'</ul>'+(detail?'<p>'+detail+'</p>':'')+
        '<h4>常规货单合计</h4><ul class="ls-reserve-list">'+breakdown+'</ul>'+
        '<p>只列解序器、普通空白卡和涉及的芯片。普通抽取和追加可以同时出现。周一特供另算，五种芯片各 1 枚，没有普通空白卡和解序器。</p>'+
        '<p>'+note+'盘点不消耗次数。封在箱内但已归你的卡也能算入。看不清内容时，先按没卡算可能多补的上限。</p>'+
        '<div class="ls-quick">'+linkDoctor('jackson-stock&amp;model=desequencer')+'查博士的常规货单</a>'+linkDoctor('crates')+'查箱内抽取</a></div>';
    }
  };
  function readCounter(form){
    const e=form.elements,layout=e.layout.value,gift=+e.tier.value===2;
    const blocked=Object.hasOwn(W.counterExamples,layout)?W.counterExamples[layout]:layout.split(',').map(Number);
    return {supplier:e.supplier.value,tier:+e.tier.value,layout,blocked,share:!gift&&e.share.checked,distrust:e.supplier.value==='chem'&&e.distrust.checked,
      spent:gift||!e.spent.value?null:+e.spent.value,each:gift||!e.each.value?null:+e.each.value};
  }
  function setupCounter(form){
    const e=form.elements,box=form.querySelector('[data-counter]'),supplier=e.supplier.value;
    if(box.dataset.source&&box.dataset.source!==supplier){
      e.spent.value='';e.each.value='';e.share.checked=false;e.distrust.checked=false;
    }
    box.dataset.source=supplier;
    const s=data.delivery[supplier],gift=+e.tier.value===2;
    onlyWhen(e.distrust,supplier==='chem');
    const denied=supplier==='chem'&&e.distrust.checked;
    for(const field of [e.share,e.spent,e.each])onlyWhen(field,!gift&&!denied);
    box.hidden=denied;
    if(denied){box.querySelectorAll('.ls-shipment').forEach(icon=>icon.remove());return;}
    e.each.placeholder='默认 '+s.price+' ¢ / '+s.unit;
    e.spent.placeholder='未知留空';
    const grid=box.querySelector('[data-cells]'),buttons=[...grid.querySelectorAll('button')];
    if(!box.dataset.ready){
      box.dataset.ready='1';
      function focus(i){
        for(const b of buttons)b.tabIndex=-1;
        buttons[i].tabIndex=0;
      }
      grid.addEventListener('keydown',evt=>{
        const i=buttons.indexOf(evt.target);
        if(i<0)return;
        const at={ArrowLeft:i-1,ArrowRight:i+1,ArrowDown:i+18,ArrowUp:i-18,Home:i-i%18,End:i-i%18+17}[evt.key];
        if(at==null)return;
        evt.preventDefault();
        if(buttons[at]){focus(at);buttons[at].focus();}
      });
      box.addEventListener('click',evt=>{
        const btn=evt.target.closest('button');
        if(!btn)return;
        if(btn.hasAttribute('data-zoom')){
          const large=grid.classList.toggle('ls-cells-large');
          btn.textContent=large?'查看全柜':'放大标记';
          btn.setAttribute('aria-pressed',String(large));
          return;
        }
        const i=buttons.indexOf(btn);
        if(i>=0){
          focus(i);
          const used=new Set(readCounter(form).blocked);
          if(used.has(i))used.delete(i);else used.add(i);
          e.layout.value=used.size?[...used].join(','):'empty';
        }else if(btn.dataset.layout)e.layout.value=btn.dataset.layout;
        else return;
        e.layout.dispatchEvent(new Event('input',{bubbles:true}));
      });
    }
    const {blocked,tier}=readCounter(form),goods=W.counterSlots(s.id,s.count[tier],blocked),labels=[];
    for(const icon of grid.querySelectorAll('.ls-shipment'))icon.remove();
    const item=window.PSL.viewOf(s.id==='beerCase'?'full_beer':s.id);
    goods.forEach((slot,index)=>{
      const [x,y,w,h]=slot;
      for(const n of W.occupiedCells([slot]))labels[n]=index+1;
      const face=w===item.shape[0].length?item:{...item,turn:3};
      grid.insertAdjacentHTML('beforeend',`<span class="ls-shipment" aria-hidden="true" style="grid-area:${y+1} / ${x+1} / span ${h} / span ${w}"><span>${window.PSL.sprite(face,16*Math.max(w,h))}</span></span>`);
    });
    buttons.forEach((btn,i)=>{
      const own=blocked.includes(i),n=labels[i],text=own?'×':'';
      btn.textContent=text;
      btn.setAttribute('aria-pressed',String(own));
      const position='第 '+(1+Math.floor(i/18))+' 行第 '+(1+i%18)+' 列';
      btn.setAttribute('aria-label',position+'，'+(own?'自有物品占位':n?'第 '+n+' '+s.unit+'送货':'空格'));
      btn.className=own?'ls-blocked':n?n%2?'ls-fill-odd':'ls-fill-even':'';
    });
    box.querySelector('[data-count]').textContent='自有占 '+blocked.length+' 格 · 可放 '+goods.length+' / '+s.count[tier]+' '+s.unit;
    for(const b of box.querySelectorAll('button[data-layout]'))b.setAttribute('aria-pressed',String(b.dataset.layout===e.layout.value));
  }
  const counterFields=`<div class="ls-counter" data-counter>
    <input name="layout" type="hidden" value="empty">
    <div class="ls-counter-top"><b>普通前柜 · 18×4</b><span data-count></span></div>
    <p>点格子标记或取消自有占位。× 是自有物品，图案是预计摆出的新货。</p>
    <div class="ls-quick">
      <button type="button" data-layout="empty">空柜</button>
      <button type="button" data-layout="half">示例 · 已放 9 件 4×1</button>
      <button type="button" data-layout="full">满柜</button>
      <button type="button" data-zoom aria-pressed="false">放大标记</button>
    </div>
    <div class="ls-counter-scroll"><div data-cells role="group" aria-label="标记已有占位，可用方向键移动和空格切换">
      ${Array.from({length:72},(_,i)=>'<button type="button" tabindex="'+(i?-1:0)+'"></button>').join('')}
    </div></div>
    <small>按放货前的前柜摆法估算。放大后可向左右滚动。</small>
  </div>`;
  const deliveryLab={
    title:'到柜数量与实付款',note:'按已接到的订单试算，默认空柜。金额可留空，单价默认用初始值。',
    fields:choose('supplier','供货商',Object.entries(data.delivery).map(([k,s])=>[k,s.name]),'pharma')+
      choose('tier','送货类型',[[0,'小单'],[1,'大单'],[2,'首次赠样']],1)+
      check('distrust','放货时黑市声望 ≤ −40')+check('share','已开通这家股东升级')+input('spent','此前累计 ¢','',0,1000000000).replace(' required','')+
      input('each','折前单价 ¢','',0,500000).replace(' required','')+counterFields,
    setup:setupCounter,
    calc:(_,f)=>{
      const v=readCounter(f),r=W.delivery(v),it=window.PSL.viewOf(r.view);
      const link=window.PSL.pictureLink(it)+'　'+personLink(r.person);
      if(r.denied)return outcome(r.line,r.detail,'<p>查这次来访　'+personLink(r.person)+'</p>');
      const progress=r.gift?'赠品不计进度。供货商人脉开局会跳过赠样。':
        '大单门槛 '+r.unlock+' ¢。'+(r.left===null?'填此前累计可看还差多少。':!r.left?'已达门槛。':
          r.large?'此前还差 '+r.left+' ¢，不能选大单。以上仅预演。':
          '整单买完'+(r.after?'还差 '+r.after+' ¢。':'达到门槛。'));
      const bill=r.gift?'':`<p>每${r.unit}折前 ${r.value} ¢，优惠 ${r.pct}%。${r.first?'首批 '+r.bill.total+' − '+r.bill.saved+' ＝ '+r.bill.due+' ¢。':''}每${r.unit}进度加 ${r.price} ¢。</p>`;
      const more=`<p>第 ${r.step} 句主对话结束放货。${esc(r.order)}${r.held?'先结束主对话再看库存页，腾空前柜后再买余货。':''}</p>
        ${bill}<p>${progress}</p><p>${link}</p>`;
      return outcome(r.line,r.detail,more);
    }
  };
  const referralModel=key=>choose('model','想找的货',W.referralLines[key][1].map(id=>[id,items.get(id).name]),W.referralLines[key][1][0]);
  const sellerDay=day=>input('day','内部第几天',day,1,1000000);
  const sellerCut=input('cut','本次整批优惠（%）',15,15,25);
  const sellerRep=standing=>input('standing','下层区声望',standing,-200,200);
  const lotNote='按全部放下、未议价、没有其他改价试算。只看本次来访的货，不计算其他卖家。';
  const lotRows=r=>`<dl class="ls-arrivals">${r.rows.map(t=>`<div><dt>${chance(t.chance*100)}</dt><dd>
    ${Object.entries(t.counts).map(([k,n])=>`<span${k===r.model?' class="ls-target-stock"':''}>${esc(items.get(k).name)} × ${n}</span>`).join(' ＋ ')}
    <small>${t.total} ¢ → ${t.due} ¢</small></dd></div>`).join('')}</dl>`;
  const lotTarget=r=>{
    const p=r.rows.reduce((s,t)=>s+(t.counts[r.model]?t.chance:0),0);
    return items.get(r.model).name+' · 上柜尝试率 '+chance(100*p);
  };
  const foodOrder=data.trade.goods.slice().sort((a,b)=>Number(data.foodTrade.eligible.includes(b))-Number(data.foodTrade.eligible.includes(a))||
    items.get(a).name.localeCompare(items.get(b).name,'zh-CN'));
  function foodSetup(f){
    const L=window.PSL,e=f.elements,find=f.querySelector('[data-search-food]'),q=L.norm(find.value);
    if(find.dataset.applied!==q){
      const prev=e.model.value;
      const names=q?L.findItems(q).map(i=>i.id).filter(k=>W.tradeGoods.has(k)):foodOrder;
      if(q&&/食用帽菇|中和/.test(q)&&!names.includes('dream_cap'))names.unshift('dream_cap');
      e.model.innerHTML=L.unique(names).map(k=>opt(k,items.get(k).name)).join('');
      if(names.includes(prev)&&(!q||!L.words.get(names[0]).includes(q)))e.model.value=prev;
      find.dataset.applied=q;
    }
    const id=e.model.value,forms=data.foodTrade.forms[id];
    if(f.dataset.food!==id){
      const views=items.get(id)?.view?.states.filter(v=>v.key==='base'||forms&&Object.hasOwn(forms,v.key))||[];
      const initial=f.dataset.food==null?e.variant.value:'';
      e.variant.innerHTML=views.map(v=>opt(v.key,v.label)).join('');
      if(views.some(v=>v.key===initial))e.variant.value=initial;
      f.dataset.food=id;
    }
    onlyWhen(e.variant,!!forms);
  }
  const rentMode=choose('mode','本局难度',[[0,'轻松'],[1,'普通'],[2,'困难'],[3,'挑战']],1);
  const ownership=choose('ownership','店铺状态',[[0,'还在租店'],[1,'按揭中'],[2,'已付清']],0);
  const baseRent=input('base','当前租金基数（¢）',400,0,1000000);
  const displayVisit={
    title:'品味不凡这次有机会来吗？',
    note:'用开店前的状态算这一次额外排队，不含普通随机访客。声望显示为 0 时，先看「品味不凡」是否已亮。',
    fields:input('day','本次开店的内部日',14,1,1000000)+input('standing','上层区声望',0,-200,200,'any')+
      choose('ticks','开店前的冷却',[[0,'没有冷却'],[1,'剩 1 次 · 本次归零'],[2,'剩 2 次'],[3,'剩 3 次'],[4,'剩 4 次'],[5,'刚到过柜台 · 剩 5 次']],0)+
      choose('placement','展示柜最外层',[[0,'没有奢侈品或只放在容器里'],[1,'一件奢侈品'],[2,'两件及以上']],1)+
      choose('model','核对其中一件',data.displayVisit.goods.map(k=>[k,items.get(k).name]).sort((a,b)=>a[1].localeCompare(b[1],'zh-CN')),'bottled_water_premium')+
      check('skip','跳过序章'),
    setup(f){onlyWhen(f.elements.model,f.elements.placement.value!=='0');},
    calc(v,f){
      const r=W.displayVisit({...v,model:f.elements.model.value}),d=data.displayVisit;
      const quote=(pid,values)=>`<p>${personLink(pid)}　<span class="ls-counted">${values.map(number).join('–')} ¢</span></p>`;
      const links=`<p><a href="mechanics.html?id=budget&amp;client=${d.person}&amp;day=${v.day}#try">按加成算实际预算</a>`+
        (r.placement?`　<a href="mechanics.html?id=market&amp;client=${d.person}&amp;model=${r.model}&amp;day=${v.day}#try">带入验货</a>`:'')+'</p>';
      return outcome(r.title,r.detail,(r.placement?`<p>${window.PSL.pictureLink(items.get(r.model))}　直接摆在柜中可满足条件。</p>`:'')+
        '<p>同名访客 · 当天的初始预算</p>'+quote(d.person,r.base)+quote(d.other,r.ordinary)+links);
    }
  };
  const bloodVisit={
    title:'算血袋和剩余预算',
    note:'按这位拾荒客已到店、柜台有位置计算。买卖后可按实际金额重算。',
    fields:input('day','内部天数',25,1,1000000)+choose('actual','我向他买货',[[0,'按原价每袋 33 ¢'],[1,'按实际付款总额']],0)+
      input('bought','已买几袋',2,0,5)+input('paid','我实付（¢）',66)+input('spent','已从他手里收回（¢）',0)+input('due','想再卖给他（¢）',90),
    setup(f){const e=f.elements;onlyWhen(e.paid,e.actual.value==='1');onlyWhen(e.bought,e.actual.value==='0');},
    calc(v){
      const r=W.bloodVisit(v);
      return outcome(r.title,r.detail,`<p>${window.PSL.pictureLink(items.get('blood_bag'))}　整批没有折扣。</p><p>只看能否付足，还要通过食物或水的验货。${personLink('buyer-scavBlood')}</p>`);
    }
  };
  const waterBill={
    title:'查水贩货量和整批实付',
    note:'按到店且柜台有位置计算。未解锁选配给，已解锁选大瓶或桶。',
    fields:input('day','内部天数',20,1,1000000)+choose('model','这次想买',[
      ['water_ration','未解锁 · 标准配给'],['water_ration_small','未解锁 · 小配给'],
      ['large_bottled_water','已解锁 · 装水大瓶'],['water_jug','已解锁 · 装水的桶']],'water_ration_small')+
      choose('exact','数量条件',[[0,'至少'],[1,'正好']],0)+input('goal','目标件数',1,1,99)+choose('bill','整批结算',[[0,'只看货量'],[1,'已知未购货品总价']],0)+
      input('sum','剩余合计（¢）',75)+input('discount','整批优惠（%）',15,15,20),
    setup(f){const e=f.elements;for(const k of ['sum','discount'])onlyWhen(e[k],e.bill.value==='1');},
    calc(v,f){
      const r=W.waterBill({...v,model:f.elements.model.value});
      const line=r.byCount.map((p,i)=>p?i+' 件 '+W.rollPct(p):'').filter(Boolean).join('　');
      const bill=r.price?`<p><b>整批付 ${r.price.due} ¢</b>　按未购合计 ${r.price.total} ¢，省 ${r.price.saved} ¢。</p>`:'';
      const hint=r.unlocked?'装水容器按柜台实际报价结算，标签可能不实。':'标准包每包 30 ¢，小包每包 15 ¢。';
      return outcome(r.title,r.detail,`<p>${esc(line)}</p>${bill}<p>${window.PSL.stockLink(data.people.find(p=>p.id==='stock-CreateWaterSeller'),r.model)}　${hint}</p>`);
    }
  };
  const liVisit={
    title:'查李北文来访和交付日期',
    note:'选当前这次来访。日期用内部天数，预约日到期或逾期才检查，需剧情仍在继续。',
    fields:choose('stage','当前阶段',[[0,'尚未见面 · 抽取机会'],[1,'初见 · 整批买入'],[2,'回访 · 捐赠用品'],[3,'收尾 · 领取赠品']],2)+
      input('day','这次的内部天数',17,1,1000000)+choose('skip','序章',[[0,'正常开始'],[1,'跳过序章']],0)+
      input('age','本组抽取计数（天）',1,0,1000000)+input('pool','剩余人选（含李北文）',7,1,7)+
      choose('unavailable','抽取条件',[[0,'他在名单里，名额空闲'],[1,'今日已有同组来客'],[2,'已结案或特性阻止来访']],0)+
      input('left','剩余未买的支数',8,0,8)+input('common','捐赠普通用品（件）',1,0,999)+input('restricted','捐赠管制用品（件）',0,0,999),
    setup(form){
      const e=form.elements,s=+e.stage.value;
      onlyWhen(e.day,s!==3);
      for(const k of ['skip','age','pool','unavailable'])onlyWhen(e[k],s===0);
      onlyWhen(e.left,s===1);
      for(const k of ['common','restricted'])onlyWhen(e[k],s===2);
    },
    calc(v){
      const r=W.liVisit(v);
      const ids=[[],['pink_alt_injector'],['common_chemical','restricted_chemical'],['handnote','pink_alt_injector']][v.stage];
      const hint=['计数是这组来客的抽取计数，和内部天数分开。每次成功排入这一组会重置。','已买走的部分不参与这次整批结算。','捐赠要用未拆开的用品。至少交一件就能推进。','配方与一般手写便签共用一张图。'][v.stage];
      return outcome(r.title,r.detail,`<p>${esc(hint)}</p><div class="ls-quick">${ids.map(k=>window.PSL.pictureLink(items.get(k))).join('')}</div>`);
    }
  };
  const shadyFarmer={
    title:'查来访日和摆货数量',
    note:'按下次实际来访且柜台空间足够计算。人脉未解锁时先看来访条件。',
    fields:choose('role','当前进度',[[0,'化学家开局'],[1,'其他开局 · 已解锁退休化学家'],[2,'其他开局 · 尚未解锁']],0)+
      input('day','内部天数',3,1,1000000)+input('standing','下层区声望',0,-200,200)+
      choose('model','想买的东西',data.farmerVisits.goods.map(k=>[k,items.get(k).name]),'dream_cap')+
      choose('size','梦帽菇形态',[[0,'两种合计'],[1,'小份'],[2,'普通'],[3,'大份'],[4,'中和后的食用帽菇']],0)+
      choose('fruit','营养果大小',[[0,'普通'],[1,'小份'],[2,'大份'],[3,'巨大']],0)+
      input('goal','至少要几件',1,1,99),
    setup(form){
      const e=form.elements,ready=e.role.value!=='2';
      for(const k of ['goal','standing','model'])onlyWhen(e[k],ready);
      onlyWhen(e.size,ready&&e.model.value==='dream_cap');
      onlyWhen(e.fruit,ready&&e.model.value==='nutrifruit');
    },
    calc(v,form){
      const model=form.elements.model.value;
      const r=W.shadyFarmer({...v,model,size:v.fruit??v.size});
      if(!r.offered.length)return outcome(r.title,r.detail);
      const odds=r.p.map((p,i)=>p?i+' 件 '+W.rollPct(p):'').filter(Boolean).join('　');
      const cards=r.offered.map(s=>{
        const it=window.PSL.viewOf(model,s);
        return `<p>${it.variant?window.PSL.stockLink({stockState:{[model]:s}},model):window.PSL.pictureLink(it)}　每件 ${it.price} ¢</p>`;
      }).join('');
      return outcome(r.title,r.detail,`<p>${esc(odds)}</p>${cards}<p>按基础价列出，没有整批折扣。</p>`);
    }
  };
  function stockChoice(id,initial){
    const row=window.PSL.people.get(id),groups=Object.values(row.offers).find(r=>r.groups).groups;
    return '<label class="ls-stock-choice">目标商品<select name="model">'+groups.map(g=>
      `<optgroup label="${esc(g.label)}">${g.keys.map(k=>{
        const name=window.PSL.viewName(window.PSL.viewOf(row.stockViews?.[k]?.[0]||k));
        return opt(k,name).replace('<option ',k===initial?'<option selected ':'<option ');
      }).join('')}</optgroup>`).join('')+'</select></label>';
  }
  const thiefSupplyRegular={
    title:'这天有额外排队吗，普通小偷能带什么？',
    note:'只看普通带货。货物概率按已到店且能放下计算，物资箱里装什么另查。',
    fields:stockChoice('stock-CreateThief','scratcher_stack')+
      input('standing','黑市声望',0,-200,200,'any')+input('day','内部天数',15,1,1000000)+check('skip','不启用序章来客')+
      choose('check','判断补缺时的前柜',[[0,'从空柜推算'],[1,'无未购商品'],[2,'有未购商品']],0),
    setup(form){
      const e=form.elements;
      onlyWhen(e.check,data.thiefStock.fallback.includes(e.model.value));
    },
    calc(v,f){
      const r=W.regularThief({...v,story:!v.skip,model:f.elements.model.value});
      const extra=r.model==='scratcher_stack'?'<a href="questions.html?id=scratch-stack">拆开后幸运怎么算？</a>':
        Object.hasOwn(data.thiefStock.boxes,r.model)?`<a href="mechanics.html?id=crates&amp;model=${esc(r.model)}#try">接着查箱内商品</a>`:
        r.model.startsWith('system_module_')?`<a href="mechanics.html?id=random-orders&amp;model=${esc(r.model)}%3Abase#try">查随机形状和词条</a>`:'';
      return outcome(r.title,r.detail,`<div class="ls-quick">${window.PSL.pictureLink(r.visual)}${extra}</div><p>${esc(r.when)}</p>`);
    }
  };
  const pettySupply={
    title:'扒手带够这件货的机会有多大？',
    note:'按扒手已到店、柜台放得下计算。额外排队机会单列，和抽货分开看。',
    fields:choose('bill','想查什么',[[0,'货单和概率'],[1,'未购商品整批价']],0)+
      stockChoice('stock-CreatePettyThief','cup_noodle')+
      input('standing','黑市声望',0,-200,200,'any')+check('wine','已解锁酿酒人脉')+
      choose('exact','查看范围',[[0,'至少有'],[1,'正好有']],0)+input('goal','目标件数',1,1,99)+input('sum','柜台未购总价（¢）',86),
    setup(form){
      const e=form.elements,lot=e.bill.value==='1';
      for(const k of ['model','standing','exact','goal'])onlyWhen(e[k],!lot);
      onlyWhen(e.wine,!lot&&!!data.pettyStock[e.model.value]?.wine);
      onlyWhen(e.sum,lot);
    },
    calc(v,f){
      const r=W.pettySupply({...v,model:f.elements.model.value});
      if(r.price)return outcome('整批再付 '+number(r.price.due)+' ¢','未购合计 '+number(r.price.total)+' ¢，优惠 10%，舍去优惠额的小数后省 '+number(r.price.saved)+' ¢。');
      const odds=r.byCount.map((p,n)=>p>0?`<span class="ls-counted">${n} 件 ${esc(W.rollPct(p))}</span>`:'').filter(Boolean).join('　');
      const note=r.extra?'已达到「销赃信誉」，每天另有 20% 排队机会。':'声望达到 40 才有额外的 20% 排队机会。';
      const label=r.visual.preset?.detail||(r.model==='water_filter'?'初始耐久 400。':'');
      return outcome(r.title,r.detail,`<p>${window.PSL.pictureLink(r.visual)}</p>${label?'<p>'+esc(label)+'</p>':''}<p>${odds}</p><p>${esc(note)}</p>`);
    }
  };
  function packedFood(juan){
    const models=juan?data.foodRoutes.juan:Object.keys(data.foodRoutes.thief);
    return {
      title:juan?'这天胡安可能带几件？':'食物窃贼能带够吗？',
      note:'按这位来客已经到店计算，先看摆货尝试。柜台空间不足会减少实见件数。',
      fields:choose('bill','想查什么',[[0,'货量和概率'],[1,'未购商品整批价']],0)+
        choose('model','目标食品',models.map(k=>[k,items.get(k).name]),juan?models[0]:'nutrifruit')+
        input('goal','至少需要几件',1,1,99)+
        (juan?input('day','内部天数',17,1,1000000)+choose('seen','来访前的进度',[[0,'已见过，仍可来访'],[1,'还没见过'],[2,'这条来访已关闭']],0)+check('skip','跳过序章'):
          input('standing','黑市声望',0,-200,200)+input('discount','这次整批优惠（%）',15,15,20))+
        input('sum','柜台未购总价（¢）',juan?55:12),
      setup(form){
        const e=form.elements,lot=e.bill.value==='1';
        for(const k of ['model','goal',...(juan?['day','seen','skip']:['standing'])])onlyWhen(e[k],!lot);
        onlyWhen(e.sum,lot);
        if(!juan)onlyWhen(e.discount,lot);
      },
      calc(v,form){
        const r=W.foodSupply(juan,{...v,model:form.elements.model.value,met:v.seen!==1,closed:v.seen===2});
        if(r.price){
          const {total,due,saved}=r.price;
          return outcome(total?'整批再付 '+number(due)+' ¢':'未购合计为 0 ¢',
            number(total)+' ¢ × '+r.cut+'% 优惠，舍去优惠额的小数后省 '+number(saved)+' ¢。已经买下的货请先从合计中去掉。');
        }
        const path=(juan?'thief-food':'juan-food')+'&amp;model='+encodeURIComponent(r.model)+'#try';
        const compare=data.foodRoutes.juan.includes(r.model)?`<p><a href="mechanics.html?id=${path}">换成${juan?'食物窃贼':'胡安'}，看同一件食品 →</a></p>`:'';
        const odds=r.byCount.map((p,n)=>p>0?n+' 件 '+W.rollPct(p):'').filter(Boolean).join('　');
        const visit=juan?r.calendar.note+(v.seen===2?'':r.calendar.eligible?'当天还可能走随机名单。':'当天还没开放随机名单。'):
          '黑市声望使每次机会变为基础值的 '+r.mult+' 倍。';
        return outcome(r.title,r.detail,`<p>${esc(odds)}</p><p>${esc(visit)}</p>${compare}`);
      }
    };
  }
  const boardPromotion={
    title:'哪天晋级，换哪张证书？',
    note:'填这一级进度达标的那一天，按每次到期都见到委员会计算。专家的入会加价不影响晋级费。',
    fields:choose('rank','当前职级',chart.ranks.map((r,i)=>[i,r.name]),0)+rentMode+
      input('day','第几天达到进度门槛',33,1,1000000)+input('delay','之前暂缓过几次',0,0,10000)+
      input('cash','到访时现金（¢）',150)+choose('choice','这次选择',[[0,'接受晋级'],[1,'暂缓'],[2,'永久拒绝']],0)+
      choose('book','新解锁的那本指南',[[0,'还没有'],[1,'店内已有自有指南'],[2,'店内有别人的同名指南'],[3,'只有雇员处有']],0),
    setup(form){
      const e=form.elements;
      for(const k of ['mode','day','delay','cash','choice'])onlyWhen(e[k],+e.rank.value<3);
      onlyWhen(e.book,+e.rank.value<2&&e.choice.value==='0');
    },
    calc(v){
      const r=W.boardPromotion(v);
      if(r.max)return outcome(r.title,r.detail,'<p><a href="mechanics.html?id=certificate&amp;rank=3#try">查开店补证 →</a></p>');
      const items=[r.cert,r.guide].filter(Boolean).map(k=>window.PSL.itemLink(k));
      return outcome(r.title,r.detail,
        (items.length?`<p>${items.join('、')}，各 1 件。</p>`:'')+`<p>${esc(r.note)}</p>`+
        (r.cert?`<p><a href="mechanics.html?id=certificate&amp;rank=${v.rank}#try">按旧证位置查新证去向 →</a></p>`:''));
    }
  };
  const certZones=data.boardRanks.order.map((k,i)=>[i+1,data.boardRanks.labels[k]]).filter(([id])=>![7,8,9,10].includes(id));
  const certPlacement={
    title:'开店会补证吗？晋级时先往哪放？',
    note:'按已入会计算。两行分别看开店与晋级，不把开店后新发的证书再计入旧证。这里比较常见位置，不能保证最终落位。',
    fields:choose('rank','当前职级',chart.ranks.map((r,i)=>[i,r.name]),0)+
      choose('zone','第一张证书位置',[[0,'没找到'],...certZones],0)+
      check('foreign','这张不归我所有')+
      choose('other','另一张自有证书位置',[[0,'没有第二张'],...certZones],0),
    setup(form){onlyWhen(form.elements.foreign,form.elements.zone.value!=='0');},
    calc(v){
      const r=W.certPlacement(v);
      const swap=r.next?`<p><b>若现在晋级</b>　回收 ${r.owned} 张自有旧证。${window.PSL.itemLink(r.next)}先尝试放在${esc(r.where)}。</p>`:
        '<p>已到最高职级，没有下一级换证。</p>';
      return outcome(r.title,r.detail,(r.morning?`<p>补发 ${window.PSL.itemLink(r.morning)}</p>`:'')+swap);
    }
  };
  const boardVisits={
    title:'今天入会，还是再等一周？',
    note:'从首次邀请起按每天开店计算。只统计营业时选过的“稍后再来”，不包括拒绝或晋级。',
    fields:rentMode+choose('profession','开局',[[0,'学徒'],[1,'一贫如洗'],[2,'其他开局']],0)+
      check('expert','有「专家」特质')+check('skip','跳过序章')+
      input('postponed','之前推迟过几次',0,0,10000)+input('cash','目前现金（¢）',85)+
      choose('choice','这次选择',[[0,'加入鉴定委员会'],[1,'稍后再来'],[2,'直接拒绝']],0),
    calc(v){
      const r=W.boardVisits(v);
      const reason=r.triple?'「专家」使会费变成基准的 3 倍。':v.expert?'本开局不加收专家费用。':'按原版难度基准收费。';
      return outcome(r.title,r.detail,`<p>本次会费 ${r.fee} ¢。${reason}</p>`+
        (r.join?`<p>${r.goods.map(k=>window.PSL.itemLink(k)).join('、')}，各 1 件。</p>`:'')+
        (r.lesson?'<p>第 9 天安排教学委托。两只仿生机械手属于委托人，不计入会物品。</p>':'<p>这条路径不会触发第 9 天的教学委托。</p>'));
    }
  };
  const businessPermit={
    title:'哪天能办营业许可证？',note:'按四档原版费用计算。只比较官员来访时的现金，提醒当天不能办证。',
    fields:rentMode+input('day','内部天数',38,1,1000000)+input('cash','现金（¢）',1500)+
      check('issued','已办营业许可')+input('carry','上次交货后的余额（¢）',0,-10000000),
    setup(form){
      const e=form.elements;
      for(const k of ['cash','mode'])onlyWhen(e[k],!e.issued.checked);
      onlyWhen(e.carry,!e.issued.checked&&+e.day.value>=45&&+e.day.value%7===3);
    },
    calc(v){
      const r=W.businessPermit(v);
      if(v.issued)return outcome(r.title,'检查办证记录，不要求把许可证摆出来。');
      const info='办证费 '+number(r.fee)+' ¢。'+(!r.today?'若仍没办证，第 '+r.date+' 天再检查。':
        r.ready?'选择购买后，官员开始回复时扣款并交证。':'首次可选暂不购买，本周不办，下周再检查。');
      return outcome(r.title,info,
        (r.add?`<p>本次交货要求增加 ${number(r.add)} ¢。加上前次余额，最低取 10 ¢，合计 ${number(r.amount)} ¢。这是另一条选择，给足货物也只管本周。</p>`:'')+
        (r.ready?`<p><a href="mechanics.html?id=lou-first&amp;purchased=${v.day}&amp;day=${r.eligible}#try">第 ${r.eligible} 天起，查卢的首次来访 →</a></p>`:''));
    }
  };
  const louFirst={
    title:'今天早晨会安排卢初次来访吗？',
    note:'按已办证、未见过且此前没排过初遇计算。现金填早晨安排来客时的余额。当天有其他来客也可能影响顺序。',
    fields:input('purchased','第几天买的证',38,1,1000000)+input('day','检查第几天',39,1,1000000)+
      input('cash','早晨现金（¢）',74)+ownership+input('rent','当期租金（¢）',400,0,1000000)+
      input('debt','旧欠款（¢）',0,0,1000000)+input('weekly','每期周供（¢）',930,1,1000000)+
      check('met','已经与卢开始过初遇对话')+check('closed','这条来访已关闭'),
    setup(form){
      const e=form.elements,due=+e.day.value%7===0;
      for(const k of ['rent','debt'])onlyWhen(e[k],due&&e.ownership.value==='0');
      onlyWhen(e.weekly,due&&e.ownership.value==='1');
    },
    calc(v){
      const r=W.louFirst(v);
      return outcome(r.title,r.reason,v.met||v.closed?'':
        `<p>第 ${r.eligible} 天起检查。${r.due?'本次到期 '+number(r.amount)+' ¢。':''}此前都没排到，最迟第 ${r.deadline} 天满足日期条件。</p>`);
    }
  };
  const propertyVisits={
    title:'今天能谈按揭、买断或拿到房契吗？',
    note:'按游戏内部天数算。在租时分别填安排来访和对话时的现金。已办按揭请按自己的贷款记录填写。',
    fields:ownership+input('day','内部天数',7,1,1000000)+rentMode+
      choose('phase','高利贷者的对话',[[0,'还没完成首次介绍'],[1,'已介绍，没明确拒绝'],[2,'已明确拒绝贷款']],1)+
      input('cash','排客时的现金（¢）',4000)+input('weekly','每期周供（¢）',930,1,1000000)+
      input('left','剩余期数（含本周）',3,1,520)+input('wallet','对话时的现金（¢）',4000),
    setup(form){
      const e=form.elements;
      for(const k of ['mode','phase','cash'])onlyWhen(e[k],e.ownership.value==='0');
      for(const k of ['weekly','left'])onlyWhen(e[k],e.ownership.value==='1');
      onlyWhen(e.wallet,e.ownership.value!=='2');
    },
    calc(v){
      const r=W.propertyVisits(v);
      if(r.paid)return outcome(r.title,r.detail);
      if(r.repaying)return outcome(r.title,r.detail,
        `<p><b>一次还清 ${number(r.payoff)} ¢</b>，按 ${number(v.weekly)} ¢ × ${v.left} 期计算。${r.due&&r.canSettle?'高利贷者开始回复就扣款。等到第 4 句再看柜台中间。':''}</p>`);
      const t=r.terms;
      const buy=!r.due?'今天不收租。下次在第 '+r.next+' 天按当日店价检查。':
        r.canBuy?'现金够付全价。选买断就直接扣款，房东第 3 句回复时交房契。':'买断还差 '+number(t.price-v.wallet)+' ¢。';
      return outcome(r.title,r.detail,
        `<p><b>高利贷者</b>　首次介绍要 ${number(t.down)} ¢，之后收租日排提议要 ${number(r.minimum)} ¢。同意时需付 ${number(t.down)} ¢。${r.canSign?'签约后每周付 '+number(t.payment)+' ¢，共 '+t.weeks+' 期。':''}</p><p><b>房东</b>　今天店价 ${number(t.price)} ¢。${buy}</p>`);
    }
  };
  const landlordLot={
    title:'房东这批还剩多少没买？',
    note:'第 18 天原标价。勾掉没有摆上柜或已经买走的商品，整批只算余下的。',
    fields:data.landlord.goods.map((k,i)=>check('omit'+i,'去掉'+items.get(k).name+' · '+items.get(k).price+' ¢')).join(''),
    calc(v){
      const r=W.landlordLot(v);
      if(!r.goods.length)return outcome('没有未购商品','此时没有整批可买。');
      return outcome('剩 '+r.goods.length+' 件 · 整批付 '+r.due+' ¢',r.total+' ¢ 减去 '+r.saved+' ¢。优惠 10%，优惠额舍去小数。',
        `<div class="ls-quick">${r.goods.map(k=>window.PSL.itemLink(k)).join('')}</div>`);
    }
  };
  const rentCycle={
    title:'最近两个房租日各要留多少？',
    note:'填当前租金和以前欠下的总额。只在确实有宽限时选择延期。',
    fields:ownership+rentMode+input('day','内部天数',7,1,1000000)+baseRent+input('extra','旧欠款（¢）',0,0,1000000)+
      check('grace','本次可用房东宽限')+check('defer','这一次使用宽限'),
    setup(form){
      const e=form.elements;
      for(const key of ['mode','base','extra','grace'])e[key].disabled=e.ownership.value!=='0';
      e.defer.disabled=e.grace.disabled||!e.grace.checked;
      if(e.defer.disabled)e.defer.checked=false;
    },
    calc(v){
      const r=W.rentCycle(v);
      if(!r.rents)return outcome(r.summary,v.ownership===1?'下个还款检查日在第 '+r.date+' 天。':'第 18 天房东的批发安排另算。',
        '<p><a href="mechanics.html?id=property#try">查买断和按揭 →</a></p>');
      return outcome('第 '+r.date+' 天付 '+number(r.paid)+' ¢',
        '本次应付 '+number(v.base)+' + '+number(v.extra)+' = '+number(r.due)+' ¢。'+(v.defer?'使用宽限后整笔转为欠款。':'付清后欠款归零。'),
        `<p><b>第 ${r.date+7} 天应付 ${number(r.nextDue)} ¢</b></p><p>下周租金 ${number(r.next)} ¢，欠款 ${number(r.debt)} ¢。基数按 ${r.rate} 倍单精度增长，舍去小数。</p>`);
    }
  };
  const landlordVending={
    title:'今天能选哪台，接受后多交多少房租？',
    note:'按今天排客前的状态判断。提前看以后某一天时，填那次提议前的租金。',
    fields:input('day','内部天数',43,1,1000000)+ownership+
      choose('choice','这次打算选',[[0,'自动售货机'],[1,'自动售水机'],[2,'暂时拒绝'],[3,'明确拒绝，不再考虑']],0)+
      rentMode+baseRent+input('weeks','继续租几周',8,1,24)+check('machine','已有自动售货机')+
      check('water','已有自动售水机')+check('declined','之前已经明确拒绝'),
    calc(v){
      const r=W.landlordVending(v);
      const next=r.today?(r.next?'条件不变，下一次检查是第 '+r.next+' 天。':'之后没有新的设备提议。'):'';
      if(!r.accepted)return outcome(r.summary,r.today&&!r.offered?'可以改选尚未解锁的设备。'+next:next||'仅在第 43、57、71、85 天检查。');
      const msg='租金基数从 '+number(v.base)+' ¢ 变为 '+number(r.newBase)+' ¢。';
      if(v.ownership===1)return outcome(r.summary,msg+'按揭期间不交房租，周供另算。',`<p>${next}</p>`);
      const first=r.rows[0],last=r.rows.at(-1);
      return outcome(r.summary,msg,`<p><b>继续租 ${v.weeks} 周，共多交 ${number(r.diff)} ¢</b></p>
        <p>第 ${first.day} 天租金 ${number(first.changed)} ¢。${r.rows.length>1?'第 '+last.day+' 天租金 '+number(last.changed)+' ¢，若不安装则为 '+number(last.original)+' ¢。':''}</p>
        <p class="ls-muted">${next}按以后每期正常付款、期间不再加装计算，未扣设备收益。</p>`);
    }
  };
  const wildMode=kind=>choose('mode','本局难度',[[0,'轻松'],[1,'普通'],[2,'困难'],[3,'挑战'],[4,'自定义 · 允许'+kind],[5,'自定义 · 关闭'+kind]],1);
  const wildVisits={
    title:'今天会排哪条提醒？',
    note:'按今天开门排客前的记录检查。两种提醒单独计算，队列决定实际到店顺序。',
    fields:wildMode('提醒')+choose('stage','人脉进度',[[0,'已经听完介绍'],[1,'跳过序章'],[2,'尚未介绍']],0)+
      input('day','今天是第几天',12,1,1000000)+input('start','介绍人脉的那天',7,0,1000000)+
      input('before','此前累计未浏览次数',4,0,1000000)+
      check('called','已和 8376 开始电话对话')+check('shown','人脉提醒已排过')+check('hasCard','来访时仍找得到名片')+check('rock','「一贫如洗」开局'),
    setup(form){
      const e=form.elements;
      for(const k of ['start','called','shown'])e[k].disabled=e.stage.value!=='0';
    },
    calc(v){
      const r=W.wildVisits(v),bonus=data.wildVisits.bonus[v.mode];
      const gift=!r.phone?'升级提醒不会补名片。':r.send?'人脉提醒第 5 段结束时仍找不到，才尝试补送名片。':'能找到名片，这次人脉提醒不会补发。';
      return outcome(r.summary,r.call,(r.browse?`<p>${esc(r.browse)}</p>`:'')+
        `<p class="ls-muted">${esc(gift)}付清店铺的来访另行判断。</p>`+
        (v.stage===0&&bonus!=null?`<p class="ls-muted">首次介绍时按这个难度加 ${bonus} 点恩惠，提醒时不再加。</p>`:''));
    }
  };
  const wildHelp={
    title:'最近 8 次估值，够不够触发周转？',
    note:'从最早一次填到本次开门。填现金与计入物品的合计值，单位为 ¢。已填入示例。',
    fields:wildMode('周转')+check('busy','电话还没开通或不在常规状态')+check('given','已经安排过周转帮助')+check('rock','「一贫如洗」开局')+
      [100,99,98,97,96,95,95,95].map((n,i)=>input('value'+i,i===7?'本次估值':'第 '+(i+1)+' 次估值',n,-2147483648,2147483647)).join(''),
    calc(v){
      const values=Array.from({length:8},(_,i)=>v['value'+i]),r=W.wildHelp({...v,values});
      if(!r.enabled)return outcome(r.summary,'本次不会新增周转用的估值记录。');
      const desc='7 次变化中下降 '+r.drops+' 次，末次 '+number(values[7])+' ¢，'+(r.lower?'低于':'没有低于')+'首次 '+number(values[0])+' ¢。';
      return outcome(r.summary,desc,`<p>${r.trigger?'第 3 段对话结束时加 250 点恩惠，现金不变。':r.trend?'估值符合要求，电话状态仍不符合。':'需要至少下降 5 次，且末次低于首次。持平不计下降。'}</p>`);
    }
  };
  const lessonWater={
    title:'两瓶都标基础水，试纸能看出什么？',
    note:'预约卖家的一组实物样本。每瓶 750 mL，示例顺序与柜台左右位置无关。',
    fields:choose('step','查看步骤',[[0,'只看原标签'],[1,'各用一条试纸'],[2,'买下后修正虚标']],1)+
      choose('remaining','买之前还剩',[[2,'两瓶都没买'],[1,'只剩一瓶未买']],2),
    calc(v){
      const r=W.lessonWater(v),L=window.PSL,format=n=>(n/100).toFixed(2)+'%';
      const cards=r.bottles.map((b,i)=>{
        const {look,actual,label,value,mark,visible}=b,[,,w,h]=look.sample.sprite;
        const strip=L.tile(L.viewOf('water_test_strip',visible?String(actual):'base'),30);
        const test=visible?'测得 '+format(look.purity)+' · '+W.waterLabel(actual):'未检测';
        const shown=r.step===2?look.purity:mark;
        return `<div class="ls-mixture-result" data-lesson-bottle="${i}">
          <span class="ls-icon"><canvas width="${w}" height="${h}" style="width:${Math.min(4,72/Math.max(w,h))*w}px" aria-label="水瓶样本 ${i+1}"></canvas></span>
          <div><b>${W.waterLabel(label)} ${format(shown)} · ${value} ¢</b>
          <div class="ls-quick"><span class="ls-chip">${strip} ${test}</span></div>
          <p class="ls-muted">${!visible?'只看标签无法分辨。':label!==actual?'标签与实测不符，试纸不会自动改价。':!b.accepted?'已改标，预约买家不收幽灵水。':'标签相符，符合预约买家的水质要求。'}</p></div></div>`;
      }).join('');
      return outcome(r.step===2?'修正后 · 基础水 35 ¢，幽灵水 25 ¢':r.step===1?'两瓶中有一瓶虚标':'两瓶原标价都是 35 ¢',
        ['这次连标数都相同，试试逐瓶检测。','看试纸读数，低于 98.00% 的那瓶是幽灵水。','只有自有、非空、仍然虚标且尚未揭示的水瓶可以修正。'][r.step],
        cards+`<p><b>购买时整批付 ${r.due} ¢</b> · ${r.unit} × ${r.remaining} − ${r.saved} ¢</p>
          <p class="ls-muted">按未改价的剩余货品优惠 12%，优惠额舍去小数。${r.remaining===1?'不含已买那瓶的付款。':'修正后的标价不用于这笔计算。'}</p>`);
    },
    painted(output){
      data.waterLesson.forEach(({parts},i)=>{
        const canvas=output.querySelector(`[data-lesson-bottle="${i}"] canvas`);
        paintLiquid(canvas,W.waterLook('bottled_water',parts)).catch(()=>{if(canvas.isConnected)canvas.replaceWith('图像未载入');});
      });
    }
  };
  const foodTrade={
    title:'这件能和贫穷的拾荒客换吗？',
    note:'序章第 6 天和普通随机来访用同一张交换单。按当前状态判断，基础价值只供比较。',
    fields:'<label class="ls-lookup">筛选物品<input type="search" data-search-food placeholder="输入名称或编号" autocomplete="off"></label>'+
      choose('model','打算交出',foodOrder.map(k=>[k,items.get(k).name]),'nutrifruit')+
      choose('variant','当前状态',[...new Set(['base',...Object.values(data.foodTrade.forms).flatMap(v=>Object.keys(v))])].map(k=>[k,k]),'base')+
      choose('location','放在什么地方',[[0,'后柜交易区 · 自有'],[1,'前柜 · 自有'],[2,'还没归我'],[3,'装在其他容器里']],0)+
      choose('reward','想换哪一组',data.foodTrade.sets.map(([k,n],i)=>[i,'第 '+(i+1)+' 组 · '+items.get(k).name+' × '+n]),0),
    setup:foodSetup,
    calc(v,f){
      const e=f.elements,L=window.PSL;
      if(!e.model.value)return outcome('没找到已核对的物品','缩短关键词或清空筛选再选。');
      const r=W.foodTrade({...v,model:e.model.value,variant:e.variant.disabled?'base':e.variant.value});
      const gain=r.delta?'比交出的基础价值'+(r.delta>0?'多 ':'少 ')+Math.abs(r.delta)+' ¢':'和交出的基础价值相同';
      const price='只比较基础价值。交出 '+r.good.price+' ¢ 的物品，换回价值 '+r.value+' ¢ 的一组，'+gain+'。不结算差价。';
      const note=['默认显示第一组。','从第一组向右一次。','从第一组向左一次，或向右两次。'][r.reward];
      return outcome(r.allowed?'可换 '+r.count+[' 个',' 份',' 张'][r.reward]+items.get(r.id).name:'当前不能换',r.reason,
        `<div class="ls-quick"><span class="ls-chip">${L.tile(r.good,30)} ${esc(L.viewName(r.good))}</span>${r.allowed?' → <span class="ls-chip">'+L.tile(items.get(r.id),30)+' '+esc(items.get(r.id).name)+' × '+r.count+'</span>':''}</div>`+
        (r.allowed?`<p>${esc(note)}接受后只拿这一组。</p><p class="ls-muted">${esc(price)}</p>`:''));
    }
  };
  const lab={
    shadyFarmer,displayVisit,bloodVisit,waterBill,liVisit,juanSupply:packedFood(true),thiefSupply:packedFood(false),pettySupply,thiefSupplyRegular,boardPromotion,certPlacement,boardVisits,businessPermit,louFirst,propertyVisits,landlordLot,landlordVending,rentCycle,wildVisits,wildHelp,lessonWater,foodTrade,
    eleanorBill:{
      title:'买下这批货，她能攒够 800 ¢ 吗？',
      note:'整批买请填柜台上每件未购商品的当前价格，单买请填每件的实际成交价。每件写一次，用空格或逗号隔开。',
      fields:choose('stage','哪次卖货',[[3,'第三次 · 普通香水等三件'],[5,'第五次 · 杂物和材料'],[6,'第六次 · 开始攒钱'],[7,'后续拾荒回访']],6)+
        input('before','已有储蓄（¢）',791)+
        '<label>每件价格（¢）<input type="text" name="prices" autocomplete="off" maxlength="500" value="3 3 3" required></label>'+
        choose('single','购买方式',[[0,'剩余商品整批买'],[1,'逐件买，不再打整批折扣']],0),
      setup(f){
        const e=f.elements,stage=+e.stage.value;
        onlyWhen(e.before,stage>=6);
        if(f.dataset.stage?f.dataset.stage!==e.stage.value:e.prices.value==='3 3 3'){
          e.prices.value=stage===3?'325 100 150':stage===5?'3 3 3 3 10 10 10':'3 3 3';
        }
        f.dataset.stage=e.stage.value;
      },
      calc(v,f){
        const r=W.eleanorBill({...v,prices:f.elements.prices.value});
        const limit=v.stage===3?3:v.stage===5?7:null;
        if(limit&&r.prices.length>limit)throw Error('这次最多尝试摆 '+limit+' 件，请核对价格列表。');
        const detail='合计 '+r.total+' ¢。'+(v.single?'逐件成交。':'整批优惠 '+r.cut+'%，省 '+r.saved+' ¢。');
        const example=v.stage===3?'示例是三件普通价商品。':v.stage===5?'示例为 4 个垃圾和 3 个废金属，实物随机。':'示例仅演示取整，请换成实际价格。';
        const money=r.credit?'储蓄 +'+r.gain+' ¢':'不计入储蓄';
        return outcome('实付 '+r.due+' ¢，'+money,detail,
          (r.credit?`<p>逐件入账　${r.pieces.join(' ＋ ')} ¢</p>
           <p><b>累计 ${r.after} ¢，${r.left?'还差 '+r.left+' ¢':r.reached?'这次达标':'此前已达标'}。</b>${r.reached?'从今天起至少过 4 天再检查后续来访。':''}</p>`:
          '<p>从第六次和之后的拾荒回访起，买她的货才会加储蓄。</p>')+'<p class="ls-muted">'+example+'</p>');
      }
    },
    eleanorDays:{
      title:'从这次剧情算，埃莉诺下一次何时来？',
      note:'按普通剧情的内部日期算。默认从第 23 天开始，未遇到的分支请等游戏里有记录再填。',
      fields:choose('at','从哪条记录起算',[[0,'起始日 · 没举报叔叔'],[1,'起始日 · 已举报，等警告'],[2,'实际警告日'],
        [3,'第四次求助 · 已帮忙'],[4,'最近一次筹钱卖货 · 未达标'],[5,'首次攒够 800 ¢'],[6,'已做出后续选择'],
        [7,'第四次被捕后的获释来访'],[8,'第五次被捕后的获释来访']],0)+input('day','这条记录在第几天',data.stories.starts.eleanor,0,1000000),
      calc(v){
        const {rows,note}=W.eleanorDays(v);
        return outcome((rows[0].earliest?'最早':'')+'第 '+rows[0].day+' 天，'+rows[0].label,note,
          rows.slice(1).map(t=>`<p>${t.earliest?'最早':''}第 ${t.day} 天　${esc(t.label)}</p>`).join('')+
          '<p class="ls-muted">列出的是剧情安排或开始检查的日期，实际见面还要看来访队列。无尽模式跳过。</p>');
      }
    },
    seedLot:{
      title:'种子遭劫时，剩下的营养果整批多少钱？',
      note:'只算种子事件的农场主，假定未购物品只有这些普通营养果。其他食物行情先影响单价，整批优惠最后结算。',
      fields:input('units','柜台上还没买的营养果（个）',6,0,7)+
        choose('crop','同时生效的其他食物行情',[[0,'没有'],[1,'营养果大丰收（−20%）'],[2,'营养果歉收（+50%）']],0),
      calc(v){
        const r=W.seedLot(v);
        return outcome(r.units?'合计 '+r.total+' ¢，整批付 '+r.due+' ¢':'没有未购的营养果',
          '食物行情合计 +'+r.market+'%，每个 '+r.unit+' ¢。整批优惠 20%，省 '+r.saved+' ¢。',
          `<p>${r.odds?'若这是完整备货，正好 '+r.units+' 个的机会是 '+r.odds+'%。':'完整备货至少尝试放 5 个，已经买走或空间不足时可以更少。'}</p>
          <p>农场主预算加回 ${r.restored} ¢。每个营养果单独打折算入账，钱包按整批合计打折。初始预算 100–150 ¢，加成另计。</p>`);
      }
    },
    junkMachines:{
      title:'这一级会带哪些报废机器？',
      note:'按灯牌拾荒客来访时的拆解等级查货。升级费用与买机器的费用分开算。只计预设难度、所选优惠和普通品相，无其他改价。',
      fields:choose('model','想买哪种',data.junker.machines.map(k=>[k,items.get(k).name]),data.junker.machines[2])+
        choose('level','看哪一级货单',[[1,'拆解 I'],[2,'拆解 II'],[3,'拆解 III']],3)+input('missed','灯牌连续落空次数',0,0,10000)+
        moreInputs('再算升到这一级要花多少',choose('from','目前已解锁',[[0,'尚未解锁'],[1,'拆解 I'],[2,'拆解 II'],[3,'拆解 III']],0)+difficultyFields+
          input('favor','现有王尔德恩惠',0,0,1000000)+choose('wild','王尔德相关特质',[[0,'无'],[1,'王尔德的红人'],[-1,'王尔德的眼中钉']],0)+
          check('pillar','已取得下层区传奇')+check('foreign','有「专家」，废料客类是尚未开通的外行组')+input('outside','已开的其他外行组数',0,0,20)),
      setup(f){
        const e=f.elements,first=e.from.value==='0';
        onlyWhen(e.foreign,first);onlyWhen(e.outside,first&&e.foreign.checked);
      },
      calc(v,f){
        const r=W.junkMachines({...v,model:f.elements.model.value,difficulty:f.elements.difficulty.value}),x=r.target,c=r.costs;
        const goods=r.rows.filter(z=>z.n).map(z=>`<div><dt>${window.PSL.itemLink(z.id)}</dt><dd>${z.n} 台 × ${z.price} ¢</dd></div>`).join('');
        const costs=c.rows.length?`<p>人脉升级合计 ${number(c.total)} ¢，恩惠抵扣 ${number(c.used)}，还需现金 ${number(c.cash)} ¢。</p><p>${c.rows.map(t=>t.name+' '+number(t.cost)+' ¢').join(' · ')}</p>`:'<p>已达到所选级别，升级无需再付费。</p>';
        return outcome(items.get(x.id).name+(x.n?' · 尝试卖 '+x.n+' 台':' · 需拆解 '+['I','II','III'][x.minimum-1]),
          '灯牌轮到且有名额时，当前通过机会 '+r.chance+'%。货量还受柜台空间限制。',`<dl class="ls-arrivals">${goods}</dl>
          <p>全部放下并逐件买齐需 ${number(r.total)} ¢。中型机有两种外观。</p>${costs}
          <p><a href="mechanics.html?id=invites&amp;model=sign_ruined_machine#try">检查灯牌名额与先后顺序 →</a></p>`);
      }
    },
    junkTools:{
      title:'退休废料客今天来吗，带什么？',
      note:'适用于废料客开局或已解锁拆解 I。每份货单独立检查店内归你所有的同款。以下按单件报价相加，不含其他改价、议价或柜台空间不足。',
      fields:choose('model','想买哪件',data.junker.stock.map(k=>[k,items.get(k).name]),'toolbox')+sellerDay(8)+
        choose('phase','额外预约',[['none','没有预约'],['open','营业或打烊后买拆解 I'],['morning','清晨买拆解 I']],'none')+
        choose('tick','预约后第几次开门',[[1,'第一次'],[2,'第二次']],1)+check('off','缺货牌拒接退休废料客')+
        check('box','店内已有自有工具箱')+check('sign','已有自有废料客灯牌')+retiredMarkup,
      setup:f=>onlyWhen(f.elements.tick,f.elements.phase.value!=='none'),
      calc(v,f){
        const r=W.junkTools({...v,model:f.elements.model.value,phase:f.elements.phase.value}),t=r.target;
        const regular=r.weekly?'周表排入 1 位。':r.scheduled?'周表被缺货牌拒接。':'今天不在周表。';
        const booking=r.queued?'预约另排 1 位。':!r.wait?'没有额外预约。':r.wait===2?'预约下次开门才到期。':'预约在第一次开门时已处理。';
        const goods=r.selling.map(z=>`<div><dt>${esc(items.get(z.id).name)}</dt><dd>${number(z.price)} ¢</dd></div>`).join('');
        return outcome('第 '+v.day+' 天 · 预计排入 '+r.count+' 位',regular+booking+'下一个周表日是第 '+r.next+' 天。',
          `<h4>${esc(items.get(t.id).name)}${t.held?' · 已有，跳过补货':' · '+number(t.price)+' ¢'}</h4>
          <p>${r.count?'按一位来客算':'供下次来访参考'}，备货 ${r.selling.length} 件，买齐共 ${number(r.total)} ¢。只有工具箱和灯牌会查重。</p>
          <details><summary>查看这一份货单</summary><dl class="ls-arrivals">${goods}</dl></details>`);
      }
    },
    householdLot:{
      title:'这批日用品该付多少？',
      note:'按柜台上还没买的件数填。示例只算日用品过剩的单件行情，假定没有其他改价或额外未购物品。实际件数可以少于备货数。',
      fields:choose('model','想看的商品',W.householdModels.map(k=>[k,items.get(k).name]),'toilet_paper')+
        input('cut','整批优惠（%）',15,15,20)+input('paste','牙膏（支）',1,0,3)+input('wash','四合一洗涤剂（瓶）',1,0,3)+input('paper','厕纸（卷）',2,0,3),
      calc(v,f){
        const r=W.householdLot({...v,model:f.elements.model.value}),pick=r.pick;
        const sales=r.rows.map(x=>`<div><dt>${esc(items.get(x.id).name)}</dt><dd>${x.price} ¢ × ${x.n} = ${x.subtotal} ¢</dd></div>`).join('');
        const state=pick.id==='toilet_paper'?'最后固定尝试放一卷。':'3 次各 50%，也可能一件没有。';
        const odds=r.outcomes?'若这是完整备货，恰好这组数量的机会为 '+r.outcomes+'/256（'+chance(r.outcomes/256*100)+'）。':'完整备货中至少尝试放一卷厕纸。若放不下或已经买走，可以按剩下的件数结账。';
        return outcome('合计 '+r.total+' ¢，整批付 '+r.due+' ¢','优惠 '+r.cut+'%，省 '+r.saved+' ¢。'+odds,
          `<dl class="ls-arrivals">${sales}</dl><h4>${esc(items.get(pick.id).name)} · 备货机会</h4>
          <p>至少一件 ${chance(pick.hit)}。${state}</p>
          <p>${pick.weight.map((n,i)=>i+' 件 '+chance(n*12.5)).join(' · ')}</p>`);
      }
    },
    eventTraffic:{
      title:'事件发生后，会来谁，行情怎么变？',
      note:'按已经生效的事件计算，可再选一项同时生效的消息。价格示例只计所选行情，不计磨损、议价和整批优惠。',
      fields:choose('event','已生效的事件',data.rumours.map(x=>[x.code,x.name]),'storeroom_excavated')+
        choose('other','同一时间的另一项',[['','没有'],...data.rumours.map(x=>[x.code,x.name])],'')+
        input('days','原事件还剩几天',2,1,1000)+input('extra','同类新事件持续几天',3,1,1000),
      setup(f){
        const e=f.elements,same=e.event.value===e.other.value;
        onlyWhen(e.days,same);onlyWhen(e.extra,same);
      },
      calc(v,f,initial={}){
        const r=W.eventTraffic({...v,event:f.elements.event.value,other:f.elements.other.value,model:initial.model});
        const price=n=>(n>0?'+':'')+n+'%';
        const entries={
          nutrifruitHarvest:'只改食物行情，没有专门的事件买家。',
          badNutrifruitHarvest:'收食物，初始预算 75–100 ¢。市场委托另要 5 件“泥炭”合成肉。',
          medicalSuppliesShortage:'收医疗类，初始预算 150–200 ¢。另有三单市场委托，每单要 3 件医疗用品（普通）。',
          storeroom_excavated:'卖牙膏、四合一洗涤剂和厕纸。<a href="mechanics.html?id=household-lot#try">算这批日用品 →</a>',
          miningExpeditionReturn:'带金属矿石。与普通矿工同一编号，只留先排入的一位。<a href="mechanics.html?id=ore-lot&amp;surplus=1#try">按 11 ¢ 一份算整批价 →</a>',
          water_treatment_breakdown:'两位只选一位，各占 50%。恐慌采购者带空标准瓶和空大号瓶，初始预算 100–120 ¢。企业采购代表带空大号瓶和空水桶，初始预算 450–500 ¢。',
          miner_return_ice_asteroid:'卖优质水。<a href="mechanics.html?id=ice-cargo#try">查冰矿工的货量和批发价 →</a>'
        };
        const guests=r.active.map(t=>`<h4>${esc(t.name)}</h4><p>${t.clients.length?t.clients.map(k=>k==='stock-AddScavGeneralStock'?'<a href="mechanics.html?person=stock-AddScavGeneralStock#offer-scavengerHousehold">日用品拾荒客</a>':personLink(k)).join(' / ')+'　':''}${entries[t.code]}</p>`).join('');
        const prices=r.prices.map(x=>`<div${x.id===initial.model?' data-event-focus':''}><dt>${window.PSL.itemLink(x.id)}</dt><dd>${x.raw} ¢ → ${x.price} ¢ <small>${price(x.market)}</small></dd></div>`).join('');
        const subject=items.get(initial.model);
        const example=subject?.priceEvents?.innate?`<p>${esc(subject.name)}按自身修正 ${subject.priceEvents.innate}% 的样本。用 ${subject.price} ¢ 乘自身和行情系数，最后一次取整。</p>`:
          subject?.fields.capacity||subject?.fields.storageGrid?'<p>这里按空容器或空包装算，装入物另计。</p>':'';
        const more=r.active.map(e=>{
          const n=data.rumours.indexOf(e),total=data.items.filter(i=>i.priceEvents?.cases.some(([k])=>k===n)).length;
          return `<a href="items.html?event=${esc(e.code)}" data-price-index>${esc(e.name)} · ${total} 件 →</a>`;
        }).join('');
        const extra=r.active.some(t=>t.code==='medicalSuppliesShortage'||t.code==='badNutrifruitHarvest')?'<p>委托须先解锁，进行中的同一单不会再发。</p>':'';
        return outcome(r.extend?'同类只留一次，还剩 '+r.extend+' 天':r.active.map(t=>t.name).join(' ＋ '),
          r.changes.map(([k,n])=>k+' '+price(n)).join(' · '),
          guests+extra+'<h4>单件行情举例</h4>'+example+'<dl class="ls-arrivals">'+prices+'</dl><p>按初始形态查受影响的物品。来客当天带什么货见上方。</p><div class="ls-quick">'+more+'</div>');
      }
    },
    oreLot:{
      title:'矿工这次带几份金属矿石？',note:lotNote,
      fields:sellerDay(30)+sellerCut+check('surplus','材料过剩正在生效'),
      calc(v){
        const r=W.oreLot(v);
        return outcome('3–'+(r.rows.length+2)+' 份 · 平均 '+number(r.average)+' 份','每份 '+r.price+' ¢，整批优惠 '+r.cut+'%。从第 30 天起，第二次加量抽中会多 2 份。',lotRows(r));
      }
    },
    chemistLot:{
      title:'常规化学家这次卖什么？',note:lotNote,
      fields:referralModel('chemistLot')+sellerDay(20)+sellerRep(0)+sellerCut,
      calc(v,f){
        const r=W.chemistLot({...v,model:f.elements.model.value});
        return outcome(lotTarget(r),r.withheld?'声望 ≤ −40。选到梦尘的那一半只剩咖啡因药片。':'两组各占一半。梦尘和软膏不会同批出现。',lotRows(r));
      }
    },
    upperLot:{
      title:'上层区药商带哪种注射器？',note:'按这位药商已经来店、空间足够、以未改价货单整批减 15% 估算。单独拒接免疫宁和拒接整类卖家分开。最初显示真品也要核对实际状态。',
      fields:referralModel('upperLot')+sellerDay(20)+
        check('introduced','已介绍免疫宁').replace('type="checkbox"','type="checkbox" checked')+
        check('canInspect','能目检').replace('type="checkbox"','type="checkbox" checked')+
        check('off','单独拒接免疫宁')+check('known','已介绍赃物'),
      calc(v,f){
        const r=W.upperLot({...v,model:f.elements.model.value});
        const note=r.dose?'抽到免疫宁时有 '+r.shots+' 支，每支真品率 42%。计入选货后，这次至少带 1 支真免疫宁的机会是 '+chance(100*r.atLeastOne)+'。':'免疫宁条件不齐，这次改选奥克西莫。';
        return outcome(lotTarget(r),note,lotRows(r)+'<p>'+(r.known?'注射器保留赃物标记。绷带每份 16 ¢，标记移除。':'尚未介绍赃物，这批不加标记。')+'</p>');
      }
    },
    rareLot:{
      title:'今天能抽到这位药剂师和想要的货吗？',note:'仅计算「稀有货物」这条来访。下方列选定货物后各件数的概率和按未改价整批优惠 25% 的金额。',
      fields:referralModel('rareLot')+sellerDay(5)+sellerRep(40),
      calc(v,f){
        const r=W.rareLot({...v,model:f.elements.model.value});
        const result=!r.gate?'声望未达到 40':!r.slot?'下一次检查在第 '+r.next+' 天':'今天抽到这位并选中这件货约 '+chance(100*r.both);
        const note=(r.arrival?'当天选中这位的机会为 9.375%。':'今天不从这条日程安排。')+'若已经来店，选中'+items.get(r.model).name+'的机会为 '+chance(r.p*100)+'。';
        return outcome(result,note,lotRows(r));
      }
    },
    delivery:deliveryLab,
    jacksonStock:stockForm,crateStock:reserveForm,randomOrder:randomForm,cardBarter:barterForm,janitorial:cleaningForm,
    jacksonVisit:{
      title:'博士今天来推销扩建吗？',
      note:'填当天排队前的条件。只数名字带「（扩建）」的区域，普通储藏区和扩建套件不计。',
      fields:input('day','内部第几天',30,0,1000000)+input('cash','日初现金 ¢',850)+bayRows()+
        input('cooldown','排队前冷却余量',0,0,10)+standing+check('story','启用序章来客')+
        check('changed','排队后现金或件数变了')+bayRows('对话时')+input('nowCash','对话时现金 ¢',850),
      setup(f){
        const e=f.elements;
        for(const k of ['nowStorage','nowMachine','nowCash'])onlyWhen(e[k],e.changed.checked);
      },
      calc(v){
        const r=W.jacksonVisit(reputation(v));
        const body=r.rows.map(row=>{
          const has=r.sale&&row.eligible;
          const stage=v.changed?'对话时 '+row.now+' 件，':'';
          const line=has?stage+'单买 '+number(row.quote)+' ¢，'+(r.balance>=row.quote?'够付':'还差 '+number(row.quote-r.balance)+' ¢'):
            r.sale?stage+'这次不摆':'日初已有 '+row.count+' 件';
          return '<li><div>'+window.PSL.stockLink(window.PSL.people.get('jackson'),row.id)+'<small>'+esc(row.reason)+'</small></div><span>'+esc(line)+'</span></li>';
        }).join('');
        const next=r.next?'按当前现金、件数和每天一次更新，下一次可检查扩建是第 '+r.next+' 天。':'按当前现金、件数和声望，没有下一次符合条件的扩建。';
        const extra=r.ordinary?linkDoctor('budget&amp;client=jackson&amp;day='+v.day)+'查这次收购预算</a>':'';
        return outcome(r.lead,r.detail,'<ul class="ls-buyers">'+body+'</ul><p>'+esc(next)+'当天生成普通来客后，冷却剩 '+r.timer+'。</p>'+
          '<div class="ls-quick">'+extra+linkDoctor('jackson-night&amp;day='+v.day+'&amp;standing='+v.standing)+'查当晚营业与特供价</a></div>');
      }
    },
    jacksonNight:{
      title:'今晚开门吗？买一件要花多少？',
      note:'按夜间地图的内部日检查。报价示例只算一件商品的基础值、难度、商店活动和下层区折扣。',
      fields:input('day','内部第几天',29,0,1000000)+choose('access','日初是否认识博士',[
        [1,'已经介绍'],[2,'跳过序章'],[0,'还没介绍'],[3,'日初未认识，当天才介绍']],1)+
        choose('level','周一特供',[[0,'尚未解锁'],[1,'日初已解锁'],[2,'当天才解锁']],0)+standing+jacksonMarkup+input('raw','单件基础值 ¢',70),
      calc(v){
        const r=W.jacksonNight(reputation(v));
        let text='';
        if(r.opened){
          const details='难度 '+plus(v.markup)+'，店内活动 '+plus(r.extra)+(v.standing===2?'，下层区传奇 −15%':'');
          text='<p>'+esc(details)+'，合计 '+plus(r.market)+'。'+number(v.raw)+' ¢ 的示例报价为 <b>'+number(r.quote)+' ¢</b>。</p>';
          if(r.special)text+='<ul class="ls-buyers">'+data.jackson.bays.map((id,i)=>'<li>'+window.PSL.stockLink(window.PSL.people.get('jackson'),id)+'<span>'+number(r.prices[i])+' ¢</span></li>').join('')+'</ul>';
          else text+='<div class="ls-quick">'+linkDoctor('tape-stock&amp;source=night&amp;day='+v.day)+'按常规库存补磁带</a>'+linkDoctor('backpacks&amp;day='+v.day)+'查背包概率</a></div>';
        }
        return outcome(r.lead,r.note,text+'<div class="ls-quick">'+linkDoctor('jackson-visit&amp;day='+v.day+'&amp;standing='+v.standing)+'回查白天的扩建</a></div>');
      }
    },
    ...farmLabs,
    foodBatch:{
      title:'查这批食品的数量和整批价格',
      note:'按空柜开始、第一件就是所选商品、空间充足和基础价不变试算。实际价格不同可改填合计。',
      fields:choose('model','抽到的商品',W.batchIds.map(k=>[k,items.get(k).name]),'zerochew')+
        input('day','内部第几天',20,0,1000000)+input('pct','批发优惠（%）',20,15,25)+
        check('actual','按柜上合计价算')+input('total','未买货物合计 ¢',72),
      setup:f=>onlyWhen(f.elements.total,f.elements.actual.checked),
      calc(v,f){
        const r=W.foodBatch({...v,model:f.elements.model.value});
        const first=items.get(r.model).name+' · 抽到约 '+number(r.odds*100)+'%';
        const n=r.rows[0].count;
        const count='尝试 '+n+' 或 '+(n+1)+' 件，各半。首件基础价 '+r.price+' ¢，'+(r.extra?'已含另加的 '+r.extra+' 件。':'不加件。');
        if(r.bill)return outcome('整批实付 '+number(r.bill.due)+' ¢','按柜上合计 '+number(r.bill.total)+' ¢，减 '+number(r.bill.saved)+' ¢。',`<p>${esc(first)}。${esc(count)}</p>`);
        return outcome(first,count,r.rows.map(t=>`<p><b>${t.count} 件</b>　${t.total} ¢ 减 ${t.saved} ¢，付 ${t.due} ¢。</p>`).join(''));
      }
    },
    inspectCargo:{
      title:'这位拾荒客会带多少件？',note:'按已到店计算。综合分支只勾交谈时可供的种类，最终上柜还要能放得下。',
      fields:choose('kind','来访分支',[[0,'食品券专卖'],[1,'综合卖家']],0)+input('day','内部第几天',20,0,1000000)+
        [['coupon','食品券'],['smoke','香烟'],['dose','免疫宁'],['accepted','试放后前柜有卖方货物']].map(([k,s])=>check(k,s).replace('type="checkbox"','type="checkbox" checked')).join(''),
      setup:f=>{for(const k of ['coupon','smoke','dose','accepted'])onlyWhen(f.elements[k],f.elements.kind.value==='1');},
      calc(v){
        const r=W.inspectCargo(v);
        if(!r.kind)return outcome('1–'+(r.odds.length-1)+' 张食品券','这一批至少出现一张假券的概率约 '+number(100*r.any)+'%。',
          '<p>'+r.odds.slice(1).map((p,i)=>(i+1)+' 张 '+number(p*100)+'%').join('，')+'。</p><p>低保发放的食品券另算。</p>');
        if(!r.count)return outcome('没有可抽的种类',(r.fruit?'前柜没有卖方货物，再试放 5 个营养果。':'已有卖方货物，不加营养果。')+'若已解锁的全被拒接，常规随机池会先挡下来访。');
        const list=r.choices.map(k=>({food_stamp:'食品券',packet_red_cigarette:'香烟',large_purple_injector:'免疫宁'})[k]);
        return outcome('同一种货尝试 '+r.count+' 件',list.join('、')+'，'+(list.length===1?'只选这一种。':'每种约 '+number(100/list.length)+'%。')+'每件单独判状态。',
          '<p>'+(r.fruit?'前柜没有卖方货物，再试放 5 个营养果。':'已有卖方货物，不加营养果。')+'</p>');
      }
    },
    scalperVisit:{
      title:'查黄牛本次或下次的加价',note:'需有「哨兵崩溃综合征」。初遇日填第一次开始交谈的内部日期。只算黄牛这一项。',
      fields:difficultyFields+input('first','第一次交谈日',6,0,1000000)+input('day','查询日',13,0,1000000),
      calc(v,f){
        const r=W.scalperVisit({...v,difficulty:f.elements.difficulty.value});
        return outcome((r.next===r.day?'当天':'下一次')+' · 第 '+r.next+' 天加价 '+number(r.markup)+'%',
          '起始 '+r.base+'%，从初遇经过 '+(r.next-r.first)+' 天，每天加 '+r.rate+' 个百分点，累计日增舍掉小数。');
      }
    },
    iceCargo:{
      title:'冰矿工这批水，买下要付多少？',
      note:'只算供水过剩生效时的货单。默认外壳完好、没有其他调价。柜上报价不同，勾选后直接填还没买的商品合计价。',
      fields:input('day','内部第几天',15,0,1000000)+input('pct','批发优惠（%）',20,15,25)+
        check('actual','按当前柜上报价结算')+input('total','当前前后柜未购合计 ¢',138),
      setup(f){onlyWhen(f.elements.total,f.elements.actual.checked);},
      calc(v){
        const {day,pct,large,small,rows,bill}=W.iceCargo(v);
        const lines=rows.map(r=>`<p data-load="${r.n}"><b>${r.n?'大号 1 瓶 ＋ 标准 '+r.n+' 瓶':'只有 1 瓶大号'} · ${r.ml/1000} L</b><br>${r.total} ¢ 减 ${r.saved} ¢，批发付 <b>${r.due} ¢</b>。${r.due!==r.separate?'逐瓶算会多 '+(r.separate-r.due)+' ¢。':''}</p>`).join('');
        const range='第 '+day+' 天 · 共 '+(rows[0].n+1)+' 或 '+(rows[1].n+1)+' 瓶';
        const intro='两种货量各半。只计供水过剩，大号瓶 '+large+' ¢，标准瓶 '+small+' ¢。';
        return bill?outcome('按柜上合计，批发付 '+number(bill.due)+' ¢',
          number(bill.total)+' ¢ × '+pct+'% 向下取整，减 '+number(bill.saved)+' ¢。仅算这页还没买的货。',
          '<details><summary>原货单示例 · '+range+'</summary><p>'+intro+'</p>'+lines+'</details>'):outcome(range,intro,lines);
      }
    },
    clinicGifts:{
      title:'这次能领几支免费品？',
      note:'只算诊所志愿者已来访的情况。填交谈结束时的下层区声望，按游戏显示的整数算。',
      fields:input('standing','下层区声望',33,-200,200),
      calc(v){
        const r=W.clinicGifts(v);
        return outcome('尝试摆出 '+r.count+' 支纳洛通注射器 · 每支 0 ¢',
          r.next?'声望 '+r.level+'，到 '+r.next+' 还差 '+r.missing+' 点，可再多领 1 支。':'已到 6 支上限。',
          '<p>领取时没有转交奖励。若全部保留免费状态并通过卖出检查，这一项合计给下层区声望基础值 +'+r.count+'。实际变化还看难度和声望上限。</p>');
      }
    },
    supplierPlan:{install:installSupplier},
    waterLooks:{install:installLiquid},
    tapeStock:{install:installCollection},
    tapeDeck:{install:installDeck},
    randomClients:{
      title:'空出的随机名额会选到谁？',
      note:'填扣掉灯牌等占位后的名额。默认从一个名额、没有其他冷却开始。勾选缺货牌拒接项时请合并所有自有灯牌。概率只指普通随机补位。',
      fields:choose('draw','查看某个分支',[['','查看全部 27 个候选'],...data.clientPools.entries.map(r=>[r.code,r.label])],'')+
        input('slots','剩余随机名额',1,0,6)+input('attraction','店铺吸引力',250)+
        input('black','黑市声望',0,-200,200)+input('upperRep','上层区声望',0,-200,200)+input('rev','革命军声望',0,-200,200)+
        moreInputs('缺货牌上已拒接的组',Object.entries(data.clientPools.switches).map(([key,label])=>check(W.stockFields[key],label)).join(''))+
        moreInputs('可检查物品与开局限制',check('noInspect','当前无法检查外观')+check('noStamp','被配给站拒之门外')+
          check('offSeller','拒接可检查物品卖家')+check('offStamp','拒接食品券')+check('offCigarette','拒接香烟')+check('offInjector','拒接注射器')+
          check('lockStamp','尚未解锁食品券')+check('lockCigarette','尚未解锁香烟')+check('lockInjector','尚未解锁注射器'))+
        moreInputs('已在冷却的来访编号',data.clientPools.entries.map(r=>check(W.waitField(r.code),r.label)).join('')),
      setup(f){
        if(!f.dataset.ready){
          f.dataset.ready='yes';
          for(const panel of f.querySelectorAll('details'))if(panel.querySelector('input:checked'))panel.open=true;
        }
      },
      calc(v,f){
        const r=W.randomClients({...v,draw:f.elements.draw.value}),t=r.target;
        const face=t?`<div class="ls-supply-person">${window.PSL.portrait(t.face,t.label)}<div>${personLink(t.person)}<small>${esc(t.code)} · ${W.poolNames[t.pool]}组 · 冷却 ${t.cooldown} · ${t.variants>1?'随机示例（'+t.variants+' 种）':'固定外观'}</small></div></div>`:'';
        const gate=t?'该组每个名额的初选率 '+W.poolPercent(r.rates[t.pool])+'。组内第一抽为 '+t.tickets+'/'+t.total+'，表内权重 '+t.weight+'。':'';
        const desc=t&&r.slots>1&&!t.reason?'第一个名额选中率 '+W.poolPercent(t.first)+'。选中后，今天后面的随机补位不再抽到这一编号。':'';
        const rows=W.poolNames.map((name,i)=>{
          const local=r.rows.filter(x=>x.pool===i);
          const list=local.map(x=>`<button type="button" class="ls-pool-row" data-draw="${esc(x.code)}">
            ${window.PSL.portrait(x.face,x.label)}<span>${esc(x.label)}<small>${esc(x.reason||('第一抽 '+x.tickets+'/'+x.total+' · 冷却 '+x.cooldown))}</small></span><b>${W.poolPercent(x.chance)}</b>
          </button>`).join('');
          return `<details class="ls-pool-set"><summary>${name}组 · ${local.length} 个候选</summary><p>${i===3?'前三组都没中才轮到。其他组重抽失败也会转入。':'轮到时按 '+r.raw[i]+'% 判定。'}每个名额最初进入这组的概率为 ${W.poolPercent(r.rates[i])}。</p>${list}</details>`;
        }).join('');
        const off=Object.keys(v).filter(k=>v[k]===true).length;
        return outcome(r.summary,desc,face+(gate?'<p>'+gate+'</p>':'')+
          '<p>'+['低档（低于 400）','中档（400–649）','高档（650 起）'][r.tier]+'。已勾选 '+off+' 项限制。'+
          (v.upperRep<=-40?'旅游陷阱已计入。':'')+(v.rev<=-40?'革命军黑名单已计入。':'')+'</p>'+
          (r.slots?'<p>展开查看这 '+r.slots+' 个名额内各分支至少选中一次的概率，点选可查看对应人物。随机头像仅作示例。第一抽份数包含首项回退，选中率还要算重抽。</p>'+rows:'')+
          (r.firstEmpty>1e-6?'<p>首个名额空缺的概率为 '+W.poolPercent(r.firstEmpty)+'。</p>':'')+
          '<p>默认可检查物品已解锁。这里不含额外邀请、预约与剧情。选中后能否到店还看后续队列。</p>');
      }
    },
    customerFlow:{
      title:'今天有几个普通来客名额？',
      note:'只算普通名额。预约、剧情和按货物类别来的顾客另排。已知道店铺吸引力时，直接填最终值。',
      fields:choose('mode','吸引力来源',[[0,'直接填店铺吸引力'],[1,'从翻新、垃圾和投影推算']],0)+input('attraction','当前店铺吸引力',250)+
        input('level','店铺翻新次数',0,0,3)+input('waste','垃圾等级',0,0,10)+input('boost','生效的投影加成',0,0,1000000)+check('side','偏街陋巷')+
        flowDay+check('damaged','店铺遭到破坏')+check('prime','黄金地段')+check('night','昨夜外出')+check('short','短眠者')+
        check('poor','下层区 · 差评')+check('good','下层区 · 有口皆碑')+flowWant,
      setup(f){
        const e=f.elements,manual=e.mode.value==='0';
        onlyWhen(e.attraction,manual);
        for(const k of ['level','waste','boost','side'])onlyWhen(e[k],!manual);
      },
      calc(v){
        const r=W.customerFlow(v),a=r.rating;
        const detail=(a?`基础 ${a.baseValue}，垃圾扣 ${a.loss}，投影加 ${a.boost}。`:'')+
          `吸引力贡献 ${r.counts}，口碑 ${r.reputation>0?'+':''}${r.reputation}，地段 +${r.location}，夜间外出 −${r.tired}。`;
        return outcome(r.summary,detail,`<p>随机池权重档为${['低档（低于 400）','中档（400–649）','高档（650 起）'][r.tier]}。${r.blocked||'展示柜货物可参与类别排名。'}</p>`);
      }
    },
    invitationPlan:{
      title:'灯牌能轮到吗？',
      note:'勾选展示柜里实际有的物品。按游戏顺序逐项算，假定抽中后成功创建。其他前置邀请请按已占名额填写。',
      fields:input('slots','普通来客名额',1,0,6)+input('used','更早已占名额',0,0,6)+
        input('token','拾荒者信物件数',0,0,100)+input('lamps','同一目标的暗灯数',0,0,100)+lampTarget+blackRep+
        W.signKeys.map((k,i)=>check(W.signField(k),items.get(k).name).replace('<input ',i<2?'<input checked ':'<input ')).join('')+
        input('missed','废料客连续落空次数',0,0,10000)+choose('certificate','展示证书时的当前职级',[[0,'未展示'],...chart.ranks.map((r,i)=>[i+1,r.name])],0)+
        input('absent','鉴定委托已连续落空',0,0,10000)+moreInputs('剩余名额与随机补位',flowDay+flowWant),
      setup(f){
        const e=f.elements;
        onlyWhen(e.target,+e.lamps.value>0);onlyWhen(e.black,+e.lamps.value>0);
        onlyWhen(e.missed,e.signRuinedMachine.checked);onlyWhen(e.absent,+e.certificate.value>0);
      },
      calc(v){
        const r=W.invitationPlan(v);
        const breakdown=r.rows.map(x=>`<div><dt>${esc(x.label)}</dt><dd>${displayPercent(x.passed)}<small>轮到 ${displayPercent(x.reach)} × 判定 ${x.chance}%</small></dd></div>`).join('');
        const zero=r.lamp&&!r.lamp.chance?'暗灯当前为 0%，不进入预测。':'';
        return outcome(r.rows.length&&r.slots!==r.used?'考虑前面占位后，各自的通过率':r.summary,zero,
          `<dl class="ls-arrivals">${breakdown}</dl>
           <p>以上邀请后，普通名额用完的机会为 ${displayPercent(r.dist.at(-1))}。${v.skip?'跳过序章':'正常序章'}第 ${v.day} 天${v.wanted?'已排通缉来客':''}，能尝试补随机客的机会为 ${displayPercent(r.random)}。</p>
           <p>只计已填邀请，其他排在后面的邀请也可能占位。到店还受来客过滤影响。<a href="mechanics.html?id=customer-flow#try">查普通名额</a></p>`);
      }
    },
    darkChance:{
      title:'暗灯响应率',note:'一个目标合并一次，轮到它时要有普通名额。不同目标分别算，先后看柜内第一次出现的顺序。',
      fields:lampTarget+input('lamps','同目标暗灯数',1,1,100)+blackRep,
      calc(v){
        const r=W.darkChance(v),i=window.PSL.viewOf('black_lamp',r.view);
        return outcome(r.name+' · '+r.chance+'%',`每盏 ${r.base}% × ${v.lamps}，黑市声望调整 ${r.standing>0?'+':''}${r.standing} 个百分点。${r.chance===0?'当前不进预测。':'上限 95%。'}`,
          `<div class="ls-supply-person ls-lamp-result">${window.PSL.pictureLink(i)}${window.PSL.ref('person',r.person,'查看'+r.name+'柜台 →')}</div>`);
      }
    },
    supplierOdds:{
      title:'食品、材料、医疗、日用品灯牌会选谁？',note:'先看供货人选，再看灯牌轮到时的 75% 判定。水、废料客和暗灯另算。',
      fields:input('lower','下层区声望（取整数）',0,-1000000,1000000)+input('black','黑市声望（取整数）',25,-1000000,1000000),
      calc(v){
        const r=W.supplierOdds(v);
        return outcome('拾荒客 '+displayPercent(r.scav/r.total)+' · 小偷 '+displayPercent(r.thief/r.total),r.summary,
          `<p>若名额足够，连同 75% 判定，分别为 ${displayPercent(.75*r.scav/r.total)} 和 ${displayPercent(.75*r.thief/r.total)}。来客过滤另计。</p>`);
      }
    },
    supplyPlan:{
      title:'这位来客会带来哪些水？',
      note:'按内部天数查候选，货单按实际来访并完成对话时计算。多放同款灯牌不增加判定次数。',
      fields:choose('channel','供货途径',[['lamp','展示柜水灯牌'],['seller','普通水贩'],['lesson','解锁时的教学卖家']],'lamp')+
        input('day','游戏内部日',18,0,1000000)+choose('unlocked','水资源交易',[[1,'已解锁'],[0,'未解锁']],1)+
        choose('eligible','水灯牌轮到时',[[1,'已展示且有名额'],[0,'未展示或没有名额']],1),
      setup(f){
        const e=f.elements;
        onlyWhen(e.day,e.channel.value!=='lesson');onlyWhen(e.unlocked,e.channel.value!=='lesson');
        onlyWhen(e.eligible,e.channel.value==='lamp');
      },
      calc(v,f){
        const r=W.supplyPlan({...v,channel:f.elements.channel.value});
        const name={base:'真基础水',ghost:'真幽灵水',mask:'幽灵水标成基础水',pure:'幽灵水标成纯水',random:'随机装水',sealed:'密封配给'};
        const labels={bottled_water:'标准瓶',large_bottled_water:'大号瓶',water_jug:'水桶',water_ration:'标准包',water_ration_small:'小包'};
        const parts=r.groups.map(g=>{
          const rows=[];
          for(const t of g.rows){
            const last=rows.at(-1);
            if(last&&last.id===t.id&&last.kind===t.kind&&last.roll===t.roll)last.count++;
            else rows.push({...t,count:1});
          }
          const lines=rows.map(t=>{
            const prob=t.roll===100?(t.lo===t.hi?'固定':'数量随机'):(t.count>1?t.count+' 次，各 ':'')+t.roll+'%';
            const n=t.lo===t.hi?t.lo:t.lo+'–'+t.hi;
            return `<div><dt>${prob}</dt><dd>${labels[t.id]} × ${n}<small>${name[t.kind]}</small></dd></div>`;
          });
          return `${g.share===100?'':'<p><b>'+g.share+'% 的货单</b></p>'}<dl class="ls-arrivals">${lines.join('')}</dl>`;
        }).join('');
        const profile=window.PSL.people.get(r.person),art=window.PSL.clientArt(profile);
        return outcome(r.summary,'',`<div class="ls-supply-person">${art}<div><b>${esc(r.label)}</b><small>${esc(profile.appearance.mode)}${profile.appearance.mode==='随机外观'?'示例，实际来客会变化':''}</small></div></div>
          ${parts}${r.random?'<p>随机水每件各抽一次，20/81 会虚标。固定加货另算。</p>':''}
          <p>${r.channel==='seller'?'普通水贩从常规客池抽取。':r.channel==='lesson'?'仅按水资源交易解锁时的教学预约核对。':'若轮到前名额用完，不再抽取。'}上述件数按尝试放货计算，实际摆入数量还要看柜台。</p>`);
      }
    },
    waterOdds:{
      title:'这批随机水有多少可能虚标？',
      note:'只选随机生成的水。选定标签时，每件都要符合这个标签。教学卖家、固定加货和其他来源请另查货单。',
      fields:choose('mark','瓶身标签',[[-1,'还没看标签'],...gradeOptions],-1)+input('qty','同条件随机件数',1,1,100),
      calc(v){
        const r=W.waterOdds(v);
        const rows=r.rows.map(t=>`<div><dt>${t.hits} / ${r.count}</dt><dd>${esc(bands[t.mark].name)}<small>${t.fake?'虚标，实际是'+esc(bands[t.actual].name):'标注相符'}</small></dd></div>`);
        return outcome(r.summary,'',r.count?`<dl class="ls-arrivals">${rows.join('')}</dl><p>分数为单件占比。具体哪一件有问题，还要在本局检测。</p>`:'');
      }
    },
    sellerReferral:{
      title:'算抽到指定卖家的机会',
      note:'按每次独立抽选计算。只算卖家推荐和跳过序章首日的抽选，普通随机补位另计。',
      fields:choose('seller','想遇见的卖家',Object.entries(data.sellerReferrals).map(([k,r])=>[k,window.PSL.people.get(r.person).name]),'farmer_standard')+
        input('rolls','抽选次数',1,1,10000),
      calc(v,f){
        const r=W.sellerReferral({...v,seller:f.elements.seller.value}),p=window.PSL.people.get(r.person);
        const pct=r.chance*100>99.9999?'超过 99.9999%':'约 '+number(r.chance*100)+'%';
        const rows=Object.keys(data.sellerReferrals).map(k=>{
          const t=W.sellerReferral({seller:k}),name=window.PSL.people.get(t.person).name;
          return `<div><dt><a href="${window.PSL.url('person',t.person)}#seller-draw">${esc(name)}</a></dt><dd>${t.slots}/401 · ${number(t.single*100)}%</dd></div>`;
        }).join('');
        return outcome(p.name+' · '+r.rolls+' 次里至少抽到一次'+pct,'一次抽选中有 '+r.slots+' 个结果选到这位。多次可以重复，不能据此保证实际到店。',`<dl class="ls-arrivals">${rows}</dl>`);
      }
    },
    farmerLot:{
      title:'查农场主的货量和整批价格',
      note:'数量按全部放得下来列出。试算用营养果每个 12 ¢、荧光莓每个 14 ¢。也可以按当前柜上未买合计价算。',
      fields:choose('lot','哪次来访',[[0,'常规 · 未解锁酿酒'],[1,'常规 · 已解锁酿酒'],[2,'一次性特殊来访']],0)+
        check('actual','按未买合计价算')+input('total','前后柜未买合计 ¢',96),
      setup:f=>onlyWhen(f.elements.total,f.elements.actual.checked),
      calc(v){
        const r=W.farmerLot(v),isOnce=r.lot===2,b=r.bill;
        const rows=r.rows.map(t=>`<div><dt>营养果 × ${t.fruit}${t.berry?' ＋ 荧光莓 × '+t.berry:''}</dt><dd>${t.total} ¢ → ${t.due} ¢</dd></div>`).join('');
        const title=b?'整批付 '+number(b.due)+' ¢':isOnce?'8 个营养果 · 付 72 ¢':r.rows.length+' 种搭配 · 每种 '+100/r.rows.length+'%';
        const meta='整批优惠 '+r.cut+'%。'+(b?number(b.total)+' ¢ 减去 '+number(b.saved)+' ¢。下表为未改价完整货单。':isOnce?'只带货，不收种子。':'还有收购种子的分支。');
        const fruit=window.PSL.illustrated('nutrifruit'),berry=r.lot===1?window.PSL.illustrated('wine_berry'):'';
        return outcome(title,meta,`<div class="ls-quick">${fruit}${berry}</div><dl class="ls-arrivals">${rows}</dl>
          <a href="mechanics.html?person=stock-CreateFarmerClientStandard#offer-${isOnce?'farmerMinor':'farmer_standard'}">查这次来访 →</a>`);
      }
    },
    minorBill:{
      title:'算这位来客剩下的整批货款',
      note:'按所选来客的原始货单试算。有加价、议价或其他改价时，改用前后柜全部未买货物的合计价。',
      fields:choose('guest','一次性来客',W.minorSellers.map(k=>[k,data.minorVisits[k].label]),'scavHaul')+
        choose('mode','货款依据',[[0,'完整货单 · 未改价'],[1,'扣掉已买或没放下的件数'],[2,'按实际未买合计价']],0)+
        [0,1,2].map(i=>input('paid'+i,'不计入的件数',0,0,8)).join('')+input('total','未买合计 ¢',101),
      setup(f){
        const e=f.elements,guest=e.guest.value,entries=Object.entries(W.minorOffer(guest).units);
        onlyWhen(e.total,e.mode.value==='2');
        for(let j=0;j<3;j++){
          const t=e['paid'+j],pair=entries[j];
          onlyWhen(t,e.mode.value==='1'&&!!pair);
          if(!pair)continue;
          if(t.dataset.guest!==guest){
            t.dataset.guest=guest;t.value='0';t.max=pair[1];
            t.parentElement.firstChild.textContent=items.get(pair[0]).name+' · 扣掉几件（共 '+pair[1]+'）';
          }
        }
      },
      calc(v,f){
        const guest=f.elements.guest.value,L=window.PSL,who=data.minorVisits[guest];
        const paid=Object.fromEntries(Object.keys(W.minorOffer(guest).units).map((k,i)=>[k,v['paid'+i]]));
        const r=W.minorBill({...v,guest,paid});
        const title=r.count===0?'这批已没有待买货物':(r.count==null?'按实际合计':r.count+' 件')+' · 整批付 '+number(r.due)+' ¢';
        const lines=r.rows.map(t=>`<div>${L.illustrated(t.id)}<span>${v.mode===2?'原单 '+t.n+' 件':t.left+' × '+t.price+' ¢'}</span></div>`).join('');
        const label=`<div class="ls-visit-face">${L.portrait(who.face,who.label)}<div><b>${esc(who.label)}</b>
          <p class="ls-muted">${who.random?'随机外观示例':'固定形象'} · 第 ${r.sale.step} 段对话后</p></div></div>`;
        return outcome(title,number(r.total)+' ¢，整批优惠 '+r.sale.discount+'%，减去 '+number(r.saved)+' ¢。',label+
          `<div class="ls-minor-bill">${lines}</div><p>${esc(r.sale.gate)}</p>
          <a href="${esc(L.url('person',who.sale))}#offer-${esc(guest)}">查这次来访的货单 →</a>`);
      }
    },
    minorVisits:{
      title:'这位特殊来客今天会抽到吗？',
      note:'默认按新局从头算。若知道今天排班前的剩余名单，可以改成只算今天。此处只算抽取，不读存档。',
      fields:choose('guest','要等的来客',W.minorOrder.map(k=>[k,data.minorVisits[k].label]),'stationEngineerMinor')+
        input('day','内部第几天',11,0,10000)+check('skip','跳过序章')+check('endless','无尽模式')+
        check('known','我知道排班前的剩余名单')+input('left','今天抽取前还剩几个位置',21,0,W.minorOrder.length)+check('picked','目标已经抽过'),
      setup(f){
        const e=f.elements;
        if(!f.dataset.known&&e.known.checked&&e.day.validity.valid){
          const n=W.minorOrder.length;
          e.left.value=Math.min(n-Math.min(5,Math.max(0,+e.day.value-(e.skip.checked?3:11))),+e.left.value);
        }
        f.dataset.known=e.known.checked?'1':'';
        onlyWhen(e.skip,!e.endless.checked);onlyWhen(e.known,!e.endless.checked);
        for(const x of [e.left,e.picked])onlyWhen(x,!e.endless.checked&&e.known.checked);
      },
      calc(v,f){
        const r=W.minorVisits(v),k=f.elements.guest.value,guest=data.minorVisits[k],L=window.PSL;
        const pct=x=>x>0&&x<.0001?'不足 0.0001%':x>99.9999&&x<100?'超过 99.9999%':number(x)+'%';
        const who=`<div class="ls-visit-face">${L.portrait(guest.face,guest.label)}<div><b>${esc(guest.label)}</b>
          <p class="ls-muted">${guest.random?'随机外观示例':'固定形象'} · ${esc(k)}</p></div></div>`;
        const links=guest.people.map(id=>{
          const p=L.people.get(id);
          return `<a href="${esc(L.url('person',id))}#one-${esc(k)}">${esc(p.kind==='柜台记录'?'查柜台记录':p.buyer||p.market?'查收购条件':'查来访详情')} →</a>`;
        }).join('　');
        const table=v.endless?'':`<dl class="ls-arrivals">${r.stages.map(([a,b,odds])=>`<div><dt>第 ${a}${b?'–'+b+' 天':' 天起'}</dt><dd>${odds===100?'每天抽一次':odds+'% 抽一次'}</dd></div>`).join('')}</dl><p>名单有剩余位置时才会抽取。抽完不重置。</p>`;
        const note=v.endless?'无尽模式不走这张名单。':v.known?
          !r.remaining?'名单已空，不再抽取。':v.picked?'这个位置已经抽走，不会再次参加。':
          '若目标还在，今天抽中他的机会是 '+r.rate+'% ÷ '+r.remaining+' 个位置。':
          '从新局起算，到第 '+v.day+' 天结束累计抽到这位的机会约 '+pct(r.cumulative)+'。';
        return outcome(v.endless?'无尽模式跳过':v.day<r.first?'最早从第 '+r.first+' 天开始':'今天抽中这位的机会约 '+pct(r.today),note,who+links+table);
      }
    },
    mentorGoods:{
      title:'导师给的东西去哪找？',
      note:'按内部天数查。选一件物品，会保留同一批发放的其他东西。这里只列教学和相关开局物资，实际放下还要有空间。',
      fields:choose('model','要找的物品',[['','全部教学物资'],...W.mentorModels.map(k=>[k,items.get(k).name])],'')+
        choose('role','开局身份',Object.entries(W.mentorStarts),'APPRENTICE')+
        choose('path','发放方式',[['intro','正常序章'],['skip','跳过序章'],['service','购买辨别假货']],'intro')+
        input('day','内部第几天（0 看全程）',0,0,1000000)+check('ban','被配给站拒之门外')+
        check('bought','发放前已买辨别假货')+check('stamp','购买前已介绍食品券')+check('injector','购买前已介绍免疫宁')+
        check('welfare','低保户')+check('sentinel','哨兵崩溃综合征'),
      setup(f){
        const e=f.elements,rock=e.role.value==='ROCK_BOTTOM',service=e.path.value==='service';
        const specialist=!rock&&e.role.value!=='APPRENTICE',intro=e.path.value==='intro'&&!rock;
        const relevant=(...keys)=>!e.model.value||keys.includes(e.model.value);
        const stamps=relevant('stamp_guide','logo_checker','tutorial_page');
        const on=n=>!intro||!+e.day.value||+e.day.value===n;
        onlyWhen(e.day,intro);
        onlyWhen(e.ban,on(11)&&(stamps||(!intro&&!service&&e.model.value==='tutorial_book'))&&(!service||specialist));
        onlyWhen(e.bought,intro&&specialist&&(on(11)&&stamps||on(25)&&relevant('injector_guide')));
        onlyWhen(e.stamp,service&&specialist&&stamps);onlyWhen(e.injector,service&&specialist&&relevant('injector_guide'));
        onlyWhen(e.welfare,!service&&on(1)&&relevant('stamp_guide','magnifier','tutorial_page'));
        onlyWhen(e.sentinel,!service&&on(1)&&relevant('injector_guide','magnifier'));
      },
      calc(v,f){
        const e=f.elements,r=W.mentorGoods({...v,role:e.role.value,model:e.model.value,path:e.path.value});
        const linked=new Set();
        const gift=({id,label})=>{
          const name=r.model===id?`<strong class="ls-target-stock">${esc(label)}</strong>`:esc(label);
          if(id==='tutorial_page'||id===r.model||linked.has(id))return name;
          linked.add(id);
          return `<a href="${window.PSL.url('item',id)}">${name}</a>`;
        };
        const row=t=>`<div><dt>${t.day?'第 '+t.day+' 天':esc(t.who)}</dt><dd>${esc((t.day?t.who+' · ':'')+t.where)}
          <small>${t.gifts.map(gift).join('、')}</small></dd></div>`;
        return outcome(r.heading,r.rows.length?'':'这组条件下没有查到对应发放。',r.notes.map(t=>`<p>${esc(t)}</p>`).join('')+
          (r.rows.length?`<dl class="ls-arrivals">${r.rows.map(row).join('')}</dl>`:'')+
          (r.model||r.rows.some(t=>t.gifts.some(g=>g.id==='tutorial_page'))?
            `<p><a href="${window.PSL.url('item',r.model||'tutorial_page')}">${r.model?'查'+esc(items.get(r.model).name)+'的其他来源':'查看这些笔记共用的教学页 →'}</a></p>`:''));
      }
    },
    storyDates:{
      title:'按本局的起始日核对来访',
      note:'使用游戏内部天数。默认日期可改。无尽模式跳过乔治奥、伦警官、埃莉诺和塞尔皮科的常规个人剧情。下方有剧情提示。',
      fields:choose('line','人物',Object.entries(W.plotRoutes).map(([k,v])=>[k,v[0]]),'georgio')+
        input('start','本线起始日',6,0,1000000)+input('extra','已延长的晚数',0,0,1000000),
      setup(f){
        const e=f.elements,k=e.line.value;
        if(f.dataset.line&&f.dataset.line!==k){
          e.start.value=k==='smith'?'':data.stories.starts[k]??1;
          e.extra.value=0;
        }
        f.dataset.line=k;
        e.start.parentElement.firstChild.textContent=k==='smith'?'初遇记录日':'本线起始日';
        onlyWhen(e.start,k!=='mentor');onlyWhen(e.extra,k==='serpico');
      },
      calc(v,f){
        const r=W.storyDates({...v,line:f.elements.line.value});
        const target={
          mentor:['mentor-goods','查开店和导师分别发什么'],
          georgio:['georgio-loan','带入借款安排，查还款日'],
          eleanor:['eleanor-days','带入起始日，按选择查后续'],
          serpico:['serpico-food','带入本线日期和延长晚数，查送餐']
        }[r.line];
        const context=r.line==='mentor'?'':'&amp;from=story&amp;start='+r.start+(r.line==='serpico'?'&amp;extra='+v.extra:'');
        const next=target?`<p><a data-story-next="${target[0]}" href="mechanics.html?id=${target[0]}${context}#try">${target[1]} →</a></p>`:'';
        const owner=r.line==='eleanor'?'visit-eleanorUncle':r.person;
        const offers=window.PSL.people.get(owner)?.offers||{};
        const row=t=>{
          const branch=Object.keys(offers).find(code=>offers[code].line===r.line&&offers[code].offset===t.day-r.start);
          const link=branch?`<a href="${esc(window.PSL.url('person',owner))}&amp;start=${r.start}#offer-${esc(branch)}">${esc(t.title)}</a>`:esc(t.title);
          return `<div><dt>第 ${t.day} 天</dt><dd>${link}${t.condition?`<small>${esc(t.condition)}</small>`:''}</dd></div>`;
        };
        return outcome(r.summary,'',`${next}<dl class="ls-arrivals">${r.rows.map(row).join('')}</dl>
          <p>${r.line==='smith'?'已举报或状态标记为 1 时跳过周回访。这里只列前四次。':r.line==='eleanor'?'须剧情仍可继续。后续按已发生的选择和日期检查。':'表中是安排或检查日期，实际到店还受剧情状态和来访队列影响。'}</p>
          `);
      }
    },
    georgioLoan:{
      title:'借出多少，最早何时检查还款？',
      note:'填实际借出日和当时现金。最早检查日不保证到店。未借出或已经还清时不再计算。',
      fields:input('day','实际借出日',43,0,1000100)+input('cash','借出前现金（¢）',1003,0,100000000)+
        choose('share','借出比例',[[25,'四分之一'],[50,'一半']],25),
      calc(v){
        const r=W.georgioLoan(v);
        return outcome(r.summary,'借出后剩余 '+number(r.after)+' ¢。',r.amount?`<dl class="ls-arrivals">
          <div><dt>第 ${r.early} 天起</dt><dd>房租或按揭日<small>房产尚未付清且现金少于本次应付款</small></dd></div>
          <div><dt>第 ${r.normal} 天起</dt><dd>常规还款检查<small>当天不是房租日，且仍有借款记录</small></dd></div></dl>`:'');
      }
    },
    foodRun:{
      title:'塞尔皮科还差多少热量？',
      note:'离开垃圾倾倒场时结算。没放的填 0。收成按默认种子计算，改过特性请用下方的其他有效千卡。',
      fields:choose('method','送餐方式',[['ground','自己送到垃圾倾倒场'],['cash','送信时付 150 ¢'],['favor','送信时用声望选项']],'ground')+
        '<div class="ls-meal-pair">'+choose('food','第一种食物',mealChoices,'cup_noodle')+input('units','件数',2,0,10000)+'</div>'+choose('foodView','第一种形态',mealViews,'base')+
        '<div class="ls-meal-pair">'+choose('other','第二种食物',mealChoices,'cat_bar')+input('more','件数',1,0,10000)+'</div>'+choose('otherView','第二种形态',mealViews,'base')+
        input('cash','目前现金（¢）',150,0,100000000)+input('rep','下层区声望',40,-100000,100000)+
        '<details class="ls-fold ls-food-more"><summary>本局日期、已送进度与其他条件</summary><div class="ls-inputs">'+
        input('start','本线起始日',40,0,1000000)+input('day','本次离开日',48,0,2000100)+
        input('already','此前已计千卡',0)+input('extra','已延长几晚',0,0,1000000)+
        input('kcal','其他有效千卡',0)+check('extended','今天已经延长过')+
        check('stashed','这些食物全在藏匿处')+check('unread','尚未触发送信对话')+
        check('reported','已经举报')+'</div></details>',
      setup(f){
        const e=f.elements,method=e.method.value,self=method==='ground';
        const before=Number(f.dataset.start);
        const more=f.querySelector('.ls-food-more');
        for(const row of f.querySelectorAll('.ls-meal-pair'))row.hidden=!self;
        setupMeal(f,'food',self);setupMeal(f,'other',self);
        if(!f.dataset.start&&(+e.start.value!==40||+e.day.value!==48||+e.extra.value||+e.already.value||+e.kcal.value||e.stashed.checked||e.reported.checked||e.unread.checked))more.open=true;
        if(!self&&!e.reported.checked&&f.dataset.method!==method)more.open=false;
        f.dataset.method=method;
        if(e.start.value!==''&&e.start.validity.valid){
          if(Number.isFinite(before)&&+e.day.value===before+8)e.day.value=+e.start.value+8;
          f.dataset.start=e.start.value;
        }
        for(const k of ['day','extra','already','food','units','other','more','kcal','stashed','unread'])onlyWhen(e[k],self);
        onlyWhen(e.extended,self&&+e.extra.value>0);
        onlyWhen(e.cash,method==='cash');onlyWhen(e.rep,method==='favor');
      },
      calc(v,f){
        const e=f.elements,method=e.method.value;
        const foodView=e.foodView.value,otherView=e.otherView.value;
        const r=W.foodRun({...v,method,food:e.food.value,other:e.other.value,foodView,otherView});
        const detail=r.reason&&!r.fed&&!r.follow?(v.reported?'':!r.ground?'两个代送选项分别判断，也可自行供餐。':
          r.today>=r.days.due?'窗口已过，不能靠再放食物延长。':'当前还差 '+number(r.left)+' 千卡。'):
          r.follow?'条件保持时，第 '+r.days.officer+' 天警官回访，第 '+r.days.document+' 天选择文件。之后的安排另看选择。':'';
        const windowInfo=v.reported?'':`<p>送信日为第 ${r.letter} 天。${r.fed?'已达标，不再增加晚数。':
          '最后可送到第 '+r.days.last+' 天晚间，第 '+r.days.due+' 天结算。'}${r.ground&&!r.reason&&!r.fed?'今天之后还有 '+r.remaining+' 晚。':''}</p>`;
          const products=r.ground?[[e.food.value,v.units,foodView],[e.other.value,v.more,otherView]].filter(([,n])=>n>0).map(([k,n,key])=>{
          const i=window.PSL.viewOf(k,key),per=W.mealValue(k,key),row=mealForms[k]?.[key];
          const effect=row?.rank?' · '+(row.rank>0?'营养丰富 I':'营养匮乏 II')+' 已计入':'';
          const text=!per?(key==='fertilized'?'受精后不再按食物计入。':'未中和的梦帽菇不计入。'):
            per+' × '+number(n)+' = '+number(per*n)+' 千卡'+effect+(r.reason?'（本次未计入）':'');
          const icon=f.closest('#qa-practice')?`<span class="ls-chip">${window.PSL.tile(i,28)}<span>${esc(window.PSL.viewName(i))}</span></span>`:window.PSL.pictureLink(i);
          return `<div>${icon}<small>${esc(text)}</small></div>`;
        }).join(''):'';
        return `<strong>${window.PSL.withUnits(r.summary)}</strong>${detail?`<p>${window.PSL.withUnits(detail)}</p>`:''}${windowInfo}${products?`<div class="ls-meals">${products}</div>`:''}`;
      }
    },
    packValue:{
      title:'包装和内容物合计多少？',note:'按原版满装预设指定的单一内容物、完好初始状态估值。种子包换装、额外特性、行情和议价另计。',
      fields:choose('model','包装',Object.keys(data.processing.packages).map(k=>[k,items.get(k).name]),'beerCase')+
        input('amount','当前件数',8,0,10)+maxButton('装满'),
      setup(f){
        const e=f.elements,t=data.processing.packages[e.model.value];
        e.amount.max=t.count;
        e.amount.parentElement.firstChild.textContent=items.get(t.product).name+'（0‑'+t.count+'）';
      },
      calc(v,f){
        const k=f.elements.model.value,r=W.packValue(k,v.amount);
        const image=r.view?window.PSL.pictureLink(r.view):'';
        return `<strong>${window.PSL.withUnits(r.title)}</strong><p>${window.PSL.withUnits(r.line)}</p>
          ${image?`<div class="ls-pack-view">${image}</div>`:''}<p>${esc(r.check)}</p>
          <p><a data-pack-check href="mechanics.html?id=market&amp;model=${esc(k)}&amp;n=${r.count}#try">按当前装量核对买家与预算 →</a></p>`;
      }
    },
    moduleFit:{
      title:'比较装入前后与空板摆法',note:'每套方案单独计算。用自有、可用、初始属性的模组，不计词条、节点、相邻效果、低功耗或专用模组。',
      fields:choose('machine','目标机器',slotChoices,'moisture_farm')+choose('stage','扩建阶段',[[0,'未扩建'],[1,'扩建 1 级'],[2,'扩建 2 级']],0)+
        choose('mode','比较方式',[[0,'按指定数量'],[1,'同一种形状放到最多'],[2,'同款混排 · 主属性最高']],2)+
        choose('model','要装的模组',shapeChoices,'system_module_quality:base')+choose('rival','与另一套对比',[['','不对比'],...shapeChoices],'')+
        input('quantity','每套新增几块',1,1,100)+stat('quality','原有质量')+stat('performance','原有性能')+stat('efficiency','原有效率')+
        '<p data-fit-label></p>',
      setup:fitSetup,calc:fitCalc
    },
    waterQuote:{
      title:'水和容器分开估值',note:'按单件的实际装入量计算。储水罐初始 20 L，扩容后最多 50 L。未计其他特性、额外内容和议价。只知道当前标签时，保留“不对比”。',
      fields:choose('model','容器',choices('waterTrade'),'water_jug')+
        choose('grade','当前水质',quoteGrades,0)+input('ml','装入量 mL',6000,0,W.maxMl,.001)+maxButton('满装')+
        choose('wear','容器外壳',[[0,'无磨损'],[-50,'二手'],[-75,'破旧']],0)+
        choose('actual','对比揭示后水质',[[-1,'不对比'],...quoteGrades],-1)+
        `<details class="ls-quote-factors"><summary>行情与最终倍率</summary>
          <p>行情含事件，填修正百分数。若上涨 50% 全来自事件，前两项都填 50。正常最终倍率填 100。</p>
          <div class="ls-inputs">${stat('market','行情总修正')}${stat('event','其中事件')}${input('final','最终倍率（%）',100,0,1000,.01)}</div></details>`,
      setup:quoteSetup,calc:quoteCalc
    },
    cellQuote:{
      title:'按余电点数估值',note:'填当前剩余点数。四种电池按初始上限计算，未计市场、其他特性和议价。',
      fields:choose('model','储电电池',choices('cellValue'),'energy_credit_ext')+input('charge','剩余电量 · 点',2,0,1000)+maxButton('满电'),
      setup:quoteSetup,calc:quoteCalc
    },
    visits:{
      title:'查退休商人哪天排班',note:'输入游戏内部天数。全表从当天起，按下一次日期排序。选中一位商人，可再核对开局和缺货牌。',
      fields:input('day','从内部第几天起',9)+choose('merchant','要找谁',[['','全部退休商人'],...data.processing.weekly.map(t=>[t.person,window.PSL.people.get(t.person).name])])+
        choose('gate','开局或解锁条件',[[0,'未确认'],[1,'已满足'],[2,'未满足']])+check('blocked','自有缺货牌在展示柜拒接此人'),
      setup(f){
        const one=!!f.elements.merchant.value;
        for(const field of ['blocked','gate'])onlyWhen(f.elements[field],one);
      },
      calc:(v,f)=>{
        const merchant=f.elements.merchant.value,rows=W.visitDates({...v,merchant});
        const today=rows.filter(t=>t.today);
        const title=merchant?rows[0].status:today.length?'当天有 '+today.length+' 位符合日期':'当天没有退休商人排班';
        return outcome(title,merchant?rows[0].extra:'只查常规周表。解锁升级可能另约一次，队列过滤也会影响实际来访。',rows.map(t=>
          `<p>第 ${t.next} 天 · ${personLink(t.person)}${t.today?'（今天，下一轮第 '+t.after+' 天）':''}<br>需满足「${esc(t.gate)}」</p>`).join(''));
      }
    },
    bottles:{
      title:'打几只空瓶要多少电',note:'按单机逐次按按钮。用电池时填当前余电。每次取走成品，保持输出区有连续空位。',
      fields:choose('bottle','要打印的瓶型',data.processing.bottles.map(t=>[t.id,items.get(t.id).name]),'large_bottled_water')+
        input('quantity','计划瓶数',3,1,1000000)+input('upgrades','累计升级次数',9,0,9)+input('power','可用电量',25)+check('full','当前输出区放不下这只瓶'),
      calc:(v,f)=>{
        const r=W.bottleRun({...v,bottle:f.elements.bottle.value,space:!v.full});
        const title=r.remaining?'还需升级 '+r.remaining+' 次':v.full?'先腾出位置，本次不扣电':'可打 '+r.printed+' 只，耗 '+r.spent+' 电，余 '+r.left+' 电';
        return outcome(title,`输出区 ${r.width} × 4。单只 ${r.w} × ${r.h}，每次 ${r.cost/v.quantity} 电。${v.quantity} 只共需 ${r.cost} 电。${r.short?'按计划还差 '+r.short+' 电。':''}${r.remaining||v.full?'条件不满足时不会扣电。':''}`);
      }
    },
    displayRank:{
      title:'水类能否分到展示柜名额',note:'填游戏用来排名的议价值合计。若只知道标价，可改数做假设试算。已有分类合计时别重复加配给。',
      fields:flowDay+input('attraction','店铺吸引力',250)+input('water','普通容器水与瓶装泉水 ¢',0)+input('rations','密封配给和好运水 ¢',30)+
        input('above','合计比水类更高的其他类别数',0,0,30)+input('ties','与水类同值的其他类别数',0,0,30)+
        check('service','正在使用「买家推荐」')+check('first','已解锁展示柜扩建 I')+check('second','已解锁展示柜扩建 II')+check('damaged','店铺遭到破坏'),
      calc:v=>{
        if(W.shelfGate(v))return outcome('不进入类别选客',W.shelfGate(v));
        const r=W.displayRank(v);
        const next=r.eligible==='in'?waterNext('showcase',{from:'rank',day:v.day,skip:+v.skip,attraction:v.attraction,rationOnly:+!v.water},
          v.water?'带入当天条件，另填选客用的当前价值':'只摆配给或好运水，按 0 ¢ 查水客'):'';
        return outcome({in:'水类进入候选',out:'水类未进入候选',tie:'卡在同值边界，先核对柜内顺序'}[r.eligible],
          `水类排名用值 ${number(r.ranked)} ¢，共 ${r.slots} 个类别名额。${v.damaged?'受破坏时最低保留 1 个。':''}选人另算，配给和好运水不计入 145 和 350 的门槛。`,next);
      }
    },
    pipeCost:{
      title:'接通水龙头要花多少钱',note:'按预设难度逐项取整、优先扣恩惠。已有「管道畅通」可直接用两种水。若本局自定义了升级价格，请以游戏为准。',
      fields:choose('from','已解锁到',[[0,'未开水资源交易'],...services],0)+choose('to','计划解锁到',services,3)+difficultyFields+
        input('favor','现有王尔德恩惠',0,0,1000000)+choose('wild','王尔德相关特质',[[0,'无'],[1,'王尔德的红人'],[-1,'王尔德的眼中钉']],0)+
        check('pillar','已取得下层区传奇')+check('foreign','有「专家」，水类为未开通的外行组')+input('outside','已开的其他外行组数',0,0,20),
      setup:f=>{
        const first=f.elements.from.value==='0';
        onlyWhen(f.elements.foreign,first);
        onlyWhen(f.elements.outside,first&&f.elements.foreign.checked);
      },
      calc:(v,f)=>{
        const r=W.pipeCost({...v,difficulty:f.elements.difficulty.value});
        return outcome(r.rows.length?`还需现金 ${number(r.cash)} ¢`:'已满足目标',
          `合计 ${number(r.total)} ¢，其中恩惠抵扣 ${number(r.used)}。`,
          r.rows.length?'<ul>'+r.rows.map(t=>`<li>${esc(t.name)} ${number(t.cost)} ¢${t.multiplier>1?'（跨行倍率 ×'+t.multiplier+'）':''}</li>`).join('')+'</ul>':'');
      }
    },
    tapFill:{
      title:'还要接几次才满',note:'按同一天、同一水源、没有滤芯计算。空容器从 0 开始。有余液时，次数从填入的液量开始算。容量与液量可填到 0.001 mL。',
      fields:input('capacity','总容量 mL',pipe.start,.001,W.maxMl,.001)+input('prior','接水前已有 mL',0,0,W.maxMl,.001)+
        check('known','知道原有杂质总量')+input('impurity','原有杂质 µL','',0,W.maxUl)+
        input('steps','已接次数',2,1,100)+input('purity','今日管线纯度 %',90,80,91.5,.01),
      setup:f=>{
        const e=f.elements,hasLiquid=+e.prior.value>0;
        onlyWhen(e.known,hasLiquid);onlyWhen(e.impurity,hasLiquid&&e.known.checked);
      },
      calc:v=>{
        const r=W.tapFill(v);
        const fill=v.prior?'从原有液量起，本次加入 '+ml(r.added)+'。':'空容器接满共需 '+r.full+' 次。';
        const content=r.actual==null?'原有成分未知，混合后请重新检测。':'水成分 '+number(r.water)+' µL，实际纯度 '+W.percent(r.actual)+'。';
        const next=r.water?waterNext('nights',{from:'tap',ul:r.volume,impurity:r.volume-r.water},'用当前液量和实际杂质估算净化晚数'):'';
        return outcome((v.prior?'现有 ':'已接 ')+ml(r.volume)+' · '+(r.room?'还差 '+number(r.room)+' µL':'已满'),
          fill+(r.more?'现在还需 '+r.more+' 次。':'')+content,next);
      }
    },
    reservoir:{
      title:'扩容后能装多少',note:'从储水罐当前标称容量开始。同一种材料连续扩容，按金属锭真实纯度计算。到顶后不能再放材料。',
      fields:input('current','当前容量 mL',pipe.start,pipe.start,pipe.limit,1000)+
        lookup('material','使用的材料',['废金属',...data.processing.ingots.map(t=>t.name+'金属锭')],6)+input('count','尝试扩容次数',1,1,100),
      calc:v=>{
        const r=W.reservoir(v);
        return outcome(`${number(r.current)} → ${number(r.after)} mL`,
          r.actions?`有效扩容 ${r.actions} 次，增加 ${number(r.added)} mL。${r.lost?'末次有 '+number(r.lost)+' mL 超出上限。':''}${r.needed>r.actions?'再用同档材料扩容 '+(r.needed-r.actions)+' 次可满。':'已达到上限。'}`:'已经满级，不能继续扩容。',
          waterNext('tap',{from:'tank',capacity:r.after},'按 '+number(r.after)+' mL 的容量查接水次数'));
      }
    },
    backpacks:{
      title:'这回到博士店里，哪种背包会入选',note:'只算亲自到店的常规背包分支。填游戏内部天数和已经计入的累计投资加成，勾选当前持有的款式。',
      fields:input('day','内部天数',40,0,100000)+input('bonus','累计投资加成',0,0,100000)+check('large','已有大号')+check('medium','已有基础款')+check('small','已有小号'),
      calc:v=>{
        const r=W.backpacks(v);
        return outcome('三款都不入选的概率 '+chance(r.none),'上面一款没入选，才继续检查下一款。小挎包单独检查。',
          r.options.map(o=>'<p>'+esc(items.get(o.id).name)+'　'+(o.owned?'已持有，跳过':chance(o.chance)+' 入选（轮到时 '+chance(o.roll)+'）')+'</p>').join(''));
      }
    },
    storage:{
      title:'对比两个容器的占格和内部格数',note:'仅比较创建时的空网格。专用包装、归属、不能套放、已有内容物和物品形状都会影响可用空间。',
      fields:['a','b'].map((k,i)=>choose(k,'容器'+(i+1),data.items.filter(it=>it.fields.storageGrid).map(it=>[it.id,it.name]),i?'backpack_large':'backpack_medium')).join(''),
      calc:(v,f)=>{
        const [a,b]=['a','b'].map(k=>W.storage(f.elements.namedItem(k).value));
        const row=r=>r.name+'占 '+r.outer+' 格，内部 '+(r.grid[3]?r.grid[3]+' 页，每页 ':'')+r.grid.slice(0,2).join(' × ')+
          (r.grid.length===3?' 不规则区域，可用 ':'，共 ')+r.inner+' 格。'+(r.grid[3]?'单件不能跨页。':'')+
          (r.id==='tutorial_book'?'只收教学页，排满 25 张。':'')+(items.get(r.id).expandedGrid?'升级后内部 170 格。':'')+
          (r.pack?'满装预设为 '+r.pack.count+' 份'+items.get(r.pack.product).name+'。':'');
        const delta=n=>n>0?'多 '+n+' 格':n===0?'一样':'少 '+(-n)+' 格';
        return outcome('第二件内部'+delta(b.inner-a.inner)+'，外部占格'+delta(b.outer-a.outer),row(a),'<p>'+esc(row(b))+'</p>');
      }
    },
    programmer:{
      title:'改写后过一晚，能存几次',note:'先扣今天成功的次数，再过夜。填普通电池可供的电量。超科技型初始为 1 级，每消耗一台普通机升 1 级。',
      fields:choose('model','编程器',[[0,'普通'],[1,'超科技']],0)+input('step','超科技等级',2,1,89478485)+input('stored','当前储能',120,0,2147483647)+input('rewrites','今天成功改写次数',0,0,89478485)+input('supply','电池剩余电量',24,0,2147483647),
      setup:f=>onlyWhen(f.elements.step,f.elements.model.value==='1'),
      calc:v=>{
        const r=W.programmer({...v,hyper:!!v.model});
        const why=r.full?'普通型已满，不再取电。':r.paid?'电池扣 '+r.paid+'，实际存入 '+r.gain+'。':'要一次供足 '+r.rate+' 点，本晚不扣电。';
        return outcome(`过夜后可改写 ${number(r.after)} 次`,`当前可改写 ${number(r.charges)} 次，过夜前储能 ${number(r.rest)}。${why}次日储能 ${number(r.next)}。`);
      }
    },
    rewrite:{
      title:'保留一条，另一条能洗出什么',note:'按你点选的槽填写。空槽也能写入。结果仅列候选，实际随机抽取一项。',
      fields:choose('item','模组',data.processing.programming.modules.map(k=>[k,items.get(k).name]),'system_module_performance')+
        choose('kept','保留的特性',[['','空槽'],...Object.entries(data.processing.programming.names)],'MODULE_EFFECT_LEARNING_ALGORITHM')+
        choose('current','准备改写的特性',[['','空槽'],...Object.entries(data.processing.programming.names)],''),
      calc:(v,f)=>{
        const pick=k=>f.elements.namedItem(k).value;
        const r=W.rewrite({item:pick('item'),kept:pick('kept'),current:pick('current')});
        return outcome(r.names.length+' 种候选',r.names.join('、')+'。'+(r.unusual?'这对输入在常规改写中互斥或重复，请复核面板。':''));
      }
    },
    perfume:{
      title:'自动补充型香水还要等几晚',note:'按物品留在夜间会检查的库存中、期间没有使用或转移次数计算。满额过夜会清空进度。',
      fields:input('uses','当前剩余次数',0,0,5)+input('elapsed','本轮已累计晚数',0,0,2)+input('nights','再过几晚',3,0,100000),
      calc:v=>{
        const r=W.perfume(v);
        return outcome('经过 '+v.nights+' 晚剩 '+r.uses+' / 5 次',r.left?'已累计 '+r.elapsed+' 晚，再过 '+r.left+' 晚回满。':'已满。从起点需要 '+r.fullAfter+' 晚。');
      }
    },
    crates:{
      title:'物资箱的幸运和抽取',note:'只算原版随机装填的箱子。假设各次判定独立，按连续概率估算，100% 处忽略浮点端点差异。数字为估计，未核实的空间影响单独标出。',
      fields:choose('box','物资箱',caseBoxes.map(([k])=>[k,items.get(k).name]),'service_box')+
        choose('targetItem','查看物品',[['anyDamagedTape','损坏磁带 · 任意一盘'],...caseItems.map(k=>[k,items.get(k).name])],'toilet_paper')+
        input('spawn','生成时幸运',0,-10000,10000)+input('current','开箱时幸运',0,-10000,10000)+
        check('scanned','已扫描箱内物品')+check('forced','强制开启分支')+check('wine','已解锁酿酒人脉')+
        choose('energyRule','电量条件',[['any','不限电量'],['min','至少达到'],['exact','恰好等于']],'any')+input('energyTarget','目标电量（点）',0,0,250)+
        choose('boxShape','出厂形状',[['any','不限形状'],['base','原形'],...['l','t','c','h','s'].map(k=>[k,k.toUpperCase()+' 形'])],'any')+
        choose('boxEffect','出厂词条',[['any','不限词条'],['zero','无词条'],['one','恰好一条'],['two','恰好两条'],...factoryNames.map(([id,n])=>[id,'含有「'+n+'」'])],'any')+
        check('boxOnly','只要这一条')+input('boxDay','填箱时内部第几天',21,0,100000)+check('boxSkip','已跳过序章'),
      setup:crateSetup,calc:crateOutcome
    },
    exchangeModules:{
      title:'两件模组换回什么',note:'按交易已开启、成功扣除这两件物品、回报能放入垃圾桶的情况计算。可以选同一型号两次，需要两件实物。只列普通商品资料中的可选项。',
      fields:choose('one','第一件',moduleOptions,'system_module_performance')+choose('two','第二件',moduleOptions,'system_module_efficiancy'),
      calc:(_,f)=>{
        const r=W.exchangeModule(f.elements.one.value,f.elements.two.value),rows=r.rows.map(o=>
          `<div><dt>${window.PSL.itemLink(o.id)}</dt><dd>${o.weight===0?'普通池已排除':chance(o.percent)+(o.weight===null?' · 先抽':' · 权重 '+o.weight)}</dd></div>`).join('');
        return outcome('普通池剩余权重 '+r.total,'先抽受限核心。没抽到时，再按剩余权重抽一件。下列为含第一步的总概率。',`<dl class="ls-facts">${rows}</dl>`);
      }
    },
    career:{
      title:'入会费、下一级和展示柜',note:'选择当前等级。连续落空只计算证书进了当日候选却没生成鉴定客的次数。没有计入其他顾客占用名额。',
      fields:rankFields+difficultyFields+input('missed','连续落空次数',0,0,10000)+check('specialist','有「专家」特质，开局既非学徒也非一贫如洗'),
      calc:(v,f)=>{
        const r=W.appraisalCareer({...v,difficulty:f.elements.difficulty.value});
        return outcome('鉴定客抽取参数 '+r.chance+'%',`首次入会 ${r.join} ¢。${r.promotion===null?'已经满级。':'本级需 '+r.threshold+' 点进度，晋级费 '+r.promotion+' ¢。'}即使达到 100% 也可能没有空余名额。`,
          `<p>已解锁 ${r.pool.map(window.PSL.itemLink).join('、')}。${r.fixed.length?'当前不能停接'+r.fixed.map(k=>r.pool.includes(k)?esc(items.get(k).name):window.PSL.itemLink(k)).join('、')+'。':'可选停接项目，至少留一项。'}</p>`);
      }
    },
    appraise:{
      title:'这笔报价能拿多少鉴定费？',note:'输入鉴定真值和打算报出的价格。进度填当前点数，默认从 0 起算。不耐烦填当前值。更换难度只改变进度倍率。',
      fields:input('truth','真值 ¢',300,1,9000000)+input('quote','报价 ¢',315)+rankFields+difficultyFields+
        input('impatience','不耐烦',0,0,100)+input('progress','已有进度',0,0,250,0.25)+check('declined','已永久拒绝晋级'),
      setup:f=>onlyWhen(f.elements.progress,+f.elements.rank.value!==3&&!f.elements.declined.checked),
      calc:(v,f)=>{
        const r=W.appraise({...v,difficulty:f.elements.difficulty.value});
        const progress=!r.threshold?'已满级。':v.declined?'已停止晋级。':`进度 ${number(r.progress)} / ${r.threshold}（${r.change>0?'+':''}${number(r.change)}）。`;
        const bill=r.accepted?`底费 ${r.base} ＋ 报价 × ${r.rate}% 取整。`:r.reason+'。'+(r.walkout?'顾客离开。':'不耐烦变为 '+r.after+'。');
        const beyond=W.appraise({truth:v.truth,rank:v.rank,quote:r.perfect[1]+1});
        const peak=W.appraise({truth:v.truth,rank:v.rank,quote:r.perfect[1]});
        return outcome(r.label+' · '+(r.accepted?'鉴定费 '+number(r.fee)+' ¢':'没有鉴定费'),bill+progress,
          `<p>完美报价 ${money(r.perfect)}。在顾客仍有耐心时，报 ${number(r.perfect[1])} ¢ 可得 ${peak.fee} ¢，多报 1 ¢ ${beyond.accepted?'可得 '+beyond.fee+' ¢':'会被拒绝'}。</p>`);
      }
    },
    hand:{
      title:'机械手估价',note:'按鉴定指南与检视结果填写，附加分选指南所列金额之和。只用于游戏内估价。',
      fields:lookup('material','材料',['铝合金','碳复合材料','镀金'])+lookup('signal','控制接口',['EMG','EMG+','神经接口','未指定'])+
        lookup('wear','品相',['完好','磨损','损坏'])+lookup('bonus','附加分合计',['无','+50','+80','+130'])+appraisalFields,
      calc:v=>{
        const r=W.mechanicalHand(v);
        return valuation(v,r,'套装加成 +'+r.set+' ¢，计入后小计 '+r.raw+' ¢。最低按 50 ¢。');
      }
    },
    fuel:{
      title:'等离子燃料匣估价',note:'防伪标和外壳分开查。选择实际标志、颜色和所有适用的品相，不凭外壳图案补全。',
      fields:lookup('seal','防伪标',['无','WLD','ZHS','RNR','IGN'])+lookup('color','颜色',['标准','低级','高级'])+
        lookup('wear','磨损',['无','轻度','重度'])+check('crack','破裂')+check('exposed','螺丝外露')+check('reinforced','加固处理')+appraisalFields,
      calc:v=>{
        const r=W.plasma(v);
        return valuation(v,r,'防伪标与品相组合 +'+r.premium+' ¢，计入后小计 '+r.raw+' ¢。最低按 90 ¢。');
      }
    },
    sandwich:{
      title:'肋明治估价',note:'按包装逐项填写。达夫雷与 Ribwich 是两个标志。日期或工厂信息缺失时直接勾选缺失项。',
      fields:input('year','生产年份',425,0,9999)+input('month','月份',1,0,99)+input('plant','包装工厂编号',1,0,9999)+
        choose('logo','Ribwich 标志',[[-1,'无'],[0,'正确'],[1,'错误']],-1)+check('opened','已开封')+check('missing','生产信息或工厂标注缺失')+
        check('badBrand','达夫雷标志错误或缺失')+check('bun','芝麻面包')+check('pickles','加量酸黄瓜')+check('double','双层肉饼')+appraisalFields,
      calc:v=>{
        const r=W.ribwich(v);
        return valuation(v,r,r.errors.length?r.errors.join('、')+'。任一项就按 40 ¢。':
          `第 ${r.period} 批，包装厂 ${r.plantBonus>=0?'+':''}${r.plantBonus} ¢。${r.firstOrLast?'首月或末月 +50 ¢。':''}${v.bun?'豪华版 +300 ¢。':''}${v.double?'双层肉饼 +800 ¢。':''}`);
      }
    },
    market:{
      title:'这件货谁收？',note:'选来客查拒收原因。议价填 0 只看需求。初始预算未计加成和已花金额。容器可切换水质，揭示后按实测重查。',
      fields:'<label class="ls-lookup">筛选商品<input type="search" data-filter-goods maxlength="64" placeholder="输入名称、别名或 ID" autocomplete="off"></label>'+
        choose('item','商品',data.items.filter(i=>W.tradeGoods.has(i.id)).map(i=>[i.id,i.name]).sort((a,b)=>a[1].localeCompare(b[1],'zh-CN')),'toilet_paper')+
        choose('variant','当前形态',[...new Set(Object.values(data.trade.forms).flatMap(v=>Object.keys(v)))].map(k=>[k,k]),'base')+
        choose('who','收购分支',[['','只看有来访线索的匹配'],...W.tradeRoutes.map(r=>[r.id,(r.pending?'入口待核 · ':'')+r.name+(r.water?' · 验水':'')])],'')+
        choose('grade','容器状态',[[-1,'空容器'],...quoteGrades],-1)+
        input('day','内部天数',0,0,1000000)+jackFunds+input('ask','本次议价 ¢',0)+input('fill','原装份数',0,0,10)+
        input('standing','下层区声望整数',0,-100,100)+check('again','本轮已卖过相同 ID')+check('priorUnit','本轮已单独卖过同款内容物'),
      setup(f){
        const el=f.elements,field=el.namedItem('item'),find=f.querySelector('[data-filter-goods]'),term=window.PSL.norm(find.value);
        if(find.dataset.applied!==term){
          if(!field.stock)field.stock=Array.from(field.options);
          const before=field.value;
          const variants=window.PSL.formSearch(term);
          const opts=field.stock.filter(o=>!term||variants.some(i=>i.id===o.value)||window.PSL.words.get(o.value).some(k=>k.includes(term)));
          field.replaceChildren(...opts);
          if(opts.some(o=>o.value===before))field.value=before;
          if(variants.length){field.value=variants[0].id;f.dataset.picked=variants[0].variant.key;}
          find.dataset.applied=term;
        }
        const item=field.value,forms=data.trade.forms[item];
        if(f.dataset.item!==item||f.dataset.picked){
          const initial=f.dataset.picked||(!f.dataset.item?el.variant.value:'base');
          const states=forms?items.get(item).view.states:[];
          el.variant.innerHTML=states.map(s=>{
            const title=forms[s.key].name;
            return opt(s.key,title?(s.key==='fertilized'?title:title+' · '+s.label):s.label);
          }).join('');
          if(forms&&Object.hasOwn(forms,initial))el.variant.value=initial;
          delete f.dataset.picked;
        }
        onlyWhen(el.variant,!!forms);
        const pack=data.processing.packages[field.value];
        onlyWhen(el.fill,!!pack);
        onlyWhen(el.grade,!!items.get(field.value)?.waterTrade);
        if(f.dataset.item&&f.dataset.item!==field.value)el.grade.value=-1;
        if(pack){
          if(f.dataset.item&&f.dataset.item!==field.value)el.fill.value=0;
          el.fill.max=pack.count;
          el.fill.parentElement.firstChild.textContent=items.get(pack.product).name+'（0–'+pack.count+'）';
        }
        if(f.dataset.item&&f.dataset.item!==field.value)el.again.checked=el.priorUnit.checked=false;
        f.dataset.item=field.value;
        onlyWhen(el.priorUnit,!!pack&&el.fill.valueAsNumber>0);
        const match=el.who.value;
        onlyWhen(el.investment,(!match||match==='jackson')&&W.saleById.get('jackson').inventory.has(field.value));
        onlyWhen(el.standing,W.tradeRoutes.some(r=>(!match||r.id===match)&&r.rule.refusal==='scav'&&r.rule.conditional.includes(field.value)));
      },
      calc(v,f){
        const item=f.elements.namedItem('item').value,who=f.elements.who.value,L=window.PSL;
        if(!item)return outcome('没有匹配的商品','请换一个关键词，或清空筛选条件。');
        v.variant=f.elements.variant.value||'base';
        const list=W.shopOffers({...v,item,who});
        const box=data.processing.packages[item];
        const view=box?W.packValue(item,v.fill).view:v.grade>=0?null:L.viewOf(item,v.variant);
        const face=view?L.pictureLink(view):L.itemLink(item);
        const pending=list.filter(r=>r.pending).length;
        const count=list.filter(r=>r.accepted&&!r.pending).length;
        const hidden=who?0:W.tradeRoutes.filter(r=>r.pending&&W.shopOffers({...v,item,who:r.id})[0].accepted).length;
        const intro=who?(list[0].accepted?list[0].status:'这次不能出售'):count+' 条收购分支可继续验货';
        const head=data.trade.forms[item]?L.useOf(view):box?'包装内含 '+items.get(box.product).name+' × '+v.fill+'。':items.get(item).waterTrade?v.grade===-1?'空容器按日用品核对。':'按'+W.waterLabel(v.grade)+'验货。揭示后请重查。':'';
        const hint=(hidden?'另有 '+hidden+' 条验收记录未核到来访入口。':'')+(pending?'这条分支的来访入口待核，未计入常规来客。':who&&list[0].reason?'请核对下方的拒收原因。':list.length?'成交还要看固定标记、待查特性和余额。':
          (data.trade.blocked[item]?data.trade.blocked[item]+'。':'')+'表内未找到匹配。其他剧情或委托另查。');
        const rows=list.map(r=>{
          const p=L.people.get(r.id);
          const detail=[r.special?'验水分支':'',r.accepted&&!r.range[1]?'初始预算为零':'',!who&&r.reason.startsWith('本轮')?'重复拒收':'',r.pending?'入口待核':'',r.conditional&&r.accepted?'本次拒收判定 '+r.refusal+'%':'',
            r.variety&&r.accepted?'需不同品种':'',r.delta&&r.accepted?'市场 '+(r.delta>0?'+':'')+r.delta+'%':'',
            r.code==='inventor'&&r.accepted?'常规买卖 · '+['未投资','投资 I','投资 II'][v.investment||0]:'',
            r.code==='merchant'&&r.accepted?'清仓折扣另算':''].filter(Boolean).join(' · ');
          return `<div class="ls-supply-person ls-bid" data-offer="${esc(r.id)}">${tradeArt(p)}<div>${L.ref('person',r.id,r.name)}
            <span>${esc(r.accepted?money(r.range)+(v.ask?' · '+r.budget:''):r.reason)}</span>${detail?'<small>'+esc(detail)+'</small>':''}</div></div>`;
        }).join('');
        const note=who?W.tradeNote(who):'';
        return outcome(intro,head+hint,'<div class="ls-sample">'+face+'</div>'+rows+(note?'<p>'+esc(note)+'</p>':''));
      }
    },
    counterPrice:{
      title:'比较来客的价格修正',note:'填无其他特性的单件基础金额。只算市场阶段和取整，不处理液体、内容物、额外价值或议价。零售加价填本局实际生效的数值，难度关闭时填 0。',
      fields:choose('client','收购分支',W.saleRoutes.filter(r=>!r.pending&&r.rule.code!=='shadyMerchant')
        .map(r=>[r.id,r.name]),'visit-foodBankBuyer')+input('raw','基础金额 ¢',20,1)+
        input('discount','清仓折扣（%）',15,0,40)+input('markup','店铺零售加价（%）',0,0,100)+input('more','其他市场修正（%）',0,-500,500),
      setup(f){onlyWhen(f.elements.discount,f.elements.client.value==='visit-merchant');},
      calc(v,f){
        const r=W.counterPrice({...v,client:f.elements.client.value}),p=window.PSL.people.get(r.client);
        const pct=x=>(x>0?'+':'')+x+'%';
        const line='来客 '+pct(r.delta)+'、零售 '+pct(r.retail)+'、其他 '+pct(r.more)+'，合计 '+pct(r.market)+'。';
        return outcome(number(r.raw)+' ¢ → '+number(r.value)+' ¢',line,
          `<div class="ls-supply-person">${tradeArt(p)}<div>${window.PSL.ref('person',p.id,r.name)}<small>${esc(W.tradeNote(p.id)||'没有本表列出的专项修正。')}</small></div></div>`+
          (r.ignored?'<p>已排除填写的零售加价。</p>':'')+'<p>此处不检查收购类别或本次余额。</p>');
      }
    },
    cage:{
      title:'笼内占格、磨损和逃出判断',note:'每排 10 格，按实心格数填。活体、死亡和粪便分开算。逃出判断只给当前和扣损后两个快照，不推断当晚结算先后。特殊标记一般留空。',
      fields:input('rows','笼子排数',3,3,8)+input('health','当前完好度',20,0,200)+input('live','活体占格',18,0,80)+input('dead','已死亡占格',0,0,80)+input('waste','粪便占格',0,0,80)+check('flag','确认活体带有额外磨损标记'),
      calc:v=>{
        const r=W.cage(v);
        return outcome(`${r.area} 格 · 拥挤 ${r.crowded} 级 · 本轮磨损 ${r.wear}`,
          `扣后完好度 ${r.next} / ${r.cap}。单只尝试逃出的概率，当前为 ${r.attempt}%，扣损后为 ${r.after}%。${r.dirty?['','达到 25% 卫生判定线。','达到 35% 卫生判定线。'][r.dirty]:'低于卫生判定线。'}${v.health<r.cap?'如先用废金属，当前完好度可恢复到 '+r.repair+'。':''}`);
      }
    },
    ratFeed:{
      title:'分配器这次会扣多少',note:'原版老鼠，满值 500。填夜间扣除消耗后、尝试取食前的饱食。只核算第一个有动物可用储备的分配器和第一份合格散食。',
      fields:input('hunger','取食前饱食',300,0,500)+input('total','储备总量 kcal',1000,0,40000)+input('fish','其中两种鱼料 kcal',900,0,40000)+input('target','目标 %',85,0,100,5)+input('loose','第一份散食 kcal',0,0,1000000),
      calc:v=>{
        const r=W.ratFeed(v);
        return outcome(`可用 ${r.available} kcal · 取走 ${r.draw} kcal`,`${r.consume?'还会消耗一整份散食。':v.loose?'不会再消耗散食。':'没计散食。'}取食后饱食约为 ${number(r.result)} / 500。`);
      }
    },
    ratCuts:{
      title:'按游戏体重折成食物',note:'使用整数体重。只算原版老鼠的物品分配，食物的其他状态另计。',
      fields:input('weight','界面体重',450,1,1000000)+check('ill','带有生病标记'),
      calc:v=>{
        const r=W.ratCuts(v);
        const text=r.quantities.map((q,k)=>q?items.get(['raw_meat','small_raw_meat','morsel','small_morsel'][k]).name+' × '+q:'').filter(Boolean).join('、');
        return outcome(text,`计入分配的体重为 ${r.base}。不足 50 的非零尾数也会折成一小口。`);
      }
    },
    courier:{
      title:'大单解锁与送货日',note:'按常规电话订单计算。填这家的累计进度。整批付款时进度按每件分别折算。开店前下单，当天开门就是第一次队列检查。冷却按新的一天结算。',
      fields:choose('supplier','供货商',Object.entries(data.processing.phone).map(([k,s])=>[k,items.get(s.card).name.slice(3,-1)]),'mining')+
        choose('state','联系状态',[['Regular','常规菜单'],['Introduction','初次介绍'],['Cooldown','冷却中'],['NotResponding','联系人不接听'],['None','号码无效']],'Regular')+
        check('avoided','下层区声望 ≤ −80')+
        input('spent','累计成交 ¢',350,0,2147483647)+check('large','选择大单')+check('early','早晨还没开店')+check('connected','有供货商人脉'),
      setup:f=>{
        const e=f.elements,gate=W.callGate({state:e.state.value,avoided:e.avoided.checked});
        if(f.dataset.contact&&f.dataset.contact!==e.supplier.value)e.spent.value=0;
        f.dataset.contact=e.supplier.value;
        for(const field of [e.spent,e.large,e.early,e.connected])onlyWhen(field,gate.canOrder);
      },
      calc:(v,f)=>{
        const supplier=f.elements.supplier.value,r=W.courier({...v,supplier}),s=data.delivery[supplier];
        const gate=W.callGate({state:f.elements.state.value,avoided:v.avoided});
        if(!gate.canOrder)return outcome(s.name+' · '+(gate.picksUp?'能接通，不能下单':'不能接通'),gate.message,
          f.elements.state.value==='Introduction'&&gate.picksUp?`<p><a href="mechanics.html?id=delivery&amp;supplier=${supplier}&amp;tier=2#try">给这家的赠样留空位 →</a></p>`:'');
        const status=r.unlocked?'已达到大单门槛':'大单还差 '+number(r.left)+' ¢';
        const detail=`${status}，门槛 ${r.unlock} ¢。电话冷却 ${r.cooldown} 天。菜单写 ${r.menu} ${supplier==='brewer'?'瓶':s.unit}。${r.stock!==r.menu?'离线空柜放入 10 支，实机到手净增待核。':''}`;
        return outcome(v.large&&!r.unlocked?'暂时不能选这笔大单':`${r.item} × ${r.stock} · ${r.delay?r.delay+' 天后':'今天'}排入来客`,
          detail+(!v.large||r.unlocked?` 从下单算第 ${r.opens} 次开店入队。`:''),
          `<p><a data-delivery-order href="mechanics.html?id=delivery&amp;supplier=${supplier}&amp;tier=${Number(v.large)}#try">查这单的空位和批发价 →</a></p>`);
      }
    },
    welfare:{
      title:'低保户本周能领多少',note:'只算带低保户特性的档。以早晨开店检查时的数值为准，总估值包含现金。日期从第 1 天算起。',
      fields:input('day','第几天',1,1,1000000)+input('total','店铺总估值 ¢',3000,-10000000,100000000)+input('cash','其中现金 ¢',300,-10000000,100000000),
      calc:v=>{
        const r=W.welfare(v);
        return outcome(r.eligible?(r.amount?`食品券面额 ${r.amount} ¢`:'估值过高，本次不发券'):'今天不发券',`计入分档的财富为 ${number(r.wealth)} ¢。下次检查是第 ${r.next} 天，届时重新核算资产。`);
      }
    },
    cropCycle:{
      title:'一次收获要几轮、多少水',note:'按初始特性、每晚一轮且供水供电不中断计算。矿物消耗单列，实际还会随抽水一起流失，建议预留余量。',
      fields:seeds('bloomberry_seed')+check('again','已收过一次，继续结果')+stat('performance','性能')+stat('efficiency','效率'),
      setup:f=>onlyWhen(f.elements.again,f.elements.seed.value==='bloomberry_seed'),
      calc:(v,f)=>{
        const r=W.cropCycle({...v,seed:f.elements.seed.value});
        return outcome(`${r.nights} 轮 · 用水 ${number(r.water)} mL · 耗电 ${r.totalPower}`,`目标 ${r.progress} 进度，每轮推进 ${r.speed}，耗水 ${r.draw} mL，耗电 ${r.power}。按 ${r.steps} 次营养检查，直接扣除的矿物最多 ${number(r.mineral)} µL。`);
      }
    },
    cropNutrients:{
      title:'一轮里会扣多少健康',note:'按初始特性。只填水成分的毫升数，再单列矿物和一种会伤害植株的杂质，后两栏用微升。先检查营养，再扣矿物，最后才抽水。1 mL 等于 1,000 µL。',
      fields:seeds('nutrifruit_seed')+input('water','水成分 mL',1000,1,W.maxMl)+input('mineral','矿物 µL',5000,0,W.maxUl)+input('dirt','单项杂质 µL',0,0,W.maxUl)+stat('performance','性能'),
      calc:(v,f)=>{
        const r=W.cropNutrients({...v,seed:f.elements.seed.value});
        return outcome(`本轮健康减 ${number(r.damage/100)} 个百分点`,`起始矿物比例 ${W.percent(r.start)}，适宜区间 ${W.percent(r.low)} 至 ${W.percent(r.high)}。共查 ${r.speed} 次，其中偏低 ${r.poor} 次，偏高 ${r.rich} 次。所选单项杂质造成的扣分为 ${number(r.harm/100)}，已计入。`);
      }
    },
    harvest:{
      title:'到收获时能出多少',note:'按种子初始特性。填采收时的整数健康分和机器面板质量。专用模组只填本条对应的那一种，不计未启用的模组。',
      fields:seeds('nutrifruit_seed')+input('health','采收健康分',96,0,100)+stat('quality','质量')+input('modules','专用模组个数',0,0,50)+check('nightmare','装有梦魇化模组')+check('fertile','解放后新建的可育种子'),
      setup:f=>{
        const seed=f.elements.seed.value,field=f.elements.modules;
        if(f.dataset.crop&&f.dataset.crop!==seed){
          field.value=0;f.elements.nightmare.checked=false;f.elements.fertile.checked=false;
        }
        f.dataset.crop=seed;
        onlyWhen(f.elements.fertile,seed==='nutrifruit_seed');
        const label={nutrifruit_seed:'营养果',kotton_seed:'自动织造',hydroreed_seed:'滤芯',dream_cap_seed:'中和',fillerweed_seed:'填料草增产'}[seed];
        onlyWhen(field,!!label);if(label)field.parentElement.firstChild.textContent=label+'模组个数';
        onlyWhen(f.elements.nightmare,seed==='dream_cap_seed');
      },
      calc:(v,f)=>{
        const r=W.harvest({...v,seed:f.elements.seed.value});
        const parts=r.parts?r.parts.map((n,i)=>n?['小型','普通','大型','巨型'][i]+' '+n:'').filter(Boolean).join('、'):'';
        const links=r.outputs.map(t=>window.PSL.pictureLink(window.PSL.viewOf(r.id,t.view))).join('');
        return outcome(`${r.name} × ${r.count}`,(parts?parts+'。':'')+(r.id!=='hydroreed_filter'?'折算后质量 '+r.q+'%。':'')+r.note,
          links?`<div class="ls-quick" data-harvest-links>${links}</div>`:'');
      }
    },
    ras:{
      title:'水产系统扩容和电鳗发电',note:'填升级次数和能发电的电鳗，已死亡或处于挨饿标记的电鳗不填。这里只比较单轮额定值，没计电池容量、其他机器或缸内排布。',
      fields:input('width','废金属扩列',0,0,4)+input('height','金属锭扩行',0,0,4)+input('efficiency','电子元件节能',0,0,12)+
        input('juvenile','幼年电鳗',0,0,96)+input('adolescent','亚成体电鳗',0,0,96)+input('adult','成年及老年电鳗',2,0,96),
      calc:v=>{
        const r=W.ras(v);
        return outcome(`${r.width} × ${r.height} 格 · 额定耗电 ${r.power} · 供给 ${r.output}`,
          `每个合格目标分别尝试充 ${r.output}。若本机电池能全收且随后正常运行，充入减耗电为 ${r.net}。`);
      }
    },
    hatch:{
      title:'把新产卵、受精和孵化分开',note:'只算三种罗非鱼。按同一种、存活、空间够、没有混养损失计算。合格成鱼要达到成体并至少半饱，雌鱼看本轮结束时，雄鱼看受精检查时。',
      fields:choose('species','鱼种',Object.entries(data.processing.fish).filter(([,s])=>s.breedChancePercent>0).map(([k])=>[k,items.get(k).name]),'tilapia')+
        input('females','合格雌鱼条数',2,0,96)+input('males','合格雄鱼条数',1,0,96)+input('eggs','已有未受精卵组数',1,0,96)+input('fertilized','已有受精卵组数',0,0,96),
      calc:(v,f)=>{
        const r=W.hatch({...v,species:f.elements.species.value});
        return outcome(`本轮至少一次产卵成功的概率约 ${number(r.chance)}%`,`原有的卵中，${r.newly} 组可新受精，${r.hatched} 组可孵为鱼苗。每组默认 ${r.group} 尾，等拆组时还要能放下。新产的卵要等下一轮检查受精。`);
      }
    },
    growth:{
      title:'查看这一轮能长几天',note:'只算存活的鱼或鱼苗，不包括鱼卵。填夜间成长判断前的饱食百分比和近期已记录的饮食热量比例，不是刚放进缸的数量。',
      fields:choose('species','鱼种',Object.keys(data.processing.fish).map(k=>[k,items.get(k).name]),'tilapia')+input('fed','饱食程度 %',70,0,100,.1)+
        input('industrial','工业鱼饲料 %',100,0,100,.1)+input('meat','肉食 %',0,0,100,.1)+input('progress','上轮剩余进度',0,0,.999,.001),
      calc:(v,f)=>{
        const r=W.fishGrowth({...v,species:f.elements.species.value});
        return outcome(r.paused?'低于 37.5%，暂停成长':`成长倍率 ${number(r.speed)} · 可推进 ${r.days} 天`,
          `结余进度 ${number(r.progress)}。未扣除转阶段、寿命等可能打断成长的事件。`);
      }
    },
    fishParts:{
      title:'鱼肉能分成哪些规格？',note:'填分配前的可得肉量热量，不能直接填体重或累计投喂热量。鱼卵另算。只算计划产出，不计货架位置和品级影响。',
      fields:choose('species','鱼种',Object.keys(data.processing.fish).map(k=>[k,items.get(k).name]),'tilapia')+
        input('kcal','可分配热量 kcal',1025,0,100000)+input('grams','植皮罗非鱼体重 g',450,0,100000),
      setup:f=>{f.elements.grams.disabled=f.elements.species.value!=='graft_tilapia';},
      calc:(v,f)=>{
        const r=W.fishParts({...v,species:f.elements.species.value});
        const rows=Object.entries(r.parts).map(([id,n])=>items.get(id).name+' × '+n);
        if(r.rest)rows.push('边角料 '+r.rest+' kcal');
        if(r.grafts)rows.push('植皮片 × '+r.grafts);
        return outcome(rows.join('、')||'没有达到最小产出量','剩余热量至少 25 kcal 才生成一份边角料。');
      }
    },
    roeJars:{
      title:'鲟鱼本轮会出哪种罐装商品？',note:'只看游戏内活体取卵结算。历史罐数按同一条鱼统计。若面板四舍五入，临界生命值需要看实际未舍入值。',
      fields:choose('stage','阶段',[[2,'幼鱼 · 0–9 日龄'],[3,'亚成体 · 10–17 日龄'],[4,'成体 · 18–33 日龄'],[5,'老年 · 34 日龄起']],4)+input('grams','当前卵重 g',525,0,750)+
        input('hp','当前生命',150,0,150,.01)+input('history','此前累计取走罐数',9,0,10000),
      setup:f=>{
        const ready=+f.elements.stage.value>=4;
        for(const key of ['grams','hp','history'])onlyWhen(f.elements[key],ready);
      },
      calc:v=>{
        if(v.stage<4)return outcome('尚未成体，不能积卵','长到 18 日龄后才检查积卵。每推进一天最多增加 40 g，需要生命至少 135。');
        const r=W.roeJars(v);
        return outcome(r.permitted?`鱼子酱 ${r.caviar} 罐 · 鲟鱼卵 ${r.ordinary} 罐 · 剩 ${r.left} g`:r.count?'生命值不足，不能取卵':'不足 100 g，还没有满罐',
          `目标卵重 ${r.target} g。生命须严格大于 ${number(r.cost)} 才能结算，达到 ${r.threshold} 才能恢复产卵。`);
      }
    },
    smelt:{
      title:'这批先出金属锭还是废金属？',note:'按已通电、产物全部放得下且没有额外周期计算。压块折成剩余份数，质量填装好模组后的加成。',
      fields:input('ore','金属矿石份数',1,0,9999)+input('scrap','废金属份数',1,0,9999)+stat('quality','质量')+
        choose('flux','助熔剂',[[0,'不放'],[1,'基础'],[2,'高级，或两种都放']],0)+check('blast','装高炉模组')+
        check('convert','装垃圾处理模组')+input('junk','垃圾份数',6,0,9999),
      setup:f=>{f.elements.junk.disabled=!f.elements.convert.checked;},
      calc:v=>{
        const r=W.smelt(v);
        if(r.mode==='scrap')return outcome('消耗 6 份垃圾，尝试产出 4 份废金属','主配方材料不足。这一轮不再炼成锭。');
        if(r.mode==='idle')return outcome('材料不足','还缺 '+r.short+' 份金属矿石或废金属。垃圾处理需要对应模组和至少 6 份垃圾。');
        return outcome(`${r.name} · 尝试产出 ${r.count} 块锭`,
          `先取 ${r.ore} 份矿石、${r.scrap} 份废金属。矿石加 ${r.raw} 档，质量与高炉合计 ${r.before} 档，计入助熔剂后该项为 ${r.bonus} 档。基础助熔剂消耗 ${r.cost} 份。`);
      }
    },
    vintage:{
      title:'算一瓶普通荧光莓果酿',note:'按空瓶初始分数为 0、最多一种酵母计算。条件指检查界面对应的果实状态，水质按瓶内实际档位。',
      fields:input('ml','水量 mL',750,0,750)+choose('water','水质',gradeOptions,1)+
        [1,2,3].map(n=>choose('b'+n,'第 '+n+' 颗莓果',[[0,'不放'],[-2,'发霉'],[-1,'未熟或过熟'],[1,'正常'],[2,'较小']],n===1?2:n===2?1:0)).join('')+
        choose('yeast','酵母',[[0,'不放'],[1,'酵母'],[2,'超级酵母'],[3,'酵母生物反应器']],1),
      calc:v=>{
        const r=W.vintage({...v,berries:[v.b1,v.b2,v.b3].filter(Boolean)});
        if(r.blocked)return outcome('无法按这组条件开始',r.blocked);
        return outcome(`${r.name} · ${r.score} 分 · ${r.days} 个周期`,`莓果计 ${r.fruit} 分，数量与酵母计 ${r.extra} 分，水质计 ${r.points} 分。${r.luxury?'带奢侈品标记。':r.drinkable?'没有奢侈品标记。':'不启用普通饮用操作。'}`,
          '<div class="ls-quick" data-wine-result>'+window.PSL.pictureLink(window.PSL.viewOf('wine_bottle','wine'+r.tier))+'</div>');
      }
    },
    ageWine:{
      title:'催陈器这一轮多加多少？',note:'只算催陈器额外部分。默认供电充足，输入自有、已完成发酵且没有仿制标记的成品瓶数。',
      fields:stat('quality','质量',125)+input('count','合格成品数量',3,0,6),
      calc:v=>{
        const r=W.ageWine(v);
        return !v.count?outcome('没有合格成品，不触发这次催陈'):outcome(`每瓶额外陈化 ${r.extra} 天`,`每瓶账面单位价值额外增加 ${r.perBottle} ¢，合计 ${r.total} ¢。实际成交另算。`);
      }
    },
    berryRoll:{
      title:'比较采收健康分',note:'只看水培荧光莓收获时单颗的状态分布，按原版整数随机分支计算。',
      fields:input('health','采收时植株健康分',86,0,100),
      calc:({health})=>{
        const [bad,raw,good,small]=W.berryRoll(health);
        return outcome(`正常或较小的概率 ${good+small}%`,`发霉 ${bad}%，未熟或过熟 ${raw}%，正常 ${good}%，较小 ${small}%。`);
      }
    },
    lotteryVisit:{
      title:'查到访日和买票后的补货',
      note:'填当前内部天数，按这天还没睡觉计算。数量按代表到店时实际买到的票填写。',
      fields:input('day','内部天数',18,1,1000000)+choose('met','代表来访',[[0,'首次介绍'],[1,'再次见面']],0)+
        input('tickets','买几张普通彩票',1,0,10000)+input('cards','买几张刮刮乐',1,0,5)+check('perk','开局选了「赌博成瘾」'),
      calc(v){
        const r=W.lotteryVisit(v);
        return outcome(r.title,r.detail,
          `<p>第 ${r.stage} 段结束尝试摆 10 张彩票和 5 张刮刮乐。${r.guide?'首次另送 1 份说明。':'不再发首次说明。'}</p>`+
          `<p>按基础价共 ${number(r.bill)} ¢。普通彩票尝试补 ${number(r.refill)} 张，刮刮乐不补，起初摆足 5 张则还剩 ${r.remaining} 张。还需柜台有位置。</p>`+
          '<p><a href="mechanics.html?id=lottery#try">查号码奖金</a>　<a href="mechanics.html?id=scratch#try">核对刮刮乐图案</a></p>');
      }
    },
    scratchCheck:{
      title:'对照你刮出的三格',
      note:'每行选一个图案。还没完全刮开的格子保留问号。',
      fields:[1,2,3].map(n=>`<div class="ls-scratch" role="group" aria-label="第 ${n} 格">
        <input type="hidden" name="s${n}" value="0"><b>第 ${n} 格 · <span></span></b>
        <div>${[null,...data.scratchSymbols].map((s,i)=>`<button type="button" data-mark="${i}" aria-label="${s?esc(s.label):'未揭开'}" title="${s?esc(s.label):'未揭开'}">${s?`<img src="${esc(s.src)}" width="32" height="32" alt="">`:'？'}</button>`).join('')}</div>
      </div>`).join(''),
      setup(form){
        for(const group of form.querySelectorAll('.ls-scratch')){
          const current=group.querySelector('input').value;
          for(const b of group.querySelectorAll('[data-mark]')){
            const active=b.dataset.mark===current;
            b.setAttribute('aria-pressed',String(active));
            if(active)group.querySelector('span').textContent=b.title;
          }
        }
      },
      calc(v){
        const r=W.scratchCheck(v);
        return outcome(r.title,r.detail,'<p>营养果一对 30 ¢，三连 350 ¢。其他图案各自一对 10 ¢，三连 75 ¢。</p>');
      }
    },
    lottery:{
      title:'核对每张奖金和额外抽取次数',note:'仅限游戏内。匹配数按一张当期票填写。幸运看全组票，记录值不清楚时可以只查奖金。',
      fields:input('matches','这一张中了几个号',3,0,6)+input('luck','开奖时幸运',0,-10000,10000)+
        choose('record','参与票的幸运记录',[[0,'不清楚，只核对奖金'],[1,'有记录，按最大值算'],[2,'确认全部没有记录']],0)+input('stamp','生成时最高幸运',75,-10000,10000),
      setup:f=>{f.elements.stamp.disabled=f.elements.record.value!=='1';},
      calc:v=>{
        const r=W.lottery(v);
        const detail=!v.record?'选择参与票的幸运记录后可试算额外抽取。':!r.direction?'有效幸运为 0，只抽一组号码。':
          `有效幸运 ${r.effective}。额外抽 ${r.extra} 组，${r.chance?'另有 '+r.chance+'% 机会再抽一组':'没有额外随机次数'}。选全组总奖金更${r.direction}的结果，平手不换。`;
        return outcome(r.prize?'这一张的奖金 '+number(r.prize)+' ¢':'没有奖金，旧票价值为 1 ¢',detail);
      }
    },
    fridge:{
      title:'冰箱扩容和本轮耗电',note:'按普通电池、供电充足、没有额外加速或状态修正计算。电流转换器服务计费另看供电条目。',
      fields:input('storage','废金属扩容次数',3,0,7)+input('efficiency','普通电子元件升级次数',1,0,7)+check('empty','两个区域都没有物品'),
      calc:v=>{
        const r=W.fridge(v);
        return outcome(`本轮电池扣 ${r.cycle} · 额定耗电 ${r.power}`,`冷藏区 ${r.chill} 格，冷冻区 ${r.freeze} 格，共 ${r.chill+r.freeze} 格。空瓶也算一件物品。`);
      }
    },
    report:{
      title:'对比明早的两种结果',note:'默认普通难度、无新增、警官自动判断。两栏金额只填不同罪名，同类先相加。需要填写冷却天数、警官状态、自定义难度或逐日安排时，请用犯罪金额计算器。',
      fields:input('amount','第一类金额',500)+input('second','另一类金额',0)+input('progress','调查进度（%）',70,0,100)+
        input('rep','治安声望',0,-100,100,.01)+input('upper','上层声望',0,-100,100,.01)+
        choose('level','善后服务',[[0,'关闭'],[1,'一级'],[2,'二级'],[3,'三级']],1)+check('reset','今天已使用清除证据'),
      calc:v=>{
        const r=W.report(v),line=x=>x.blocked||`金额 ${number(x.total)}，调查进度 ${x.progress}%（增加 ${x.delta}）`;
        return outcome(line(r),'两项都不用时，'+line(r.plain)+'。'+(r.fee?'所选善后基础费 '+r.fee+' ¢。':''));
      }
    },
    waterRecord:{
      title:'核对一笔柜台错标记录',note:'按本次一瓶非空、原本未揭示的货物计算。旧累计只填同类记录。这里列基础记账金额，后续天赋、难度和其他销售另算。',
      fields:choose('actual','实际档位',gradeOptions,3)+choose('label','瓶上标示',gradeOptions,0)+
        input('volume','成交体积（整 mL）',750,1,W.maxMl)+input('before','同类旧累计',0,0,1000000)+
        check('exposed','已揭示水质')+check('tourist','游客阵营'),
      calc:v=>{
        const r=W.waterRecord(v);
        return outcome(`本笔加权记录 +${number(r.added)} mL`,`权重 ${r.weight}。开门检查值 ${number(r.checked)}，${r.label}基础金额 +${r.raw}，该类留存 ${r.left}。`);
      }
    },
    fountain:{
      title:'售水机每晚能取多少水',note:'假设供电正常、按标签放入符合条件的水。按槽内余量截断，不把满瓶上限当成实收。升级后的储水罐最多按 50 L 试算。',
      fields:input('attraction','吸引力',20,15,100,5)+input('pure','纯水槽（mL）',1000,0,W.maxMl)+
        input('high','优质水槽（mL）',2000,0,W.maxMl)+input('basic','基础水槽（mL）',2000,0,W.maxMl),
      calc:v=>{
        const r=W.fountain(v.attraction,[v.pure,v.high,v.basic]);
        return outcome(`预计取水 ${number(r.drawn.reduce((a,b)=>a+b))} mL · 耗电 ${r.used}`,
          `满量上限 ${number(r.volume)} mL。`+r.slots.map((s,i)=>`${bands[i].name} ${r.drawn[i]} mL（计划 ${s.join(' + ')||0}）`).join('，')+'。');
      }
    },
    vending:{
      title:'售货机先筛选，再判定销售',note:'先跳过判定价不为正的货物和料斗，再按同款出现的顺序计数。前一件落选也要算。填入加售货机奖励之前的判定价。类型重叠时按正文顺序选第一种。',
      fields:input('attraction','吸引力',50,15,100,5)+input('price','售价判定值',50,1,1000000)+
        choose('type','商品类型',W.vendorTypes.map(([x],i)=>[i,x]),1)+input('order','同 ID 第几件',2,1,96)+input('rows','货架行数',2,2,12),
      calc:v=>{
        const r=W.vending(v);
        return outcome(`通过重复筛选 ${r.eligibility<.0001?'不足 0.0001':number(r.eligibility)}% · 入选后销售判定 ${number(r.chance)}`,
          `随机数乘 100 后小于判定值就卖出。补足目标 ${r.target} 件，本件${r.canFill?'入选后可':'不能'}参与补足。货架非空且能供电时耗电 ${r.power}。`);
      }
    },
    property:{
      title:'什么时候买下店面',note:'使用四个原版预设。自定义难度请核对本局房价、首付比例和利率。天数按游戏计数。',
      fields:choose('difficulty','难度',['cozy','normal','hard','challenge'].map(k=>[k,data.processing.property[k].mode]),'normal')+
        input('day','店铺天数',50,0,1000000),
      calc:(v,f)=>{
        const r=W.property({...v,difficulty:f.elements.difficulty.value});
        return outcome(`买断 ${number(r.price)} ¢ · 首付 ${number(r.down)} ¢`,
          `本金 ${number(r.principal)} ¢，年利率 ${r.rate}%。每周付 ${number(r.payment)} ¢，共 ${r.weeks} 周。连首付合计 ${number(r.total)} ¢，比当日买断多 ${number(r.total-r.price)} ¢。`);
      }
    },
    power:{
      title:'两台电流转换器怎么算钱',note:'只填已开启且可供电的设备。第二台可填 0。白天按填入顺序调用，夜间按服务结算。反应堆开局会隐藏偷接私电升级。',
      fields:choose('night','结算时点',[[0,'白天逐次'],[1,'夜间服务']],1)+
        choose('tier','偷接私电',[[0,'无'],[1,'一级'],[2,'二级'],[3,'三级']],0)+
        input('a','第一台耗电',5,0,10000)+input('la','第一台升级次数',5,0,5)+
        input('b','第二台耗电',5,0,10000)+input('lb','第二台升级次数',0,0,5)+
        input('store','可用储能',5,0,1000000)+check('blackout','受到停电影响'),
      calc:v=>{
        const r=W.electricity({...v,loads:[{units:v.a,level:v.la},{units:v.b,level:v.lb}]});
        return r.blackout?outcome('停止供电 · 0 ¢','停电影响下，储能也不在这里扣除。'):
          outcome(`应付 ${number(r.cost)} ¢ · 储能抵扣 ${r.used}`,r.lines.map(s=>`${s.index} 号费率 ${number(s.rate)}，计费电量 ${s.billed}`).join('。')+'。'+(v.night?'合计后向上取整。':'每次单独向上取整。'));
      }
    },
    recycling:{
      title:'回收一批相同的材料',note:'按供电充足、材料完整且符合配方计算。垃圾压块按里面的份数填垃圾。单项可填已有进度，多项从零算。产量按能放下计算，满仓仍可能扣料。',
      fields:choose('material','投入物品',Object.keys(data.processing.recycling).map(id=>[id,items.get(id).name]),'junk')+
        input('count','数量（单位）',4,0,10000)+stat('performance','性能')+stat('quality','质量')+stat('efficiency','效率')+
        input('prior','原进度 / 10000',0,0,9999),
      setup:f=>{
        const field=f.elements.prior;
        field.disabled=Object.keys(data.processing.recycling[f.elements.material.value]).length>1;
        field.parentElement.hidden=field.disabled;
      },
      calc:(v,f)=>{
        const r=W.salvage({...v,item:f.elements.material.value});
        return outcome(`每晚至多 ${r.perNight} 份 · 本批处理 ${r.processed} 份`,
          `回收倍率 ${r.yieldPercent}%，本次耗电 ${r.processed?r.power:0}。`,
          '<ul>'+Object.entries(r.materials).map(([id,m])=>`<li>${esc(items.get(id).name)} × ${m.qty}，余 ${m.left} / 10000（每份 +${m.each}）</li>`).join('')+'</ul>');
      }
    },
    teardown:{
      title:'拆解机面板复算',note:'只计算零件处理上限、当前耗电和材料倍率。实际掉落由报废机器内容、随机结果和输出空间决定。',
      fields:stat('performance','性能')+stat('quality','质量')+stat('efficiency','效率'),
      calc:v=>{
        const r=W.salvage({...v,id:'deconstructor'});
        return outcome(`最多 ${r.perNight} 个部件 / 晚`,`材料判定倍率 ${r.yieldPercent}%，一次结算需电 ${r.power}。取整不保证实际件数。`);
      }
    },
    tank:{
      title:'比较水量与水质阈值',note:'填水质检查那一刻的状态，鱼龄按游戏内鱼的年龄。已孵化或转阶段以当前形态为准，鱼卵、鱼苗按整组计数。这里只检查水量与有机废物。',
      fields:choose('species','鱼种',Object.keys(data.processing.fish).map(k=>[k,items.get(k).name]),'tilapia')+
        input('age','检查时鱼龄（天）',8,0,10000)+input('count','同龄个体或组数',4,1,1000)+input('other','其他鱼需水 mL',0,0,1000000)+
        input('volume','实际液体 mL',3000,0,W.rasMl)+input('waste','有机废物占比 %',3,0,100,.01),
      calc:(v,f)=>{
        const r=W.tank({...v,species:f.elements.species.value});
        return outcome(`${r.stage} · 合计需水 ${number(r.needMl)} mL`,
          `每${r.k<2?'组':'尾'} ${number(r.needs)} mL。${r.resist?'此鱼种忽略废物伤害。':'有机废物超过 '+r.damage+'% 扣减，达到 '+r.death+'% 清零。'}${r.warning}。`);
      }
    },
    attributes:{
      title:'看模组总属性如何影响机器',note:'按原版未扩容机器、常规加工模式计算。输入装配后的三项合计。处理速度、纯度和产量各有单位，不能直接互换。',
      fields:choose('machine','机器',Object.keys(window.Assembler.profiles).filter(k=>items.has(k)).map(k=>[k,items.get(k).name]),'water_purifier')+
        stat('performance','性能')+stat('quality','质量',100)+stat('efficiency','效率',25),
      calc:(v,f)=>{
        const id=f.elements.machine.value;
        const r=W.machine(id,v.performance,v.quality,v.efficiency);
        if(['deconstructor','recycler'].includes(id)){
          const s=W.salvage({...v,id});
          return outcome('每轮耗电 '+r.power,`理论上限 ${s.perNight} ${id==='recycler'?'份':'个零件'} / 晚，倍率 ${s.yieldPercent}%。`);
        }
        return outcome('每轮耗电 '+r.power,r.output==null?'专属效果另算。':r.label+' '+number(r.output)+(id==='moisture_farm'?' · '+bands[5-r.tier].name:''));
      }
    },
    buyers:{
      title:'按商品筛选买家', note:'普通容器按当前显示水质判断。专门水客和其他买家分列。只列有来访线索的分支，未计预算加成。',
      fields:choose('grade','商品或显示档位',[...quoteGrades,['ration','密封水配给包'],['spring','瓶装泉水']])+input('day','内部天数',20,0,1000000),
      calc:(v,form)=>{
        const g=form.elements.grade.value;
        const grade=/^\d$/.test(g)?Number(g):g,rows=W.waterLeads(grade),pending=W.willing(grade).length-rows.length;
        const name=Number.isInteger(grade)?W.waterLabel(grade):grade==='spring'?'瓶装泉水':'密封水配给包';
        const item=grade==='spring'?'bottled_water_premium':grade==='ration'?'water_ration':'water_jug';
        const extra=W.shopOffers({item,day:v.day,grade:typeof grade==='number'?grade:-1}).filter(r=>!r.special);
        const head=rows.length?'点角色名查看实际显示名、来访条件和例外。'+(pending?'另有 '+pending+' 条验货记录未核到来访入口，未列入名单。':''):'这 14 个水类验货分支中没有匹配项。';
        const main=rows.length?
          `<ul class="ls-buyers">${rows.map(p=>`<li><div>${personLink(p.id)}<small>${esc(p.route)} · 初始 ${personBudget(p,v.day)}</small></div><span>${!buyers[p.buyer].max?'初始预算为零':!buyers[p.buyer].personal?'不参与化学回购':''}</span></li>`).join('')}</ul>`:'';
        const others=extra.map(r=>`<li><div>${window.PSL.ref('person',r.id,r.name)}<small>初始 ${money(r.range)}</small></div><span>${r.code==='merchant'?'清仓折扣':r.code==='cluelessTouristBuyer'?'普通游客':'奢侈品'}</span></li>`).join('');
        return outcome(`${name} · ${rows.length} 个分支接受（专门水客）`,head,main+
          '<strong>按普通商品收购</strong><ul class="ls-buyers">'+others+'</ul>'+
          (grade>=3?'<p>普通游客拒收低于 98% 的容器水。</p>':'')+'<p class="ls-muted">初始预算和余额不同。揭示后按实际水质重新核对。</p>');
      }
    },
    grades:{
      title:'查水质档位',note:'按普通容器的实际成分算。杂质指除水外所有成分的合计。',
      fields:input('ml','总量 mL',1000,.001,W.maxMl,.001)+input('impurity','杂质 µL',1000,0,W.maxUl),
      calc:v=>{
        const n=Math.round(v.ml*1000);
        if(v.impurity>n)throw Error('杂质不能超过总量。');
        const purity=Math.trunc((n-v.impurity)*10000/n);
        const g=W.band(purity),buyers=W.waterLeads(g);
        return outcome(W.percent(purity)+' · '+W.grade(purity),`含水 ${number(n-v.impurity)} µL。标签不符时，先核对目前显示的水质。`,
          (buyers.length?`<p>可核对 ${buyerList(buyers)} 的验货条件。</p>`:'')+
          waterNext('buyers',{model:'water_jug',grade:g<0?6:g},'按实测档位查专门水客和普通买家'));
      }
    },
    waterNights:{
      title:'连续几晚能到目标',note:'按同一容器、固定属性计算。只知道面板纯度时用最接近的微升数估算。默认持续供电，也可改为只用一块不补电的电池。',
      fields:purityInputs+input('target','目标纯度 %',99.9,0,100,.01)+check('limited','只用现有电量，不补电')+input('supply','电池剩余电量',12,0,1000000),
      setup:f=>{puritySetup(f);onlyWhen(f.elements.supply,f.elements.limited.checked);},
      calc:v=>{
        const r=W.waterNights(v),show=r.steps.length>6?[...r.steps.slice(0,3),null,...r.steps.slice(-2)]:r.steps;
        const why=r.reached?(r.nights?`第 ${r.nights} 晚达标`:'已经达标'):`未达标 · ${r.reason}`;
        return outcome(`${why} · ${W.percent(r.actual)}`,
          `初始 ${W.percent(r.start)}，目标 ${W.percent(r.goal)}。处理 ${r.nights} 晚，耗电 ${number(r.used)}，剩余杂质 ${number(r.left)} µL。`,
          show.length?'<ul>'+show.map(s=>!s?'<li>…</li>':
            `<li>第 ${s.series>1?s.nights-s.series+1+'–':''}${s.nights} 晚 · 去除 ${number(s.removed)} µL，至 ${W.percent(s.actual)}</li>`).join('')+'</ul>':'');
      }
    },
    purity:{
      title:'试算一晚净化',note:'按填入的纯度精确配比，换算成最接近的微升。游戏显示可能已截断。有准确微升数时可切换输入方式。假设机器完好且正常结算。',
      fields:purityInputs+input('supply','可用电量',100,0,1000000),
      setup:puritySetup,
      calc:v=>{
        const r=W.purify(v);
        return outcome(`${r.purity.toFixed(2)}% → ${r.afterPurity.toFixed(2)}% · ${r.after}`,
          `面板上限 ${r.cap.toFixed(2)}%，本晚去除 ${number(r.removed)} µL，剩余 ${number(r.impurity-r.removed)} µL 杂质。${r.reason}。耗电 ${r.used}，正常运行需 ${r.power}。`,
          waterNext('nights',{from:'purity',ul:r.total,impurity:r.impurity,quality:v.quality,performance:v.performance,efficiency:v.efficiency,supply:v.supply},
            '从本晚开始，按同一块电池估算总晚数'));
      }
    },
    air:{
      title:'比较全开与停机',note:'只填今晚有电、能工作的机器。按独立无滤芯容器和新产水档位计算。空位填 0 不参与。若混入原有液体，最终水质要另测。',
      fields:choose('grade','要收集哪种水',[[5,'所有档位'],[2,'基础水及以上'],[1,'优质水及以上'],[0,'只要纯水']])+`<div class="ls-farms">${farm(1,100,150)}${farm(2,-80,0,100)}</div>
        <div class="ls-farm-buttons"><button type="button" data-farm="add">＋ 加一台</button><button type="button" data-farm="remove">移除末台</button></div>`,
      calc:(v,form)=>{
        const n=form.querySelectorAll('.ls-farm').length;
        form.querySelector('[data-farm=add]').disabled=n>=12;
        form.querySelector('[data-farm=remove]').disabled=n<=1;
        const r=W.air(Array.from({length:n},(_,i)=>({performance:v['p'+(i+1)],quality:v['q'+(i+1)],room:v['r'+(i+1)]})),v.grade);
        const extra=r.best.total-r.target;
        const detail=extra>0?`只开 ${r.best.indices.join('、')} 号可得 ${ml(r.best.total)}，多 ${ml(extra)}。`:
          r.target?'按这个目标，全开已达到最大量。':'当前没有符合目标的新增水。';
        return outcome(`全开共 ${ml(r.all)} · 达标 ${ml(r.target)}`,detail,
          `<ul>${r.rows.map(a=>`<li>${a.index} 号　${a.eligible?a.grade+' · 分摊后 '+ml(a.share)+' · 能装 '+ml(a.actual):a.reason}</li>`).join('')}</ul>`);
      }
    },
    showcase:{
      title:'水类选中后会找谁',note:'用当前价值，不沿用排名时的议价值。只合计装水容器与瓶装泉水，忽略配给、好运水和空壳。只摆配给时填 0，选「其他或无标签」。',
      fields:flowDay+input('value','水类展示总值 ¢',349)+choose('lead','价值领先的标签',[...gradeOptions,[6,'其他或无标签']],1)+input('attraction','店铺吸引力',300),
      calc:v=>W.shelfGate(v)?outcome('不进入类别选客',W.shelfGate(v)):outcome('候选来客','','<p>'+buyerList(W.showcase(v).map(buyerDesc))+'</p>')
    },
    split:{
      title:'分装三种成分',note:'单位为 µL，按原版成分顺序填。假设目标瓶有足够空位，没有滤芯。两种成分时第三项填零。',
      fields:input('one','第一种',5,0,W.maxUl)+input('two','第二种',3,0,W.maxUl)+input('three','第三种',2,0,W.maxUl)+input('take','想倒出',4,0,W.maxUl),
      calc:v=>{
        const parts=[v.one,v.two,v.three],sent=W.split(parts,v.take);
        return outcome('倒出 '+sent.map(number).join(' / ')+' µL','源瓶剩余 '+parts.map((n,i)=>number(n-sent[i])).join(' / ')+' µL。');
      }
    },
    press:{
      title:'计算本晚饲料',note:'仅填实际去除的有机废物。零头会留在这台已安装压粒机的净水器中。',
      fields:input('pending','之前余量 µL',4500,0,4999)+input('organic','本晚去除 µL',600,0,W.maxUl),
      calc:v=>{
        const total=v.pending+v.organic;
        return outcome(number(Math.trunc(total/5000)*100)+' kcal','结转 '+number(total%5000)+' µL。');
      }
    },
    bargain:{
      title:'议价后，还能收到多少钱？',
      note:'按你的买卖方向选。普通示例的交易声望倍率为 1。选来访分支后按该角色的初值算，实际声望增减还受成交影响。',
      fields:choose('client','来访分支',[['','自填条件'],...Object.keys(data.bargains).map(id=>[id,W.bargainLabel(id)])],'')+
        lookup('scene','本次来客',W.bargainScenes,0)+
        check('cruise','来自邮轮靠港事件')+lookup('action','你想怎么议价',W.bargainOptions,0)+
        choose('pct','幅度',W.bargainSteps.map(v=>[v,v+'%']),25)+input('standing','对方阵营的声望',0,-200,200)+
        check('withCash','已知剩余预算')+input('cash','当前余额 ¢',150)+
        check('withPrice','顺便算简单单件价')+input('price','议价前单件 ¢',120)+
        moreInputs('议价设备 · 仅核到定义',check('device','本次已成功激活')+stat('quality','设备总质量加成')),
      setup(f){
        const e=f.elements,r=data.bargains[e.client.value];
        onlyWhen(e.scene,!r);onlyWhen(e.cruise,!!r?.cruise);
        const scene=r?r.scene:+e.scene.value;
        const sellOnly=r?.direction===0,buyOnly=r?.direction===1||scene===2||scene===3;
        for(const op of e.action.options)op.disabled=+op.value<2?buyOnly:sellOnly;
        if(e.action.selectedOptions[0]?.disabled)e.action.value=String((+e.action.value+2)%4);
        const sell=+e.action.value<2,risk=+e.action.value%2===0;
        onlyWhen(e.standing,risk&&!r?.noStanding);onlyWhen(e.withCash,sell);onlyWhen(e.cash,sell&&e.withCash.checked);
        onlyWhen(e.price,e.withPrice.checked);
        onlyWhen(e.device,risk);onlyWhen(e.quality,risk&&e.device.checked);
        const panel=e.device.closest('details');panel.hidden=!risk;
        if(risk&&e.device.checked)panel.open=true;
      },
      calc(v,f){
        const r=W.bargain({...v,client:f.elements.client.value}),p=window.PSL.people.get(r.client);
        const branch=data.bargains[r.client]?.cruise?(r.cruise?'邮轮靠港 · 事件来访':'普通随机来访'):
          r.event&&p?p.route+' · 带事件来源':r.scene===2?'第 18 天批发':r.scene===3?'第六阶段与拾荒卖货':
          r.client==='stock-CreateJunker'||r.client==='stock-CreateLowerLevelChemist'?'买卖分支':p?.route;
        const who=p?`<div class="ls-supply-person">${tradeArt(p)}<div>${personLink(p.id)}${branch?'<small>'+esc(branch)+'</small>':''}</div></div>`:'';
        const signed=n=>(n>0?'+':'')+n;
        const scene=r.scene===4&&r.risk?'改造体走直接拒绝分支。提示计算会给出接受 '+r.shown+'%、离店 '+r.shownLeave+'%，实际不抽签。':
          r.scene===2&&r.risk?'房东这次固定拒绝压价，仍会判定是否离店。':
          r.scene===3&&r.risk?'这两个卖货阶段拒绝压价也会留下。':'';
        const lines=r.risk?'声望修正 '+signed(r.rep)+'，事件 '+signed(r.event)+'，设备 '+signed(r.bonus)+'。':'主动让价不抽签。';
        const note=!r.accepted?'':'接受后，这个方向的交易声望倍率为 '+number(+r.multiplier.toFixed(2))+'。这是倍率，实际增减另算。';
        return outcome(r.chance,r.note+r.quoteLine,who+
          [scene,r.noStanding?'游客没有独立的店铺声望记录，议价声望修正固定为 0。':'',
            r.basis!==1?'原交易声望倍率为 '+r.basis+'。':'',lines+note,r.leave&&!r.noStanding?'离店时基础声望扣 3，实际扣减还看难度和阵营等修正。':'',
            r.quoteLine?'单件简算假定议价前金额正好是整数，没有额外内容或其他最终倍率。成交仍要验货。':'',
            r.pending?'此分支的常规来访入口待核。':''].filter(Boolean).map(t=>'<p>'+esc(t)+'</p>').join(''));
      }
    },
    information:{
      title:'今天会来卖情报吗？',
      note:'按开店排客前的状态填写。计数是上次常规排入后又检查了几次，跟有没有付钱无关。消息和现金用于试算当天成交后的预约。',
      fields:input('day','内部日',14,0,1000000)+input('before','本轮加 1 前的计数',13,0,1000000)+
        check('skip','跳过序章')+check('blocked','缺货牌已拒接这位顾客')+
        choose('event','想查的消息',data.rumours.map(x=>[x.code,x.name]),data.rumours[0].code)+input('cash','手头现金 ¢',50,0,100000000)+
        moreInputs('排除冷却中的消息',data.rumours.map((x,i)=>check('off'+i,x.name)).join('')),
      calc(v,f){
        const off=data.rumours.reduce((mask,_,i)=>v['off'+i]?mask|(1<<i):mask,0);
        const r=W.information({...v,off,event:f.elements.event.value}),pick=r.pick;
        const span=([a,b])=>a===b?number(a):number(a)+'–'+number(b);
        const reason=!r.total?'七条消息都在冷却':v.blocked?'缺货牌已拒接':!v.skip&&v.day<14?'正常序章尚未到第 14 天':'计数还不到 4';
        const head=!r.arrival?'本轮不排入，'+reason:r.intro?'序章安排 1 位，重合时只留先来的那位':'本轮排入机会 '+chance(r.arrival);
        const count='加 1 后计数为 '+number(r.step)+'。'+(r.regular===100?(r.intro?'常规分支也会排入，计数清零。':'常规排入后计数清零。'):
          r.regular?'常规分支有 25% 机会排入并清零，落空则保留计数。':'常规分支不排入，保留计数。');
        const chanceLine=!pick.n?'这条消息还在冷却。':!r.arrival?'本轮没有交易机会。':
          '来卖情报时，抽中这条的机会为 '+pick.n+'/'+r.total+'（'+chance(pick.pct)+'）。'+(r.short?'还差 '+number(r.short)+' ¢。':'介绍完毕可付 50 ¢。');
        const timing=r.arrival&&pick.n&&!r.short?`<p>若当天买到，预约第 ${span(r.start)} 天开始，持续 ${span(pick.duration)} 天，计划最后一天是第 ${span(r.end)} 天。本次冷却 ${span(r.cooldown)} 天，已有更长冷却时保留原值。届时仍要看事件能否生效。</p>`:'';
        const next=pick.code==='miner_return_ice_asteroid'?'<p><a href="mechanics.html?id=ice-cargo#try">查供水过剩时冰矿工带什么 →</a></p>':'';
        const follow=`<p><a href="mechanics.html?id=event-traffic&amp;event=${esc(pick.code)}#try">查事件生效后的来客与行情 →</a></p>`;
        return outcome(head,count,`<h4>${esc(pick.name)}</h4><p>${chanceLine}</p>${timing}${next}${follow}`+
          (r.total&&r.arrival?`<details><summary>可选消息与机会</summary><dl class="ls-arrivals">${r.rows.filter(x=>x.n).map(x=>`<div><dt>${esc(x.name)}</dt><dd>${x.n}/${r.total} · ${chance(x.pct)}</dd></div>`).join('')}</dl></details>`:''));
      }
    },
    saleFollowup:{
      title:'按上次成交价查回购和退款',
      note:'已确定顾客要回购或退款时使用。填主记录那件货的实际成交价。若只知道整批金额，不能直接当作单件价。',
      fields:choose('branch','来客目的',[['buyer','回来买货'],['claim','退款或补偿']],'buyer')+input('day','本次开门内部日',20,0,1000000)+
        input('price','单件成交价 ¢',40,0,3000000)+input('cash','你现在的现金 ¢',100,0,100000000)+
        moreInputs('回购预算加成',input('attraction','店铺吸引力',250)+choose('sponsor','王尔德的担保',[[0,'没有'],[1,'I'],[2,'II'],[3,'III']],0)+
          check('upper','好评如潮')+check('secure','可靠供应商')+check('high','原顾客属于上层区')+check('sycophant','马屁精'))+
        check('group','已知内部等级，按同一顾客编号的多件记录试算')+
        input('grade','第 1 件等级',3,1,100)+input('price2','第 2 件成交价 ¢',17,0,3000000)+input('grade2','第 2 件等级',2,1,100)+
        input('price3','第 3 件成交价 ¢（可不计）',0,0,3000000)+input('grade3','第 3 件等级（0 不计）',0,0,100)+check('always','主记录要求必定反馈'),
      setup(f){
        const e=f.elements,claim=e.branch.value==='claim';
        onlyWhen(e.cash,claim);
        e.attraction.closest('details').hidden=claim;
        for(const key of ['attraction','sponsor','upper','secure','high','sycophant'])e[key].disabled=claim;
        e.price.parentElement.firstChild.textContent=e.group.checked?'第 1 件成交价 ¢':'单件成交价 ¢';
        for(const key of ['grade','grade2','price2','grade3','price3','always'])onlyWhen(e[key],e.group.checked);
      },
      calc(v,f){
        const r=W.saleFollowup({...v,branch:f.elements.branch.value});
        const head=r.group?'第 '+(r.main+1)+' 件为主记录，计 '+number(r.primary)+' ¢。':'按单件 '+number(r.primary)+' ¢。';
        const note=r.group?`<p>${head}触发任一反馈的机会为 ${chance(100*r.trigger)}，不能直接当作回购率或到店率。这里只试算同一编号的 2–3 条合格记录，内部等级和必定反馈标记需要另行确认。</p>`:'';
        if(r.wallet)return outcome('回购预算 '+number(r.wallet.arrivals[0])+' ¢',
          '三倍成交价 '+number(3*r.primary)+' ¢，按天保底 '+number(50+Math.floor(r.day/5))+' ¢。'+r.wallet.summary,note);
        return outcome('只退款 '+number(r.bills[0].amount)+' ¢，含补偿 '+number(r.bills[1].amount)+' ¢',
          '同组其他货加算 '+number(r.bills[0].addition)+' ¢。两种金额分别判断，不会叠加收取。',
          `<dl class="ls-arrivals">${r.bills.map((b,i)=>`<div><dt>${i?'含补偿':'只退款'}</dt><dd>${b.short?'还差 '+number(b.short)+' ¢':'现金够付'}
            <small>下限 ${b.floor} ¢，主记录计 ${number(b.mainCost)} ¢</small></dd></div>`).join('')}</dl>`+note);
      }
    },
    budget:{
      title:'顾客这次有多少钱可花？',
      note:'选具体来客查初始区间，或填已知初始金额。按正常创建、未议价和没有额外事件计算。日期和吸引力用示例值，改为本局条件再比较。',
      fields:choose('client','来访分支', [['','已知初始金额 · 常规加成'],...Object.keys(data.purses).map(k=>{
          const p=window.PSL.people.get(k);
          return [k,(p.pendingVisit?'入口待核 · ':'')+W.purseLabel(k)];
        })],'')+
        input('initial','初始预算 ¢',150)+input('day','游戏内部日',20,0,1000000)+jackFunds+input('attraction','店铺吸引力',600)+
        choose('sponsor','王尔德的担保',[[0,'未开启'],[1,'I · 25%'],[2,'II · 50%'],[3,'III · 75%']],0)+
        check('upper','好评如潮 +25%')+check('secure','可靠供应商 +50%')+check('sycophant','马屁精')+check('high','创建时属于上层区')+
        moreInputs('逐笔收支与付款能力',input('paid','你第 1 笔付款 ¢',0)+input('paid2','你第 2 笔付款 ¢',0)+input('paid3','你第 3 笔付款 ¢',0)+
          input('spent','顾客已付合计 ¢',0)+input('due','这次希望收取 ¢',0)),
      setup(f){
        const e=f.elements,r=data.purses[e.client.value],ordinary=!r||r.adjusted;
        onlyWhen(e.initial,!r);onlyWhen(e.day,!!r?.daily);onlyWhen(e.investment,r?.code==='inventor');onlyWhen(e.high,!r&&e.sycophant.checked);
        for(const k of ['attraction','sponsor','upper','secure','sycophant'])onlyWhen(e[k],ordinary);
        for(const k of ['paid','paid2','paid3'])onlyWhen(e[k],!!r?.credit);
        const panel=e.spent.closest('details');
        if(['paid','paid2','paid3','spent','due'].some(k=>!e[k].disabled&&(+e[k].value||!e[k].validity.valid)))panel.open=true;
      },
      calc(v,f){
        const r=W.purse({...v,client:f.elements.client.value}),p=window.PSL.people.get(r.client);
        const details=r.lines.map(x=>`<div><dt>${x.label} +${x.percent}%</dt><dd>+${money(x.amounts)}</dd></div>`).join('');
        const face=p?`<div class="ls-supply-person">${tradeArt(p)}<div>${personLink(p.id)}<small>${esc(r.route.faction)} · ${r.credits?'你付款后逐笔补回 '+r.credits+'%，去掉小数':'只按收购计算'}</small></div></div>`:'';
        return outcome(r.summary,r.verdict,face+(details?`<dl class="ls-arrivals">${details}</dl>`:'')+
          (r.back.length?'<p>补回明细 '+r.back.map(number).join(' ＋ ')+' ¢。按成功付款后汇总，未合并取整。</p>':'')+
          (r.partial?'<p>已付款超过部分可能的初始余额。这里给出可能的范围，不能反推出本次随机值。</p>':'')+
          (r.ignored?'<p>马屁精只对创建时属于上层区的顾客生效。</p>':'')+
          (r.pending?'<p>这条记录的常规来访入口待核。只核对创建后的数值。</p>':'')+
          '<p>实际收购还看货物、验收规则和交易顺序。超预算确认可能收不到全款。</p>');
      }
    }
  };
  function install(target,key,options={}) {
    const view=lab[key];if(!view||!target)return;
    if(view.install)return view.install(target,options.initial,options.onTape);
    target.innerHTML=`<form class="ls-practice" novalidate><h3>${esc(view.title)}</h3><p>${esc(view.note)}</p>
      <div class="ls-inputs">${view.fields}</div><div class="ls-outcome" role="status"></div></form>`;
    const form=target.querySelector('form'),output=form.querySelector('.ls-outcome');
    const {initial={},blank=[],count,blankFarms}=options;
    if(key==='waterQuote'&&initial.grade===''){
      const el=form.elements.grade;
      el.insertAdjacentHTML('afterbegin',opt('','请先确认水质'));el.required=true;
    }
    if(key==='air'&&count){
      const rows=form.querySelector('.ls-farms');
      rows.innerHTML=Array.from({length:count},(_,i)=>farm(i+1)).join('');
    }
    for(const [name,value] of Object.entries(initial)){
      const control=form.elements.namedItem(name);
      if(!control||value==null)continue;
      if(control.type==='checkbox')control.checked=Boolean(value);else control.value=value;
    }
    for(const field of form.elements){
      if(!blank.includes(field.name)&&!(blankFarms&&field.closest('.ls-farm')))continue;
      if(field.tagName==='SELECT'){
        if(field.name==='draw'&&options.flow?.picking){
          for(const option of [...field.options])if(!options.flow.picking.includes(option.value))option.remove();
        }
        if(!field.querySelector('option[value=""]'))field.insertAdjacentHTML('afterbegin',opt('','请选择'));
        field.required=true;
      }
      field.value='';
    }
    const draw=()=>{
      view.setup?.(form);
      if(view.setup===quoteSetup){
        const extra=form.querySelector('.ls-quote-factors');
        if(extra&&['market','event','final'].some(k=>!form.elements[k].validity.valid||+form.elements[k].value!==(k==='final'?100:0)))extra.open=true;
      }
      const params={};
      try {
        for(const field of form.elements) {
          if(field.disabled||!field.name)continue;
          if(field.validity.valueMissing)throw Error('请补充“'+field.parentElement.firstChild.textContent+'”。');
          if(field.validity.rangeOverflow&&view.setup===quoteSetup&&['charge','ml'].includes(field.name)){
            const cell=field.name==='charge';
            throw Error('超过 '+field.max+(cell?' 点':' mL')+' 的上限。请调整数值，或点“'+(cell?'满电':'满装')+'”。');
          }
          if(field.validity.rangeOverflow&&view===lab.packValue&&field.name==='amount')
            throw Error('这件包装最多装 '+field.max+' 份。请减少件数，或点“装满”。');
          if(!field.validity.valid)throw Error('请检查“'+field.parentElement.firstChild.textContent+'”的范围、精度和单位。');
          params[field.name]=field.type==='checkbox'?field.checked:Number(field.value);
        }
        const open=key==='randomClients'?[...output.querySelectorAll('.ls-pool-set')].map(d=>d.open):[];
        output.innerHTML=view.calc(params,form,initial);
        view.painted?.(output);
        if(open.length)output.querySelectorAll('.ls-pool-set').forEach((d,i)=>{d.open=!!open[i];});
      } catch(error) {output.textContent=error.message;}
    };
    form.addEventListener('input',draw);
    form.addEventListener('submit',e=>{e.preventDefault();draw();});
    form.addEventListener('click',e=>{
      const mark=e.target.closest('[data-mark]');
      if(key==='scratchCheck'&&mark){
        const input=mark.closest('.ls-scratch').querySelector('input');
        input.value=mark.dataset.mark;draw();return;
      }
      if(e.target.closest('[data-fill-max]')){
        const field=form.elements.charge||form.elements.ml||form.elements.amount;
        field.value=field.max;
        field.dispatchEvent(new Event('input',{bubbles:true}));return;
      }
      if(key==='crates'){
        const demo=e.target.closest('[data-example-box]'),good=e.target.closest('[data-in-crate]');
        if(demo){
          form.dataset.sample=demo.dataset.exampleBox;
          const old=output.querySelector('.ls-crate-preview');
          old.outerHTML=crateSample(form.elements.box.value,form.dataset.sample);
          output.querySelector('[data-example-box][aria-pressed=true]').focus({preventScroll:true});
        }
        if(good){
          const field=form.elements.targetItem;
          field.value=good.dataset.inCrate;
          field.dispatchEvent(new Event('input',{bubbles:true}));
          field.focus({preventScroll:true});
          output.querySelector('.ls-crate-choice')?.scrollIntoView({block:'center'});
        }
        return;
      }
      const pick=e.target.closest('[data-draw]');
      if(pick&&key==='randomClients'){
        const field=form.elements.draw;
        field.value=pick.dataset.draw;
        field.dispatchEvent(new Event('input',{bubbles:true}));
        output.querySelector('strong')?.scrollIntoView({block:'center'});
        field.focus({preventScroll:true});return;
      }
      const op=e.target.dataset.farm;if(!op)return;
      const rows=form.querySelector('.ls-farms');
      if(op==='add'&&rows.childElementCount<12)rows.insertAdjacentHTML('beforeend',farm(rows.childElementCount+1));
      if(op==='remove'&&rows.childElementCount>1)rows.lastElementChild.remove();
      draw();
    });
    draw();
  }
  window.PSPractice={install,personBudget,lab,readCounter,readCrate,readBarter};
})();
