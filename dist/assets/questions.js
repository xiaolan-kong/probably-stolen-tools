'use strict';
(() => {
  if(!window.PSAnswers)return;
  const L=window.PSL,A=window.PSAnswers;
  const {data,items,topics,answers,esc,unique,url,heading,pictureGroup,topicLink,links,answerLink,guideLink,personLink,evidence,tile,empty}=L;
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const item=L.viewOf(params.get('item'),params.get('view'),{turn:params.get('turn'),flip:params.get('flip')==='1',mark:params.get('mark'),grade:params.get('grade'),charge:params.get('charge')}),entry=answers.get(params.get('id'));
  const profile=!item&&!entry&&L.people.get(params.get('person')),V=window.PSVisits;
  const {featured,sections,families,titles}=data.faqDirectory;
  const categories=[...Object.keys(sections),'全部'];
  const sectionOf=new Map(Object.entries(sections).flatMap(([name,ids])=>ids.map(id=>[id,name])));
  const family=new Map(families.flatMap(ids=>ids.map(id=>[id,ids[0]])));
  const quick=profile?V.prompts(profile):item?A.promptsFor(item).map(t=>(item.preset?L.viewName(item):item.name)+t):
    ['pure','fish-egg','extractor'].map(id=>answers.get(id).question);
  const prompts=list=>list?.length?`<div class="ls-quick">${list.map(t=>`<button type="button" data-prompt="${esc(t)}">${esc(t)}</button>`).join('')}</div>`:'';
  const faqGroup=f=>sectionOf.get(f.id)||topics.get(f.topics[0]).group;
  const desk=window.PSInbox;
  const example=profile?'什么时候来？':item?item.name+'有什么用？':'净水器 6 L，初始 98%，质量 +200%，性能 0，一晚能净到多少？';
  const status={visitor:'人物查询',branch:'选择来访分支',item:'图鉴直查',answer:'本站整理',clarify:'补充条件',choice:'选择物品',unknown:'待研究'};
  const receiptButton=desk?'<button type="button" class="qa-plain" data-qa-receipt>凭回执查进度 →</button>':'';
  const section=entry?faqGroup(entry):profile?'人物问答':item?'物品问答':'本站整理';
  let group=categories.includes(params.get('group'))?params.get('group'):'';
  $('main').innerHTML=heading('玩家问答',section,'查人物、物品和机制，也能带上数值试算。')+`
    <section class="ls-paper qa-box" aria-label="在本站查答案">
      <div class="qa-brand"><img src="assets/cat-mark.png" width="64" height="64" alt="">
        <div><strong>${profile?esc(L.personLabel(profile)):item?esc(item.preset?.label||item.name):'想问什么？'}</strong>
        <small>${profile?`<a href="${url('person',profile.id)}">回人物详情</a> · <a href="questions.html">换个话题</a>`:item?`<a href="${esc(L.viewURL(item))}">回图鉴</a> · <a href="questions.html">换个话题</a>`:desk?'提问后可凭回执查回复':'仅查站内资料'}</small></div></div>
      <form id="qa-form" autocomplete="off">
        <div class="qa-field"><label class="qa-label" for="ask">输入问题、人物或物品名称</label>
          <button type="button" id="qa-complete" aria-controls="ask" aria-keyshortcuts="Tab"><kbd>Tab</kbd> <span>补全示例</span></button></div>
        <div class="qa-line"><textarea id="ask" rows="2" maxlength="500" autocomplete="off" autocapitalize="off" spellcheck="false" required aria-describedby="qa-hint qa-suggestion qa-notice" placeholder="试试问「${esc(example)}」"></textarea>
        <button class="ls-button ls-primary" type="submit">${desk?'提问并查答案':'查答案'}</button></div>
        <span id="qa-hint" class="sr-only">有建议时按 Tab 补全，按 Esc 取消。按 Enter 确认，Shift 加 Enter 换行。</span>
        <div id="qa-suggestion" role="status"></div>
        ${desk?`<div class="qa-options">
          <label><input type="checkbox" id="qa-private-mode">只查不提交</label>
        </div>`:''}
        <p class="ls-muted" id="qa-notice"></p>
        <div id="qa-help">${prompts(quick)}</div>
      </form>
    </section>
    <div class="qa-caption"><p class="ls-muted">${desk&&window.PS_FEEDBACK.local?'联调预览 · 仅送至预览后台。':''}点击示例、浏览目录和修改试算数值都不会提交。</p>${receiptButton}</div>
    <div id="qa-inbox" hidden tabindex="-1"></div>
    <div id="qa-result" tabindex="-1" hidden></div>
    <section aria-labelledby="qa-title" class="qa-directory" id="qa-list">
      <div class="ls-match"><h2 id="qa-title">常见问题</h2><span id="qa-count" class="ls-muted" role="status"></span></div>
      <div class="ls-search qa-filter">
        <label class="sr-only" for="qa-categories">按主题浏览</label>
        <select id="qa-categories">
          <option value="">精选问题</option>
          <optgroup label="按主题浏览">${Object.keys(sections).map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}</optgroup>
          <option value="全部">完整目录</option>
        </select>
        <label class="sr-only" for="qa-find">搜索全部问答</label>
        <input type="search" id="qa-find" autocomplete="off" placeholder="搜全部问答、人物或物品" maxlength="96">
        <button type="button" class="ls-button" data-qa-reset>重置</button></div>
      <div id="qa-cards"></div>
      <details id="qa-similar" class="ls-links ls-stack ls-fold ls-reading-extra" hidden></details>
      <button type="button" class="ls-button" id="qa-more" hidden>显示更多</button>
    </section>
    <details class="ls-evidence"><summary>答案来源与提问隐私</summary>
      <p>本站根据当前原版游戏与离线复算整理这些常见问题，没有引用玩家投稿。答题范围是已核对的物品、机制和计算规则。随机结果、其他版本和 Mod 需要另行确认。</p>
      <p>输入时只在本页匹配。共享常见问题的链接只包含条目编号。上传由“提问并查答案”或 Enter 确认，选择“只查不提交”后两种操作都只查资料。</p>
      <p>提交的原文、分类、游戏版本和匹配结果会保存在网站后台，供维护者查看。即使已匹配也会记录。如果答案没有解决问题，可以把原问题转给维护者。回复仅供持码人查看。</p>
      <p>回执不会自动保存。离开前请自行保管。凭码可以在其他设备查原问题和回复，请勿公开。</p>
      <p>不要在问句或反馈中填写账号、私人存档、回执码或其他身份信息。</p>
    </details>`;
  // Group similar questions only for discovery. Search and old links keep the original answers and trial inputs.
  const familyOf=id=>family.get(id)||id;
  function relatedQuestions(r) {
    const seen=new Set([familyOf(r.id)]);
    const ids=unique(r.related||[]).sort((a,b)=>Number(sectionOf.has(b))-Number(sectionOf.has(a)));
    return ids.filter(id=>{
      const key=familyOf(id);
      if(seen.has(key)||sectionOf.has(r.id)&&!sectionOf.has(id))return false;
      seen.add(key);
      return true;
    }).slice(0,3);
  }
  const index=data.faq.map(f=>({
    f,labels:[f.question,f.id,titles[f.id]||''].map(L.norm),
    terms:[...f.cues.flat(),...f.items.flatMap(k=>L.words.get(k)),...(f.people||[]).flatMap(k=>L.personWords.get(k))].map(L.norm)
  }));
  function search(query){
    const preset=L.lookupPreset(query);
    const direct=preset?[data.presets[preset].id]:query.length>1?[...L.words].filter(([,names])=>names.includes(query)).map(([id])=>id):[];
    const ranked=[];
    for(const {f,labels,terms} of index){
      const exact=labels.includes(query);
      if(!exact&&direct.length&&!f.items.some(id=>direct.includes(id)))continue;
      const title=labels.some(s=>s.includes(query));
      if(!title&&!direct.length&&!terms.some(s=>s.includes(query)))continue;
      ranked.push({f,score:(exact?8:title?4:0)+(sectionOf.has(f.id)?2:0)+(familyOf(f.id)===f.id?1:0)});
    }
    return ranked.sort((a,b)=>b.score-a.score).map(x=>x.f);
  }
  const step=12;
  let limit=step;
  function list(){
    const query=L.norm($('qa-find').value);
    const full=group==='全部';
    const matches=query?search(query):full?data.faq:(group?sections[group]:featured).map(id=>answers.get(id));
    const seen=new Set(),alternates=[];
    const rows=query?matches.filter(f=>{
      const key=familyOf(f.id);
      if(seen.has(key)){alternates.push(f.id);return false;}
      seen.add(key);
      return true;
    }):matches;
    const similar=$('qa-similar');
    similar.hidden=!alternates.length;
    similar.open=false;
    similar.innerHTML=alternates.length?`<summary>同一主题的其他问法 · ${alternates.length}</summary><div>${alternates.map(answerLink).join('')}</div>`:'';
    $('qa-categories').value=query?'全部':group;
    $('qa-title').textContent=query?'搜索结果':full?'完整目录':'常见问题';
    $('qa-count').textContent=(query?'全部问答':group||'精选')+' · '+rows.length+' 条';
    const more=$('qa-more');
    more.hidden=limit>=rows.length;
    more.textContent='再看 '+Math.min(step,Math.max(0,rows.length-limit))+' 条';
    $('qa-cards').innerHTML=rows.slice(0,limit).map(f=>{
      const label=(!query&&full)||query===L.norm(f.question)?f.question:titles[f.id]||f.question;
      return `<a class="qa-card" data-answer="${esc(f.id)}" href="${url('answer',f.id)}">${L.subjectArt(f,38)}
        <span><small>${esc(faqGroup(f))}${f.help?' · 工具帮助':f.lab?' · 可试算':''}</small><strong>${esc(label)}</strong></span><b aria-hidden="true">›</b></a>`;
    }).join('')||empty('没有匹配的问题。可以换个关键词，或在上方输入具体情况。','<button type="button" class="ls-button" data-qa-reset>清空筛选</button>');
  }
  function selectGroup(next){
    group=next;
    $('qa-find').value='';
    limit=step;
    list();
    const loc=new URL(location.href);
    if(group)loc.searchParams.set('group',group);else loc.searchParams.delete('group');
    history.replaceState(null,'',loc);
  }
  $('qa-categories').addEventListener('change',e=>selectGroup(e.target.value));
  $('qa-more').addEventListener('click',()=>{
    const start=limit;
    limit+=step;
    list();
    $('qa-cards').children[start]?.focus({preventScroll:true});
  });
  let selectedChoice,prior;
  const isInteractive=k=>k==='waterQuote'||k==='cellQuote'||k==='moduleFit';
  function resultLinks(r){
    if(r.lab==='cardBarter'||r.lab==='randomOrder'&&r.initial||r.lab==='crates'&&(r.initial?.targetItem||r.items?.length>8))return '';
    if(r.comparisons){
      const seen=new Set();
      const links=r.comparisons.map(({model,view})=>{
        const it=L.viewOf(model,view),key=L.viewURL(it);
        if(seen.has(key))return '';
        seen.add(key);return view?L.pictureLink(it):L.itemLink(model);
      });
      return `<section class="ls-links"><h3>${r.fit?'装配物品':'对比物品'}</h3><div>${links.join('')}</div></section>`;
    }
    if(r.visitor){
      const title=r.id==='serpico-meal'?(r.initial?.already&&!r.initial?.units?'已送食物':'本次食物'):
        r.id==='georgio-pay'?'借据用的物品':r.id==='luck-sale'?'剧情出售的物品':r.visitor.kind==='goods'?'柜台物品':r.visitor.kind==='buy'?'可收的初始物品':'相关物品';
      return pictureGroup(title,r.items,r)+pictureGroup('文中举例',r.examples,r);
    }
    if(r.noArt||r.quote&&!L.subjectItem(r))return links('相关物品',r.items,L.itemLink);
    return r.type==='choice'?'':pictureGroup('相关物品',r.items,r)+pictureGroup('文中举例',r.examples,r);
  }
  function bindInputs(practice,target,r){
    const form=practice.querySelector('form'),water=r.lab==='waterQuote',fit=r.lab==='moduleFit';
    const article=target.querySelector('article');
    const current=()=>{
      const v={};
      for(const f of form.elements){
        if(f.name&&!f.disabled&&f.value!==''&&f.validity.valid)v[f.name]=['model','rival','machine'].includes(f.name)?f.value:Number(f.value);
      }
      return v;
    };
    prior=fit?{lab:r.lab,...current()}:r.quote||{lab:r.lab,...r.prefill};
    const oldRefs=article.querySelector('.ls-evidence');
    const caption=oldRefs?.querySelector('p:nth-of-type(2)')?.textContent;
    const update=()=>{
      const v=current();
      const status=practice.querySelector('.ls-outcome'),valid=!!status.querySelector('strong');
      const result=valid?(fit?A.fitAnswer(v):A.quoteSummary(v,r.lab)):{subject:'question',items:!fit&&v.model?[v.model]:[],
        question:(fit?items.get(v.machine)?.name||'模组比较':items.get(v.model)?.name||(water?'水和容器':'储电电池'))+' · 请核对条件',answer:status.textContent};
      prior={lab:r.lab,...v};
      article.querySelector('.ls-story-head').innerHTML=L.subjectArt(result,58)+`<h2 id="result-title">${esc(result.question)}</h2>`;
      article.querySelector('.ls-lead').innerHTML=L.withUnits(result.answer);
      article.querySelector('.ls-back span').textContent=(valid?'本页试算':'补充条件')+' · '+data.version;
      article.querySelector('.qa-note')?.remove();
      article.querySelector('[data-quote-links]').innerHTML=resultLinks(result);
      const side=target.querySelector('[data-quote-more]');
      if(fit){
        side.innerHTML=links('机制与验证',result.topics||['module-fit'],topicLink,'ls-stack')+
          links('攻略与工具',['assembler.html'],guideLink,'ls-stack');
        const source=article.querySelector('.ls-evidence');
        if(source)source.outerHTML=evidence(result.refs||topics.get('module-fit').refs,caption);
      }else side.innerHTML=links('机制与验证',[water?'water-value':'cell-value'],topicLink,'ls-stack')+
        links('相近问题',['price'],answerLink,'ls-stack');
    };
    practice.addEventListener('input',update);
  }
  function bindStory(practice,target,r){
    const form=practice.querySelector('form'),article=target.querySelector('article');
    practice.addEventListener('input',()=>{
      const dataNow={};
      for(const field of form.elements){
        if(!field.name||field.disabled)continue;
        dataNow[field.name]=field.type==='checkbox'?field.checked:
          field.type==='number'||field.name==='share'?Number(field.value):field.value;
      }
      const outcome=practice.querySelector('.ls-outcome'),ok=!!outcome.querySelector('strong');
      const route=r.lab==='storyDates'?dataNow.line:r.lab==='foodRun'?'serpico':'georgio';
      const [name,id]=window.PSWork.plotRoutes[route];
      const topic={storyDates:'story-dates',foodRun:'serpico-food',georgioLoan:'georgio-loan'}[r.lab];
      const title=name+' · '+({storyDates:'来访日程',foodRun:'送餐进度',georgioLoan:'借款试算'}[r.lab]);
      prior=ok?{id,story:{...dataNow,topic:r.lab==='georgioLoan'?'georgio-pay':topic}}:null;
      article.querySelector('.ls-story-head').innerHTML=L.clientArt(L.people.get(id))+`<h2 id="result-title">${esc(title)}</h2>`;
      article.querySelector('.ls-lead').innerHTML=L.withUnits((outcome.querySelector('strong')||outcome).textContent);
      article.querySelector('.ls-back span').textContent=(ok?'本页试算':'补充条件')+' · '+data.version;
      article.querySelector('.ls-back a')?.remove();
      article.querySelector('.qa-note')?.remove();
      article.querySelector('.ls-quick')?.remove();
      const goods=ok&&r.lab==='foodRun'&&dataNow.method==='ground'?
        [...new Set([dataNow.units&&dataNow.food,dataNow.more&&dataNow.other].filter(Boolean))]:[];
      const stockForms={};
      if(goods.length)for(const [key,count] of [['food','units'],['other','more']]){
        const id=dataNow[key],state=dataNow[key+'View'];
        if(dataNow[count]&&state)stockForms[id]=unique([...(stockForms[id]||[]),state]);
      }
      article.querySelector('[data-quote-links]').innerHTML=pictureGroup('本次食物',goods,{stockForms});
      article.querySelector('[data-qa-people]').innerHTML=links('人物和来访条件',[id],personLink);
      target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',[topic],topicLink,'ls-stack');
      const source=article.querySelector('.ls-evidence');
      if(source)source.outerHTML=evidence(topics.get(topic).refs,'按填写的条件复算。来访还受本局剧情状态影响。');
    });
  }
  function bindMarketForm(practice,target){
    const form=practice.querySelector('form'),article=target.querySelector('article');
    form.addEventListener('input',()=>{
      const v=Object.fromEntries([...form.elements].filter(e=>e.name&&!e.disabled).map(e=>
        [e.name,e.type==='checkbox'?e.checked:['item','who','variant'].includes(e.name)?e.value:Number(e.value)]));
      const out=form.querySelector('.ls-outcome'),obj=items.get(v.item),W=window.PSWork;
      const ready=!!obj&&!!out.querySelector('strong');
      const matches=ready?W.shopOffers(v):[],buyer=v.who?matches[0]:null;
      const box=ready&&data.processing.packages[v.item];
      const view=ready&&(box?W.packValue(v.item,v.fill).view:v.grade>=0?null:L.viewOf(v.item,v.variant));
      const name=ready?(view?L.viewName(view):obj.name+(box?' · '+v.fill+' 份':v.grade>=0?' · '+W.waterLabel(v.grade):'')):'请核对验货条件';
      prior=buyer?{id:buyer.id,kind:'check',item:v.item,variant:v.variant,fill:v.fill,grade:v.grade,initial:v}:null;
      const title=name+(buyer?' · '+buyer.name:ready?'卖给谁？':'');
      const label=buyer?(buyer.accepted?buyer.status+(buyer.pending?'，来访入口待核':'')+'。'+(v.ask?'议价 '+L.number(v.ask)+' ¢，初始预算 '+buyer.range.map(L.number).filter((n,i,a)=>!i||n!==a[0]).join('–')+' ¢，'+buyer.budget+'。':'')+'成交还要看物品状态和剩余预算。':'不能卖给这位来客，'+buyer.reason+'。'):
        ready?out.querySelector('strong').textContent+'。':out.textContent;
      article.querySelector('.ls-story-head').innerHTML=(view?L.tile(view,58):'')+'<h2 id="result-title">'+esc(title)+'</h2>';
      article.querySelector('.ls-lead').textContent=label;
      article.querySelector('.ls-back span').textContent='本页验货 · '+data.version;
      article.querySelector('.ls-back a')?.remove();
      article.querySelector('.ls-quick:has([data-prompt])')?.remove();
      article.querySelector('.qa-note')?.remove();
      article.querySelector('[data-quote-links]').replaceChildren();
      article.querySelector('[data-qa-people]').replaceChildren();
      target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',['market','budget',...(obj?.waterTrade?['buyers']:[])],topicLink,'ls-stack');
      const source=article.querySelector('.ls-evidence');
      if(source)source.outerHTML=evidence(unique([...topics.get('market').refs,...(v.variant?data.trade.formRefs:[]),...(buyer?L.people.get(buyer.id).refs:[])]),'选择物品和分支后按表单条件验货。');
    });
  }
  function bindVisitForm(practice,target,lab){
    const form=practice.querySelector('form'),article=target.querySelector('article');
    practice.addEventListener('input',()=>{
      const v={};
      for(const e of form.elements)if(e.name&&!e.disabled)v[e.name]=e.type==='checkbox'?e.checked:['channel','client','draw'].includes(e.name)?e.value:Number(e.value);
      const outcome=practice.querySelector('.ls-outcome'),visits=window.PSVisits;
      const reply=visits.flowLabs.includes(lab)?visits.flowReply:visits.supplyReply;
      const res=outcome.querySelector('strong')?reply(lab,v,window.PSAnswers.base):null;
      prior=res?(res.flow?{flow:res.flow,id:res.flow.client||res.visitor?.id,code:res.visitor?.code}:{supply:res.supply}):null;
      article.querySelector('.ls-story-head').innerHTML=(res?L.subjectArt(res,58):'')+`<h2 id="result-title">${esc(res?.question||'请核对试算条件')}</h2>`;
      article.querySelector('.ls-lead').innerHTML=L.withUnits(res?.answer||outcome.textContent);
      article.querySelector('.ls-back span').textContent=(res?'本页试算':'补充条件')+' · '+data.version;
      article.querySelector('.ls-back a')?.remove();
      article.querySelector('.qa-note')?.remove();
      article.querySelector('.ls-quick')?.remove();
      article.querySelector('[data-quote-links]').innerHTML=res?resultLinks(res):'';
      article.querySelector('[data-qa-people]').innerHTML=res?links('人物和来访条件',res.people,personLink):'';
      target.querySelector('[data-quote-more]').innerHTML=res?links('机制与验证',res.topics,topicLink,'ls-stack')+links('相近问题',relatedQuestions(res),answerLink,'ls-stack'):'';
      const source=article.querySelector('.ls-evidence');
      if(res?.refs?.length){
        const next=evidence(res.refs,'按当前试算条件核对。实际来访、验货和成交另判。');
        if(source)source.outerHTML=next;
        else article.insertAdjacentHTML('beforeend',next);
      }else source?.remove();
    });
  }
  function show(r,focus=true){
    selectedChoice=r.pick;
    prior=r.tune?{tune:r.tune}:r.cashChoices?{cashChoices:r.cashChoices,pick:r.pick}:r.flow?{...r.visitor,flow:r.flow,id:r.flow.client||r.visitor?.id}:r.supply?{supply:r.supply}:r.quote||r.visitor;
    if(r.id==='pharma'&&!r.lab)prior={order:{supplier:'pharma',tier:1}};
    if(r.lab==='supplierPlan')prior={id:data.weeklyStock.person,weekly:r.initial||r.prefill};
    if(!prior&&r.subject?.startsWith('person:')&&['storyDates','foodRun','georgioLoan'].includes(r.lab))
      prior={id:r.subject.slice(7),story:{...r.prefill,topic:r.id}};
    const target=$('qa-result');
    target.dataset.category=r.group||'';
    const art=L.subjectArt(r,58);
    const related=relatedQuestions(r);
    const title=r.id&&!(['delivery','crateStock','randomOrder','crates','cardBarter','janitorial'].includes(r.lab)&&r.initial)&&!((r.supply||r.flow)&&r.initial)&&!r.visitor&&!r.visitors&&!r.fit&&!r.quote&&!r.comparisons?`<a href="${url('answer',r.id)}">原问题链接</a>`:'';
    const follow=r.type==='unknown'||r.type==='clarify';
    const note=r.notes?.length?`<div class="qa-note">${r.notes.map(text=>`<p>${esc(text)}</p>`).join('')}</div>`:'';
    const pick=r.visitors?`<div class="qa-pick qa-people">${r.visitors.map(id=>{
      const p=L.people.get(id),a=p.appearance,hint=r.cashChoices?.[id];
      const face=hint?L.subjectArt({subject:'person:'+id,face:hint.face}):L.clientArt(p);
      return `<button type="button" data-person-pick="${esc(id)}">${face}<span>${esc(hint?.label||p.name)}
        <small>${esc(unique([hint?.subtitle||p.kind,...(hint?[]:(p.route||'').split(' · ')),p.pendingVisit?'入口待核':''].filter(Boolean)).join(' · '))}</small>
        <small>${esc(a.codes.length===1?a.codes[0]:a.codes.length+' 个来访编号')}</small></span></button>`;
    }).join('')}</div>`:r.type==='choice'?`<div class="qa-pick">${r.items.map(id=>{
      const it=items.get(id);return `<button type="button" data-pick="${esc(id)}" data-field="${esc(r.kind||'overview')}">${tile(it,32)}<span>${esc(it.name)}<small>${esc(id)}</small></span></button>`;
    }).join('')}</div>`:'';
    const practice=r.lab?`<details class="ls-fold"${follow||r.initial||r.id==='pure'?' open':''}><summary>${follow?'补齐条件，直接试算':'改动条件再算一次'}</summary>
      <small>仅按下面的输入计算。未说明的数值使用示例，可改成你的实际情况。</small><div id="qa-practice"></div></details>`:'';
    target.hidden=false;
    target.innerHTML=`<div class="ls-reading"><article class="ls-paper" aria-labelledby="result-title">
      <div class="ls-back"><span>${esc(status[r.type])} · ${esc(data.version)}</span>${title}<button type="button" class="qa-plain" data-again>换个问题 ↑</button></div>
      <div class="ls-story-head">${art}<h2 id="result-title">${esc(r.question)}</h2></div>
      <p class="ls-lead">${L.withUnits(r.answer)}</p>
      ${pick}${prompts(r.prompts)}
      ${follow?practice:''}${note}${follow?'':practice}
      <div data-quote-links>${resultLinks(r)}</div>
      <div data-qa-people>${r.cashChoices?'':links('人物和来访条件',r.people,personLink)}</div>
      ${r.refs?.length?evidence(r.refs,'本站按原版物品、游戏逻辑、站内工具与离线复算整理。查询条件会改变计算结果。'):''}
    </article>
    <aside class="ls-paper ls-related">
      <div data-quote-more>
      ${links('机制与验证',r.topics,topicLink,'ls-stack')}
      ${links('攻略与工具',r.guides,guideLink,'ls-stack')}
      ${links('相近问题',related,answerLink,'ls-stack')}
      </div>
      <section class="ls-links ls-stack"><h3>继续查找</h3><div><a href="#qa-list">浏览常见问题</a>
        <a href="items.html">物品图鉴</a><a href="mechanics.html">机制百科</a>
      </div></section>
    </aside></div>`;
    if(r.lab){
      const practice=$('qa-practice');
      function changeTape(input,row,title){
        const t=row.target;
        prior={tune:{no:t.no,rank:t.rank,stock:input}};
        target.querySelector('#result-title').textContent=L.tapeTitle(L.items.get(input.model))+' · 获取试算';
        target.querySelector('.ls-story-head .ls-icon,.ls-story-head .ls-portrait,.ls-story-head .ls-register')?.remove();
        target.querySelector('.ls-story-head').insertAdjacentHTML('afterbegin',L.tile(L.items.get(input.model),58));
        target.querySelector('.ls-lead').textContent=title+'。'+row.gate;
        target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
        target.querySelector('.qa-note')?.remove();
        target.querySelector('.ls-quick')?.remove();
        const topic=topicsForTape(input.source);
        target.querySelector('[data-quote-links]').innerHTML=resultLinks({type:'answer',items:[input.model,...topic.keys]});
        target.querySelector('[data-qa-people]').innerHTML=links('人物和来访条件',topic.people,personLink);
        target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',topic.links,topicLink,'ls-stack');
        const source=target.querySelector('.ls-evidence');
        if(source)source.outerHTML=evidence(L.topics.get('tape-stock').refs,'按更改后的来源与收藏计算。');
      }
      function topicsForTape(key){
        const crate=Object.hasOwn(L.data.tapeSupply.crates,key);
        return {keys:crate?[key]:[],people:key==='supplier'?[L.data.tapeSupply.sellers[0]]:['jackson','night'].includes(key)?['jackson']:[],
          links:['tape-stock',...(crate?['crates']:key==='scavenge'?['scavenge']:[])]};
      }
      window.PSPractice.install(practice,r.lab,{...r,initial:r.initial??r.prefill,onTape:changeTape});
      L.followExercise(practice);
      if(isInteractive(r.lab))bindInputs(practice,target,r);
      else if(['storyDates','georgioLoan','foodRun'].includes(r.lab))bindStory(practice,target,r);
      else if(r.supply||r.flow)bindVisitForm(practice,target,r.lab);
      else if(r.lab==='market')bindMarketForm(practice,target);
      else if(r.lab==='displayVisit'){
        const e=practice.querySelector('form').elements;
        practice.addEventListener('input',()=>{
          const d=practice.querySelector('.ls-outcome'),text=d.querySelector('strong')?.textContent;
          const article=target.querySelector('article');
          const state={model:e.model.value,day:+e.day.value,standing:+e.standing.value,ticks:+e.ticks.value,placement:+e.placement.value,skip:e.skip.checked};
          article.querySelector('.ls-lead').textContent=text?text+'。'+d.querySelector('p').textContent:d.textContent;
          article.querySelector('.ls-back span').textContent=(text?'本页试算':'补充条件')+' · '+data.version;
          article.querySelector('.ls-back a')?.remove();article.querySelector('.qa-note')?.remove();
          article.querySelector('[data-quote-links]').replaceChildren();
          article.querySelector('#result-title').textContent='上层区访客 · 品味不凡';
          prior=text?{id:data.displayVisit.person,display:state}:null;
        });
      }
      else if(r.lab==='courier'){
        const form=practice.querySelector('form'),e=form.elements;
        const current=()=>({supplier:e.supplier.value,tier:e.large.checked?1:0});
        prior={phone:current()};
        form.addEventListener('input',()=>{
          const out=form.querySelector('.ls-outcome'),ready=!!out.querySelector('strong');
          prior=ready?{phone:current()}:null;
          const supplier=e.supplier.value,s=data.delivery[supplier];
          target.querySelector('.ls-story-head').innerHTML='<h2 id="result-title">'+esc(s.name)+' · 电话订单</h2>';
          target.querySelector('.ls-lead').textContent=ready?out.querySelector('strong').textContent+'。'+(out.querySelector('p')?.textContent||''):out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('[data-quote-links]').innerHTML=ready?pictureGroup('名片',[data.processing.phone[supplier].card]):'';
          target.querySelector('[data-qa-people]').replaceChildren();
          target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',['phone','delivery'],topicLink,'ls-stack');
          const source=target.querySelector('.ls-evidence');
          if(source)source.outerHTML=evidence(topics.get('phone').refs,'按游戏原版供货商判断。');
        });
      }
      else if(r.lab==='delivery'){
        const form=practice.querySelector('form');
        const fields=()=>window.PSPractice.readCounter(form);
        prior={id:r.people?.[0],order:fields()};
        form.addEventListener('input',()=>{
          const v=fields(),out=form.querySelector('.ls-outcome'),ready=!!out.querySelector('strong');
          const bill=ready?window.PSWork.delivery(v):null;
          prior=bill?{id:bill.person,order:v}:null;
          const art=bill?L.clientArt(L.people.get(bill.person)):'';
          target.querySelector('.ls-story-head').innerHTML=art+'<h2 id="result-title">'+esc(bill?.title||'请核对本次送货')+'</h2>';
          target.querySelector('.ls-lead').textContent=bill?(bill.denied?'':bill.order)+bill.line+'。'+bill.detail:out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.ls-quick:has([data-prompt])')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('[data-quote-links]').replaceChildren();
          target.querySelector('[data-qa-people]').replaceChildren();
          target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',['delivery','phone'],topicLink,'ls-stack');
          const source=target.querySelector('.ls-evidence');
          if(source)source.outerHTML=evidence(topics.get('delivery').refs,'只核对普通前柜和已接到的电话订单。');
        });
      }
      else if(['cardBarter','janitorial','randomOrder','crates'].includes(r.lab)){
        const crate=r.lab==='crates',swap=r.lab==='cardBarter',service=r.lab==='janitorial';
        const [topic,context,respond,hint,proof]={
          crates:['crates','filling',A.fillResponse,'请核对物资箱条件','按原版预制箱的随机装填计算。'],
          randomOrder:['random-orders','orderRoll',A.orderResponse,'请核对出厂条件','按当前形状与词条顺序计算。'],
          cardBarter:['card-barter','swap',A.barterResponse,'请核对清单和卡片','只计本期选中的箱子和常驻指挥换卡。'],
          janitorial:['exchange','clean',A.cleaningResponse,'请核对清洁条件','按原版当天的清洁服务标价计算。']
        }[r.lab];
        const previous=value=>({[context]:value});
        const form=practice.querySelector('form');
        const fields=crate?()=>window.PSPractice.readCrate(form):swap||service?()=>window.PSPractice.readBarter(form):()=>Object.fromEntries([...form.elements].filter(e=>e.name&&!e.disabled).map(e=>
          [e.name,e.type==='checkbox'?e.checked:e.tagName==='SELECT'&&e.name!=='investment'?e.value:Number(e.value)]));
        if(!crate||r.initial?.box||r.prefill?.box)prior=previous(fields());
        form.addEventListener('input',()=>{
          const value=fields(),out=form.querySelector('.ls-outcome');
          const res=out.querySelector('strong')?respond(value):null;
          prior=res?previous(value):null;
          const hd=target.querySelector('.ls-story-head');
          hd.innerHTML=(res?L.subjectArt(res,58):'')+'<h2 id="result-title">'+esc(res?.question||hint)+'</h2>';
          target.querySelector('.ls-lead').textContent=res?.answer||out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('.ls-quick:has([data-prompt])')?.remove();
          target.querySelector('[data-quote-links]').replaceChildren();
          target.querySelector('[data-qa-people]').replaceChildren();
          target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',res?.topics||[topic],topicLink,'ls-stack');
          const source=target.querySelector('.ls-evidence');
          if(source)source.outerHTML=evidence(topics.get(topic).refs,proof);
        });
      }
      else if(r.lab==='crateStock'){
        const form=practice.querySelector('form'),id='jackson';
        const fields=()=>Object.fromEntries([...form.elements].filter(e=>e.name&&!e.disabled).map(e=>
          [e.name,e.type==='checkbox'?e.checked:Number(e.value)]));
        prior={id,crate:fields()};
        form.addEventListener('input',()=>{
          const value=fields(),out=form.querySelector('.ls-outcome');
          const bill=out.querySelector('strong')?window.PSWork.crateStock(value):null;
          prior=bill?{id,crate:value}:null;
          target.querySelector('#result-title').textContent=bill?'杰克逊博士 · 额外备货':'请核对物品数量';
          target.querySelector('.ls-lead').textContent=bill?bill.line:out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('.ls-quick:has([data-prompt])')?.remove();
          target.querySelector('[data-quote-links]').replaceChildren();
          target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',['crate-stock','jackson-stock','crates'],topicLink,'ls-stack');
          const source=target.querySelector('.ls-evidence');
          if(source)source.outerHTML=evidence(topics.get('crate-stock').refs,'按普通来店或普通夜访计算。');
        });
      }
      else if(r.lab==='jacksonStock'){
        const form=practice.querySelector('form'),id='jackson',p=L.people.get(id);
        const fields=()=>Object.fromEntries([...form.elements].filter(e=>e.name&&!e.disabled).map(e=>
          [e.name,e.type==='checkbox'?e.checked:e.name==='model'?e.value:Number(e.value)]));
        prior={id,jackStock:{...fields(),...(r.initial??r.prefill)}};
        form.addEventListener('input',()=>{
          const value=fields(),out=form.querySelector('.ls-outcome'),key=value.model;
          const ready=!!data.jackson.stock[key]&&!!out.querySelector('strong');
          prior=ready?{id,jackStock:value}:null;
          const heading=ready?'杰克逊博士 · '+items.get(key).name+'的备货条件':'请核对博士货单';
          target.querySelector('.ls-story-head').innerHTML=L.clientArt(p)+'<h2 id="result-title">'+esc(heading)+'</h2>';
          target.querySelector('.ls-lead').textContent=ready?A.stockSummary(value):out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.ls-quick:has([data-prompt])')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('[data-quote-links]').innerHTML=ready?pictureGroup('对应备货外观',[key],p):'';
          target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',['jackson-stock','jackson-night','jackson-visit'],topicLink,'ls-stack');
          const source=target.querySelector('.ls-evidence');
          if(source)source.outerHTML=evidence(topics.get('jackson-stock').refs,'只算已进入对应货单后的备货条件。');
        });
      }
      else if(['jacksonVisit','jacksonNight'].includes(r.lab)){
        const form=practice.querySelector('form'),id='jackson';
        const fields=()=>Object.fromEntries([...form.elements].filter(e=>e.name&&!e.disabled).map(e=>
          [e.name,e.type==='checkbox'?e.checked:Number(e.value)]));
        prior={id,jackson:{lab:r.lab,...fields()}};
        form.addEventListener('input',()=>{
          const out=form.querySelector('.ls-outcome'),title=out.querySelector('strong')?.textContent;
          const v=fields(),night=r.lab==='jacksonNight',keys=[];
          prior=title?{id,jackson:{lab:r.lab,...v}}:null;
          if(title){
            const state=window.PSWork[r.lab]({...v,pillar:v.standing===2,avoided:v.standing===1});
            keys.push(...(night?(state.special?data.jackson.bays:[]):state.goods.map(r=>r.id)));
          }
          target.querySelector('#result-title').textContent=night?'杰克逊博士 · 夜间营业':'杰克逊博士 · 排队和摆货';
          target.querySelector('.ls-lead').textContent=title?[title,...[...out.querySelectorAll('p')].filter(p=>!p.querySelector('a')).map(p=>p.textContent)].join(' '):out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('[data-quote-links]').innerHTML=keys.length?pictureGroup('这次尝试摆出的扩建',keys,L.people.get(id)):'';
        });
      }
      else if(['fishStock','ranchStock'].includes(r.lab)){
        const fish=r.lab==='fishStock',id=data.retiredStock[fish?'fish':'ranch'];
        const form=practice.querySelector('form'),p=L.people.get(id);
        const fields=()=>Object.fromEntries([...form.elements].filter(e=>e.name&&!e.disabled).map(e=>[e.name,Number(e.value)]));
        prior={id,farm:fields()};
        form.addEventListener('input',()=>{
          const out=form.querySelector('.ls-outcome'),title=out.querySelector('strong')?.textContent,farm=fields();
          prior=title?{id,farm}:null;
          target.querySelector('.ls-quick')?.remove();
          const keys=fish?(farm.species===3?data.retiredStock.eggs:[data.retiredStock.species[farm.species]]):['rat','nutrifruit'];
          target.querySelector('.ls-story-head').innerHTML=L.clientArt(p)+'<h2 id="result-title">'+esc(p.name)+' · 货单试算</h2>';
          target.querySelector('.ls-lead').textContent=title?title+'。'+out.querySelector('p').textContent:out.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-back a')?.remove();
          target.querySelector('.qa-note')?.remove();
          target.querySelector('[data-quote-links]').innerHTML=title?pictureGroup(fish?'所选物品':'货物外观示例',keys,p):'';
          target.querySelector('[data-quote-more]').innerHTML=links('机制与验证',fish?['stockfish','retired']:['stockrats','retired'],topicLink,'ls-stack');
        });
      }
      else if(r.lab==='iceCargo'||r.lab==='clinicGifts'){
        const form=practice.querySelector('form'),e=form.elements,ice=r.lab==='iceCargo';
        const id=ice?data.eventOffers.ice:data.eventOffers.clinic;
        prior={id,event:r.initial||r.prefill};
        form.addEventListener('input',()=>{
          const out=form.querySelector('.ls-outcome'),title=out.querySelector('strong')?.textContent;
          const event=ice?{day:e.day.valueAsNumber,pct:e.pct.valueAsNumber,actual:e.actual.checked,total:e.actual.checked?e.total.valueAsNumber:138}:{standing:e.standing.valueAsNumber};
          prior=title?{id,event}:null;
          target.querySelector('#result-title').textContent=ice?'冰矿工 · 优质水货单':'诊所志愿者 · 免费赠品';
          target.querySelector('.ls-lead').textContent=title?title+'。'+out.querySelector('p').textContent:out.textContent;
        });
      }
      else if(r.lab==='supplierPlan'){
        const form=practice.querySelector('form'),e=form.elements;
        const refresh=()=>{
          const d=practice.querySelector('.ls-outcome');
          const title=d.querySelector('strong')?.textContent;
          target.querySelector('.ls-lead').textContent=title?title+'。'+d.querySelector('p').textContent+(d.querySelector('.ls-weekly-hit')?.textContent||''):d.textContent;
          target.querySelector('.ls-back span').textContent='本页试算 · '+data.version;
          target.querySelector('.ls-story-head').innerHTML=L.clientArt(L.people.get(data.weeklyStock.person))+'<h2 id="result-title">供应商 · 日常货单</h2>';
          target.querySelector('.qa-note')?.remove();
          target.querySelector('[data-quote-links]').replaceChildren();
          prior=title?{id:data.weeklyStock.person,weekly:{day:e.day.valueAsNumber,model:e.model.value,
            ...Object.fromEntries(data.weeklyStock.gates.map(g=>[g.key,e[g.key].checked]))}}:null;
        };
        practice.addEventListener('input',refresh);
        practice.addEventListener('click',ev=>{if(ev.target.closest('[data-gates]'))refresh();});
      }
      else if(r.lab!=='tapeStock'&&(r.type==='clarify'||r.initial||r.id==='water-network-price')){
        const update=()=>{
          const text=practice.querySelector('.ls-outcome strong')?.textContent;
          const lead=target.querySelector('.ls-lead');
          lead.textContent=text?'按当前填写值，'+text+'。':practice.querySelector('.ls-outcome')?.textContent||r.answer;
          target.querySelector('.ls-back span').textContent=(text?'本页试算':'补充条件')+' · '+data.version;
        };
        practice.addEventListener('input',update);
        practice.addEventListener('click',e=>{if(e.target.matches('[data-farm]'))update();});
      }
    }
    if(focus){
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    }
  }
  const ask=$('ask'),complete=$('qa-complete'),suggestion=$('qa-suggestion');
  const candidates=unique([example,...quick,...featured.map(id=>titles[id]||answers.get(id).question),
    ...Object.values(titles),...data.faq.map(f=>f.question)]).filter(s=>s&&s.length<=ask.maxLength);
  const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const entries=candidates.map(s=>[key(s),s]);
  let composing=false,dismissed=false;
  function suggest(){
    const prefix=key(ask.value);
    if(composing||dismissed||ask.selectionStart!==ask.value.length||ask.selectionEnd!==ask.value.length||
       (ask.value&&!prefix)||ask.value.includes('\n'))return '';
    if(!prefix)return example;
    if(entries.some(([k])=>k===prefix))return '';
    return entries.find(([k])=>k.startsWith(prefix))?.[1]||'';
  }
  function refresh(){
    const s=suggest();
    complete.hidden=!s;
    complete.querySelector('span').textContent=ask.value?'补全问题':'补全示例';
    suggestion.textContent=s&&ask.value?'建议问法　'+s:'';
  }
  function changed(){dismissed=false;refresh();}
  function fill(){
    const s=suggest();
    if(!s)return false;
    ask.value=s;ask.focus();ask.setSelectionRange(s.length,s.length);
    changed();
    return true;
  }
  complete.addEventListener('click',fill);
  ask.addEventListener('compositionstart',()=>{composing=true;refresh();});
  ask.addEventListener('compositionend',()=>{composing=false;changed();});
  ask.addEventListener('input',changed);
  for(const type of ['click','select','keyup','focus','selectionchange'])ask.addEventListener(type,refresh);
  const delivery=desk?.attach($('main'),$('qa-inbox'));
  if(!delivery)$('qa-notice').textContent='本页只查资料，未连接网站收件箱。';
  function submit(send=true){
    if(composing||delivery?.busy())return;
    const text=ask.value.trim();
    if(!text){ask.focus();return;}
    if(!item&&new URL(location.href).searchParams.has('id')){
      const loc=new URL(location.href);loc.searchParams.delete('id');history.replaceState(null,'',loc);
      document.title='玩家问答 · 深空当铺工具站';
    }
    const post=send&&delivery&&!$('qa-private-mode').checked;
    const result=A.resolve(text,item,prior);
    show(result,!post);
    if(post)delivery.send(text,result);
  }
  $('qa-find').addEventListener('input',()=>{limit=step;list();});
  const browse=(entry,focus=true)=>{
    const question=entry&&(titles[entry.id]||entry.question);
    document.title=(question?question+' · ':'')+'玩家问答 · 深空当铺工具站';
    ask.value=question||'';changed();
    if(entry)show({...A.base(entry.id),question},focus);
    else{prior=null;$('qa-result').hidden=true;}
  };
  if(!item&&!profile){
    $('qa-list').addEventListener('click',e=>{
      const a=e.target.closest('a[data-answer],#qa-similar a');
      if(!a||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
      e.preventDefault();
      const loc=new URL(a.href);
      if(group)loc.searchParams.set('group',group);
      history.pushState(null,'',loc);
      browse(answers.get(loc.searchParams.get('id')));
    });
    window.addEventListener('popstate',()=>{
      const q=new URL(location.href).searchParams;
      group=categories.includes(q.get('group'))?q.get('group'):'';
      list();
      browse(answers.get(q.get('id')),false);
    });
  }
  $('qa-form').addEventListener('submit',e=>{e.preventDefault();submit();});
  $('ask').addEventListener('keydown',e=>{
    if(composing||e.isComposing||e.keyCode===229||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Escape'&&suggest()){dismissed=true;refresh();e.preventDefault();}
    if(e.key==='Tab'&&fill())e.preventDefault();
    if(e.key==='Enter'){e.preventDefault();if(!e.repeat)submit();}
  });
  $('main').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-prompt')){
      const text=b.dataset.prompt;
      if(profile&&b.closest('#qa-help'))prior={id:profile.id};
      ask.value=text;changed();submit(false);
    }
    if(b.hasAttribute('data-person-pick')){
      const chosen=selectedChoice?.(b.dataset.personPick);
      if(chosen)show(chosen);
    }
    if(b.hasAttribute('data-again')){prior=null;$('ask').focus();$('ask').select();}
    if(b.hasAttribute('data-pick'))show(selectedChoice?.(b.dataset.pick)??A.itemResult(items.get(b.dataset.pick),b.dataset.field));
    if(b.hasAttribute('data-qa-reset')){
      selectGroup('');
      $('qa-find').focus();
    }
  });
  list();
  refresh();
  if(entry){
    browse(entry,false);
  }else if(item)show(A.itemResult(item),false);
  else if(profile)show(V.answer(profile),false);
  else if(params.has('id')||params.has('item')||params.has('person')){
    $('qa-result').hidden=false;
    $('qa-result').innerHTML=empty('这条链接没有匹配当前版本的问答或物品。','<a href="questions.html">回到玩家问答</a>');
  }
  if((item||entry||profile)&&matchMedia('(max-width:840px)').matches&&!location.hash&&
      performance.getEntriesByType('navigation')[0]?.type==='navigate'){
    requestAnimationFrame(()=>$('qa-result').scrollIntoView({block:'start'}));
  }
})();
