'use strict';
(() => {
  if (!window.PSL) return;
  const {data,items,people,esc,unique,area,storageArea,price,size,number,url,ref,personLink,topicLink,answerLink,guideLink,tile,
    illustrated,links,evidence,corresponding,opt,empty,labels,fieldValue,findItems,useOf,viewOf,viewURL,lookupPreset} = window.PSL;
  const $=id=>document.getElementById(id), root=$('main');
  const groups = unique(data.items.map(i=>i.group)), tags = unique(data.items.flatMap(i=>i.tags)).sort((a,b)=>a.localeCompare(b,'zh-CN'));
  const homonyms = new Set(data.items.filter(i=>data.items.some(j=>j!==i && i.name===j.name)).map(i=>i.name));
  const nPerPage=20;
  const pick = (id, label, values) => `<label>${label}<select id="${id}">${values.map(pair=>opt(...pair)).join('')}</select></label>`;
  const quick = ['机器与设施','水务与容器','模组与节点','养殖与水产','水培与种子','生产材料'];
  root.innerHTML = window.PSL.atlasHeading('items')+
    `<div class="ls-bar">
    <div class="ls-search"><label class="sr-only" for="query">搜索物品</label>
     <input id="query" type="search" maxlength="96" autocomplete="off" placeholder="名称、别名、编号或多个词">
     <button type="button" class="ls-button" id="reset">重置</button></div>
    <div class="ls-filters">
      ${pick('group','分类',[['','全部分类'],...groups.map(val=>[val,val])])}
      ${pick('tag','属性',[['','全部属性'],['storage','有内部格位'],...tags.map(val=>[val,val])])}
      ${pick('origin','来源',[['','全部线索'],['confirmed','已核取得途径'],['lead','仅有线索'],['separate','非独立取得'],['disabled','已查路径未启用'],['other','同名实物另列'],['vendors','柜台记录'],['offers','出售货单'],['handover','赠品与交付'],['loot','垃圾场'],['crates','物资箱'],['madeBy','种植与打印'],['obtain','已补充说明'],...unique(data.items.map(i=>i.detail?.access).filter(Boolean)).map(s=>[s,s]),['unknown','无直接来源记录']])}
      ${pick('sort','排序',[['','推荐顺序'],['name','名称 A–Z'],['priceUp','基础价从低到高'],['priceDown','基础价从高到低'],['area','占格从小到大'],['storage','内部格数从多到少']])}
    </div>
    <p id="origin-note" class="ls-muted" hidden></p>
    <div class="ls-quick">${quick.map(group=>`<button data-group="${group}" aria-pressed="false">${group}</button>`).join('')}</div>
      <details class="ls-find-tips">
        <summary>按形状、容量或状态找物品</summary>
        <div class="ls-quick">${['T 形质量模组','幽灵水 大号瓶','满装 试纸盒','电池 40点','水培 种子','3×3 检修盖板'].map(q=>`<button type="button" data-example="${q}">${q}</button>`).join('')}</div>
        <p>可组合中英文名称、属性和别名。尺寸按图示宽 × 高，实际占用可搜“占 3 格”。容积用 mL 或 L，电池可写点数或百分比。</p>
      </details>
    </div>
    <div class="ls-catalog">
      <section class="ls-index" aria-label="物品列表"><header><strong role="status" id="matches"></strong><span id="row-label">基础价 / 占格</span></header>
       <div id="rows"></div><div class="ls-pages" id="pager"></div>
      </section>
      <article class="ls-paper ls-item" id="detail" tabindex="-1" aria-label="物品详情"></article>
    </div>
    <details class="ls-evidence ls-coverage"><summary>图鉴收录范围与数据说明</summary>
     <p>从游戏本体挂载的 ${data.registered} 个注册项中排除 ${data.excluded} 个隐藏或测试项。按游戏 ID 区分同名物品，形状变体归在同一件物品下。收录只表示原版有定义，部分仅见于特殊事件或尚未查明获取途径。</p>
     <p>名称和基础属性来自原版工厂与语言表，暂译另标。分类、别名和机制说明由本站整理。按基础价排序使用创建时的单位值，零表示该字段为零。列表标注电池满电估值和空壳底价。只有创建值 0 ¢ 或需要按个体计价时，请打开详情查看。来源筛选以已核对的物品和来访记录为准，同件物品可能有多条获得途径。数量、品质、装填和顾客都会影响实际交易。</p>
    </details>`;
  const controls=['query','group','tag','origin','sort'];
  const order={name:(a,b)=>a.name.localeCompare(b.name,'zh-CN'),priceUp:(a,b)=>a.price-b.price,priceDown:(a,b)=>b.price-a.price,area:(a,b)=>area(a)-area(b),storage:(a,b)=>storageArea(b)-storageArea(a)};
  const compact = matchMedia('(max-width: 840px)');
  let page=1, shown=[], cursor;
  const selected = () => new URLSearchParams(location.search).get('id');
  const state = () => ({...Object.fromEntries(controls.map(id=>[id,$(id).value])),page,scroll:scrollY});
  const keepDetail=()=>({
    intake:$('detail').querySelector('[data-intake]')?.dataset.index,
    peer:$('peer-pick')?.value,
    fields:Object.fromEntries([...$('detail').querySelectorAll('[data-lab] [name],[data-intake] [name],[data-playlist] [name]')].map(el=>[el.name,el.value])),
    expanded:[...$('detail').querySelectorAll('details[open]>summary')].map(el=>el.textContent),
    top:$('detail').scrollTop
  });
  const save = () => history.replaceState({...history.state, atlas:state(),reading:keepDetail()},'');
  const originNotes={
    vendors:'含普通来访、剧情交付和顾客自带物品。只有柜台记录时，不能确定可以买到。',
    offers:'按已查到的出售、订货与备货分支筛选。列表举出一位供货人，实际到货要看来访、解锁和空间。',
    handover:'含来访赠品、交易凭证、兑换与安装。列表举出一个分支，交付条件见物品详情。',
    confirmed:'普通商品中，至少有一个形态能从已核分支取得。实际还要看前置条件、抽取和空位。',
    lead:'查到了柜台、其他系统或前置物品，尚未证实店内能拿到实物。',
    separate:'包括店铺设施、随设备生成的构件、开局障碍、鉴定样品和界面图标。',
    disabled:'已查到的路径未启用，其他入口仍待证实。',
    other:'实际发放或生成的同名物品另有编号。点开查看对应条目。',
    unknown:'没有直接的来源记录。部分物品的同名状态、未启用路径或资料范围已单列。'
  };
  const sourced=window.PSL.originFacts;
  function originMatches(i,v){
    if(!v||(!i.preset&&i.detail?.access===v))return true;
    const levels={confirmed:'已核取得途径',lead:'仅有线索',separate:'独立取得不适用',disabled:'已查路径未启用',other:'同名实物另列'};
    if(Object.hasOwn(levels,v))return !i.preset&&window.PSL.sourceReview(i).level===levels[v];
    const facts=sourced(i);
    return v==='unknown'?!Object.values(facts).some(Boolean):Boolean(facts[v]);
  }
  const mealEnergy=i=>data.stories.mealForms[i.id]?.[i.variant?.key||'base']?.kcal??data.stories.foods[i.id]??0;
  function compareItems(item,keys,choice=''){
    const L=window.PSL,options=L.peerOptions(item,keys);
    if(!keys.length&&!options.length)return '';
    const other=options.find(o=>o.value===choice)?.item;
    const rows=[item,...(other?[other]:[]),...keys.map(k=>L.peerView(item,k))];
    const family=L.compareFamily(item),grade=item.variant?.grade??item.sampleGrade;
    const sample=item.sampleCharge,key=item.variant?.key;
    const settings=family==='seed'?'水培按初始特性，进度不等于天数。':
      family==='meal'?'送餐按塞尔皮科验收的热量，喂鱼单独判断。营养果以实物为准。':
      family==='bag'||rows.some(r=>r.fields.storageGrid)?'外部占格与内部空间分开列出。':
      item.waterTrade&&grade!=null?'同一水质，各按初始容量满装、无磨损对照。':
      item.waterTrade&&L.waterExample(item).component?'同一成分、同一装量百分比，按初始容量和完好外壳举例。'+(item.waterVessel?'储水罐没有对应水色图。':''):
      item.cellValue&&sample!=null?'按同样的剩余点数，超出上限会标出。':
      item.cellValue&&key&&key!=='base'?'按相同电量档的起始点举例，图片不能代表精确余量。':
      item.programmable&&key&&key!=='base'?'优先对照同名外形，不计词条和邻接。':
      key==='fertilized'?'同按受精后比较。':/^age\d+$/.test(key)?'按同一生长阶段比较。':
      key&&key!=='base'||item.preset?'本件按所选外观，其他物品按初始外观。':'';
    const intro=options.length?({seed:'对照另一种种子',meal:'对照另一份食物或饲料',bag:'对照另一个背包'})[family]:'';
    const choose=options.length?`<label class="ls-peer-pick">${intro}<select id="peer-pick">
      ${opt('','请选择')+options.map(o=>opt(o.value,o.name)).join('')}</select></label>`:'';
    const tags=rows.map(r=>r.tags.filter(t=>t!=='收纳'&&t!=='电池').join('、'));
    const differing=new Set(tags).size>1;
    function traits(r,n){
      const f=r.fields,parts=[];
      if(homonyms.has(r.name))parts.push(r.id);
      if(f.storageGrid)parts.push('内部 '+fieldValue('storageGrid',f.storageGrid));
      if(f.capacity)parts.push('容积 '+fieldValue('capacity',f.capacity));
      const recovery=data.processing.recycling[r.id]?.printer_plastic;
      if(recovery&&f.vesselPrice>0&&!r.waterVessel)parts.push('耗材回收 +'+recovery[0]+'%（最多 +'+recovery[1]+'%）');
      if(r.cellValue)parts.push('储电上限 '+number(f.charge)+' 点');
      if(f.output)parts.push('额定输出 '+number(f.output));
      if(f.energy)parts.push('基础耗电 '+number(f.energy));
      const crop=data.processing.crops[r.id];
      if(crop){
        const cycle=W.cropCycle({seed:r.id});
        parts.push(crop.yieldBase?'收获'+items.get(f.harvest).name:'可产水培芦苇滤芯','首茬 '+crop.progress+' 进度','每轮用水 '+number(crop.water)+' mL',
          crop.yieldBase?'收获基数 '+crop.yieldBase:'滤芯数量看专用模组','原机 '+cycle.nights+' 晚 · 共抽 '+number(cycle.water)+' mL');
      }
      if(r.feeding){
        const kcal=mealEnergy(r);
        parts.push(kcal?'送餐 '+number(kcal)+' 千卡':'送餐不计热量',
          ({tilapia:'只喂罗非鱼',both:'可直接喂全部六种鱼',group:'鱼卵不能直接喂',dispenser:'先经牲畜饲料分配器处理'})[r.feeding]);
      }else if(f.calories)parts.push(number(f.calories)+' 千卡');
      if(f.uses)parts.push('使用上限 '+number(f.uses)+' 次');
      if(f.yeast)parts.push('酵母强度 '+number(f.yeast));
      if(f.durability)parts.push('耐久 '+number(f.durability));
      if(f.pore!=null)parts.push('过滤尺寸 '+number(f.pore));
      if(f.mount)for(const k of ['performance','efficiency','quality'])if(f[k])parts.push(labels[k]+fieldValue(k,f[k]));
      if(differing&&tags[n]&&!r.waterTrade&&!f.mount)parts.push(tags[n]);
      return parts.join(' · ');
    }
    const value=r=>{
      if(r.waterTrade&&item.waterTrade&&L.waterExample(item).component){
        const ex=L.waterExample(r);
        return ex.component?numberMl(ex.ml)+' 估值 '+number(W.quoteBill(ex).value)+' ¢':'无对应图示，空壳 '+r.fields.vesselPrice+' ¢';
      }
      if(r.waterTrade&&grade!=null){
        const bill=W.quoteBill({model:r.id,ml:r.fields.capacity/1000,grade,wear:0});
        return data.water.bands[grade].name+'满装 '+number(bill.value)+' ¢';
      }
      if(r.cellValue){
        if(sample>r.fields.charge)return '装不下 '+number(sample)+' 点';
        const state=r.variant?.key||'base';
        const n=sample??(state==='base'?r.fields.charge:Math.ceil(Number(state.replace('charge',''))*r.fields.charge/100));
        return (state==='base'&&sample==null?'满电估值 ':number(n)+' 点估值 ')+number(W.cellPrice(r.id,n).value)+' ¢';
      }
      if(r.fields.vesselPrice!=null)return '空壳底价 '+number(r.fields.vesselPrice)+' ¢';
      if(!r.price&&L.retiredValue(r))return '备货 '+L.retiredValue(r);
      return r.price?'基础价 '+price(r):'';
    };
    const title=r=>{
      if(r.cellValue||r.waterTrade)return r.name;
      if(family==='meal'&&r.variant?.key==='base')return r.name+' · '+r.variant.label.split(' · ')[0];
      return L.viewName(r);
    };
    return `<section class="ls-copy ls-peer-list" data-${keys.length?'peers':'pairs'} tabindex="-1"><h3>同类对照</h3>
      <p class="ls-muted">${esc(settings)}价格不含交易折扣和加成。</p>${choose}
      <ul aria-live="polite">${rows.map((r,n)=>{
        const facts=[size(r),value(r)].filter(Boolean).join(' · '),more=traits(r,n);
        const content=`<span class="ls-peer-pic">${tile(r,34)}</span>
          <span class="ls-peer-copy"><strong>${esc(title(r))}</strong>${!n?'<small>本件</small>':r===other?'<small>已选</small>':''}
            <span>${esc(facts)}</span>${more?`<span>${esc(more)}</span>`:''}</span>`;
        return n?`<li><a href="${esc(viewURL(r))}">${content}</a></li>`:`<li><div aria-current="true">${content}</div></li>`;
      }).join('')}</ul></section>`;
  }
  function choosePeer(key){
    const section=$('detail').querySelector('.ls-peer-list'),sel=$('peer-pick');
    if(!sel||!section)return;
    const ids=(current.peers||[]);
    const copy=document.createElement('div');
    copy.innerHTML=compareItems(current,ids,key);
    const list=section.querySelector('ul');
    list.replaceChildren(...copy.querySelector('ul').children);
    const valid=[...sel.options].some(o=>o.value===key);
    sel.value=valid?key:'';
    // A share link contains public item and variant IDs only.
    const permalink=$('detail').querySelector('[data-permalink]');
    permalink.href=viewURL(current)+(sel.value?'&pair='+encodeURIComponent(sel.value):'');
  }
  function shape(i) {
    return `<div class="ls-shape"><span class="ls-grid" aria-hidden="true" style="grid-template-columns:repeat(${i.shape[0].length},1fr)">${[...i.shape.join('')].map(c=>`<i class="${c==='#'?'on':''}"></i>`).join('')}</span>
      <span>${size(i)}</span></div>`;
  }
  const numberMl=n=>window.PSL.number(n)+' mL';
  function preview(i,summary) {
    const view=i.view, preset=i.preset, v=i.variant, overlay=data.overlays[i.overlay];
    const art=i.view||overlay;
    const index=view?.states.indexOf(v);
    const options=(id,title,values,active)=>`<label>${esc(title)}<select id="${id}">${values.map(([k,label])=>
      `<option value="${esc(k)}" ${k===active?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
    const select=view?`<label class="ls-state-picker">${esc(view.title)}<small>${index+1} / ${view.states.length}</small>
      <span><strong aria-live="polite">${esc(v.label)}</strong>
        <select id="item-view" aria-label="${esc(view.title)}">${view.states.map(s=>`<option value="${esc(s.key)}" ${s===v?'selected':''}>${esc(s===v&&i.sampleGrade!=null?W.waterLabel(i.sampleGrade)+' · 沿用底图':s.label)}</option>`).join('')}</select>
      </span></label>`:'';
    const ui=overlay?options('item-overlay',overlay.title,overlay.options,i.mark):'';
    const roll=v?.roll?`<p>形状抽取 · 随机数 ${v.roll[0]}–${v.roll[1]}，占 ${v.roll[1]-v.roll[0]+1} / 101。</p>`:'';
    const liquid=window.PSL.waterExample(i);
    const sample=i.sampleGrade!=null?'水质为试算条件，沿用容器底图。可在下方按实际装量和标签重算。':
      liquid?.component?`图示按单一成分装到 ${liquid.pct}%（${numberMl(liquid.ml)}）举例。实际水质和装量不能只凭颜色或液面判断。`:
      v?.grade!=null?`本例按初始容量 ${numberMl(i.fields.capacity/1000)} 装满。颜色取自一组实际配比，不能用来验水。`:v?.crop?`作物来自 ${window.PSL.itemLink(v.crop)}。`:v?.module?`装入 ${window.PSL.itemLink(v.module)}。`:
      v?.content?`箱内示例为 ${window.PSL.itemLink(v.content[0])} × ${v.content[1]}。`:'';
    return `<div class="ls-banner">${tile(i,92)}<div><span class="ls-type">${esc(i.group)}</span><h2>${esc(i.name)}</h2>
      ${nameHint(i)?`<p class="ls-disambiguate">${esc(nameHint(i))} · 初始尺寸</p>`:''}
      ${i.en?`<p lang="en">${esc(i.en)}</p>`:''}<code>${esc(i.id)}</code></div></div>
      ${summary}
      <div class="ls-preview-actions">
       <button type="button" id="item-turn" aria-label="逆时针旋转 90 度">↶ 旋转${i.turn?' '+i.turn*90+'°':''}</button>
       <button type="button" id="item-flip" aria-pressed="${i.flip}">翻面</button>
       ${i.turn||i.flip||i.mark!=='off'||index>0||i.sampleGrade!=null?'<button type="button" id="item-default">初始图</button>':''}
       <span>外观预览</span></div>
      ${i.uniform?`<p class="ls-preset">原版底图${window.PSL.artNotice(i)}，整张都是同一颜色，没有可辨认的图案。暂未查到其他外观。</p>`:''}
      ${preset?`<p class="ls-preset"><strong>${esc(preset.label)}</strong>　${esc(preset.detail)} <code>${esc(i.lookup)}</code></p>`:''}
      ${art?`<div class="ls-appearance">
        ${view?`<div class="ls-pick-view">${select}<button type="button" id="item-prev" aria-label="上一种外观">‹</button><button type="button" id="item-next" aria-label="下一种外观">›</button></div>`:''}
        ${ui}
        ${!preset&&sample?`<p>${sample}</p>`:''}
        <details class="ls-changing"><summary>${view?'什么时候会变？':'界面标记说明'}</summary>
           ${roll}
           ${[view?.hint,overlay?.hint].filter(Boolean).map(s=>`<p>${esc(s)}</p>`).join('')}</details>
      </div>`:''}`;
  }

  const W=window.PSWork;
  const {itemLink}=window.PSL;
  const effects=W.effects;
  const labInput=(k,title,v,max,min=0,step=1)=>`<label>${title}<input type="number" name="${k}" inputmode="${step===1?'numeric':'decimal'}" step="${step}" min="${min}" max="${max}" value="${v}" required></label>`;
  function lab(i){
    if(!W)return '';
    const f=i.fields;
    const box=(type,title,fields,description='')=>`<section class="ls-copy ls-inline-calc" data-lab="${type}" tabindex="-1"><h3>${title}</h3>
      ${description?`<p>${description}</p>`:''}<div class="ls-mini">${fields}</div>
      <div class="ls-reading-out" role="status" aria-live="polite"></div></section>`;
    if(i.programmable){
      const s=i.view?.states||[];
      const select=`<label>装入机器<select name="machine">${i.fits.map(k=>opt(k,items.get(k).name)).join('')}</select></label>`;
      const axes=[['quality','质量'],['performance','性能'],['efficiency','效率']];
      const values=axes.map(([k,name])=>labInput(k,'现有'+name+' %',k==='quality'&&f.quality>0?42:0,900,-900)).join('');
      return box('module','装上后能改变什么？',select+values,
        `按本页选中的${s.length?esc(i.variant.label):'模组'}试算。输入装入前的属性总和。${f.quality>0?'例子从已有 +42% 质量起算。':'初始示例按零加成算。'}假定模组可用、空间足够，不计额外词条、相邻加成或装配替换。`);
    }
    if(i.cellValue){
      const threshold=i.variant?.key==='base'?100:Number(i.variant?.key.replace('charge',''));
      return box('cell','按剩余电量估值',labInput('charge','电量 · 点',i.sampleCharge??Math.ceil(threshold*f.charge/100),f.charge),
        '输入当前点数重算估值。点击下方按钮可同步更新外观、供电和同类对照。估值未计交易特性、市场与议价。');
    }
    if(i.waterTrade){
      const capacity=f.capacity/1000, steps=i.waterVessel?W.tapFill({capacity,steps:1,purity:90}).full:0;
      const example=window.PSL.waterExample(i),tank=i.id==='water_tank';
      const sizeNote=tank?'储水罐不画水色，初始 20 L，扩容后最多 50 L。':
        !i.view?'外观固定。估值按瓶中只有本次填入的液体计算。':
        i.id==='pipette'?'按初始 0.1 mL 示意。若已切换 0.05 mL，最多填写 0.05 mL。':
        '不足 1% 也可能显示空图，有液体就要按水质重查。';
      const select=`<label>游戏显示的水质<select name="grade">${[...data.water.bands.map(b=>b.name),'未知的水（低于 35%）','还没看水质'].map((name,k)=>{
        const n=k===7?-1:k;
        return n===example.grade?opt(n,name).replace('<option ','<option selected '):opt(n,name);
      }).join('')}</select></label>`;
      const wear=`<label>容器外壳<select name="wear">${opt(0,'无磨损')}${opt(-50,'二手')}${opt(-75,'破旧')}</select></label>`;
      const controls=`<span class="ls-quick"><button type="button" data-fill-water="empty">倒空试算</button>
        <button type="button" data-fill-water="full">${tank?'初始容量 · ':''}装满纯水</button>
        ${example.ml?'<button type="button" data-fill-water="view">恢复图示水样</button>':''}</span>`;
      return box('vessel','空壳或装水，谁收、值多少？',labInput('ml','装入量 · mL',example.ml,tank?W.maxMl:capacity,0,.001)+select+wear+labInput('day','内部天数',0,1000000),
        `${steps?'水龙头解锁后，从空到初始满装要接 '+steps+' 次。':''}验货看游戏当前标签。${sizeNote}${controls}`);
    }
    return '';
  }
  function checkedBuyer(item,id,name){
    const link=window.PSL.visitLink(people.get(id),item,'check');
    return `<a href="${esc(link)}">${esc(name)}</a>`;
  }
  function showLab(form,i){
    if(!form)return;
    const stock=$('detail').querySelector('[data-brought]');
    const updateStock=(matched=[])=>{
      if(!stock)return;
      stock.innerHTML=i.buyerStock.map(k=>{
        const p=people.get(k),rule=data.water.buyers[p.buyer];
        const name=matched.some(r=>r.id===k)?esc(p.name):personLink(k);
        return `<li>${name}<span>${rule.grades.map(g=>esc(data.water.bands[g].name)).join('、')}</span></li>`;
      }).join('');
    };
    updateStock();
    const val=k=>form.querySelector('[name="'+k+'"]').value;
    const result=form.querySelector('.ls-reading-out');
    if(form.dataset.lab==='vessel'){
      const field=form.querySelector('[name="grade"]');
      const vacant=val('ml')!==''&&Number(val('ml'))===0;
      field.disabled=vacant;
      field.parentElement.hidden=vacant;
    }
    const invalid=form.querySelector('input:invalid');
    if(invalid&&form.dataset.lab==='vessel'){
      const link=$('detail').querySelector('[data-water-quote]');
      if(link)link.href=url('topic','water-value')+'&model='+encodeURIComponent(i.id)+'#try';
    }
    if(form.dataset.lab==='cell'){
      const link=$('detail').querySelector('[data-cell-quote]');
      if(link)link.href=url('topic','cell-value')+'&model='+encodeURIComponent(i.id)+'&charge='+(invalid?'':Number(val('charge')))+'#try';
    }
    if(invalid){
      result.textContent='请填写范围内的数值。电量、属性和天数填整数，毫升最多保留三位小数。';
      return;
    }
    const n=k=>Number(val(k));
    try{
      if(form.dataset.lab==='module'){
        const id=val('machine');
        const jump=$('detail').querySelector('[data-fit-link]');
        if(jump)jump.href='mechanics.html?id=module-fit&module='+encodeURIComponent(i.id+':'+(i.variant?.key||'base'))+'&machine='+encodeURIComponent(id)+'#try';
        const change=W.moduleChange(id,i,{quality:n('quality'),performance:n('performance'),efficiency:n('efficiency')});
        const compare=(title,r)=>`<div><dt>${title}</dt><dd>${esc(r.reading)}<small>耗电 ${r.power} · 质量 ${r.quality}% · 性能 ${r.performance}% · 效率 ${r.efficiency}%</small></dd></div>`;
        result.innerHTML=`<strong>${esc(change.summary)}</strong><dl>${compare('原来',change.before)}${compare('装入后',change.after)}</dl><p>${esc(effects[id])}</p>`;
      }else if(form.dataset.lab==='cell'){
        const a=W.quoteBill({model:i.id,charge:n('charge')});
        const sample=viewOf(i.id,a.view);
        result.innerHTML=`<div class="ls-compare-icon">${tile(sample,38)}<div><strong>${number(a.value)} ¢ · 电量 ${a.pct}%</strong>
          <p>${esc(a.detail)}</p></div></div>
          <button type="button" class="ls-button" data-apply-charge="${n('charge')}">按 ${number(n('charge'))} 点查看供电与对照</button>`;
      }else{
        const v=W.vesselValue(i.id,n('ml')),grade=n('grade');
        const day=n('day'),readable=!v.volume||grade>=0,selected=v.volume?grade:-1;
        const quote=$('detail').querySelector('[data-water-quote]');
        if(quote)quote.href=url('topic','water-value')+'&model='+encodeURIComponent(i.id)+'&ml='+n('ml')+'&grade='+selected+'&wear='+n('wear')+'#try';
        const list=readable?W.shopOffers({item:i.id,grade:selected,day}):[];
        const matched=list.filter(r=>r.special&&v.volume);
        const ordinary=list.filter(r=>!r.special||!v.volume);
        updateStock(matched);
        const funded=matched.filter(r=>r.range[1]>0).length;
        const example=window.PSL.waterExample(i);
        const sample=example.ml===n('ml')&&selected===example.grade?i:
          selected>=0&&selected<6?viewOf(i.id,'water_'+selected,{grade:selected}):selected===-1?viewOf(i.id,'base'):null;
        const showOffer=({id,name,range:[lo,hi],code})=>`<li>${sample?checkedBuyer(sample,id,name):ref('person',id,name)} <small>${hi?number(lo)+(hi===lo?'':'–'+number(hi))+' ¢':'初始预算为零'}${code==='merchant'?' · 清仓折扣':''}</small></li>`;
        const bill=grade>=0||!v.volume?W.quoteBill({model:i.id,ml:n('ml'),grade,wear:n('wear')}):null;
        const cost=bill?`<div class="ls-compare-icon">${bill.view?tile(viewOf(i.id,bill.view),38):''}<div><strong>估值 ${number(bill.value)} ¢</strong>
          <p>${esc(bill.detail)}</p></div></div>`:
          `<p>还没有水质，暂不估整件。体积基值 ${number(v.liquid)} ¢，容器底价 ${v.shell} ¢。</p>`;
        const title=!v.volume?'空容器按日用品验货':!readable?'请先查看当前水质':
          matched.length?'水客可验收 '+matched.length+' 条 · 有预算 '+funded+' 条':'未匹配当前 14 条验水规则';
        const condition=v.volume&&i.view&&!v.fill?'<p>装量不足 1%，图上看不见液体，仍按非空验货。</p>':'';
        const compare=readable?`<p><a data-trade-link href="${url('topic','market')}&amp;model=${encodeURIComponent(i.id)}&amp;grade=${selected}#try">带入${W.waterLabel(selected)}，查拒收与预算 →</a></p>`:'';
        result.innerHTML=cost+condition+`<strong>${title}</strong>
          ${matched.length?'<ul>'+matched.map(showOffer).join('')+'</ul>':''}
          ${v.volume&&W.willing(grade).length>matched.length?'<p class="ls-muted">另有验货记录尚未核到来访入口，未列入以上名单。</p>':''}
          ${ordinary.length?(v.volume?'<p><strong>普通商品收购</strong></p>':'')+'<ul>'+ordinary.map(showOffer).join('')+'</ul>':''}
          ${v.volume&&grade>=3?'<p>低于 98%，普通游客拒收。普通商人另查清仓价。</p>':''}
          ${compare}<p class="ls-muted">体积每升按 40 ¢ 换算。估值未计行情、其他特性和议价。预算未计吸引力、声望和已花费金额。揭示后按实测重查。验货通过不保证到店或成交。</p>`;
      }
    }catch(error){
      if(!(error instanceof RangeError))throw error;
      result.textContent=error.message;
    }
  }

  function planting(i,c,refs,seen){
    const seed=i.id,first=W.harvest({seed}),next=c.refruit&&W.cropCycle({seed,again:true});
    const fertile=seed==='nutrifruit_seed'&&i.variant?.key==='modified';
    const cost=r=>`${r.nights} 晚 · 抽液 ${number(r.water)} mL · 耗电 ${r.totalPower} 点`;
    const row=(title,value)=>`<div><dt>${title}</dt><dd>${value}</dd></div>`;
    const pct=n=>(n/100).toFixed(2)+'%';
    const fruit=first.outputs.map(o=>{
      const it=viewOf(first.id,o.view);
      if(o.view==='base')seen.add(first.id);
      return (first.id===seed?esc(it.name):window.PSL.pictureLink(it))+' × '+o.count;
    });
    const instead={
      dream_cap_seed:()=>`每块中和模组先加 2 份，再按健康折算。中和优先，收成看${window.PSL.pictureLink(viewOf('dream_cap','meal_cap'))}。仅启用梦魇化时整批换成梦魇帽菇。`,
      fillerweed_seed:()=>'装增产模组后只加一次，共多 4 份，但本茬不返种。要续种可先留一粒。',
      kotton_seed:()=>'装自动织造模组会整批改出韧棉织物。想收纤维就别装。',
      nutrifruit_seed:()=>fertile?'下方收成试算按新建的可育种子计算。旧库存若仍带不育，请取消勾选。':'每块营养果模组加 1 份。健康影响大小，若之后还要种，建议另留种子。',
      coffee_bean:()=>'健康 70 分及以下会减产。想连种可从收成里留一颗。',
      bloomberry_seed:()=>'留株就能再收。每茬重新计算健康，超出的进度不会带到下一茬。'
    }[seed];
    const raw=['grow','water','yield'].filter(k=>i.fields[k]!=null).map(k=>labels[k]+' '+fieldValue(k,i.fields[k])).join('、');
    refs.push('MachineHydroponic.CanWater','MachineHydroponic.Hydroponic','HydroponicHelper.ContinueGrowing','HydroponicHelper.GetHarvestCount',
      'PlantHarvest.SeedCopies','PlantHarvest.Deliver',...window.PSL.topics.get('harvest').refs);
    return `<section class="ls-copy ls-kitchen" data-plant tabindex="-1"><h3>原机种一茬</h3>
      <dl>${row('首茬',cost(first))}${next?row('再结果',cost(next)):''}
      ${row('收成',fruit.length?fruit.join('<br>'):'未装专用模组时不出滤芯。每块滤芯模组给 1 支。')}
      ${seed==='coffee_bean'?'':row('返种',fertile?'新建种子无不育，默认返 3 粒。':esc(first.seedNote))}</dl>
      <p class="ls-muted">按初始特性、原机每晚推进 ${first.speed}、水电不断计算。收成示例按采收健康 100 分，未计模组。实际还要看植株和机器。</p>
      ${instead?'<p>'+instead()+'</p>':''}
      <details class="ls-fold"><summary>养分、初始特性与基础参数</summary>
        <p>矿物相对水成分在 ${pct(c.target-c.range)} 至 ${pct(c.target+c.range)} 时，不因营养失衡扣分。每点进度最多消耗 ${c.use} µL 矿物，末轮仍查满 ${first.speed} 次。抽液还会带走矿物。</p>
        <p>初始特性　${c.traits.filter(t=>!fertile||t.id!=='infertile').map(t=>esc(t.name)+(t.rank>1?' '+t.rank+' 级':'')).join('、')}。</p>
        <p>未计特性时，${raw}。若种子特性有变化，请以游戏内数值为准。</p>
      </details></section>`;
  }

  function fishStages(i,fish){
    const labels=['受精卵','鱼苗','幼鱼','亚成体','成体','老年'];
    const rows=fish.stageStartDays.map((age,n)=>{
      if(!fish.stageWaterNeedMl[n])return '';
      const key=n<2?fish.ids[n]:fish.ids.at(-1),state=['fertilized','base','base','age3','age4','age5'][n];
      const v=viewOf(key,state),active=i.id===key&&(i.variant?.key||'base')===state;
      const stage=`${tile(v,36)}<span><b>${labels[n]}</b><small>${age} 日龄起</small></span>
        <span>${numberMl(fish.stageWaterNeedMl[n])} / ${n<2?'组':'尾'}</span>`;
      return active?`<div aria-current="step" data-stage="${n}">${stage}</div>`:
        `<a href="${esc(viewURL(v))}" data-stage="${n}">${stage}</a>`;
    }).join('');
    const note=i.id===fish.ids[0]&&fish.groupCount&&i.variant?.key!=='fertilized'?
      '<p data-no-hatch class="ls-note">当前是未受精卵。受精后才能进入下方的孵化过程，刚受精的当轮不会孵化。</p>':'';
    return note+`<div class="ls-fish-stages" data-growth>${rows}</div>`;
  }

  function tankGuide(i,state){
    const {s,stage,next,breed,fertilized}=state;
    const notes=[];
    if(stage===0){
      notes.push(fertilized?'孵化后得到一组 '+s.groupCount+' 尾鱼苗，初始饱食 300。孵化时要能放下整组鱼苗。':
        '缸内有同种、存活、饱食至少 '+breed+' 的成年或老年雄鱼才会受精。没有雄鱼也能产卵。');
    }else if(stage===1){
      const young=viewOf(state.species),cells=window.PSL.area(young)*s.groupCount;
      notes.push('拆组会先移去鱼苗，再逐尾尝试放入。全留要能摆下 '+s.groupCount+' 尾 '+young.shape[0].length+' × '+young.shape.length+' 幼鱼，共 '+cells+' 格、'+numberMl(s.groupCount*s.stageWaterNeedMl[2])+' 水。放不下的幼鱼不会退回原组。');
      notes.push('成长前饱食须达到 '+number(s.maxHunger*.375)+' / '+s.maxHunger+'。拆组时按原组尾数平分饱食，随后才扣消耗并喂食。');
    }else{
      if(next)notes.push('到 '+next+' 日龄，每尾改需 '+numberMl(s.stageWaterNeedMl[stage+1])+'。格位不足可能保留旧图，需水仍按鱼龄计算。');
      else notes.push('进入老年后仍可能继续生长。从 '+s.oldAgeDays+' 日龄起，每次推进 1 日龄都有 50% 的老死判定。');
      if(s.groupCount&&stage>=4)notes.push('繁殖要求饱食至少 '+breed+' / '+s.maxHunger+'。同种雌鱼每轮末各有 '+s.breedChancePercent+'% 机会产一组卵，受精要等下次成长检查时有合格雄鱼。');
      notes.push('成长前低于 '+number(s.maxHunger*.375)+' / '+number(s.maxHunger)+' 饱食就暂停成长。活鱼离缸过夜会死亡。');
    }
    const yieldNote=stage<2?'':`<details class="ls-fold" data-fish-yield><summary>喂什么，能分出哪些鱼肉？</summary>
      <p>${s.diet==='Carnivore'?'只吃合格肉食，不吃工业鱼饲料和污泥饲料粒。':'可以吃工业鱼饲料、污泥饲料粒和合格散食。'+(s.pelletProof?'该品种不受污泥饲料粒的劣质判定影响。':'累计摄入热量中，污泥饲料粒严格超过 25% 才会让鱼肉降为垃圾品质并失去食物分类。')}</p>
      <p>活体按累计摄入热量${s.eggKcalPerGram?'扣掉当前卵重每克 '+s.eggKcalPerGram+' 千卡后，最低按零计，':''}乘 ${number(s.conversionEfficiency)} 向下取整。死亡后改看剩余肉量热量。</p>
      <p>从大到小分配给 ${s.portions.map(window.PSL.itemLink).join('、')}。最后剩余至少 25 千卡才有边角料。</p></details>`;
    return `<section class="ls-copy" data-tank tabindex="-1"><h3>养殖阶段与需水</h3>
      ${notes.map(t=>'<p>'+esc(t)+'</p>').join('')}${fishStages(i,s)}
      <p class="ls-muted">按成长进度算日龄。水质检查在成长和喂食之后，按当时全缸的存活数量合计需水。</p>${yieldNote}</section>`;
  }

  const zoneFit=n=>n==null?'宽度不足':n?'至少扩容 '+n+' 次':'初始可放';
  const coldEffects={
    cold:['冰镇 +20%','冰镇 +20%'], dessert:['不加价','冷冻 +25%'],
    spirit:['冰镇 +20%','冰凉 +25%'], vessel:['液体向 3°C 变化','液体向 −18°C 变化']
  };
  function fridgeShelf(){
    const categories=[['cold','饮品与配给'],['spirit','努特加'],['dessert','冰淇淋'],['vessel','调温容器']];
    const catalog=categories.map(([kind,label])=>{
      const rows=data.items.filter(i=>i.pantry?.rule===kind);
      const title=kind==='vessel'?'只调液温':kind==='cold'?'冰镇加价 20%':'两区效果不同';
      return `<details class="ls-fold"><summary>${label} · ${rows.length} 种 · ${title}</summary>
        <ul>${rows.map(i=>`<li>${illustrated(i.id)}<span>冷藏 · ${zoneFit(i.pantry.chill)}<br>冷冻 · ${zoneFit(i.pantry.freeze)}</span></li>`).join('')}</ul></details>`;
    }).join('');
    return `<section class="ls-copy ls-fridge" data-kitchen tabindex="-1"><h3>冰箱能放什么</h3>
      <p>按自有物品和空格完整的分区核对，可以转向。冷藏区宽 5 格，冷冻区宽 3 格，扩容只加行。</p>
      ${catalog}<p class="ls-muted">酒瓶不能放。普通生肉、合成肉和鱼肉片也不能放，食物标签本身不代表能冷藏。</p></section>`;
  }
  function kitchen(i,extraRefs){
    if(i.id==='fridge'){
      extraRefs.push(...data.pantryRefs);
      return fridgeShelf();
    }
    const c=i.pantry, rows=[];
    const line=(label,content)=>rows.push(`<div><dt>${label}</dt><dd>${content}</dd></div>`);
    if(i.feeding||data.foodTrade.eligible.includes(i.id)){
      const delivery=mealEnergy(i);
      const share=i.feeding==='both'?'三种罗非鱼、鲟鱼、鳗鱼和电鳗均可直接取食。':
        i.feeding==='tilapia'?'三种罗非鱼可直接取食，鲟鱼、鳗鱼和电鳗不吃。':
        i.feeding==='dispenser'?'鱼不会直接吃罐装肉。先用'+itemLink('livestock_feed_dispenser')+'处理，再给杂食或肉食鱼。':
        i.feeding==='group'?'鱼卵按群组处理，直接放进鱼缸不会被当成散装饲料。':'没有热量，不能作饲料。';
      line('送餐',delivery?'给塞尔皮科送餐，图示每份计 '+number(delivery)+' 千卡。'+(i.id==='nutrifruit'?'不同来源可能改变热量，以实物为准。':''):'给塞尔皮科送餐时不计热量。');
      if(delivery&&i.id!=='meal_cap'){
        const units=Math.ceil(2000/delivery);
        line('送够',`从零送到 2,000 千卡，至少 ${units} 份同样的食物（共 ${number(units*delivery)} 千卡）。交信后、截止日前放在垃圾倾倒场地上，离开时结算。藏匿处内不计。`);
        extraRefs.push('SerpicoStoryline.IsFed','SerpicoStoryline.IsFoodWindowOpen','DumpingGroundLocation.Leave');
      }
      if(i.requests&&delivery)line('留货','若已接下方委托，可先留出需要的数量，再用余货送餐或喂鱼。');
      line('喂鱼',share);
      extraRefs.push(...data.mealRefs.filter(k=>i.feeding==='dispenser'||!k.startsWith('MachineFeedDispenser.')));
    }
    if(c){
      const effects=coldEffects[c.rule];
      for(const [j,n] of [c.chill,c.freeze].entries())line(j?'冷冻区':'冷藏区',zoneFit(n)+(n==null?'':' · '+effects[j]));
      extraRefs.push(...data.pantryRefs);
    }
    if(!rows.length)return '';
    const guide=c?`<p class="ls-muted">按自有物品单独放入空${itemLink('fridge')}计算，允许转向。${c.rule==='vessel'?'有电时只调节容器内液体温度，不会自动增加冰镇估值。':'加成为供电过夜后的估值特性，实际报价另计。'}</p>`:'';
    return `<section class="ls-copy ls-kitchen" data-kitchen tabindex="-1">
      <h3>${c?rows.length>2?'送餐、喂鱼与冷藏':'冰箱放置与效果':'送餐与喂鱼'}</h3>
      <dl>${rows.join('')}</dl>${guide}</section>`;
  }
  function requestList(i) {
    if(!i.requests)return '';
    const has=test=>i.requests.some(test);
    const dated=has(r=>r.daySum),chance=has(r=>r.origin==='随机点名'),rev=has(r=>r.origin==='革命军随机委托');
    const rows=i.requests.map(r=>{
      const cash=r.low===r.high?number(r.low):number(r.low)+'–'+number(r.high);
      const source=[r.who,r.origin,r.daySum?'两日之和 = '+r.daySum:''].filter(Boolean).join(' · ');
      const rep=r.reputation?r.faction+'声望 +'+r.reputation:'无声望奖励';
      return `<li><div><strong>${esc(r.title)}</strong><span>${esc(source)}</span>
        ${r.alias?`<span>委托中写作「${esc(r.alias)}」，交${esc(i.name)}。</span>`:''}</div>
        <div class="ls-order-price"><b>${r.count} 件 · ${cash} ¢</b><span>初始 ${r.days} 天</span><span>${esc(rep)}</span></div></li>`;
    });
    const details=[];
    if(dated||chance||rev)details.push('每日检查要等内部第 9 天起。跳过序章则没有这道日期限制。');
    if(dated)details.push('两日之和 = 当前内部日 + 市场委托解锁时记下的内部日。'+
      (i.id==='red_beer'?'例如内部第 5 天解锁，就在第 9 天检查。':has(r=>r.daySum<=8)?'正常序章等到第 9 天已经错过这张单。':'')+
      '只在相等的那天检查，不补发。出现过一次就不再发，即使过期也一样。');
    if(chance){
      const upper=has(r=>r.refs[1].endsWith('HandleUpperLevelRequest'));
      details.push((upper?'上':'下')+'层区按本区声望分三档，低于 −25、−25 至 24、达到 25 时，抽单机会依次为 '+
        (upper?'4%、8%、12%。再分点名采购 75%、慈善募集 25%。解锁当天也按此抽一次。':'2%、4%、6%。解锁时另有一次必抽。')+'还要抽到这件物品，同一委托在单时不会再发。');
    }
    if(rev)details.push('先有「革命军市场委托」特长。内部日除以 7 余 5 时有 80% 机会抽单，选了「心向革命军」还会在余 1 时抽单。每次从四种委托中抽一种，抽中已在单的不会叠加。');
    if(has(r=>r.origin.endsWith('事件')))details.push('事件触发时尝试发单。若在换日开头触发，当天就会扣掉 1 天。');
    details.push('换日时，在办委托扣 1 天，扣到 0 就撤单，随后再抽每日新单。电脑显示剩 1 天时，想交就要在下次换日前交。');
    return `<section class="ls-copy ls-orders" data-orders tabindex="-1">
      <h3>委托要留几件</h3>
      <p>${esc(i.name)} · ${i.requests.length>1?'按当前委托留货，各单分别结算。':'接到委托后再留货。'}金额为整单报酬。</p>
      <ul>${rows.join('')}</ul>
      <p>交货会自动取走名下符合条件的整件物品，不能手挑。上锁的箱子和锁在里面的东西不计。${['eng_box','evidence_box'].includes(i.id)?'要交箱子，先取出想留的内容。':''}</p>
      <details class="ls-fold ls-more" data-order-rules><summary>什么时候发单，先交哪件</summary>
        <p>市场委托解锁后才会出现。${chance?'随机单只收这次点名的物品，不能混交。':''}</p>
        ${details.map(s=>`<p>${esc(s)}</p>`).join('')}
        <p>从自有物品列表末尾往前取，凑够就停，不按价格排序。${has(r=>r.low!==r.high)?'报酬范围按生成时的基础单价估算。':''}表中声望为基础值，实际增加量还受特性和难度影响。</p>
      </details>
    </section>`;
  }
  const recipes=data.processing.recycling;
  const recoveryInputs=data.materials.intake.map(id=>[id,recipes[id==='compacted_junk'?'junk':id]]);
  const bottleJobs=data.materials.chips.map(chip=>{
    const {prints,copies,requires}=items.get(chip).fields;
    return {chip,output:prints,copies,input:Object.keys(requires)[0]};
  });
  function materialGuide(i,refs){
    const id=i.id, seen=new Set(), sections=[];
    const link=(key,picture=false)=>{
      if(id===key||seen.has(key)||(i.peers||[]).includes(key))return esc(items.get(key).name);
      seen.add(key);
      return picture?illustrated(key):itemLink(key);
    };
    const row=(key,words)=>`<li>${link(key,true)}<span>${words}</span></li>`;
    const list=rows=>`<ul>${rows.join('')}</ul>`;
    const part=(title,html)=>sections.push(`<section class="ls-copy"><h3>${title}</h3>${html}</section>`);
    const receive=recoveryInputs.find(([key])=>key===id)?.[1];
    const yields=k=>recoveryInputs.filter(([,out])=>out[k]).sort(([a,m],[b,n])=>n[k][0]-m[k][0]||a.localeCompare(b));
    const sources=yields(id), count=(lo)=>Math.ceil(100/lo);
    const full='从零进度起算，回收机质量加成按 0%。进度每满 100% 产出 1 份，余量保留。';
    const bonus=([lo,hi])=>`每份 +${lo}% · 投 ${count(lo)} 份产出 1 份<br><small>加成后单份上限 +${hi}%</small>`;
    if(receive){
      if(id==='wine_bottle'&&(i.variant?.key||'base')!=='base'){
        part('当前状态不能回收',`<p>${link('recycler')}只认空瓶。发酵中或已经装好酒时，不能按空瓶回收。</p>`);
      }else{
        const warning=id==='wine_bottle'?'只收空瓶，配料也要取完。':id==='compacted_junk'?'压块按里面剩余的垃圾逐份处理。每处理一份会同时增加下面三项进度。':
          id==='junk'?'每份垃圾同时积累三项进度。':data.materials.containers.includes(id)?'装水也能放进回收机，水量不增加回收进度。想留水，先倒出来。':'';
        part('回收能得到什么',`<p>${link('recycler')}只收自有物品。${warning}</p>${list(Object.entries(receive).map(([k,gain])=>row(k,bonus(gain))))}<p class="ls-muted">${full}</p>`);
      }
    }else if(id==='compacted_scrap_metal'||id==='water_tank'){
      part('能进回收机吗',`<p>${link('recycler')}不收这件。${id==='water_tank'?'可回收的是'+link('water_jug')+'，两者外形相近。':'压块内的废金属可交给'+link('furnace')+'炼锭。'}</p>`);
    }
    if(id==='recycler'){
      const out=unique(recoveryInputs.flatMap(([,g])=>Object.keys(g)));
      part('按缺少的材料找原料',list(out.map(k=>{
        const paths=yields(k),[src,g]=paths[0];
        return row(k,`${paths.length} 种常用品可回收<br>${esc(items.get(src).name)}每份 +${g[k][0]}%`);
      }))+`<p class="ls-muted">点击产物查看所需份数。进度按质量加成 0% 计算。垃圾压块按内部份数消耗。</p>`);
    }
    if(sources.length){
      const rows=list(sources.map(([k,g])=>row(k,bonus(g[id]))));
      part('回收原料与用量',`<p>用${link('recycler')}。${full}</p><p class="ls-muted">下表只列已实测的常用原料。垃圾压块按里面的份数计算。${id==='glass_cullet'?'酒瓶需先清空。':''}</p>${sources.length>5?
        `<p>表中每份进度最高的是${esc(items.get(sources[0][0]).name)}，${count(sources[0][1][id][0])} 份即可产出。</p><details class="ls-fold"><summary>查看 ${sources.length} 种常用原料</summary>${rows}</details>`:rows}`);
    }
    if(sections.length)refs.push(...data.materials.refs);
    const smelt=['furnace','common_ore','scrap_metal','compacted_scrap_metal','metal_ingot','furnace_module_blast','flux_agent','advanced_flux_agent'].includes(id);
    const waste=['junk','compacted_junk','furnace_module_junk'].includes(id);
    const shuttle=id==='intake_hopper'||id==='outlet_hopper';
    if(smelt||waste||shuttle||id==='recycler')refs.push(...data.materials.productionRefs);
    if(smelt){
      if(['furnace','metal_ingot','common_ore','furnace_module_blast'].includes(id)){
        const basis=`<p>先取${link('common_ore')}，不足的用${link('scrap_metal')}或${link('compacted_scrap_metal')}补齐。下表按质量加成 0%、无助熔剂列出${link('metal_ingot')}成色。</p>`;
        const grade=(ore,blast)=>esc(W.smelt({ore,blast,scrap:3}).name);
        const lines=`<div class="ls-reserve"><table aria-label="一轮熔炼的金属锭纯度">
          <thead><tr><th scope="col">矿石</th><th scope="col">普通 · 1 块</th><th scope="col">高炉 · 2 块</th></tr></thead>
          <tbody>${[0,1,2,3].map(n=>`<tr><th scope="row">${n} 份</th><td>${grade(n,false)}${n===3?'<br><small>剩 1 份矿石</small>':''}</td><td>${grade(n,true)}</td></tr>`).join('')}</tbody></table></div>`;
        part('矿石放几份',basis+lines+
          `<p>高炉只放 1 份矿石时，和全用废金属同档。想提高成色，可改用 2 份矿石，或加${link('flux_agent')}。</p>`);
      }else if(id.includes('flux_agent')){
        part('什么时候需要助熔剂',`<p>${link('furnace')}用 2 份矿石，质量加成 0% 时是高纯度。任一种助熔剂都能提到极高纯度。若质量已加 100%，同一炉不加助熔剂也能达到极高纯度，基础款留在炉内。</p>
          <p>装${link('furnace_module_blast')}时，加成要先减 1 档。质量加到 200% 才能在不用助熔剂时得到同样的加档。</p>`);
      }else{
        part('和矿石搭配炼锭',`<p>${link('furnace')}普通模式放 1 份废金属和 1 份${link('common_ore')}，质量加成 0%、无助熔剂时能出 1 块中等纯度的${link('metal_ingot')}。两份都用废金属则是低纯度。</p>
          <p>压块剩 2 份时，搭配 1 份矿石开普通炉，结算后压块仍剩 1 份。</p>`);
      }
      if(id==='metal_ingot'){
        const gain=data.processing.ingots.map(({name},j)=>esc(name.replace('纯度',''))+' +'+data.processing.plumbing.ingots[j]/1000+' L');
        part('用来扩容',`<p>${link('water_tank')}按真实纯度增加容量。${gain.join('，')}。总容量最多 50 L，快到上限时留意剩余空间。</p>`);
      }
      if(id==='furnace'||id==='furnace_module_blast'){
        part('第二块锭去哪了',`<p>出料区 9 × 6，至少放得下一块 3 × 2 的锭才会开工。只留一块的位置仍会扣完整批原料和电。放不下的第二块会先尝试${link('intake_hopper')}，然后再找店内空位。<b>都放不下会丢失。</b></p>`);
      }
    }
    if(waste){
      const furnace=id==='furnace_module_junk'?'熔炉':link('furnace');
      const junk=id==='furnace_module_junk'?'垃圾处理模组':link('furnace_module_junk');
      part('6 份垃圾怎么处理',`<p>要多拿${link('scrap_metal')}，可给${furnace}单独装上${junk}。一轮耗 8 点电，尝试出 4 份。先移走够炼锭的矿石和废金属，每份产物占 3 × 2 格，备好四处空位。</p>
        <p>还要耗材和碎玻璃料，初始${link('recycler')}需 2 晚共 12 点。从零进度起，6 份共出 1 份废金属、1 份 3D 打印耗材。剩余进度分别为 56% 和 8%，碎玻璃料累积到 48%。</p>`);
    }
    if(id==='recycler'){
      part('没有收到成品',`<p>出料区 7 × 5。满仓也会处理原料。初始从零进度回收 4 份${link('junk')}，用 6 点电，废金属进度达到 104%。扣掉一份成品后余 4%。</p>
        <p>先查${link('intake_hopper')}和店内空位。全部放不下时，成品丢失，进度照扣。</p>`);
    }
    if(shuttle){
      part('保留 1 件时会送走多少',`<p>${link('intake_hopper')}和${link('outlet_hopper')}分开摆。3 份散垃圾加 2 块${link('compacted_junk')}，不限名单时送走 2 份散货和 1 整块。压块装了多少份都算一件。</p>`);
      part('机器出料区满了',`<p>${link('furnace')}和${link('recycler')}尝试转送放不下的成品时，仍看筛选名单，<b>不扣保留量</b>。没有可用出口时，在店内依次尝试后柜、主库存、展示柜和前柜。都放不下就会丢失。</p>`);
    }
    const prints=bottleJobs.filter(r=>[r.input,r.chip,'printer'].includes(id)||(id==='filament_spool'&&r.input==='printer_plastic'));
    if(prints.length){
      const printer=id==='printer'?'装入对应的芯片，备好一批的材料。':'用'+link('printer')+'，开工时扣除材料。';
      const rows=prints.map(({chip,input,output,copies})=>row(output,`每批 ${copies} 只 · 消耗 ${link(input)} × 1<br>${link(chip)}`));
      const roll=prints.some(r=>r.input==='printer_plastic')?`<p>小号水瓶也可直接用${link('filament_spool')}，每批扣 1 份耗材，无需整卷拆开。</p>`:'';
      part(id==='printer'?'打印三种空瓶':'用它打印空瓶',`<p>${printer}</p>${list(rows)}${roll}`);
    }
    if(id==='bottle_printer'){
      part('按大小选空瓶',list(data.processing.bottles.map(r=>row(r.id,(r.level?'累计升级 '+r.level+' 次':'初始可用')+' · 每只 '+r.cost+' 电')))+
        `<p class="ls-muted">急用一只时直接供电。要做一批小号瓶也可用${link('printer')}配${link('printer_chip_small_bottle')}。</p>`);
    }
    const output=bottleJobs.find(t=>t.output===id);
    let made='';
    if(output){
      const input=link(output.input), alternative=id==='small_bottled_water'?'也可用'+link('filament_spool')+'里的 1 份耗材。':'';
      made=`<p><strong>批量打印空瓶</strong>　${link('printer')}装入${link(output.chip)}。每批消耗 ${input} × 1，得到 ${output.copies} 只。${alternative}</p>`;
    }
    if(prints.length||output||id==='bottle_printer')refs.push(...data.materials.printRefs.filter(k=>id==='bottle_printer'||!k.startsWith('MachineBottlePrinter.')));
    const label=shuttle?'转送规则':waste?'处理垃圾':smelt&&id!=='scrap_metal'?'炼锭用料':sources.length?'找回收原料':id==='recycler'?'回收产物':receive||id==='compacted_scrap_metal'||id==='water_tank'?'回收条件':'打印空瓶';
    return {made,seen,label,html:sections.length?`<div data-materials tabindex="-1">${sections.join('')}</div>`:''};
  }
  const gear=data.equipment;
  const unitLabel=n=>n+' 点';
  const upgradeCost=n=>Math.max(0,Math.ceil((n-items.get('energy_credit_hyp').fields.output)/10));
  const gradeNames=['Ⅰ','Ⅱ','Ⅲ'];
  function moduleCare(i,refs,{link,part,fold,rows}){
    const id=i.id,m=data.moduleJobs;
    const line=(label,value)=>`<li><strong>${label}</strong><span>${value}</span></li>`;
    const figure=(label,grid)=>`<figure><figcaption>${label}</figcaption>${window.PSL.boardDiagram({grid})}</figure>`;
    if(i.programmable){
      refs.push(...m.nodes);
      const stats=(n,receiver)=>W.moduleStats(Object.fromEntries(['performance','quality','efficiency'].map(k=>{
        const v=i.fields[k];
        return [k,v+n*Math.trunc(v/5)+(receiver?Math.trunc(v*n/10):0)];
      })));
      part('贴边加成',fold('当前形状搭配辅助节点',`<p>在放得下的空舱里，只装这一块模组和带「辅助节点」的${link('node_medium')}。每个节点都要和模组贴边，不计其他词条。</p>`+
        rows([line('不贴边',stats(0,false)),line('贴 1 件',stats(1,false)),line('贴 1 件，有接收器',stats(1,true)),line('贴 2 件，有接收器',stats(2,true))])+
        '<p class="ls-muted">表中为模组和节点合计。接收器是模组上的词条。负数也会随之放大，机器实际读取哪些属性要另看。</p>'));
      return '摆法与贴边';
    }
    if(id==='node_medium'){
      refs.push(...m.nodes);
      const pictures=[['贴边 · +20%',['112','112']],['碰角 · +16%',['110','110','002','002']],
        ['两侧 · +25%',['2114','2114']],['夹在中间 · +39%',['11233','11233']]];
      part('同一块碰两格也只算一次',`<p>以四格${link('system_module_performance')}为例。1 是带接收器的模组，2 是辅助节点，3 是普通性能模组，4 是第二件辅助节点。· 是空格。下图给出局部摆法和总性能。</p>
        <div class="ls-mini-bays">${pictures.map(([title,layout])=>figure(title,layout.map(r=>[...r].map(Number)))).join('')}</div>
        <p>节点夹在中间时，两块模组分别给 17% 和 16%，节点按两块的基础值之和补 6%，合计 39%。</p>
        ${fold('为什么耗电代价也会上升',`<p>${link('system_module_overclock')}四格款基础性能 +36%、效率 -44%。只带接收器并贴一件辅助节点，合计性能 +46%、效率 -56%。接收器和节点各自向零取整，不能直接把两种比例相加后再取整。</p>`)}`);
      return '节点摆法';
    }
    if(id==='module_bay_expansion_kit'){
      refs.push(...m.expansion);
      const diagrams=['初始','一级','二级','蒸发器'].map((label,n)=>{
        const grid=data.boards[['basic','one','two','fixed'][n]].map(r=>[...r].map(c=>c==='1'?-1:0));
        return figure(label+' · '+grid.flat().filter(c=>!c).length+' 格',grid);
      });
      part('扩建前后看空格',`<p>· 可用，× 封闭。以${link('furnace')}为例，第一次打开 5 格，第二次再打开四角，已装模组保留。</p>
        <div class="ls-mini-bays">${diagrams.join('')}</div><p>${link('evaporator')}的通用舱固定为 4 × 4，不能用套件扩建。${link('fridge')}和${link('ras')}也不适用。</p>`);
      return '扩建对照';
    }
    const basic='module_extractor',advanced='module_extractor_advanced',bad='system_module_corrupt',scrap='system_module_ruined',partId='common_electronic';
    if(![basic,advanced,bad,scrap,'screwdriver',partId].includes(id))return '';
    refs.push(...m.tools);
    if(id===basic){
      part('什么时候翻修划算',`<p>想尽量多用，每次先耗尽再用一枚${link(partId)}翻修。连同原有的 6 次，前五次翻修共可解卡 20 次。</p>
        ${fold('每次用尽再翻修 · 剩余次数 / 上限',rows(m.refills.map(([charges,cap,value],n)=>line(
          '第 '+(n+1)+' 次 · 0 / '+(cap+1)+' → '+charges+' / '+cap,
          '翻修后基础价值 '+value+' ¢'+(charges?'':'，已无法再用')))))}
        <p>剩 5 / 6 时就修，只会变成 5 / 5。剩 0 / 1 时再修，元件照扣，却只得到 0 / 0。</p>`);
    }
    const fixes=[];
    if(id!=='screwdriver')fixes.push(line(link(bad),'卡住先解卡。用 1 枚'+link(partId)+'换成新的'+
      [link('system_module_performance'),link('system_module_efficiancy'),link('system_module_quality')].join('、')+'之一。'));
    fixes.push(line(link(scrap),'卡住也可以用'+link('screwdriver')+'直接拆。给工具所在的物品栏留出'+
      [link(partId),link('printer_plastic'),link('junk')].join('、')+'各一份的空间。'));
    part(id==='screwdriver'?'报废模组怎么拆':'先分清损坏和报废',`<p>工具和目标都要归你。装在机器里时，机器也要归你。${id==='screwdriver'?'':link(basic)+'和'+link(advanced)+'只负责解卡，模组仍留在原处。'}</p>${rows(fixes)}`);
    return id===basic?'翻修与解卡':id===scrap||id==='screwdriver'?'拆模组':'模组处理';
  }
  function toolGuide(i,refs,{link,part,fold,rows}){
    const id=i.id, t=gear.tools;
    const list=keys=>`<div class="ls-pieces">${keys.map(k=>link(k,true)).join('')}</div>`;
    const booster=id.startsWith('turbo_booster');
    if(booster||t.targets.includes(id)||id==='deal_maker'){
      refs.push(...t.turboRefs);
      if(booster){
        const adjustable=id==='turbo_booster_hypertech';
        if(id==='turbo_booster_adv'){
          const status={base:'未就绪。可能已经积了 5 或 10 点，只是当前电源不够再给 5 点。',charge:'充电中。还没攒满 15 点，当前电源能再给 5 点。',ready:'已就绪。攒满 15 点后停止取电，可立即加速一次。'};
          part('看图标决定要不要换电池',`<p>${status[i.variant?.key||'base']}例如装入剩 10 点的普通电池，第一晚后亮充电图标，第二晚后电池用尽，图标回到未就绪，已经存下的 10 点还在。</p>`);
        }else if(adjustable){
          part('升级前先看单次供电',`<p>从零开始，每次消耗一台高级款升级。下列按连续足额供电计算。存够后仍会继续充电。</p>`+
            rows(['初始','升 1 次','升 2 次','升 3 次'].map((name,n)=>{
              const rate=5*(n+1),days=Math.ceil(15/rate);
              return `<li><strong>${name} · 每轮 ${rate} 电</strong><span>第 ${days} 轮可用，用一次后还剩 ${rate*days-15} 点。</span></li>`;
            }))+'<p class="ls-muted">以上列出前三次升级。每轮要 15 点时，余电 14 点的普通电池供不上，超科技能量电池也要先把输出从 12 点升到 22 点。</p>');
        }
        const mind='mind_reprogrammer', furnace='furnace';
        part('先看机器能否开工',`<p>${link(furnace)}普通模式以两份金属矿石为例，初始要 8 点电。只放一份矿石、没装电池或普通电池只剩 7 点时，仍会消耗${id==='turbo_booster'?'增压器':' 15 点充能'}，但不出锭。</p>
          <p>只加装高炉模组要 16 点电。超科技能量电池初始输出 12 点，此时会拒绝加速。电流转换器关闭时也会拒绝。加速只让目标结算一次，其他设备不会跟着过夜。</p>
          <p>${link(mind)}只在冷却中能加速。每次减 1 天，不补充能。</p>
          ${fold('另外 '+(t.targets.length-2)+' 种可触发工作的设备',list(t.targets.filter(k=>k!==mind&&k!==furnace))+
          `<p>仍需各自的原料、供电和运行条件。${link('wine_rack')}只促进陈化，不能催发酵。${link('ras')}和${link('module_programmer')}不接受加速。</p>
          <p class="ls-muted">${link('deal_maker')}的常规取得方式待核。即使拿到它，加速也只会耗掉一次，不会增加议价次数。</p>`)}`);
        return '加速条件';
      }
      const note={
        mind_reprogrammer:'冷却时每次减 1 天。例如还剩 5 天，用一次后剩 4 天，充能不变。冷却归零后不能再加速。',
        furnace:'先放够矿石或废金属。普通模式电池只剩 7 点也能消耗增压器，机器却开不了工。',
        deconstructor:'开工前把输出区和店内腾出空间，零件移不出时会停下。',
        evaporator:'检查输入区是否有能处理的液体，空容器不会有产出。',
        hydroponic:'先备好一轮的水和电。加速这台机器不会让其他机器一起结算。',
        moisture_farm:'先检查供电和接水容器，已有液体也会占容量。',
        recycler:'按当前进度继续回收，进度未满时这一轮可能还拿不到材料。',
        mirage_projector:'加速会再次结算投影。多次运行的吸引力不能直接相加。',
        water_purifier:'先看水样是否已经达到当前净化目标。到达上限后，多跑一次也不能继续提纯。',
        printer:'先准备芯片和足量材料。需要多轮的任务只推进一次。',
        desequencer:'要装好芯片和卡。加速只结算一次，仍需达到所需进度。',
        plant_dna_manipulator:'先确认本轮要用的种子和数据盘。加速仍会照常消耗材料。',
        fridge:'触发的是夜间处理。容器的温度按秒变化，加速不能代替这段时间。',
        wine_rack:'只能触发一次陈化结算。发酵中的酒不能靠它加快。',
        deal_maker:'这台设备没有对应的工作可触发，会白白耗掉一次。正常取得途径也待核。'
      }[id];
      part(id==='deal_maker'?'别在这里耗掉增压器':'能否临时加速',`<p>${id==='deal_maker'?'用':'可用'}${link('turbo_booster')}${id==='deal_maker'?'或充能款，':'等三款触发一次结算。'}${note}</p>`);
      return id==='mind_reprogrammer'?'缩短冷却':id==='deal_maker'?'加速限制':id==='desequencer'?'加速条件':'';
    }
    if(id==='magnifier'){
      const clues={food_stamp:'看票面细节，对照'+link('stamp_guide')+'。',packet_red_cigarette:'检查外观，对照'+link('cigarette_guide')+'和'+link('cigarette_color')+'。',large_purple_injector:'检查这一支的外观，对照'+link('injector_guide')+'。',hand:'对照'+link('hand_guide')+'，注意鉴定样品不归你。',wine_berry:'看果实状态。较小的莓酿酒计 +2 分，发霉计 −1 分。'};
      part('哪些东西可以先检查',rows(t.inspect.map(k=>`<li>${link(k,true)}<span>${clues[k]}</span></li>`))+
        '<p class="ls-muted">列出初始物品中能检查的五种。鉴定时另有特制样品。查看外观不会替你判定真伪。</p>');
      return '检查对象';
    }
    if(id==='wine_berry'){
      part('酿酒前怎么看果实',`<p>用${link('magnifier')}检查外观，无需先买下。未熟和过熟的样子不同，酿酒都计 0 分。</p>`);
      return '检查果实';
    }
    if(id==='xray_scanner'){
      part('哪些箱子可以预览',list(t.boxes)+'<p>对仍上锁的箱子有效，未买下也能看。预览会影响之后的幸运重抽，扫描仪本身的取得方式还没有确认。</p>');
      return '适用箱子';
    }
    if(id==='labeler'||id==='labeler_blue'){
      if(id==='labeler'){
        const vessels=t.waterLabels.filter(k=>items.get(k).waterVessel);
        part('改标签还是改名字',`<p>例如给装水的${link('water_jug')}换水质标签，桶内各成分的量不会改变。想给这只桶起个名字用${link('labeler_blue')}。</p>
          <p>关闭面板会记住刚选的标签。下次打开的物品有同类特性，才会显示重复使用按钮。只套用同类标签。</p>
          ${fold('哪些容器带水质标签',`<p>除水桶外，还有下列初始物品。空容器提示中不显示水质一行，当前能否编辑仍要看这件物品的特性。</p>${list(vessels.filter(k=>k!=='water_jug'))}${list(t.waterLabels.filter(k=>!vessels.includes(k)))}`)}`);
      }else{
        part('有些东西不能改名',`<p>${link('dossier')}能选中，但不会打开改名窗口。${link('wine_bottle')}、${link('module_bay_expansion_kit')}和七种一次性钥匙卡的初始物品也没通过改名检查。</p>
          <p>水质扫描仪、植物分析仪、紫外线灯和水质检测试纸在选取目标这一步就受限。改水质等可编辑标签要用${link('labeler')}。</p>`);
      }
      return id==='labeler'?'重复贴标':'改名限制';
    }
    return '';
  }
  function equipmentGuide(i,refs){
    const id=i.id, device=gear.machines.includes(id), source=gear.sources.includes(id);
    const bay=device&&i.generalSlot;
    const scrap=data.junker.machines.indexOf(id), sections=[],seen=new Set();
    const link=(key,art=false)=>{
      if(key===id||seen.has(key)||i.peers?.includes(key))return esc(items.get(key).name);
      seen.add(key);
      return art?illustrated(key):itemLink(key);
    };
    const row=(k,info)=>`<li>${link(k,true)}<span>${info}</span></li>`;
    const rows=lines=>`<ul>${lines.join('')}</ul>`;
    const fold=(label,html,first=false)=>`<details class="ls-fold"${first?' open':''}><summary>${label}</summary>${html}</details>`;
    const part=(title,body)=>sections.push(`<section class="ls-copy"><h3>${title}</h3>${body}</section>`);
    const partRule=gear.components[id];
    const component=partRule?.removable&&i.variant?.key==='changed'?null:partRule;
    const origins=Object.entries(gear.components).filter(([,v])=>v.material===id);
    if(id==='deconstructor'||scrap>=0||gear.shell[data.junker.machines[0]][id]){
      refs.push(...gear.scrapRefs);
      const conditions=n=>`拆解 ${gradeNames[n]} 起 · 额外 ${gear.scrapRates[n]}%`;
      if(scrap>=0)part('拆解后的机壳',`<p>放进${link('deconstructor')}。未加成时每晚最多处理 16 个零件，整台可能需要多晚。</p>${rows(Object.entries(gear.shell[id]).map(([k,n])=>row(k,n+' 份')))}
        <p class="ls-muted">清完零件才结算机壳，内部物品和拆零件时得到的材料另计。</p>`);
      else if(id!=='deconstructor')part('从机壳拆出',`<p>${data.junker.machines.map(k=>link(k)+' × '+gear.shell[k][id]+' 份').join('、')}。这里只算每台清完零件后的机壳。</p>`);
      else part('拆解机收哪种机器',rows(data.junker.machines.map((k,j)=>row(k,conditions(j))))+
        '<p class="ls-muted">比例是垃圾场成功搜寻后的额外判定。解锁更高等级时，较小机型仍各自判定。这里只收自有的报废机器。</p>');
    }
    if(id==='deconstructor'||component||origins.length){
      const base=chance=>chance===100?'基础给 1 份':'基础 '+chance+'% 给 1 份';
      const dimension=k=>k.startsWith('rm_access_panel')?items.get(k).shape.length+' × '+items.get(k).shape.length+'　':'';
      refs.push(...gear.partRefs);
      if(id==='deconstructor'){
        part('零件还能拆出什么',rows(Object.entries(gear.components).map(([k,r])=>
          row(k,dimension(k)+link(r.material)+' · '+base(r.chance))))+
          '<p class="ls-muted">每处理一个对应零件算一次。质量加成 50% 时，材料倍率为 125%。原本给 1 份的零件会再有 25% 的机会多出 1 份，机壳仍按大小给固定数量。</p>');
      }else if(component){
        const amount=component.chance*1.25;
        part('自动拆解的产物',`<p>用${link('deconstructor')}处理整台报废机器时才结算这项。</p>`+
          rows([row(component.material,'质量加成 50% 时，'+(amount>=100?'1 份，另有 25% 再给 1 份':amount+'% 给 1 份'))])+
          '<p class="ls-muted">零件并非独立进货。可拿到多少还要看机器里实际有几件。</p>');
      }else{
        part('从零件拆出',`<p>${link('deconstructor')}逐件结算。下列比例按没有质量加成时计算。</p>`+
          rows(origins.map(([k,v])=>row(k,dimension(k)+base(v.chance)))));
      }
    }
    if(i.programmable){
      const key=id+':'+(i.variant?.key||'base');
      const pictures=['初始','扩建一次','扩建两次','蒸发器'].map((name,j)=>{
        const v=W.modulePlan({model:key,machine:j===3?'evaporator':'recycler',mode:1,stage:j===3?0:j});
        return `<figure><figcaption>${name} · ${v.limit} 块</figcaption>${window.PSL.boardDiagram(v)}</figure>`;
      }).join('');
      refs.push(...data.boardRefs);
      part('同形模组能放几块',`<p>以「${esc(i.variant?.label||i.name)}」为例，允许旋转和翻面。同号格子属于同一块模组。× 表示不可用，· 表示空格。</p>
        <div class="ls-mini-bays">${pictures}</div><p class="ls-muted">只比较同形的最大件数。不同形状混装或有其他模组时，结果会变。</p>`);
    }
    const controls={link,part,fold,rows};
    const care=moduleCare(i,refs,controls)||toolGuide(i,refs,controls);
    if(bay||['blender','chem_finisher','heating_plate'].includes(id)){
      const fits=data.items.filter(t=>W.tradeGoods.has(t.id)&&t.fits?.includes(id));
      const dedicated=fits.filter(t=>t.fits.length<14), parts=fits.filter(t=>t.programmable);
      let inner='';
      if(dedicated.length){
        inner+=rows(dedicated.map(t=>row(t.id,esc(t.fields.effect||'专用槽'))));
        refs.push(...dedicated.map(t=>t.factory));
      }
      if(bay){
        const lines=parts.map(t=>{
          const x=W.moduleChange(id,t), cost=x.cost?'耗电 '+x.before.power+' → '+x.after.power+' 点':'耗电不变';
          return row(t.id,esc(W.moduleStats(t.fields))+`<br><strong>${esc(x.changed?x.after.reading:'所列指标不变')}</strong> · ${cost}`);
        });
        const start=W.moduleChange(id,parts[0]).before;
        const rest=fits.filter(t=>t.fits.length===14&&!t.programmable);
        inner+=fold('装一块通用模组会怎样 · '+parts.length+' 款',
          `<p>空机　${esc(start.reading)} · ${start.power} 电</p>${rows(lines)}
          <p class="ls-muted">每行只装一块原形，按初始属性对比，不计词条、相邻加成和其他模组。${id==='water_purifier'?'示例为 6 L、初始纯度 98% 的水。':''}</p>`);
        if(id!=='security_alarm'&&i.boards){
          refs.push(...data.moduleJobs.expansion);
          inner+=i.boards.length===3?`<p>通用舱初始 26 格。用${link('module_bay_expansion_kit')}可依次扩至 31 格、35 格。</p>`:
            `<p>通用舱固定 16 格，不能使用${link('module_bay_expansion_kit')}。</p>`;
        }
        inner+=fold('同槽可放的其他物品 · '+rest.length+' 种',
          `<p>这里只表示能放入。节点看邻接，损坏或空白状态不保证有加成。</p><div class="ls-pieces">${rest.map(t=>link(t.id,true)).join('')}</div>`);
      }
      if(inner)part(bay?'可装模组与实际变化':'专用模组',inner);
    }
    if(id==='chem_module'){
      const upgrades=[
        ['blender','原料损耗','35% → 20% → 10% → 5% → 0%'],
        ['chem_finisher','设备造成的杂质比例','12% → 6% → 3% → 1% → 0%'],
        ['heating_plate','目标温度','第 1 块改为固定 160 °C，第 2 块开启调节，第 3、4 块加快温度变化。']
      ];
      refs.push(...gear.specialRefs);
      part('装到哪台机器',`<p>每台专用区放 0–4 块。两行百分比从左到右依次为未装、装 1、2、3、4 块。</p>`+
        rows(upgrades.map(([k,title,values])=>row(k,'<b>'+title+'</b><br>'+values))));
    }
    const charger=id==='recharger', array=id==='powerblock';
    if(charger||array||source){
      refs.push(...gear.recharge.refs);
      const key=i.variant?.key||'base', accepts=gear.recharge.sources;
      const shell=(text,more='')=>part(charger?'槽里能补多少电':array?'该把阵列放在哪':'过夜与换电',
        `<div data-recharge><p>${text}</p>${more}</div>`);
      if(charger||array){
        const can=accepts.map(k=>link(k)).join('、');
        if(charger){
          const n=Number(key.slice(-1)), band=gear.ranges.energy_credit.charge50.join('–');
          const status=key==='base'?'当前空槽。先把自有电池放进内部格子。':
            key==='mixed'?'左起第一节已满，后三节亮橙灯。正常供电时后三节各能补 3 点。':
            key.startsWith('off')?`装了 ${n} 节，指示灯未亮。先检查店里是否通电、充能器是否在暗格里。${n>1?'不能靠灯灭判断每节都没电。':'灯灭也可能有余电。'}`:
            key.startsWith('full')?`${n} 节都亮绿灯，已经充满。可以换一批待充电池。`:
            `${n} 节都亮橙灯，示例中的普通电池各剩 ${band} 点。正常供电时每节补 3 点，合计补 ${n*3} 点。`;
          shell(status,`<p>可放${can}。满电看绿灯，电池图标在 90% 就显示满格。</p><p>贴着外壳放${link('powerblock')}，不会给槽里的电池再加一份。受停电影响时也无法靠充能器补电。</p>`);
        }else{
          const lit=key==='changed'?'图中已亮灯。检查旁边的电池能否充电，受停电影响时仍补不进去。':'阵列没有亮灯。先接通店铺供电，把阵列移出暗格。';
          shell(lit,`<p>能直接贴边补电的有${can}。两台各贴一边通常共补 4 点。</p><p>贴着装有可充电池的${link('fridge')}，通常能给槽内电池补 2 点。换成${link('recharger')}外壳就没有这笔补电。机器本晚用电另扣。</p>`);
        }
      }else{
        const swap=fold('电源能直接换位吗','<p>把一件电源用在另一件上。两件要分属不同的物品栏，且不能合并。两边都要放得下、允许接收对方，才能换位。</p>');
        if(accepts.includes(id)){
          const current=i.sampleCharge, cap=i.fields.charge, own=id==='energy_credit_breeder'?4:0;
          const add=(a)=>current==null?'最多补 '+(own+a)+' 点':'补 '+Math.min(cap-current,own+a)+' 点';
          const self=!own?'':current!=null&&current>=cap-4?
            (current===cap?'已经满电。':'自充就能补满，无需占用充能器。'):'先自充 4 点，再算外部补电。下列数值已包含自充。';
          const txt=(current==null?`按容量 ${cap} 点封顶。`:`当前 ${number(current)} / ${cap} 点。`)+self;
          shell(txt,`<p>普通供电一晚，合计补入量如下。放进${link('recharger')}${add(3)}，单独贴一台${link('powerblock')}${add(2)}，两台各贴一边${add(4)}。</p>`+
            fold('翻倍、停电和扣电',`<p>商业用电与双倍输出同时生效也只翻一倍。此时放进充能器${add(6)}，贴一台阵列${add(4)}。受停电影响时外部补电为 0。${own?'自充仍可补至多 4 点。':''}这里仅比较补入量，未扣设备用电。</p>`)+swap);
        }else shell(id==='energy_credit_dis'?'用空后还留着电池。充能器和阵列都无法给它补电。':
          id==='energy_credit_hyp'?'看单次输出即可，无需放进充能器。':'靠接通供电按需结算，不能放进充能器储电。',swap);
      }
    }
    if(source||device){
      refs.push(...gear.powerRefs);
      if(source){
        const range=gear.ranges[id]?.[i.variant?.key||'base'], special=id==='energy_credit_hyp';
        const groups=new Map();
        const level=x=>x===0?'初始可供电':'至少升级 '+x+' 次';
        for(const key of gear.machines){
          const n=items.get(key).fields.energy;
          const label=i.sampleCharge!=null?(n<=i.sampleCharge?'本次够用':'本次不足'):range?n<=range[0]?'这档一定够':n<=range[1]?'要看实际余电':'这档不够':special?level(upgradeCost(n)):'初始用电需求';
          if(!groups.has(label))groups.set(label,[]);
          groups.get(label).push(row(key,unitLabel(n)+' / 次'));
        }
        const explain=i.sampleCharge!=null?'按当前余电 '+number(i.sampleCharge)+' 点逐台判断，每台只看单独运行一次。':
          range?'图示余电为 '+(range[0]===range[1]?range[0]:range.join('–'))+' 点。'+(range[0]===0&&range[1]>0?'显示 0% 也可能还有电。':'')+'余电够一次才会扣电。':
          special?'初始单次输出 12 点，每次升级加 10 点。满足所需输出时不扣存量。':
          i.variant?.key==='changed'?'当前图示为关闭，不能供电。下列只列开启后各设备的需要量。':'开关打开后还要满足服务和结算条件。下列为设备需要的电量。';
        part('能带动哪些设备',`<p>${explain}</p>${Array.from(groups,([label,entries])=>fold(label+' · '+entries.length+' 种',rows(entries))).join('')}
          <p class="ls-muted">仅比较 ${gear.machines.length} 种自有设备的初始单次用电。改装、特殊模式和升级后，以实际面板为准。</p>`);
      }else{
        const n=i.fields.energy, steps=upgradeCost(n);
        const cells=gear.sources.filter(k=>gear.ranges[k]).map(k=>link(k));
        part('电源怎么选',`<p>初始每次用电 ${unitLabel(n)}。${link('energy_credit_hyp')}${steps?'至少升 '+steps+' 次，单次输出达到 '+(12+steps*10)+' 点后才够':'初始输出就够'}。</p>
          ${fold('其他电源与供电条件',`<p>${cells.join('、')}都能入槽。需要自有电源，余电至少 ${unitLabel(n)} 才能支付这一笔。</p><p>${link('current_converter')}需要开启并满足服务和结算条件。用电量可能随配置变化。</p>`)}`);
      }
    }
    const label=care||(charger?'电池与灯色':array?'贴边补电':source?'可供哪些设备':id==='deconstructor'||scrap>=0||component||origins.length||gear.shell[data.junker.machines[0]][id]?'拆解条件':id==='chem_module'?'升级效果':bay?'模组和供电':device?'电源选择':'专用模组');
    return {label,seen,html:sections.length?`<div data-equipment tabindex="-1">${sections.join('')}</div>`:''};
  }

  const storage=data.storage;
  const shelfFor=t=>storage.shelf[t.id+':'+(t.variant?.key||'base')]||storage.shelf[t.id];
  const bagTitles=['收纳规则不允许','格位不够','转向可放','直接可放'];
  const emptyGrid=id=>storage.bags[id]||storage.bays[id];
  const storedForms=new Set(storage.checkedForms);
  // Search and counts refer to the base item. Keep a separate row for any
  // measured state that changes the answer, including size-independent changes.
  function storageExceptions(id){
    const changes=storage.formChanges[id];
    if(!changes)return '';
    const form=(k,state,text)=>{
      const v=viewOf(k,state);
      return `<a data-open="${k}" href="${esc(viewURL(v))}">${esc(text)}</a>`;
    };
    const lines=[];
    if(changes['wine_bottle:ferment']===0)lines.push('空酒瓶能放，'+form('wine_bottle','ferment','发酵中')+'和全部成品都不能放。');
    if(changes['dream_cap:meal_cap']===0)lines.push('梦帽菇能放，中和后的'+form('dream_cap','meal_cap','食用帽菇')+'各尺寸都不能放。');
    if(changes['graft_tilapia_roe:fertilized']===0)lines.push('植皮罗非鱼卵能放，'+form('graft_tilapia_roe','fertilized','受精后')+'不能放。');
    if(changes['eel:age3']===1)lines.push(form('eel','age3','鳗鱼')+'和'+form('electric_eel','age3','电鳗')+'只放得下幼鱼，亚成体起放不下。');
    return lines.length?`<div class="ls-storage-forms" data-storage-diff><strong>换个状态，结果会变</strong>${lines.map(s=>'<p>'+s+'</p>').join('')}</div>`:'';
  }
  // An in-memory factory instance can pass the gate even if the real object is a fixture or just a menu entry.
  const inventoryRows=data.items.filter(window.PSL.canStock);
  const listed=new Set(inventoryRows.map(t=>t.id));
  const shelfKind=r=>!r?.height?0:r.hopper?1:r.height===2?3:2;
  const shelfTitles=['不能上架','能放但不参售','扩容后可放','初始货架可放'];
  const shelfMessage=r=>!r.height?'不能放进自动售货机。':r.hopper?'可放入，但夜间选货会跳过。':
    (r.height===2?'初始货架能放下。':'至少需要 '+r.height+' 行货架，先扩容 '+(r.height-2)+' 次。')+
    (r.luxury?'奢侈品不参与低价补售。':r.priority?'机内售价不超过 50 ¢ 时，补售优先选这类物品。':'机内售价不超过 50 ¢ 时，可参与补售，排在优先食品之后。');
  function inventoryList(host){
    const bag=emptyGrid(host.id),vending=!bag, labels=vending?shelfTitles:bagTitles;
    const kind=t=>vending?shelfKind(shelfFor(t)):bag[t.id];
    const counts=labels.map((_,idx)=>inventoryRows.filter(t=>kind(t)===idx).length);
    const filters=[['','全部 '+inventoryRows.length+' 件'],...[3,2,1,0].filter(j=>counts[j]).map(j=>[String(j),labels[j]+' · '+counts[j]])];
    const text=vending?'初始为 8 × 2 格，每次扩容加一行，最多 12 行。物品放得下，还要看机内售价和夜间选货。':
      (storage.bays[host.id]?'按一页空仓计算':'按空包计算')+'，容器和物品都要归你。按初始形态，能直接放入 '+counts[3]+' 种'+(counts[2]?'，转向后另有 '+counts[2]+' 种能放入':'')+'。';
    return `<p>${text}</p>${storageExceptions(host.id)}<div class="ls-intake" data-intake="${host.id}">
      <div><label>${vending?'查上架条件':'查能装什么'}<input type="search" name="lookup" maxlength="70" autocomplete="off" placeholder="输入物品名或别名"></label>
      <label>${vending?'上架情况':'放置情况'}<select name="rule">${filters.map(([v,k])=>opt(v,k)).join('')}</select></label></div>
      <p data-intake-count role="status"></p><ul data-intake-list></ul>
      <div class="ls-pages" data-intake-pages></div>
      <p class="ls-muted">只列已核取得途径的普通商品。筛选项的数量按初始形态统计，搜索可带状态，如「食用帽菇」或「红标」。${vending?'商品详情另列已核对的形态变化。':'已有物品时还要留连续空格。'}</p></div>`;
  }
  function renderInventory(n=1){
    const host=$('detail').querySelector('[data-intake]');
    if(!host)return;
    const bag=emptyGrid(host.dataset.intake), vending=!bag;
    const query=host.querySelector('[name=lookup]').value;
    const rule=host.querySelector('[name=rule]').value;
    const label=vending?shelfTitles:bagTitles;
    const status=t=>{
      const state=t.variant?.key||'base',key=t.id+':'+state;
      if(state==='base'&&t.sampleGrade==null)return vending?shelfKind(storage.shelf[t.id]):bag[t.id];
      if(vending)return storage.shelf[key]?shelfKind(storage.shelf[key]):-1;
      if(t.waterTrade&&(t.variant?.grade??t.sampleGrade)>=0)return bag[t.id];
      return storedForms.has(key)?storage.formChanges[host.dataset.intake]?.[key]??bag[t.id]:-1;
    };
    const all=window.PSL.catalogFind(query).filter(t=>listed.has(t.id)&&(rule===''||status(t)===Number(rule)));
    if(!query.trim())all.sort((a,b)=>status(b)-status(a)||(vending?Number(shelfFor(b).priority)-Number(shelfFor(a).priority):0));
    const pageSize=6, pages=Math.ceil(all.length/pageSize);
    const index=Math.min(Math.max(1,n),pages||1);
    host.dataset.index=index;
    host.querySelector('[data-intake-count]').textContent=all.length?'匹配 '+all.length+' 件'+(pages>1?' · 第 '+index+' / '+pages+' 页':''):'没有匹配的商品。可以清空筛选或换个名称。';
    host.querySelector('[data-intake-list]').innerHTML=all.slice((index-1)*pageSize,index*pageSize).map(t=>{
      const result=status(t);
      const caption=result<0?'此形态待核':vending&&result===2?'至少 '+shelfFor(t).height+' 行':label[result];
      const name=esc(t.name)+(t.variant&&t.variant.key!=='base'?' · '+esc(t.variant.label):t.sampleGrade!=null?' · '+esc(W.waterLabel(t.sampleGrade)):'');
      const title=host.dataset.intake===t.id||current.peers?.includes(t.id)?name:
        `<a data-open="${t.id}" href="${esc(viewURL(t))}">${tile(t,34)}<span>${name}</span></a>`;
      return `<li><div>${title}</div><strong data-outcome="${result}">${caption}</strong></li>`;
    }).join('');
    host.querySelector('[data-intake-pages]').innerHTML=pages<2?'':`<button type="button" data-shelf-page="${index-1}" ${index===1?'disabled':''}>上一页</button><button type="button" data-shelf-page="${index+1}" ${index===pages?'disabled':''}>下一页</button>`;
  }
  function storageGuide(i,refs){
    const id=i.id, bag=storage.bags[id], bay=storage.bays[id], vending=id==='vending_machine';
    const parts=[],seen=new Set();
    const part=(name,text)=>parts.push(`<section class="ls-copy"><h3>${name}</h3>${text}</section>`);
    const link=k=>{seen.add(k);return itemLink(k);};
    const s=shelfFor(i),v=storage.vessels.includes(id);
    let label='上架条件';
    if(bay){
      label='查收纳';
      refs.push(...storage.bayRefs,...storage.kitRefs);
      if(id.startsWith('smuggler_bay'))refs.push('ContainerHelper.InitSmugglerBay');
      part('空仓能放下吗',inventoryList(i));
    }
    if(id==='storage_bay_expansion_kit'||storage.kitTabs[id]){
      label=bay?label:'可扩建对象';
      refs.push(...storage.kitRefs);
      const lines=Object.entries(storage.kitTabs).filter(([k])=>!bay||k===id).map(([k,step])=>{
        const [w,h]=items.get(k).fields.storageGrid;
        const totals=Array.from({length:1+4/step},(_,n)=>w*h*(1+n*step));
        return `<li><b>${k===id?'每页 '+w+' × '+h:link(k)}</b>　每套加 ${step} 页<br>${totals.join(' → ')} 格</li>`;
      });
      part('扩建后有几格',`<ul class="ls-kit" data-kit>${lines.join('')}</ul>
        <p>${bay?link('storage_bay_expansion_kit'):'套件'}和目标都要归你。每次用掉一套，最多 5 页，新增页沿用原来的收纳规则。单件不能跨页。</p>`);
    }
    if(bag||vending){
      label=vending?'查上架':'查收纳';
      refs.push(...(bag?storage.bagRefs:storage.saleRefs));
      part(bag?'空包能放下吗':'哪些货能上架',inventoryList(i)+(vending?
        `<details class="ls-fold"><summary>上架后怎样挑货</summary><p>只挑机内售价大于 0 的商品，跳过进料斗和出料斗。同编号第 1 件进入候选，第 2 件、3 件各自按 50%、25% 尝试，以后每件再减半。</p>
        <p>先逐件判定成交。若不足补售目标，才从剩余候选中挑售价不超过 50 ¢ 的非奢侈品，优先食品等消耗品。初始目标 1 件，吸引力达到 25、50 时分别为 2、3 件。没有合适的货就补不满。</p></details>`:''));
    }
    if(id==='vending_fountain'){
      label='能接的水源';
      refs.push(...storage.fountainRefs);
      part('自动售水机接什么',`<p>可接${storage.machines.map(link).join('或')}，实际取水用机器里的接水容器。没放容器或里面没水时，无法出水。</p>
        <p>下列容器装水后可以直接接入，空容器不行。三种标价槽共用入口条件。</p>
        <div class="ls-pieces">${storage.vessels.map(k=>{seen.add(k);return illustrated(k);}).join('')}</div>`);
    }
    if(v||storage.machines.includes(id)){
      label='接售水机';
      refs.push(...storage.fountainRefs);
      part('接入自动售水机',v?`<p>先装入水，再接${link('vending_fountain')}。空容器不能供水，整件也不能放到普通自动售货机的货架。</p>`:
        `<p>可以接到${link('vending_fountain')}的水源槽。售水机取用这台机器接水容器里的水，需要先装好容器。</p>`);
    }
    const base=i.variant?.key||'base';
    const verified=base==='base'||storage.shelf[id+':'+base];
    const consumerGroup=['医疗用品','食物与饮料','生活用品','水培与种子'].includes(i.group);
    if(!v&&!bag&&!bay&&!vending&&s&&listed.has(id)&&verified&&!i.preset&&(consumerGroup||data.stories.mealForms[id]||s.hopper||s.height>2||id==='wine_bottle')){
      refs.push(...storage.saleRefs);
      const side=s.height&&!s.hopper?'只比较一件自有商品和空货架。机内售价必须大于 0，补售还要看当晚已售数量。':'';
      part('自动售货机',`<p>${link('vending_machine')}　${shelfMessage(s)}</p>${side?`<p class="ls-muted">${side}</p>`:''}`);
    }
    if(!bag&&!bay&&!vending&&listed.has(id)){
      const cases=Object.entries(storage.formChanges).filter(([,m])=>Object.keys(m).some(k=>k.startsWith(id+':')));
      if(cases.length){
        refs.push(...storage.bayRefs,...cases.map(([k])=>items.get(k).factory));
        if(!parts.length)label='收纳限制';
        const late=cases.some(([,m])=>m[id+':'+base]!=null);
        const fish=id==='eel'||id==='electric_eel';
        part('当前形态的收纳',`<p data-form-fit>${cases.map(([k])=>link(k)).join('、')}　${late?fish?'格位不够，只有幼鱼能放。':'不收当前形态。':
          fish?'幼鱼能放，亚成体起放不下。':id==='wine_bottle'?'只有空瓶能放。':id==='dream_cap'?'能放。中和后的食用帽菇不能放。':'能放。受精后不能放。'}</p>`);
      }
    }
    if(!bag&&!bay&&base==='base'&&!i.preset&&s&&listed.has(id)){
      const turn=Object.keys(storage.bags).filter(k=>storage.bags[k][id]===2);
      if(turn.length){
        if(!parts.length)label='收纳方向';
        refs.push(...storage.bagRefs);
        part('这些空包要转向',`<p>按初始方向放不下，转 90° 可以放入${turn.map(link).join('、')}。</p>`);
      }
    }
    return {label,seen,html:parts.length?`<div data-storage tabindex="-1">${parts.join('')}</div>`:''};
  }

  function manuals(i,refs){
    if(['tutorial_book','tutorial_page'].includes(i.id)){
      const m=data.mentor;
      refs.push(...items.get('tutorial_book').detail.refs,...items.get('tutorial_page').detail.refs);
      const pages=keys=>esc(keys.filter(k=>k.startsWith('@')).map(k=>m.notes[k]).join('、'));
      const index=[...Object.entries(m.open).map(([day,keys])=>[+day,'开店',pages(keys)]),
        ...Object.entries(m.visits).map(([day,[,part,keys]])=>[+day,'导师第 '+part+' 段结束',pages(keys)])]
        .filter(r=>r[2]).sort((a,b)=>a[0]-b[0]);
      const link=i.id==='tutorial_book'?'tutorial_page':'tutorial_book';
      return {seen:[link],html:`<section class="ls-copy" data-manual tabindex="-1"><h3>按课题找教学页</h3>
        <p>${itemLink(link)}　手册只收教学页，10 × 10 格，每张 2 × 2 格，整齐放可装 25 张。</p>
        <details class="ls-fold ls-more"><summary>正常序章 · 每张在哪天领</summary>
          <ol class="ls-leaves">${index.map(([day,when,t])=>`<li><b>第 ${day} 天</b><div>${when} · ${t}</div></li>`).join('')}</ol>
          <p>第 11 天的两页要求没买过「辨别假货」，也没被配给站拒绝。导师对话要说到对应段落结束。</p></details>
        <details class="ls-fold ls-more"><summary>跳过序章 · 手册预装哪些页</summary>
          <p>共有 13 张基础页，讲的是${pages([...m.book,'@labels'])}。没被配给站拒绝时，再加配给站和食品券两张，共 15 张。</p>
        </details></section>`};
    }
    const manual=i.manualAt?items.get(i.manualAt[0]):i;
    if(!manual.manual)return {seen:[],html:''};
    const {path,pages}=manual.manual;
    refs.push(manual.factory,...data.manualRefs,'level1 · '+path,...pages.flatMap(p=>p.keys.map(k=>'UI · '+k)));
    if(i.manualAt){
      const no=i.manualAt[1],page=pages[no-1];
      const more=i.id==='hand'?'。第 2 页看品相与接口，第 3 页看加成，第 4 页有示例':
        i.id==='ribwich'?'。第 2 页看工厂，第 3 页核对版本、肉饼和标志':'';
      return {seen:[manual.id],html:`<p class="ls-bookmark" data-manual-at>翻到 ${itemLink(manual.id)} 第 ${no} 页　${esc(page.titles.join('、'))}${more}。</p>`};
    }
    const list=pages.map((page,j)=>`<li><b>第 ${j+1} 页</b><div>${esc(page.titles.join('、'))}
      ${page.subjects.length?'<div class="ls-quick">'+page.subjects.map(illustrated).join('')+'</div>':''}</div></li>`).join('');
    return {seen:pages.flatMap(p=>p.subjects),html:`<section class="ls-copy" data-manual tabindex="-1"><h3>翻到哪一页</h3>
      <ol class="ls-leaves">${list}</ol><p class="ls-muted">${pages.length>1?'游戏里每次打开都回到第 1 页。':''}页码按手册顺序排列，附图可查看相关物品。</p></section>`};
  }

  function orderCard(i,refs){
    const pair=Object.entries(data.processing.phone).find(([,s])=>s.card===i.id||s.item===i.id);
    const key=pair?.[0]||(i.id==='beerCase'?'brewer':null);
    if(!key)return {html:'',seen:[]};
    const s=data.processing.phone[key],r=data.delivery[key];
    refs.push(...window.PSL.topics.get('phone').refs,...window.PSL.topics.get('delivery').refs);
    if(s.card!==i.id){
      return {html:`<p data-phone-source>电话订货　${itemLink(s.card)}${key==='brewer'?' · 只送满箱，每箱 8 瓶':''}<br>
        ${ref('person',r.free,'看首次赠样')} · ${ref('person',r.paid,'常规订货与实付')}（${r.count[0]} ${r.unit}起）</p>`,seen:[s.card],couriers:[r.free,r.paid]};
    }
    const beer=key==='brewer',qty=n=>n+' '+r.unit+(beer?'（'+(n*8)+' 瓶）':'');
    const line=(label,text)=>`<li><b>${label}</b><div>${text}</div></li>`;
    const mismatch=!beer&&s.menu[1]!==r.count[1],good=beer?'full_beer':s.item;
    const large=mismatch?'菜单 '+qty(s.menu[1])+'，离线空柜摆出 '+qty(r.count[1])+'。实机净增待核':qty(r.count[1]);
    const html=`<section class="ls-copy" data-order-card tabindex="-1"><h3>${esc(r.name)} · 电话订货</h3>
      <div class="ls-quick">${window.PSL.pictureLink(viewOf(good))}</div>
      <ul class="ls-leaves">${line('首次介绍',qty(r.count[2])+'赠样 · '+ref('person',r.free,'看赠样来访'))}
        ${line('常规小单',qty(r.count[0])+' · 通常等 '+s.delay[0]+' 天')}
        ${line('常规大单','本家累计消费达到 '+s.unlock+' ¢，通常等 '+s.delay[1]+' 天。'+large)}</ul>
      <p>${ref('person',r.paid,'查看付费送货员与摆货条件')}。${key==='chem'?'送货当日黑市声望在 −40 或以下时，赠样和订货都无法摆出。':''}</p>
      <p class="ls-muted">首次介绍和常规下单是两条路径。名片供查看，拿着它不会增加消费进度。供货商人脉可提早一天，错过早晨最早次日入队。</p></section>`;
    return {seen:[good],html};
  }

  function eventPrices(i,extraRefs){
    const m=i.priceEvents;
    if(!m||i.preset||i.variant&&i.variant.key!=='base'||i.sampleGrade!=null)return '';
    const scope=i.id==='pink_alt_injector'?'初见样本，自身修正 −45%':i.id==='fillerweed'?'普通样本，自身修正 −15%':
      i.id==='pure_white_injector'?'普通货，非免费赠品':i.id==='nutrifruit'?'普通大小':i.id.endsWith('_roe')?'未受精':
      i.id==='wine_bottle'?'新空瓶':i.fields.capacity?'空容器':i.fields.storageGrid?'空包装':'初始单件';
    const line=([n,delta,value])=>{
      const e=data.rumours[n];
      const href=url('topic','event-traffic')+'&event='+e.code+'&model='+encodeURIComponent(i.id)+'#try';
      return `<div><dt><a href="${esc(href)}" data-event-id="${esc(e.code)}">${esc(e.name)} →</a></dt><dd>${delta>0?'+':''}${delta}% · ${value} ¢</dd></div>`;
    };
    extraRefs.push(...data.eventPriceRefs);
    return `<details class="ls-fold ls-more" data-event-prices><summary>行情变化 · ${m.cases.length} 种事件</summary>
      <p>${scope}，无事件时 ${m.raw} ¢。下列各行只算一种事件。</p>
      <dl class="ls-arrivals">${m.cases.map(line).join('')}</dl>
      <p class="ls-muted">${m.innate?'先算自身修正，再算行情，最后取整。':''}点事件查来客和叠加结果。实际成交还看品相、买家预算和议价。</p></details>`;
  }
  function signStock(i){
    const calls=window.PSL.displayCalls(i);
    if(calls.length){
      const water=i.id==='sign_water',unlit=i.id==='black_lamp'&&calls.length>1;
      return `<section class="ls-copy" data-sign-calls data-sign-stock tabindex="-1"><h3>${water?'今天轮到谁卖水':unlit?'进柜后切换目标':'查看这次带什么货'}</h3>
        ${water?'<p>看「水资源交易」和内部天数除以 7 的余数。点人像查货与标签。</p>':unlit?'<p>未放入展示柜时不能引客。一盏只对一个目标生效。</p>':''}
        <div class="ls-sign-sellers">${calls.map(({pid,code,label,note,href})=>{
          const p=people.get(pid),face=p.appearance.groups.find(g=>g.codes.includes(code))?.example||p.appearance.example;
          return `<a href="${esc(href)}" data-call="${esc(code)}">${window.PSL.portrait(face,p.name+' · 外观示例')}<span><strong>${esc(label)} →</strong>${esc(note)}</span></a>`;
        }).join('')}</div></section>`;
    }
    if(!i.summons)return '';
    const entries=new Map();
    for(const [pid,code] of i.summons){
      const p=people.get(pid);
      for(const key of Object.keys(p.offers[code].lines)){
        if(!W.tradeGoods.has(key))continue;
        if(!entries.has(key))entries.set(key,{seller:p,names:[]});
        entries.get(key).names.push(p.name);
      }
    }
    const groups=new Map();
    for(const [k,r] of entries){
      const label=r.names.length>1?'两位都可能带':r.names.join('、')+'可能带';
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(window.PSL.stockLink(r.seller,k));
    }
    return `<section class="ls-copy" data-sign-stock tabindex="-1"><h3>这块牌能找什么货</h3>
      ${[...groups].map(([title,links])=>`<p><strong>${esc(title)}</strong></p><div class="ls-quick">${links.join('')}</div>`).join('')}
      <p class="ls-muted">仅列已核对的普通商品。当次只选一位来客，货品还要看抽取和空位。点上方来客可查每样货的数量和条件。</p></section>`;
  }

  function sourceSigns(paths){
    const signs=data.items.filter(it=>it.summons?.some(([pid,code])=>paths.some(r=>r.pid===pid&&r.code===code)));
    const extra=window.PSL.counterInvites.filter(([,,pid,code])=>paths.some(r=>r.pid===pid&&r.code===code));
    const links=signs.map(s=>itemLink(s.id)).concat(extra.map(([id,key,,,label])=>
      `<a href="${esc(viewURL(viewOf(id,key)))}">${esc(items.get(id).name+(id==='black_lamp'?' · '+label:''))}</a>`));
    return links.length?`<p data-source-signs>想找这批货，可以在开店前展示 ${links.join('、')}。来客和货品都不保证出现。</p>`:'';
  }

  function parcelChoice(){
    return `<section class="ls-copy" tabindex="-1" data-parcel><h3>包裹要交给她吗？</h3>
      <p>想帮埃莉诺，第四次来访可选给 50 ¢，或完成她接受的食品、零食、饮料交易。都不计入后来的 800 ¢。</p>
      <details class="ls-fold"><summary>交出包裹的后果 · 含剧透</summary>
      <p>她第四或第五次来访时，自有包裹放到柜台上就可能触发她被捕的剧情，不必等到成交。单从叔叔那里接收不会触发这一步。</p>
      <p>被捕后最早隔 2 天有保释来客。<a href="mechanics.html?person=visit-eleanorBailOfficer#bail">查看保释选择与回访日期 →</a></p>
      <p><a href="mechanics.html?person=eleanor#chapter">对照埃莉诺的完整来访顺序 →</a></p></details></section>`;
  }
  function tapeIndex(){
    return `<section class="ls-copy" data-playlist tabindex="-1"><h3>14 首曲目 · 时长与基础价</h3>
      <details class="ls-fold" data-deck-help><summary>换带、重复曲目和读档续播</summary>
      <p>播放区按物品记录的顺序循环，曲目编号和格子位置不能保证播放顺序。播放或暂停时换带，当前版本还有副本就定位到第一盘同版。</p>
      <p>原来那版没了，会从原序号继续播。序号超过现有盘数就改播最后一盘，清空播放区则停止。仓库里的磁带不参与。</p>
      <p>播放中读档会尝试重新播放对应曲目。暂停时存档，读回来是停止状态，需要重新按播放。</p></details>
      <div class="ls-track-tools"><label>曲目或署名<input name="track" type="search" placeholder="中英文曲名、序号、作者"></label>
      <label>来源或品相<select name="edition">${[['','全部版本'],['defaults','常规开局'],['bonus','磁带迷开局'],['0','完好版'],['1','受损版'],['2','损坏版']].map(a=>opt(...a)).join('')}</select></label></div>
      <p data-track-count role="status"></p><div data-matches></div></section>`;
  }
  function renderTracks(){
    const box=$('detail').querySelector('[data-playlist]');
    if(!box)return;
    const query=box.querySelector('[name=track]').value.trim().toLowerCase(), pick=box.querySelector('[name=edition]').value;
    const start=['defaults','bonus'].includes(pick);
    const byNumber=query.replace(/\s+/g,'').match(/^(?:磁带|卡带|第)?0*(\d{1,2})(?:首|号|号磁带|号卡带)?$/);
    const key=window.PSL.norm(query);
    const list=window.PSL.tapes.filter(({id,tape:t})=>{
      const match=!key||(byNumber?t.no===Number(byNumber[1]):[t.title,t.en,t.artist,id].some(s=>window.PSL.norm(s).includes(key)));
      return match&&(!pick||(start?data.tapeSupply[pick].includes(id):t.rank===Number(pick)));
    });
    const note=pick==='bonus'?'磁带迷尝试补发编号 1–7 的完好版，实物另加「破旧」词条。':
      pick==='defaults'?'没选「磁带迷」且开局并非「一贫如洗」时，尝试放入编号 3–6 的损坏版。':'点品相查看获取途径。时长取自原版音轨，四舍五入到秒。';
    box.querySelector('[data-track-count]').textContent=new Set(list.map(i=>i.tape.no)).size+' 首 · '+list.length+' 版　'+note;
    box.querySelector('[data-matches]').innerHTML=list.length?window.PSL.tapeShelf(list.map(i=>i.id)):
      empty('没有符合条件的磁带。','<button type="button" class="ls-button" data-clear-tracks>显示全部曲目</button>');
  }

  function detail(i) {
    const f=i.fields,d=i.detail||{},special=useOf(i),tags=unique(i.tags);
    const status=i.preset?null:window.PSL.sourceReview(items.get(i.id));
    if(i.broken){
      const summary=`<div class="ls-purpose"><p>${esc(special)}</p>
        <button type="button" data-variant="base">查完好机的来源与运行条件</button></div>`;
      return `<div class="ls-back"><a data-list href="items.html">← 返回列表</a><a href="${esc(viewURL(i))}" data-permalink>本条链接 ↗</a></div>
        ${preview(i,summary)}
        <dl class="ls-facts"><div><dt>回退图示</dt><dd>${shape(i)}</dd></div><div><dt>破损品创建值</dt><dd>${i.price} ¢</dd></div></dl>
        <section class="ls-copy" data-source><h3>能买到这一台吗</h3><p>只在旧分支查到破损品的创建记录。暂未核实正常购买途径，也未按完好机推算买家和成交价。</p></section>
        ${evidence([i.factory,...i.view.refs,'MachineBrokenHelper.InitBrokenMachine','Sprite #'+i.path],
        '原版对破损品单独设置夜间行为。缺少指定贴图时使用回退图标，实际画面待核。')}`;
    }
    const missing=!!(d.access&&!d.obtain);
    const where=!i.preset&&({'机内构件':'出现位置','店内常设':'常设条件','随设备生成':'所属设备','开局障碍':'开局条件','委托人带来':'鉴定委托','界面选项':'选项说明'})[i.accessKind];
    const twin={meal_cap:['dream_cap','meal_cap','查中和后的收成'],rev_codeword:['slip','base','查实际发放的凭单'],lottery_ticket_old:['lottery_ticket','changed','查未中奖的原票']}[i.id];
    const alternate=twin?`<p><a data-real-item href="${esc(viewURL(viewOf(twin[0],twin[1])))}">${twin[2]} →</a></p>`:'';
    const contract=i.id==='procurement_slip'?`<p>查看未接入的委托　${personLink('visit-nurseProcurementOffer')}、${personLink('visit-machinistProcurementOffer')}</p>`:'';
    const hint=missing?`<p data-access-kind><strong>${esc(i.accessKind)}</strong>　${esc(d.limit)}</p>`:
      status?.level==='仅有线索'?'<p data-access-kind>目前仅有'+esc(status.basis)+'线索，未证实常规交付。</p>':
      i.accessKind==='委托人带来'?'<p data-access-kind>这是委托人带来的样品。'+personLink('estimates')+' →</p>':'';

    const {topics:reading,focus,questions}=window.PSL.itemReading(i);
    const relatedTopics=reading.filter(k=>k!=='jackson-stock');
    const crates=data.crateContents, pack=data.processing.packages[i.id];
    const fits=Object.entries(data.processing.packages).filter(([,info])=>info.allowed.includes(i.id));
    const contacts=i.preset?{}:i.contacts||{};
    const who=i.preset?[]:unique([...Object.keys(contacts),...corresponding(data.people,'items',i.id).filter(id=>(id!=='estimates'||i.accessKind!=='委托人带来')&&people.get(id).kind==='委托与剧情'&&!people.get(id).pendingVisit&&!i.vendors.includes(id))]);
    const prop=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value).replace(/([0-9,]+ 格)$/,'<span class="ls-counted">$1</span>')}</dd></div>`;
    const tip=(label,text)=>text?`<p><strong>${label}</strong>　${esc(text)}</p>`:'';

    const processing=data.processing.recycling[i.id];
    const aquaculture=window.PSL.fishState(i),fish=aquaculture?.s;
    const ratDead=i.id==='rat'&&i.variant?.key.endsWith('_d');
    const otherAge=fish&&data.retiredStock.species.includes(i.id)&&!window.PSL.offerPaths(i).some(p=>p.sale);
    const c=data.processing.crops[i.id],wine=window.PSL.wineState(i);
    const extraRefs=[...(c?['PlantList.Register','HydroponicHelper.GetRequiredProgress','HydroponicHelper.GetBaseHarvestQuantity','HydroponicHelper.GetWaterUsePerCycle','HydroponicHelper.HandleNutriment']:[]),...(fish?[fish.ref,'AquacultureHelper.GetWaterNeedMl']:[]),...(processing?['RecyclerHelper.FindRecipe','RecyclerHelper.GetGain']:[])];
    const cropLinks=new Set(),cropFacts=c?planting(i,c,extraRefs,cropLinks):'';
    const fishFacts=fish?tankGuide(i,aquaculture):'';
    const materials=materialGuide(i,extraRefs), equipment=equipmentGuide(i,extraRefs), storageNotes=storageGuide(i,extraRefs);
    const recycling=processing&&!materials.html?`<section class="ls-copy"><h3>回收进度</h3>
      <p>${Object.entries(processing).map(([id,[lo,hi]])=>window.PSL.itemLink(id)+'每份 +'+lo+'%，最多 +'+hi+'%').join('，')}。</p>
      <p class="ls-muted">先列质量加成 0% 时的进度，再列单份上限。仅计符合配方的完整输入。达到 100% 才生成一份。</p></section>`:'';

    if(i.requests)extraRefs.push(...data.requestRefs,...i.requests.flatMap(r=>r.refs));
    if(i.paperAction)extraRefs.push(...data.paperRefs);
    const program=i.programmable;
    const folders=(name,html,fold=false)=>!html?'':fold?`<details class="ls-fold ls-more"><summary>${name}</summary>${html}</details>`:
      `<section class="ls-copy"><h3>${name}</h3>${html}</section>`;
    const heading=program?'改写与装配':f.mount?'安装条件':i.waterTrade?'灌装与验货':i.cellValue?'供电与充能':
      pack||fits.length?'包装与内容':f.prints?'打印所需':c?'种植条件':fish?'饲养条件':f.storageGrid?'能放什么':i.generalSlot?'运行条件':i.group==='灯牌'?'来访规则':'使用条件';
    const jump=program?'比较装配效果':i.waterTrade?'验水和估价':i.cellValue?'按余电估价':'';

    const packing=pack?`<p><strong>满装预设</strong>　${itemLink(pack.product)} × ${pack.count}</p>${pack.allowed.length>1?
      `<p>也可放入 ${pack.allowed.filter(k=>k!==pack.product).map(itemLink).join('、')}。还要满足归属和空间条件。</p>`:''}`:'';
    const shapeSet=i.variants.length?`<details class="ls-fold" id="variant-comparison"><summary>比较另外 ${i.variants.length} 种外形</summary><div class="ls-variants">${
      i.view.states.filter(s=>s.key!==i.variant.key).map(s=>{
        const other=viewOf(i.id,s.key);
        const liquid=window.PSL.waterExample(other);
        const cost=i.waterTrade?'示例 '+number(W.quoteBill(liquid).value)+' ¢':price(other);
        const stats=['quality','performance','efficiency'].filter(k=>other.fields[k]).map(k=>labels[k]+fieldValue(k,other.fields[k])).join(' · ');
        return `<button type="button" data-variant="${esc(s.key)}">${tile(other,44)}<span><strong>${esc(liquid||i.id==='wine_bottle'?s.label:s.label.split(' · ')[0])}</strong> · ${cost}
          ${shape(other)}${stats?`<small>${esc(stats)}</small>`:''}</span></button>`;
      }).join('')}</div></details>`:'';
    const mask=i.storageMask?`<div class="ls-storage-mask">${shape({shape:i.storageMask})}<span>实色格可用，灰格被挡。摆放还要看连续空位。</span></div>`:'';
    const stats=Object.entries(f).filter(([k,x])=>!(c&&['grow','water','yield','harvest','nutrients','nutrientRange','nutrientTarget'].includes(k))
       &&!(f.mount&&['performance','quality','efficiency'].includes(k)&&!x)
       &&!(k==='charge'&&x===0)&&!(k==='vesselPrice'&&x===0&&i.id==='ras_water_tank'));
    const order=i.waterTrade?['capacity','vesselPrice']:program?['quality','performance','efficiency','mount','tier']:
      f.storageGrid?['storageGrid']:f.prints?['prints','copies','requires']:f.harvest?['harvest','grow','water']:['energy','charge','output','capacity','calories'];
    const rank=k=>order.includes(k)?order.indexOf(k):100;
    const values=stats.sort(([k],[j])=>rank(k)-rank(j)).map(([k,v])=>
      k==='durability'&&i.id==='portable_water_purifier'&&i.variant.key==='used'?prop('当前耐久 · 柜台预设','15–50'):
      prop(k==='storageGrid'&&i.expandedGrid?'初始内部格位':labels[k],fieldValue(k,v)));
    if(c)values.unshift(prop('首茬进度 · 初始特性',c.progress),prop('每轮抽液',number(c.water)+' mL'));
    const packed=pack?W.packValue(i.id,i.variant?.content?.[1]||0):null;
    const vessel=i.waterTrade&&window.PSL.waterExample(i);
    const vesselLabel=vessel&&(!vessel.ml?'空容器估值':vessel.component?numberMl(vessel.ml)+' 单一成分示例':'满装'+W.waterLabel(vessel.grade)+'估值');
    const unit=i.id==='wine_bottle'&&(!wine||i.variant.key==='ferment')?prop('新瓶 / 重置瓶','12 ¢ / 15 ¢'):
      i.id==='wine_bottle'?prop('完工单位值 · 未计品质',price(i)):
      i.id==='nutrifruit_seed'&&i.variant.key==='base'?prop('解放前 / 解放后仍不育','40 ¢ / 4 ¢'):
      packed?prop('包装本身',number(packed.shell)+' ¢')+prop('按图示装量估值',number(packed.total)+' ¢'):vessel?prop(vesselLabel,number(W.quoteBill(vessel).value)+' ¢'):
      i.cellValue?(i.sampleCharge==null?'':prop('余电 '+number(i.sampleCharge)+' 点估值',number(W.cellPrice(i.id,i.sampleCharge).value)+' ¢'))+
        prop('空电至满电估值',i.cellValue[0]+'–'+W.cellPrice(i.id,f.charge).value+' ¢'):
      prop(i.price===0?'创建单位值':i.packedMaterial?'新件基础价 · 1 份':i.variant?.price!=null?'所选状态基础价':'单位基础价',price(i));
    const space=`<div><dt>外部占格</dt><dd>${shape(i)}</dd></div>`;
    const essentials=i.waterTrade||program||f.prints||f.harvest||i.cellValue?values.splice(0,2).join(''):
      f.storageGrid?values.shift()+(i.expandedGrid?prop('升级后内部',fieldValue('storageGrid',i.expandedGrid)):'')+space:'';
    const audio=i.tape?prop('原版署名',i.tape.artist)+prop('音轨时长（约）',window.PSL.tapeTime(i.tape.ms)):
      i.id==='cassette_player'?prop('仓库','6 × 6 · 存放')+prop('磁带','6 × 6 · 播放'):'';
    const retired=window.PSL.retiredValue(i);
    const packs=i.packedMaterial?prop('装量上限',i.packedMaterial.capacity+' 份'):'';
    const facts=`<dl class="ls-facts">${packs}${audio}${essentials}${f.storageGrid?'':space}${unit}${retired?prop(ratDead?'活鼠备货':otherAge?'其他阶段备货':'商人备货',retired):''}${values.join('')}</dl>${mask}
      <p class="ls-muted">${vessel?'创建值 0 ¢ 只指空容器的内容，容器底价另计。'+(vessel.ml?'以上为图示示例，外壳无磨损，按实际标签和装量走下方试算。':'按空壳举例，低液面可能与空图相同。'):
      f.vesselPrice>0?'创建值和容器底价分开列出。空壳与里面的物品另计。':
      retired?'0 ¢ 为物种创建值。商人会重设备货价，放进交易区再计供货商加价。实际成交还要看行情和议价。':
      i.cellValue?'原版创建单位值为 0 ¢，估值单独读取底值和余电。外观相同的电池也可能价钱不同。':
      packed?esc(packed.line)+'按完好初始物品估算，行情、额外特性和议价另计。':
      i.price===0?'创建单位值为 0 ¢，不能据此判断能否免费获得。是否交易及交付条件见这件物品的记录。':
      i.expandedGrid?'初始和升级后的内格分开计算。外框只表示设施本身的尺寸。':
      i.compactor?'机内能并排放两件 3 × 3 成品，散件也会占用这些格位。':
      i.packedMaterial?'装量会变。取出一份时，按整件当时的单位价值除以剩余份数取整数。':
      f.storageGrid?'内部格位按空仓核算。包装基础价不含内装物。':
      program?'数值按当前形状及初始等级计算，未计词条、邻接和议价。':
      i.id==='wine_bottle'?'完成发酵时重新定价。以上是单位基础值，实际成交还要看品质、陈化、行情和议价。':
      i.variant?.price!=null?'按所选外观对应的生成状态计，最终报价另算。':'按原版创建值列出，当前状态和成交价可能不同。'}</p>`;
    const fitting=i.fits&&!i.fits.every(k=>equipment.seen.has(k))?`<p>${program?'两款编程器都能改写它的词条，空槽也能写入。自有模组还要能放进目标机的装配区。':
      i.fits.length===14?'使用通用槽。装入后是否生效还要看模组状态与机器读取的属性。':'按槽位筛选，可放入 '+i.fits.map(itemLink).join('、')+'。'}</p>
      ${i.id==='alarm_module_transmitter'?'<p>只有警报系统查到了传输效果。密码解序器允许此类模组入槽，未查到它触发传输。</p>':''}`:'';
    const support=i.fits?.length===14?`<details class="ls-fold ls-more"><summary>通用槽支持的 14 种机型</summary>
      <p>${i.fits.map(itemLink).join('、')}。议价设备的常规来源待核。入槽和效果分别判断。</p></details>`:'';
    const inviteLinks=i.summons?.length?`<div class="ls-sign-sellers" data-invites>
      <p>这两位只选一位。黑市整数声望低于 1 时只会选拾荒客。首次预测后人选暂存，撤下再摆也不重抽。头像为随机外观示例。</p>
      ${i.summons.map(([pid,code])=>{
        const p=people.get(pid),r=p.offers[code],g=p.appearance.groups.find(group=>group.codes.includes(code));
        return `<a href="${url('person',pid)}#offer-${esc(code)}">
          ${window.PSL.portrait(g.example,p.name+' · 随机外观示例')}<span><strong>${esc(p.name)} · ${Object.keys(r.lines).length} 种货品 →</strong>${esc(r.brief)}</span></a>`;
      }).join('')}</div>`:'';
    const pairs=i.compactor?`<div data-compaction>${i.compactor.map(([a,b])=>`<p>${illustrated(a)}<span>→</span>${illustrated(b)}</p>`).join('')}</div>`:'';
    const caseVisit=data.opening.counts.includes(i.id)||i.id==='hacked_blank_keycard';
    const caseLine=caseVisit?`<p data-case-visit>${personLink('visit-caseEnjoyer')}　${i.id==='hacked_blank_keycard'?'已破解的空白卡属于工具，不计入初访条件。':'这件算 1 件。钥匙卡和物资箱合计满 2 件，从第 2 天起有机会引来他。回访才会收购。'}</p>`:'';
    if(caseVisit)extraRefs.push('StoreClientUniqueList.CountCaseEnjoyerItems','StoreClientManager.HandleCaseEnjoyerClient');
    const extra=pairs+inviteLinks+caseLine+packing+(fits.length?`<p>适用包装　${fits.map(([k])=>itemLink(k)).join('、')}</p>`:'')+
      fitting+tip(f.storageGrid?'收纳':i.id==='storage_coordinator'||i.id==='intake_hopper'?'设置':'消耗',i.compactor?'':d.input)+tip(i.generalSlot?'产出':program?'例子':'效果',d.output)+tip('限制',missing?'':d.limit)+
      (i.note?`<p class="ls-note">${esc(i.note)}</p>`:'')+(i.generalSlot?`<p>${esc(effects[i.id])}${i.boards.length===1?'本机的 4 × 4 装配区不支持标准扩建。':'初始装配区 7 × 5，可用 26 格。两次扩建后分别为 31 和 35 格。'}</p>`:'');
    const redLabel=i.id==='wine_yeast_red'?'<div class="ls-quick">'+window.PSL.pictureLink(viewOf('wine_bottle','red'))+'</div>':'';
    const rackCount=i.id==='wine_rack'?Number(i.variant?.key):0;
    const rack=rackCount?`<p data-rack>图示 ${rackCount} 个瓶位。若都是合格成品，原机供电工作一轮合计多增 ${W.ageWine({quality:0,count:rackCount}).total} ¢ 单位值。只算机器额外陈化，未减电费或计品质修正。</p>`:'';
    const how=wine?folders('当前酒瓶',`<p data-wine>${esc(wine.step)}</p><p class="ls-muted">重置后是空瓶，单位值 15 ¢。新建空瓶为 12 ¢。</p>`):
      folders(heading,rack+extra+redLabel);
    const tapeInfo=window.PSL.tapeSources(i).map(line=>'<p>'+esc(line)+'</p>').join('')+
      (i.tape?.rank===2?'<p>查看随机箱　'+Object.entries(data.tapeSupply.boxes).map(([key,id])=>ref('item',id,items.get(key).name)).join('、')+'</p>':'');
    const weekly=window.PSL.weeklySource(i);
    if(weekly)extraRefs.push(...data.weeklyStock.refs);
    const boxes=window.PSL.crateSources(i);
    if(boxes.length||crates[i.id])extraRefs.push(...window.PSL.topics.get('crates').refs);
    const boxSources=boxes.length?`<div class="ls-crate-origin" data-crate-sources><p>随机物资箱 · 幸运为 0 时的尝试</p>${boxes.map(k=>
      `<p>${itemLink(k)}（${esc(W.crateLabel(k,i.id))}） <a href="${url('topic','crates')}&amp;model=${k}&amp;target=${i.id}${i.variant?.key&&i.variant.key!=='base'&&data.randomOrders.models.includes(i.id)?'&amp;shape='+i.variant.key:''}#try">${k==='med_box'?'算入箱率':'算抽取'}</a></p>`).join('')}
      <p class="ls-muted">命中后还需要放得下。${boxes.includes('med_box')?'医疗箱可按放入顺序计算空间影响。':''}</p></div>`:'';
    const paths=window.PSL.offerPaths(wine?items.get(i.id):i);
    const book=manuals(i,extraRefs),card=orderCard(i,extraRefs),sign=signStock(i);
    if(paths.length||i.eventVessels)extraRefs.push(...i.offerRefs);
    const labelRoute=r=>`<p>${r.code==='scavGenericFoodSeller'?'正常序章第 5 天直接排入，另可用灯牌招来。<br>':''}<a href="${esc(window.PSL.offerURL(i,r))}">${esc(r.title)}</a>　${esc(r.line)}</p>`;
    function byVisit(p){
      if(!p.inventory)return labelRoute(p);
      const shared=paths.filter(v=>v.pid===p.pid&&v.inventory===p.inventory);
      if(p!==shared[0])return '';
      return `<p>${shared.map(v=>`<a href="${esc(window.PSL.offerURL(i,v))}">${esc(v.title)}</a>`).join('、')}　${esc(p.line)}</p>`;
    }
    const empties=paths.filter(r=>r.emptyStock);
    const routes=paths.length?`<div data-offer-paths>${paths.filter(r=>!r.emptyStock).map(byVisit).join('')}
      ${empties.length?folders('展示柜与事件买家出售的空容器 · '+empties.length+' 位',empties.map(labelRoute).join(''),true):''}
      ${(i.offerLimits||[]).map(g=>`<p>${esc(g)}</p>`).join('')}
      ${paths.some(r=>r.sale)?'<p class="ls-muted">出售的商品只列放货条件和尝试数量，实际摆上柜台还需要空间。</p>':''}</div>`:'';
    const presetOrigin=i.preset&&!routes?window.PSL.sources(i,true).replace(weekly,''):'';
    const weeklyLink=weekly?`<p data-weekly-source>${esc(weekly)}<a href="${url('person',data.weeklyStock.person)}#weekly-${i.id}">定位本周货单 →</a></p>`:'';
    const currentRoute=vessel?.ml?'以下列出容器和原装货的出处。图示是估价样本，卖家实际装量与标签见各自货单。':ratDead?'所选为死亡状态。下面的开局、捕获和商人记录指活体。':aquaculture?.route;
    const supply=i.tape?tapeInfo:i.preset?(presetOrigin?`<p>${esc(presetOrigin)}</p>`:'')+boxSources:`${currentRoute?`<p data-stage-route>${esc(currentRoute)}</p>`:''}${d.obtain?`<p>${esc(d.obtain)}</p>`:''}${materials.made||(i.madeBy.length?`<p>由 ${i.madeBy.map(itemLink).join('、')} 产出。具体条件见对应条目。</p>`:'')}
      ${boxSources}
      ${i.loot?'<p>在垃圾场的抽取表中，结果随机。</p>':''}
      ${hint}${alternate}${contract}
      ${!d.access&&!Object.values(sourced(i)).some(Boolean)?'<p>'+(status?.level==='内容范围限制'?'本站仅保留此项的基础记录，未收录详细来源。':'常规获取途径待核实。')+'</p>':''}`.trim();
    const doctor=data.jackson.stock[i.id];
    const noteDoctor=doctor&&(!/杰克逊|博士/.test(d.obtain||'')||i.preset);
    const stockCheck=doctor?`<p data-jackson-stock>${noteDoctor?'<strong>杰克逊博士</strong>　'+esc(W.jacksonRule(i.id))+' ':''}<a href="${url('topic','jackson-stock')}&amp;model=${encodeURIComponent(i.id)}#try">${doctor.lesson&&!doctor.regular?'查博士的教学赠品':'查博士货单和上架条件'} →</a></p>`:'';
    const eventWater=!i.preset&&i.eventVessels?`<p data-event-vessel><a href="mechanics.html?id=event-traffic&amp;event=water_treatment_breakdown#try">供水危机</a>时，${i.eventVessels.map(k=>esc(people.get(k).name)).join('、')}会尝试带来一只空的${esc(i.name)}。每轮只抽一位采购者，${i.eventVessels.length===2?'两种结果都带这种空瓶。':'这位占 50%。'}</p>`:'';
    const origin=wine?`<section class="ls-copy" data-source tabindex="-1"><h3>怎样得到这一瓶</h3><p>${esc(wine.obtain)}</p>
      <details class="ls-fold"><summary>查空瓶的来源与打印</summary><p>下列记录供应的是空瓶。成品需另行发酵。</p>${weeklyLink}${supply}${routes}</details></section>`:routes||supply||stockCheck||eventWater?`<section class="ls-copy" data-source tabindex="-1"><h3>${esc(i.preset?'获取线索':where||(twin?'同名实物':missing?'获取状态':'获取线索'))}</h3>${weeklyLink}${supply}${eventWater}${i.id.startsWith('card_')?'':card.html}${sourceSigns(paths)}${routes}${stockCheck}</section>`:'';
    const stock=i.preset?Object.keys(i.preset.sources||{}):i.vendors;
    const uncited=stock.filter(pid=>!paths.some(r=>r.pid===pid)&&!card.couriers?.includes(pid)&&!(weekly&&pid===data.weeklyStock.person));
    const records=uncited.length?folders((i.preset?'生成该预设的来访':'柜台记录')+' · '+uncited.length+' 组',
      `<p>${uncited.map(personLink).join('、')}。</p><p class="ls-muted">${i.preset?'按实际放货调用区分。赠品、首次介绍和常规库存可能不同。':'这些记录还包括顾客自带的物品、剧情物品和随机备货，不保证能买到。'}</p>`,!i.preset&&(Boolean(supply)||stock.length>4)):'';
    let exchange='';
    if(!i.preset&&(data.foodTrade.eligible.includes(i.id)||data.foodTrade.forms[i.id])){
      const variant=i.variant?.key||'base',r=W.foodTrade({model:i.id,variant});
      const link=url('topic','food-trade')+'&amp;model='+encodeURIComponent(i.id)+'&amp;view='+encodeURIComponent(variant)+'#try';
      exchange=`<p data-food-trade>${esc(r.allowed?'贫穷的拾荒客收这件食物。':r.reason)} <a href="${link}">查以物易物的三组报价 →</a></p>`;
      extraRefs.push(...window.PSL.topics.get('food-trade').refs);
    }
    const waterTrade=i.buyerStock?folders('带空容器的顾客会收哪种水？',`<ul class="ls-stock-lines" data-brought></ul><p class="ls-muted">这里只列普通容器装水后的水质要求。实际能付多少看当次钱包。空容器货单见获取线索。</p>`,true):
      i.waterKind?folders(i.waterKind==='spring'?'哪些顾客单独收泉水？':'哪些顾客按水配给验收？',
        `<p>${W.waterLeads(i.waterKind).map(p=>personLink(p.id)).join('、')}。</p><p class="ls-muted">${i.id==='liquid_luck'?'好运水带水配给类型，使用效果另算。':''}只列核到来访线索的专门验水分支，实际来访和预算另算。</p>`,i.waterKind==='ration'):'';
    const tradeState=data.trade.forms[i.id]&&i.variant?.key;
    const tradeQuery=tradeState&&tradeState!=='base'?'&view='+encodeURIComponent(tradeState):'';
    if(tradeState)extraRefs.push(...(i.id==='wine_bottle'?data.trade.wineRefs:data.trade.formRefs));
    const offers=W.tradeGoods.has(i.id)?W.shopOffers({item:i.id,variant:tradeState||'base',fill:packed?.count||0}):[];
    const leads=offers.filter(r=>status?.level!=='独立取得不适用'&&!twin&&!i.waterTrade&&r.code!=='merchant'&&!(i.waterKind&&r.special));
    const sale=leads.map(r=>(!wine&&(stock.includes(r.id)||who.includes(r.id))?esc(r.name):tradeState||packed||W.saleById.has(r.id)&&!people.get(r.id).market?checkedBuyer(i,r.id,r.name):ref('person',r.id,r.name))+(r.conditional?'（有条件）':'')+(!r.range[1]?'（初始预算为零）':''));
    const compare=relatedTopics.includes('market')?'':` <a href="${url('topic','market')}&amp;model=${encodeURIComponent(i.id)}${packed?'&amp;n='+packed.count:esc(tradeQuery)}#try" data-trade-link>按这件货查验货与预算 →</a>`;
    const shoppers=leads.length?folders(status&&['仅有线索','尚待研究','已查路径未启用'].includes(status.level)?'假如持有，哪些顾客能验收？':'哪些顾客有专门需求？',
      `<p>${sale.join('、')}。</p>
       <p class="ls-muted">${packed?.count?'包装和原装物都要通过检查。':tradeState?'按当前所选形态验货。':'按初始状态验货。'}${i.fields.capacity?'容器装入内容物后需要重新判断。':''}${(tradeState?W.tradeRoutes.some(r=>r.pending&&W.shopOffers({item:i.id,variant:tradeState,who:r.id})[0].accepted):i.shoppers.some(id=>people.get(id).pendingVisit))?'未计入入口待核的分支。':''}${offers.some(r=>r.code==='merchant')?'普通商人另按清仓折扣收购。':''}成交还看本次余额与重复购买限制。${compare}</p>`,leads.length>6):(tradeState||packed||i.tape||i.id==='aug_scanner')&&offers.some(r=>r.code==='merchant')?
      folders('当前形态谁收？',`<p>只有 ${checkedBuyer(i,'visit-merchant',window.PSL.personLabel(people.get('visit-merchant')))} 通过验货，成交另按清仓折扣算。${compare}</p>`):'';
    for(const r of leads)if(!i.shoppers.includes(r.id))extraRefs.push(data.purses[r.id].ref,'StoreClient.IsClientBuyingThisItem','StoreClient.IsClientRefusingItem');
    const contents=Object.keys(crates[i.id]?.goods||{});
    const mentioned=[twin?.[0],...book.seen,...card.seen,...storageNotes.seen,...equipment.seen,...materials.seen,...(i.compactor||[]).flat(),...i.madeBy,...i.crates,...contents,...(fish?.ids||[]),...(fish?.portions||[]),...Object.keys(processing||{}),...(pack?.allowed||[]),
      ...fits.map(([k])=>k),i.variant?.crop,i.variant?.module,...(i.fits||[]),i.variant?.content?.[0]];
    const player=i.id==='cassette_player';
    const main=i.related.filter(k=>!cropLinks.has(k)&&!mentioned.includes(k)&&!(player&&items.get(k).tape));
    const editions=i.tape?'<div tabindex="-1" data-editions>'+folders('同曲三个版本',window.PSL.tapeShelf(window.PSL.tapes.filter(t=>t.tape.no===i.tape.no).map(t=>t.id),i.id)+
      `<p class="ls-muted">同曲三版共用原画。${i.tape.no===2?'受损和损坏版比完好版长 20 秒。':'时长相同，各自对应独立音轨。'}三版都能播放。上层区的两位奢侈品买家只收完好版，受损和损坏版只查到普通商人清仓收购。表中是基础价，实际报价另计。</p>`)+'</div>':
      player?tapeIndex():'';
    const comparable=(i.peers||[]).filter(k=>(!mentioned.includes(k)||twin?.[0]===k&&twin[1]!=='base')&&!main.includes(k));
    const related=(title,ids)=>ids.length>8?folders(title+' · '+ids.length+' 件',`<div class="ls-pieces">${ids.map(illustrated).join('')}</div>`,true):links(title,ids,illustrated);
    const titles=new Set(relatedTopics.map(k=>window.PSL.topics.get(k).title));
    const quickAnswer=k=>titles.has(window.PSL.answers.get(k).question)?ref('answer',k,'速答 · '+window.PSL.answers.get(k).question):answerLink(k);
    const supplier=Object.keys(data.delivery).find(key=>[data.delivery[key].id,data.processing.phone[key].card,data.processing.phone[key].item].includes(i.id));
    const appliedTopic=k=>{
      const context=window.PSL.readingContext(k,i);
      if(context){
        const view=i.variant&&i.variant.key!=='base'?'&amp;view='+encodeURIComponent(i.variant.key):'';
        const target=context.part?'part-'+context.part:'try';
        return `<a href="${url('topic',k)}&amp;model=${esc(i.id)}${view}#${target}" data-reading-context="${esc(k)}">${esc(window.PSL.topics.get(k).title)}</a>`;
      }
      if(window.PSL.machineTrial(k,i)){
        const view=i.variant&&i.variant.key!=='base'?'&amp;view='+encodeURIComponent(i.variant.key):'';
        return `<a href="${url('topic',k)}&amp;model=${encodeURIComponent(i.id)}${view}#try" data-machine-trial="${esc(k)}">${esc(window.PSL.topics.get(k).title)}</a>`;
      }
      const waterTopic=k==='bottles'&&data.processing.bottles.some(z=>z.id===i.id)||k==='tap'&&i.waterVessel||
        k==='buyers'&&(vessel?.ml||i.waterKind);
      if(waterTopic){
        const grade=k==='buyers'?'&amp;grade='+(i.waterKind||vessel.grade):'';
        return `<a href="${url('topic',k)}&amp;model=${esc(i.id)}${grade}#try" data-water-trial="${k}">${esc(window.PSL.topics.get(k).title)}</a>`;
      }
      if(window.PSL.farmTrial(window.PSL.topics.get(k).lab,i)){
        const view=i.variant&&(fish||i.id==='rat'||i.variant.key!=='base')?'&amp;view='+encodeURIComponent(i.variant.key):'';
        return `<a href="${url('topic',k)}&amp;model=${esc(i.id)}${view}#try" data-farm-trial="${esc(k)}">${esc(window.PSL.topics.get(k).title)}</a>`;
      }
      if(supplier&&['phone','delivery'].includes(k))return `<a href="${url('topic',k)}&amp;supplier=${supplier}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      if(k==='certificate'||k==='promotion'){
        const current=data.processing.appraisal.ranks.findIndex(r=>r.certificateId===i.id);
        const guide=data.boardRanks.guides.indexOf(i.id);
        const rank=k==='certificate'?current:guide>=0?guide:Math.max(0,current-1);
        if(rank>=0&&(guide>=0||current>=0))return `<a href="${url('topic',k)}&amp;rank=${rank}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      }
      if(k==='water-bill')return `<a href="${url('topic',k)}&amp;model=${esc(i.id)}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      if(k==='shady-farmer')return `<a href="${url('topic',k)}&amp;model=${esc(i.id)}${i.variant?'&amp;view='+esc(i.variant.key):''}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      if(k==='landlord-vending')return `<a href="${url('topic',k)}&amp;choice=${i.id.startsWith('vending_fountain')?1:0}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      if(k==='lesson-water')return `<a href="${url('topic',k)}&amp;step=${i.id==='water_test_strip'?1:0}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      if(k==='food-trade'&&data.foodTrade.sets.some(([key])=>i.id===key))return `<a href="${url('topic',k)}&amp;reward=${data.foodTrade.sets.findIndex(([key])=>key===i.id)}#try">${esc(window.PSL.topics.get(k).title)}</a>`;
      const lit=i.id==='black_lamp'&&['2','3','1'].includes(i.variant?.key);
      const extra=['jackson-visit','jackson-night'].includes(k)&&data.jackson.bays.includes(i.id)?'model='+encodeURIComponent(i.id):
        k==='random-orders'&&W.factoryCode(i.id)?'model='+encodeURIComponent(i.id==='node_medium'?i.id:i.id+':'+(i.variant?.key||'base')):
        ['bulk-food','inspect-cargo','scalper','minor-goods','farmer-lot','ore-lot','chemist-lot','upper-lot','rare-lot','mentor-goods','household-lot','junk-machines','junk-tools','juan-food','thief-food','petty-visits','thief-visits'].includes(k)?'model='+encodeURIComponent(i.id):
        k==='crates'&&crates[i.id]?'model='+encodeURIComponent(i.id):
        k==='card-barter'&&data.barters.models.includes(i.id)?'model='+encodeURIComponent(i.id):
        k==='crate-stock'&&data.jackson.reserve.models.includes(i.id)?'model='+encodeURIComponent(i.id):
        k==='stockfish'&&[...data.retiredStock.species,...data.retiredStock.eggs].includes(i.id)?'model='+encodeURIComponent(i.id):
        k==='cellar'&&i.id==='wine_rack'?'model=wine_rack&count='+(rackCount||0):k==='supplier-stock'&&weekly?'model='+encodeURIComponent(i.id):['tape-player','tape-stock'].includes(k)&&i.tape?'model='+encodeURIComponent(i.id):k==='dark-lamp'&&lit?'view='+encodeURIComponent(i.variant.key):
        k==='invites'||k==='customer-flow'||k==='random-clients'?'model='+encodeURIComponent(i.id)+(lit?'&view='+encodeURIComponent(i.variant.key):''):
        k==='display-visits'&&data.displayVisit.goods.includes(i.id)?'model='+encodeURIComponent(i.id):
        k==='storage'&&i.fields.storageGrid?'model='+encodeURIComponent(i.id):
        k==='serpico-food'&&(data.stories.foods[i.id]||data.stories.mealForms[i.id])?'model='+encodeURIComponent(i.id)+tradeQuery:
          k==='module-fit'?(program?'module='+encodeURIComponent(i.id+':'+(i.variant?.key||'base')):'machine='+encodeURIComponent(i.id)):
        k==='package'&&packed?'model='+encodeURIComponent(i.id)+'&n='+packed.count:
        k==='market'&&W.tradeGoods.has(i.id)?'model='+encodeURIComponent(i.id)+(packed?'&n='+packed.count:tradeQuery):
        k==='water-looks'||k==='water-value'?'model='+encodeURIComponent(i.id)+((i.variant?.grade??i.sampleGrade)!=null?'&grade='+(i.variant?.grade??i.sampleGrade):'&view='+(i.variant?.key||'base')):
        k==='cell-value'?'model='+encodeURIComponent(i.id):'';
      return extra?`<a href="${url('topic',k)}&amp;${esc(extra)}#try"${program&&k==='module-fit'?' data-fit-link':k==='water-value'?' data-water-quote':k==='cell-value'?' data-cell-quote':''}>${esc(window.PSL.topics.get(k).title)}</a>`:topicLink(k);
    };
    const first=[],more=[],trials=[],otherStock=[];
    for(const k of relatedTopics){
      const link=appliedTopic(k);
      const generalLot=tradeQuery&&['inspect-cargo','minor-goods','farmer-lot','thief-food'].includes(k);
      const eggsOnly=k==='stockfish'&&data.retiredStock.eggs.includes(i.id)&&tradeState!=='fertilized';
      if(generalLot||eggsOnly||otherAge&&k==='stockfish'||ratDead&&k==='stockrats'||wine&&['supplier-stock','winemaker'].includes(k))otherStock.push(link);
      else if(focus.includes(k))first.push(link);
      else if(link.includes('#try"'))trials.push(link);
      else more.push(link);
    }
    const stack=(title,list,fold=false)=>!list.length?'':fold?
      `<details class="ls-links ls-stack ls-fold ls-reading-extra"><summary>${title} · ${list.length}</summary><div>${list.join('')}</div></details>`:
      `<section class="ls-links ls-stack"><h3>${title}</h3><div>${list.join('')}</div></section>`;
    const research=`${links('攻略与工具',i.tools,guideLink)}${stack('相关机制',first)}
      ${stack('按本件查表与试算',trials)}
      ${otherStock.length?`<details class="ls-links ls-stack ls-fold ls-reading-extra" data-other-stock><summary>同种物品的其他货单 · ${otherStock.length}</summary>
        <p class="ls-muted">${ratDead?'养鼠人带来活鼠。':otherAge?'养殖户供应的是其他生长阶段，备货年龄与当前图示不同。':wine?'以下记录只用来查空瓶。':data.retiredStock.eggs.includes(i.id)?'养殖户带来的是受精卵。以下货单不适用于未受精的鱼卵。':'这些货单只按品种查询，不能据此判断能买到当前大小。'}</p><div>${otherStock.join('')}</div></details>`:''}
      ${stack('延伸阅读',more,true)}${stack('相关问答',questions.map(quickAnswer),true)}
      <a class="ls-button ls-ask" href="${esc(viewURL(i).replace('items.html?id=','questions.html?item='))}">问问这件物品 →</a>`;
    const meta=`${i.text&&special!==i.text&&!special.includes(i.text)?`<details class="ls-fold"><summary>游戏内说明</summary><p>${esc(i.text)}</p></details>`:''}
      ${i.alias.length?`<p class="ls-muted ls-alias">也可搜　${esc(i.alias.join(' / '))}</p>`:''}
      ${tags.length?`<div class="ls-quick">${tags.map(tag=>`<button data-tag="${esc(tag)}">${esc(tag)}</button>`).join('')}</div>`:''}`;
    const notes=kitchen(i,extraRefs);
    const parcel=i.id==='luxury_supply_crate'?parcelChoice():'';
    const specific=parcel+(cropFacts||fishFacts)+how+book.html+(i.id.startsWith('card_')?card.html:'')+sign+support+equipment.html+materials.html+notes+storageNotes.html;
    const sales=exchange+waterTrade+shoppers+eventPrices(i,extraRefs);
    const sell=sales?`<div data-sale tabindex="-1">${sales}</div>`:'';
    const counter=records?`<div data-records tabindex="-1">${records}</div>`:'';
    const actions=[
      origin&&['source',i.accessKind==='委托人带来'?'谁带来的':where||(twin?'同名实物':missing||status?.level==='内容范围限制'?'获取状态':status?.level==='仅有线索'?'查线索':'怎么获得')],
      !origin&&records&&['records','柜台线索'],
      sell&&['sale',i.buyerStock?'买水顾客':exchange&&!shoppers?'以物易物':waterTrade||shoppers?'谁会收':'行情变化'],
      (i.manual||i.id==='tutorial_book'||i.id==='tutorial_page')&&['manual',i.manual?'手册页码':'教学页目录'],
      i.id.startsWith('card_')&&card.html&&['order-card','电话订货'],
      sign&&['sign-stock',i.summons?'可找货品':'邀请来客'],
      player&&['playlist','曲目表'],
      i.tape&&['editions','三个版本'],
      parcel&&['parcel','交付选择'],
      i.requests&&['orders','委托留货'],
      cropFacts&&['plant','种植和返种'],
      fishFacts&&['tank','成长和需水'],
      storageNotes.html&&['storage',storageNotes.label],
      equipment.html&&['equipment',equipment.label],
      materials.html&&['materials',materials.label],
      notes&&['kitchen',i.id==='fridge'?'可放物品':i.pantry&&(i.feeding||data.foodTrade.eligible.includes(i.id))?'送餐和冷藏':i.pantry?'冰箱放置':'送餐和喂鱼'],
      comparable.length?['peers','同类对照']:window.PSL.compareFamily(i)&&['pairs','同类对照'],
      jump&&['lab',jump]
    ].filter(Boolean);
    const jumps=actions.length?`<div class="ls-jumps">${actions.map(([key,label])=>`<button type="button" data-go="${key}">${label} ↓</button>`).join('')}</div>`:'';
    const permission={literacy:'需要识字 · 带「文盲」不能读，能读时不要求先买下。',visible:'「文盲」也能查看 · 不要求先拥有。',owned:'需要先拥有 · 「文盲」不影响使用。'}[i.paperAction];
    const summary=`<div class="ls-purpose">${special?`<p>${esc(special)}</p>`:''}
        ${permission?`<p class="ls-muted" data-paper-action>${permission}</p>`:''}
        ${i.corrected?tip('本站校订',i.corrected):''}
        ${jumps}
        ${!special&&!d.limit&&!d.obtain&&!program?'<p class="ls-muted" data-purpose-boundary>'+(i.textOmitted?'本条保留目录与交易资料，详细用途不在本站收录范围内。':'具体用途待核实。')+'</p>':''}</div>`;
    if(i.waterTrade)extraRefs.push(...window.PSL.topics.get('water-value').refs,'WaterHelper.UpdateContainerGoodType','WaterHelper.GetContainerPrice','WaterFeatureHelper.GetWaterPrice',
      'WaterHelper.GetContainerSalePrice','GameItem.ComposeItemValue','StoreClient.SetBudget','WaterFeatureHelper.IsLabelledHazardousWater','StoreClient.IsClientRefusingItem','StoreClientList.CreateMerchant','StoreClientList.CreateCluelessTouristBuyer',...Object.values(data.water.buyers).map(b=>b.ref));
    if(doctor)extraRefs.push(...window.PSL.topics.get('jackson-stock').refs);
    if(i.tape||player)extraRefs.push(...data.tapeRefs,...window.PSL.tapeEvidence(i));
    if(i.waterKind)extraRefs.push('GameItem.IsGameItemType',...W.willing(i.waterKind).map(p=>data.water.buyers[p.buyer].ref));
    if(i.cellValue)extraRefs.push('GameItem.GetComplexeItemValue','PowerHelper.GetPowerSourceItemValue','GameItem.GetNegociatedValue');
    if(i.fits)extraRefs.push('ContainerHelper.AllowOnlyTaggedItemsOr',...i.fits.map(k=>items.get(k).factory));
    if(i.generalSlot)extraRefs.push(...data.boardRefs,...data.machineRefs[i.id]);
    if(program)extraRefs.push('ModuleProgrammerHelper.CanProgram','ModuleHelper.GetAjustedQuality',...data.moduleRefs);
    return `<div class="ls-back"><a data-list href="items.html">← 返回列表</a><a href="${esc(viewURL(i))}" data-permalink>本条链接 ↗</a></div>
      ${preview(i,summary)}
      ${facts}${shapeSet}${specific}${requestList(i)}${origin}${counter}${sell}
      ${(program||i.waterTrade||i.cellValue)?lab(i):''}
      ${links('随机装填 · 已核对的普通商品',contents,k=>window.PSL.cratePicture(i.id,k))}${recycling}
      ${links('相关人物',who.filter(id=>!card.couriers?.includes(id)&&!window.PSL.displayCalls(i).some(x=>x.pid===id)),id=>personLink(id)+(contacts[id]?esc('（'+contacts[id]+'）'):''))}
      ${editions}${related('直接相关物品',main)}${compareItems(i,comparable)}
      ${research}
      ${meta}

      ${evidence([i.source,i.factory,...i.loc,...(i.compactor?['MaterialCompactorHelper.CreateTool','MaterialCompactorHelper.IsStoredByTool']:i.expandedGrid?['DirectoryUtils.CreateGridWindow','EmporiumEntry.UpgradeFixtureGrid']:f.storageGrid?['DirectoryUtils.CreateInventoryWindow']:[]),'Sprite #'+i.path,...(i.uniform?['RGBA #'+i.uniform,'GameItemElement.ResolveItemSprite']:[]),...(i.layers||[]).map(l=>'前景 #'+l.path),...(i.view?.refs||[]),...(data.overlays[i.overlay]?.refs||[]),...extraRefs,...(pack?[pack.ref,pack.rule,...data.packRefs]:[]),...fits.flatMap(([,record])=>[record.rule,record.ref]),...i.crates.map(k=>crates[k].ref),...(crates[i.id]?[crates[i.id].ref]:[]),...i.shoppers.flatMap(id=>people.get(id).refs),...(d.refs||[]),...i.vendors.flatMap(id=>people.get(id).refs),...(i.loot?['dumpingGroundTG']:[])],
      '名称、创建值与占格来自原版工厂、语言表和物品精灵。柜台记录按角色显示名汇总，详细方法见人物页。')}`;
  }
  let current;
  function handoverLabel(i){
    const r=window.PSL.offerPaths(i).find(t=>t.gift||t.exchange||t.install||t.settlement);
    if(!r)return '赠品';
    if(r.accept)return '免费接收';
    if(r.exchange)return '兑换';
    if(r.install)return '安装';
    if(r.gift)return r.code==='radioactiveWasteCustomer'?'委托报酬':'赠品';
    return '见详情';
  }
  function rowBody(i){
    const inside=$('sort').value==='storage'||$('tag').value==='storage';
    const tag=i.sampleCharge!=null?i.sampleCharge+' 点 · '+W.cellPrice(i.id,i.sampleCharge).pct+'%':
      i.sampleGrade!=null?data.water.bands[i.sampleGrade].name+' · 试算水样':
      i.preset?.label||(i.variant?.key&&i.variant.key!=='base'?i.variant.label:null);
    const display=$('origin').value==='handover'?handoverLabel(i):i.fields.vesselPrice>0?'壳 '+i.fields.vesselPrice+' ¢':i.sampleCharge!=null?W.cellPrice(i.id,i.sampleCharge).value+' ¢':i.cellValue?'满电 '+W.cellPrice(i.id,i.fields.charge).value+' ¢':window.PSL.retiredValue(i)?'按个体':i.price===0?'见详情':price(i);
    const origin=$('origin').value;
    const route=origin==='offers'||origin==='handover'?sourced(i)[origin]:'';
    const reason=['unknown','lead','separate','disabled','other'].includes(origin)?window.PSL.sourceReview(i).basis:'';
    const sub=route||reason||nameHint(i)||tag||(i.tape?i.tape.no+' · '+i.tape.artist+' · '+window.PSL.tapeTime(i.tape.ms):homonyms.has(i.name)?i.id:(i.detail?.access||i.en||i.id));
    return `${tile(i,44)}<span><strong>${esc(i.name)}</strong><small>${esc(sub)}</small></span>
      <span class="ls-cost">${inside?area(i)+' 格':display}<small>${inside?(storageArea(i)?'内 '+storageArea(i)+' 格':'—'):area(i)+' 格'}</small></span>`;
  }
  function drawDetail(id,keep) {
    const explicit=id!==null;
    root.classList.toggle('ls-open',explicit);
    const q=new URLSearchParams(location.search);
    current=explicit?viewOf(id,q.get('view'),window.PSL.viewOptions(q)):
      shown[0]&&viewOf(shown[0].lookup||shown[0].id,shown[0].variant?.key,{grade:shown[0].sampleGrade,charge:shown[0].sampleCharge});
    $('detail').hidden=!explicit&&!current;
    cursor=current?.id;
    $('detail').innerHTML=current?detail(current):explicit?empty('当前正式版图鉴没有这件物品。','<a data-list href="items.html">返回列表</a>'):'';
    const form=$('detail').querySelector('[data-lab]');
    if(keep?.fields&&form){
      for(const input of form.querySelectorAll('[name]'))if(input.name in keep.fields)input.value=keep.fields[input.name];
    }
    for(const summary of $('detail').querySelectorAll('details>summary'))if(keep?.expanded?.includes(summary.textContent))summary.parentNode.open=true;
    const stock=$('detail').querySelector('[data-intake]');
    if(stock){
      for(const input of stock.querySelectorAll('[name]'))if(keep?.fields&&input.name in keep.fields)input.value=keep.fields[input.name];
      renderInventory(Number(keep?.intake)||1);
    }
    for(const el of $('detail').querySelectorAll('[data-playlist] [name]'))el.value=keep?.fields?.[el.name]||'';
    renderTracks();
    showLab(form,current);
    const comparison=keep?.peer??q.get('pair');
    if(comparison)choosePeer(comparison);
    $('detail').scrollTop=keep?.top||0;
    if(keep)$(keep.focus)?.focus({preventScroll:true});
    document.title=(explicit&&current?current.name+' · ':'')+'物品图鉴 · 深空当铺工具站';
    for(const el of $('rows').querySelectorAll('[data-open]')){
      const on=el.dataset.open===cursor;
      if(on||el.hasAttribute('aria-current')){
        const row=on?current:shown.find(i=>i.id===el.dataset.open);
        if(row){el.innerHTML=rowBody(row);el.href=viewURL(row);}
      }
      if(on)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current');
    }
  }
  function catalogEmpty(hits,ok){
    const filters=['group','tag','origin'].filter(k=>$(k).value);
    const word=$('query').value.trim();
    const button=(k,n)=>{
      const label=k==='all'?'只保留搜索词':k==='query'?'清除搜索词':'去掉「'+$(k).selectedOptions[0].textContent+'」';
      return `<button type="button" data-relax="${k}">${esc(label)} · ${n} 件</button>`;
    };
    const choices=[];
    if(hits.length){
      for(const k of filters){
        const n=hits.filter(i=>ok(i,k)).length;
        if(n)choices.push(button(k,n));
      }
      if(word&&!choices.length)choices.push(button('all',hits.length));
    }else if(filters.length){
      const n=data.items.filter(i=>ok(i)).length;
      if(n)choices.push(button('query',n));
    }
    const title=hits.length?(word?'搜到 '+hits.length+' 件，但都不符合当前筛选。':'这些条件没有共同结果。'):
      '没找到匹配物品。可以换个别名，或把名称和状态分开写。';
    return empty(title,`<div class="ls-quick ls-recover">${choices.join('')}<button class="ls-button" data-clear>清空筛选</button></div>`);
  }
  function nameHint(i){
    if(!homonyms.has(i.name)||!W.tradeGoods.has(i.id))return '';
    const alias=i.alias.find(t=>/[\u3400-\u9fff]/.test(t)&&t!==i.name);
    const original=items.get(i.id);
    return [alias,original.shape[0].length+' × '+original.shape.length].filter(Boolean).join(' · ');
  }
  function render(keep) {
    const sort=$('sort').value, origin=$('origin').value;
    const hits=window.PSL.catalogFind($('query').value);
    const ok=(i,ignore)=>(
      (ignore==='group'||!$('group').value||i.group===$('group').value)&&
      (ignore==='tag'||!$('tag').value||($('tag').value==='storage'?storageArea(i)>0:i.tags.includes($('tag').value)))&&
      (ignore==='origin'||originMatches(i,origin)));
    const found=hits.filter(i=>ok(i));
    if(order[sort]) found.sort(order[sort]);
    else if($('group').value==='磁带'&&!$('query').value.trim())found.sort((a,b)=>a.tape.no-b.tape.no||a.tape.rank-b.tape.rank);
    const count=Math.ceil(found.length/nPerPage);
    page=Math.min(Math.max(1,page),count||1);
    shown=found.slice((page-1)*nPerPage,page*nPerPage);
    const inside=sort==='storage'||$('tag').value==='storage';
    $('row-label').textContent=inside?'占格 / 内部格位':origin==='handover'?'交付 / 占格':'基础价 / 占格';
    const events=$('query').value.trim().split(/\s+/).filter(t=>data.rumours.some(r=>r.name===t)||t==='医疗物资短缺');
    $('origin-note').textContent=[originNotes[origin],events.length?'按物品初始形态查'+(events.length>1?'同时受这些事件影响的':'行情受影响的')+'商品。单件示例见详情里的「行情变化」，事件买家另看验货。':''].filter(Boolean).join(' ');
    $('origin-note').hidden=!$('origin-note').textContent;
    $('matches').textContent=`找到 ${found.length} 件物品`;
    $('rows').innerHTML=shown.map(i=>`<a data-open="${esc(i.id)}" href="${viewURL(i)}">${rowBody(i)}</a>`).join('')||catalogEmpty(hits,ok);
    $('pager').innerHTML=count>1?`<button data-page="-1" ${page<=1?'disabled':''}>上一页</button>
      <label>第 <select id="page" aria-label="跳至第几页">${Array.from({length:count},(_,k)=>opt(k+1,k+1)).join('')}</select> / ${count} 页</label>
      <button data-page="1" ${page===count?'disabled':''}>下一页</button>`:'';
    if($('page'))$('page').value=page;
    for(const b of root.querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(b.dataset.group===$('group').value));
    drawDetail(selected(),keep);
  }
  function restore() {
    const prior=history.state?.atlas;
    for(const id of controls) $(id).value=prior?.[id]??'';
    if(!prior&&lookupPreset(selected()))$('query').value=selected();
    if(!prior&&!selected()){
      const event=new URLSearchParams(location.search).get('event');
      const name=data.rumours.find(x=>x.code===event)?.name;
      if(name)$('query').value=name;
    }
    page=prior?.page||1;
    render(history.state?.reading);
    if(prior)requestAnimationFrame(()=>scrollTo(0,prior.scroll));
  }
  function refresh(next=1,scroll=false) {
    page=next;
    history.replaceState({atlas:state()},'',location.pathname);
    render();
    if(scroll)$('matches').scrollIntoView({block:'start'});
  }
  function openDetail(href,reading){
    save();
    const depth=selected()?(history.state?.listDepth||0):0;
    const listDepth=depth?depth+1:selected()?0:1;
    history.pushState({atlas:state(),listDepth,reading},'',href);
    drawDetail(selected(),reading);
    if(compact.matches)scrollTo(0,0);
    else if($('detail').getBoundingClientRect().top>80)$('detail').scrollIntoView({block:'start'});
    $('detail').focus({preventScroll:true});
  }
  function followItem(link){
    if(link.tagName!=='A'||link.target||link.hasAttribute('download')||link.hasAttribute('data-permalink'))return false;
    const href=new URL(link.href);
    if(href.origin!==location.origin||href.pathname!==location.pathname||href.hash||!href.searchParams.has('id'))return false;
    const peer=link.closest('.ls-peer-list')&&$('peer-pick')?.value&&window.PSL.peerKey(current);
    openDetail(href.href,peer?{peer}:undefined);
    return true;
  }
  function adjust(focus,options){
    const keep={...keepDetail(),focus};
    if(options.view&&(options.view!==current.variant?.key||current.sampleGrade!=null)){
      delete keep.fields.charge;
      if(current.waterTrade){
        delete keep.fields.grade;delete keep.fields.ml;
      }
    }
    const next=viewOf(current.lookup,options.view||current.variant?.key,{turn:current.turn,flip:current.flip,mark:current.mark,grade:options.view?undefined:current.sampleGrade,charge:options.view?undefined:current.sampleCharge,...options});
    if(selected()===null){
      save();history.pushState({atlas:state(),listDepth:1,reading:keep},'',viewURL(next));
    }else history.replaceState({...history.state,atlas:state(),reading:keep},'',viewURL(next));
    drawDetail(next.lookup,keep);
  }
  const clear=()=>{for(const key of controls)$(key).value='';};
  root.addEventListener('click',event=>{
    const b=event.target.closest('button,a');
    if(!b||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
    const attr=b.dataset;
    if('tradeLink' in attr&&current?.waterTrade){
      // No typed values in the link. On an ordinary same-tab click pass only the day.
      const day=$('detail').querySelector('[data-lab=vessel] [name=day]').valueAsNumber;
      try{sessionStorage.setItem('ps-water-day',JSON.stringify({day,to:b.href,until:Date.now()+30000}));}
      catch{ /* The public item and grade still work when storage is disabled. */ }
    }
    if(attr.fillWater&&current?.waterTrade){
      const form=b.closest('[data-lab=vessel]'),example=window.PSL.waterExample(current);
      const volume=form.querySelector('[name=ml]'),grade=form.querySelector('[name=grade]');
      volume.value=attr.fillWater==='full'?current.fields.capacity/1000:attr.fillWater==='view'?example.ml:0;
      if(attr.fillWater!=='empty')grade.value=attr.fillWater==='full'?0:example.grade;
      showLab(form,current);
    }else if('clearTracks' in attr){
      for(const el of $('detail').querySelectorAll('[data-playlist] [name]'))el.value='';
      renderTracks();
      $('detail').querySelector('[name=track]').focus();
    }else if(attr.shelfPage){
      renderInventory(Number(attr.shelfPage));
      $('detail').querySelector('[data-intake-count]').scrollIntoView({block:'nearest'});
    }else if(attr.go||'applyCharge' in attr){
      if('applyCharge' in attr&&current?.cellValue){
        const charge=Number(attr.applyCharge);
        adjust('item-view',{view:W.cellPrice(current.id,charge).view,charge});
      }
      const section=$('detail').querySelector('[data-'+(attr.go||'equipment')+']');
      if(!section)return;
      const direct=section.querySelector(':scope > details:not([data-fish-yield])');
      if(direct&&!direct.matches('[data-deck-help]')&&attr.go!=='parcel')direct.open=true;
      section.focus({preventScroll:true});
      section.scrollIntoView({block:'start'});
    }else if(attr.open) {
      event.preventDefault();openDetail(b.href);
    } else if('list' in attr) {
      event.preventDefault();
      const depth=history.state?.listDepth;
      if(Number.isInteger(depth)&&depth>0&&depth<history.length)history.go(-depth);
      else{refresh(page);scrollTo(0,0);}
    } else if(b.id==='item-turn')adjust(b.id,{turn:(current.turn+1)%4});
    else if(attr.variant)adjust('item-view',{view:attr.variant});
    else if(b.id==='item-flip')adjust(b.id,{flip:!current.flip});
    else if(b.id==='item-default')adjust('item-turn',{turn:0,flip:false,view:'base',mark:'off'});
    else if(b.id==='item-prev'||b.id==='item-next'){
      const list=current.view.states;
      const next=(list.indexOf(current.variant)+(b.id==='item-prev'?-1:1)+list.length)%list.length;
      adjust(b.id,{view:list[next].key});
    } else if(attr.page) refresh(page+Number(attr.page),true);
    else if(attr.example){
      $('query').value=attr.example;
      $('query').focus();refresh();
    }else if(attr.relax){
      for(const k of attr.relax==='all'?['group','tag','origin']:[attr.relax])$(k).value='';
      refresh();$('query').focus({preventScroll:true});
    }else if(b.id==='reset'||'clear' in attr){clear();refresh();$('query').focus();}
    else if(attr.group){$('group').value=$('group').value===attr.group?'':attr.group;refresh();}
    else if(attr.tag){clear();$('tag').value=attr.tag;refresh();scrollTo(0,0);}
    else if(followItem(b))event.preventDefault();
    else if(b.tagName==='A')save();
  });
  $('query').addEventListener('input',()=>refresh());
  root.addEventListener('input',e=>{
    if(e.target.closest('[data-playlist]')){renderTracks();return;}
    if(e.target.closest('[data-intake]')){renderInventory();return;}
    const form=e.target.closest('[data-lab]');
    if(form)showLab(form,current);
  });
  root.addEventListener('change',e=>{
    if(e.target.id==='peer-pick')choosePeer(e.target.value);
    else if(e.target.id==='item-view')adjust(e.target.id,{view:e.target.value});
    else if(e.target.id==='item-overlay')adjust(e.target.id,{mark:e.target.value});
    else if(e.target.id==='page')refresh(Number(e.target.value),true);
    else if(controls.includes(e.target.id)&&e.target.id!=='query')refresh();
  });
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  window.addEventListener('popstate',restore);
  window.addEventListener('pagehide',save);
  restore();
})();
