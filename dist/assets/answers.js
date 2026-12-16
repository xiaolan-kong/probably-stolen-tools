'use strict';
// Local retrieval only. Keep raw queries out of feedback, navigation and persistent state.
(() => {
  if(!window.PSL||!window.PSWork)return;
  const L=window.PSL,W=window.PSWork;
  const {items,topics,answers,people,data,norm,number,corresponding,unique}=L;
  const {bands,buyers}=data.water;
  const tidy=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/−|－/g,'-').replace(/(\d)[,，、;；\s]+(?=[+\-]?\d)/gu,'$1|').replace(/[，。？、！；,?!;：:\s]/gu,'').replace(/﹪/g,'%');
  const digits='零一二三四五六七八九十';
  const count=s=>Number.isFinite(Number(s))?Number(s):s==='两'?2:digits.indexOf(s);
  const vocab=[...L.words].flatMap(([id,names])=>names.filter(n=>n.length>1).map(n=>[n,id])).sort(([a],[b])=>b.length-a.length);
  const byQuestion=new Map(data.faq.map(r=>[tidy(r.question),r]));
  for(const [id,title] of Object.entries(data.faqDirectory.titles))byQuestion.set(tidy(title),answers.get(id));
  const groups=data.faq.map(e=>({e,sets:e.cues.map(set=>set.map(tidy))}));
  const itemPrompts=['有什么用','占几格','基础价多少','哪里能获得'];
  const promptsFor=i=>restricted(i)?['占几格','基础价多少']:[...itemPrompts,...(i.fields.storageGrid?['内部几格']:[]),
    ...(i.fields.capacity?['容量']:[]),...(W.tradeGoods.has(i.id)||i.waterKind?['卖给谁']:[])];
  const restricted=i=>i.group==='装备与配件'||i.tags.some(t=>['枪械','近战装备','武器','弹药'].includes(t))||
    ['glass_shard','gun_part','printer_module_melee_batch','printer_module_cnc','ammo_press'].includes(i.id);
  function mentions(s){
    const used=[],found=[];
    for(const [name,id] of vocab){
      const start=s.indexOf(name),end=start+name.length;
      if(start<0||used.some(([lo,hi])=>lo<=start&&end<=hi&&(lo<start||end<hi)))continue;
      if(/^[a-z0-9]+$/.test(name)&&(/[a-z0-9]/.test(s[start-1]||'')||/[a-z0-9]/.test(s[end]||'')))continue;
      used.push([start,end]);
      if(!found.includes(id))found.push(id);
    }
    return found;
  }
  function closest(q){
    // Hints are not evidence. Require every alternative group before selecting a factual answer.
    const matches=[];
    for(const {e,sets} of groups){
      const hits=sets.map(set=>Math.max(0,...set.filter(t=>q.includes(t)).map(t=>t.length)));
      const score=hits.reduce((a,b)=>a+b,0);
      if(score&&hits.every(Boolean))matches.push([e,score]);
    }
    return {hits:matches.sort((a,b)=>b[1]-a[1]).map(([e])=>e)};
  }
  function base(id,extra={}){
    const e=answers.get(id),t=topics.get(e.topics[0]);
    const changed=!!(extra.question&&extra.question!==e.question);
    const dynamic=extra.initial||extra.blank;
    // A tailored calculation can have a different subject from the sample question.
    const additional={ 'program-start':'programmer','program-upgrade':'programmer','crate-scan':'crates' };
    const lab=e.lab||(dynamic&&additional[id])||null;
    let subject=e.subject,view=e.subjectView;
    const named=extra.items||e.items;
    if(subject.startsWith('item:')&&!named.includes(subject.slice(5)))subject='question';
    if(subject.startsWith('person:')&&extra.people&&!extra.people.includes(subject.slice(7)))subject='question';
    if(changed&&extra.items){
      subject='question';
      const m=extra.initial;
      if(m?.box)subject='item:'+m.box;
      if(m?.machine)subject='item:'+m.machine;
      if(m?.seed)subject='item:'+m.seed;
    }
    if(changed&&extra.people?.length===1&&extra.question.includes(people.get(extra.people[0]).name))subject='person:'+extra.people[0];
    if(e.subject!==subject)view=null;
    const result={type:'answer',id,question:e.question,answer:e.answer,notes:e.conditions,items:e.items,topics:e.help?[]:e.topics,
      refs:e.refs,guides:e.guides||[],people:e.people||[],related:e.more||[],examples:extra.items?[]:e.examples,
      lab,subject,subjectView:view,group:t.group,prefill:e.initial,...extra};
    if(e.visitCode&&result.subject===e.subject&&!result.face){result.face=e.face;result.visitCode=e.visitCode;}
    if(e.stockViews&&!extra.items)result.stockViews=e.stockViews;
    if(e.stockForms&&!result.stockForms)result.stockForms=e.stockForms;
    // A question about the visitor's own merchandise must retain the handoff state.
    const seller=result.visitor?.kind==='goods'&&people.get(result.visitor.id);
    if(!result.stockState&&(e.stockState||seller?.stockState))result.stockState=e.stockState||seller.stockState;
    if(e.filledWater&&!extra.items)result.filledWater=e.filledWater;
    if(!result.flow&&window.PSVisits.flowLabs.includes(result.lab))
      result.flow={lab:result.lab,...(result.initial||result.prefill)};
    if(!result.supply&&['supplyPlan','waterOdds'].includes(result.lab))
      result.supply={lab:result.lab,...(result.initial||result.prefill)};
    if(result.subject.startsWith('item:')&&result.subject!==e.subject)result.subjectView=extra.subjectView;
    return result;
  }
  function unknown(ids=[],related=[],reason=''){
    const exact=ids.length===1?ids[0]:null;
    const direct=exact?corresponding(data.faq,'items',exact):[];
    return {type:'unknown',question:'这条还没有核实',answer:reason||'已有资料不足以回答这个问题。可以补充物品全名、所在界面和实际看到的数值。',
      notes:['只查当前正式版原版规则。下面只给出已核实的查阅入口，不能当作这道题的答案。'],
      items:unique(ids),related:exact?unique(related.filter(k=>direct.includes(k))):unique(related),
      topics:exact?corresponding(data.articles,'items',exact):[]};
  }
  function ask(question,answer,prompts=[],related=[]){
    return {type:'clarify',question,answer,prompts,related};
  }
  function itemResult(i,kind='overview'){
    const {name,id,fields:f}=i;
    const water=i.waterTrade?L.waterExample(i):null;
    if(kind==='market'){
      if(i.waterKind){
        const grade=i.waterKind,result=selling(grade,null,'');
        if(i.id==='liquid_luck'){
          result.question='好运水哪些顾客肯收？';
          result.answer='好运水按水配给判断。共有 '+W.willing('ration').length+' 个水客分支通过这项验收，其中 '+W.waterLeads('ration').length+' 个有来访线索。仍要核对本次来访条件和剩余预算。';
          result.notes=['它和配给包的用法不同，不能按普通水瓶分装。'];
          result.refs=unique([...result.refs,...i.detail.refs]);result.guides=[];
          result.notes.push('另有普通游客、普通商人可通过这件商品的初始验货。');
        }
        return {...result,items:[i.id],visual:i,subject:'item:'+id};
      }
      if(water?.ml){
        const result=selling(water.grade,null,'');
        if(water.component)result.notes=['只按图示单一成分举例。实际验货看标签，不能按颜色推断。',...result.notes];
        return {...result,items:[id],visual:i,subject:'item:'+id};
      }
      if(i.variant?.content&&data.processing.packages[id]){
        const r=W.packValue(id,i.variant.content[1]);
        return {type:'item',question:L.viewName(i)+' · 卖给谁？',answer:r.check,item:id,items:[id,r.unit.id],visual:i,subject:'item:'+id,
          notes:['按原装内容物和包装本身逐项验货，不包括上锁、替换内容和其他特性。实际到店、出价和预算另查。'],
          people:r.leads.map(p=>p.id),topics:['package','market'],refs:unique([r.pack.ref,r.pack.rule,...data.packRefs,...r.leads.flatMap(p=>p.refs)])};
      }
      const result=marketResult(i);
      return i.preset?{...result,visual:i,subject:'item:'+id}:result;
    }
    const refs=[i.source,i.factory,...i.loc,...(i.detail?.refs||[]),...(i.view?.refs||[])];
    const named=L.viewName(i);
    const content=i.variant?.content;
    const loaded=content&&data.processing.packages[id]?W.packValue(id,content[1]):null;
    if(loaded)refs.push(loaded.pack.ref,loaded.pack.rule,...data.packRefs,loaded.unit.factory);
    const state=water?.ml?`按图示 ${number(water.ml)} mL ${W.waterLabel(water.grade)}，完好外壳估值 ${number(W.quoteBill(water).value)} ¢。`:i.preset?.detail||(content?'内装'+items.get(content[0]).name+' × '+content[1]+'。':'');
    const touch={type:'item',item:id,...(i.tape?{tune:{no:i.tape.no,rank:i.tape.rank}}:{}),items:[id],visual:i,subject:'item:'+id,people:['overview','obtain'].includes(kind)?(i.preset?Object.keys(i.preset.sources||{}):i.vendors):[],group:i.group,guides:i.tools||[],
      topics:corresponding(data.articles,'items',id),related:corresponding(data.faq,'items',id)};
    const card=(q,a,notes=[])=>({...touch,question:named+' · '+q,answer:a,notes:state&&!a.includes(state)?[state,...notes]:notes,refs:unique(refs),
      prompts:promptsFor(i).map(p=>(i.preset?L.viewName(i):name)+p).filter(p=>!p.endsWith(q))});
    const wine=L.wineState(i);
    if(id==='wine_bottle'){
      refs.push(...data.trade.wineRefs);
      if(wine)touch.people=[];
    }
    const price=()=>id==='wine_bottle'&&(!wine||i.variant.key==='ferment')?'新建瓶 12 ¢，用完重置的瓶 15 ¢。完工时重新计价':
      id==='wine_bottle'?'完工单位值 '+L.price(i)+'，未计品质和陈化':
      id==='nutrifruit_seed'&&i.variant?.key!=='modified'?'解放前 40 ¢，解放后仍不育 4 ¢，可育 8 ¢':
      i.price==null?'基础价待核实':i.waterTrade?'创建单位基础价 '+L.price(i)+'，容器底价 '+f.vesselPrice+' ¢，液体体积基值每升 40 ¢':
      i.cellValue?'创建单位基础价 '+L.price(i)+'，空电底值 '+i.cellValue[0]+' ¢，满电估值 '+number(W.cellPrice(id,f.charge).value)+' ¢':
      (i.variant?.price!=null?'所选状态的单位基础价 ':'单位基础价 ')+L.price(i)+
      (L.retiredValue(i)?'。商人备货另设价格，'+L.retiredValue(i)+'，交易区加价另算'+(i.variant&&!L.offerPaths(i).some(p=>p.sale)?'。商人没有按当前所选形态供货':''):'');
    if(i.waterTrade)refs.push('WaterFeatureHelper.GetWaterPrice','WaterHelper.GetContainerSalePrice','GameItem.ComposeItemValue');
    if(i.tape)refs.push(...data.tapeRefs,...L.tapeEvidence(i));
    if(i.cellValue)refs.push('PowerHelper.GetPowerSourceItemValue','GameItem.GetComplexeItemValue');
    const basic=()=>state+(loaded?'包装本身 '+loaded.shell+' ¢，按图示装量合计 '+loaded.total+' ¢':price())+'，外框和占格为 '+L.size(i)+'。';
    const missing=msg=>({...unknown([id],touch.related,name+'的'+msg+'还没有可靠结论。'),visual:i});
    if(kind==='price'&&water?.ml)return card('按图示估值',state,['按图示配比的水质和完好外壳估算，实际交易以当前水质标签、装量和外壳为准。']);
    if(kind==='price'&&loaded)return card('按图示装量估值',loaded.title+'。'+loaded.line,
      ['按完好初始物品估算，不计额外特性、行情和议价。']);
    if(kind==='price'&&data.processing.packages[id]){
      const r=W.packValue(id,data.processing.packages[id].count);
      refs.push(...data.packRefs,r.pack.ref,r.pack.rule,r.unit.factory);
      return card('空包装和满装估值','空包装 '+r.shell+' ¢，装满 '+r.count+' 份'+r.unit.name+'时合计 '+r.total+' ¢。',
        [r.line,'请按实际件数计算。这里未计行情、特性和议价。']);
    }
    if(kind==='price')return i.price==null?missing('单位基础价'):card('基础价多少',price()+'。',['这是创建时的单位基础值。实际成交还受状态、数量、内容物、市场与顾客影响。']);
    if(kind==='shape')return card('占几格',name+(i.variant?.key&&i.variant.key!=='base'?'所选外形为 ':'的基础外框为 ')+i.shape[0].length+' × '+i.shape.length+'，实际占 '+L.area(i)+' 格。',
      [i.variants.length?'另有 '+i.variants.length+' 种外形，详情中可逐一核对。':'按图鉴中实心方格计数。']);
    if(kind==='overview')return card('图鉴',basic(),restricted(i)?[]:[L.useOf(i),L.sources(i)].filter(Boolean));
    if(restricted(i))return missing('扩展问答');
    if(kind==='obtain'){
      if(L.crateSources(i).length)refs.push(...topics.get('crates').refs);
      if(i.preset){
        refs.push(...Object.values(i.preset.sources||{}).flat(),...touch.people.flatMap(k=>people.get(k).refs));
        return card('哪里能获得',L.sources(i));
      }
      const text=L.sources(i);
      refs.push(...i.crates.map(k=>data.processing.crates[k].ref),...[...i.vendors,...i.buyerStock||[]].flatMap(k=>people.get(k).refs),...i.madeBy.map(k=>items.get(k).source),...(i.loot?['dumpingGroundTG']:[]));
      return text?card('哪里能获得',text):i.detail?.access?unknown([id],touch.related,i.detail.limit):missing('获取途径');
    }
    if(kind==='use'){
      if(wine)return card('有什么用',wine.use,[wine.step]);
      const use=L.useOf(i);
      return use?card('有什么用',use,[i.detail?.input,i.detail?.output,i.detail?.limit,i.note].filter(Boolean)):missing('具体用途');
    }
    if(kind==='materials'&&f.requires)return card('每批材料',L.fieldValue('requires',f.requires)+'。',['生产 '+L.fieldValue('prints',f.prints)+' × '+f.copies+'。']);
    if((kind==='capacity'||kind==='inside')&&f.storageGrid){
      refs.push(i.id==='hypertech_bay'?i.factory:i.id==='tutorial_book'?'DirectoryUtils.CreateBookWindow':
        i.expandedGrid?'DirectoryUtils.CreateGridWindow':'DirectoryUtils.CreateInventoryWindow');
      if(i.expandedGrid)refs.push('EmporiumEntry.UpgradeFixtureGrid');
      return card('内部几格',name+(i.expandedGrid?'初始':'')+'内部为 '+L.fieldValue('storageGrid',f.storageGrid)+'。'+
        (i.expandedGrid?'升级后 '+L.fieldValue('storageGrid',i.expandedGrid)+'，增加 70 格。':'')+'外部占 '+L.area(i)+' 格。',
        [i.id==='tutorial_book'?'只收教学页，每张 2 × 2，排满 25 张。':f.storageGrid[3]?'单件必须在同一页内放下，不能跨页。':
          '按空网格计算。实际能放的东西还受形状、归属和容器种类限制。']);
    }
    if(kind==='capacity'&&f.capacity!=null)return card('容量',name+'能装 '+L.fieldValue('capacity',f.capacity)+'。',['容量为满瓶上限，当前余量还要扣掉已有内容物。']);
    if(kind==='energy'&&f.energy!=null)return card('耗电',name+'的基础耗电为 '+f.energy+'。',['实际耗电还要核对当前模组、升级与运转状态。']);
    if(kind==='harvest'&&f.harvest){
      const crop=data.processing.crops[i.id];
      refs.push(...topics.get('harvest').refs);
      return card('收获物',L.fieldValue('harvest',f.harvest)+(f.requiresModule?'，每个专用模组一支。':'，初始特性下收获基数为 '+crop.yieldBase+'。'),[L.useOf(i),'质量、专用模组和采收健康可能改变结果。']);
    }
    if(kind==='calories'&&f.calories!=null)return card('热量',L.fieldValue('calories',f.calories)+' kcal。');
    if(kind==='charge'&&f.charge!=null)return card('储电上限',number(f.charge)+'。',[L.useOf(i)].filter(Boolean));
    return missing('这项数值');
  }
  function itemIntent(q){
    if(/(几格|多少格|尺寸|占格|多大格|形状|几乘几|格子|size|footprint)/.test(q))return 'shape';
    if(/(值多少|卖多少[钱¢]|多少钱|基础价|单价|什么价|价格|底价|值几|贵不贵|price|value)/.test(q))return 'price';
    if(/(容量|装多少|多少升|多少毫升|几升|几毫升|多大瓶|capacity)/.test(q))return 'capacity';
    if(/(热量|卡路里|大卡|kcal)/.test(q))return 'calories';
    if(/(耗电|几[度点格]电|用多少电|电耗|能耗|powerusage)/.test(q))return 'energy';
    if(/(电量上限|储电|充满多少)/.test(q))return 'charge';
    if(/(收获什么|收获量|种出什么|长出什么)/.test(q))return 'harvest';
    if(/(材料清单|配方|要什么材料|需要.*耗材)/.test(q))return 'materials';
    if(/(在哪|哪[里儿]?买|怎么(?:才|能|才能|可以)?(?:拿|得|获取|获得|弄|找|买到|刷到)|谁卖|谁有|入手|掉落|出处|出自|哪里有|哪里找|刷出|来源|哪来|获取|哪[里儿]能|哪[里儿]得到|哪[里儿]出|哪里搞|哪里弄|哪里来|哪儿来|哪[里儿]拿|从哪[里儿]?(?:得|找|买|拿|搞)|where|howtoget)/.test(q))return 'obtain';
    if(/(干嘛|干啥|做什么|干什么|有啥用|有什么用|有何用|用途|作用|怎么用|能干|是什么|用在哪|用来|用处|是啥|介绍|whatdoes|howtouse)/.test(q))return 'use';
    return '';
  }

  const aliases=[
    ['普通买水居民','普通居民','普通星际客','普通水客','普通买水的','买水居民','普通顾客'],
    ['囤水者','囤水客','囤水的','囤水人','囤水商','囤水佬','囤水党'],
    ['企业采购代表','企业代表','采购代表'],['恐慌采购者','恐慌客'],['寻水拾荒客','寻水者'],
    ['老拾荒客'],['面色惨白的拾荒客','惨白的拾荒客'],['烦躁的工程师','工程师'],['口渴的星际客'],['患病的拾荒客']
  ];
  const persons=['waterSpace2','waterStockpiler','corporateBuyer','panicBuyer','scavWaterShopper','OldScav1','scavBlood','annoyedEngineer','thirstySpacer','scavWaterMinor'];
  const waterNames=data.people.filter(p=>p.buyer).flatMap(p=>
    unique([tidy(p.name),...(aliases[persons.indexOf(p.buyer)]||[])]).map(name=>[name,p]));
  waterNames.sort(([a],[b])=>b.length-a.length);
  function waterPeople(q){
    const result=[];
    let rest=q.replace(/空间站工程师/g,' ');
    for(const [name,p] of waterNames)if(rest.includes(name)){
      if(!result.includes(p))result.push(p);
      rest=rest.replaceAll(name,' ');
    }
    return result;
  }
  const gradeAliases=[['纯水','纯净水','百分百的水','百分之百的水','纯的水','purewater'],['优质水','高品质水','优等水'],['基础水','普通水','基本水'],['幽灵水','鬼水'],['铁锈水','锈水'],['沟渠水','沟水','下水道水']];
  // Only interpret percentages next to actual water quality. Machine bonuses and prices are different quantities.
  function waterReadings(q){
    if(!/水|纯度|净化到|%谁收/.test(q)||/泉水|水配给|配给水|配给包|净水器|集水器|水培|养殖|金属|矿石|酒精|原液|药剂|水产|售水机|水管/.test(q))return [];
    const values=[];
    // Keep a comparison together, including two readings joined by punctuation or a conjunction.
    for(const m of q.matchAll(/[+-]?\d+(?:\.\d+)?%?(?:(?:和|与|跟|对比|还是|或|比|以及|\||(?<=%))[-+]?\d+(?:\.\d+)?%?)*/g)){
      const left=q.slice(0,m.index),right=q.slice(m.index+m[0].length);
      if(!m[0].endsWith('%')&&/^(?:升|毫升|微升|[lm]|桶|瓶|个|份|元|天|点|块|¢)/.test(right))continue;
      if(/(?:水价|折价|加价|卖价|折扣|概率|掉率|效率|性能|质量|加成|吸引力|溢价)(?:是|有|为|=)?$/.test(left))continue;
      if(/(?:水质|纯度|净化到|水)(?:是|到|有|只有|为|达到|才|达|=)?$/.test(left)||
          /^(?:的?(?:纯净|纯|优质|基础|幽灵|铁锈|沟渠)?水|纯度)/.test(right)||
          m[0].endsWith('%')&&/^(?:谁收|谁买|谁要|算什么水|属于什么水)/.test(right))
        values.push(...m[0].match(/[+-]?\d+(?:\.\d+)?/g));
    }
    return values;
  }
  const waterBand=s=>W.band(Math.round(Number(s)*100));
  const gradeIn=q=>{
    if(/瓶装泉水|泉水/.test(q))return 'spring';
    if(/水配给|配给水|配给包/.test(q))return 'ration';
    const [measurement]=waterReadings(q);
    if(measurement!=null)return waterBand(measurement);
    return gradeAliases.findIndex(list=>list.some(s=>q.includes(s)));
  };
  function plainWaterOffers(g){
    const input=Number.isInteger(g)?{item:'water_jug',grade:g}:{item:g==='spring'?'bottled_water_premium':'water_ration'};
    return W.shopOffers(input).filter(r=>!r.special);
  }
  function otherWaterCustomers(g){
    return '普通商品还可查'+plainWaterOffers(g).map(r=>r.code==='cluelessTouristBuyer'?'普通游客':r.name+(r.code==='merchant'?'（清仓折扣）':'')).join('、')+'。';
  }
  function namedWater(q,p,prior){
    const r=W.tradeById.get(p.id);
    const s=waterReadings(q);
    if(s.some(x=>+x<0||+x>100||(x.split('.')[1]?.length||0)>2))
      return ask('请核对水质数值','纯度应在 0 到 100 之间，最多两位小数。',[],['water-grade']);
    const values=s.length?s.map(x=>{const g=waterBand(x);return g<0?6:g;}):
      [...gradeAliases,['未知的水','未知水']].flatMap((names,g)=>names.some(t=>q.includes(t))?[g]:[]);
    const vessel=mentions(norm(q)).find(k=>items.get(k).waterTrade);
    const item=vessel||((prior?.id===p.id&&items.get(prior.item)?.waterTrade)?prior.item:'water_jug');
    const test=grade=>W.shopOffers({item,grade,who:p.id})[0];
    const accepted=Array.from({length:7},(_,n)=>n).filter(g=>test(g).accepted);
    const tourist=r.rule.code==='cluelessTouristBuyer',merchant=r.rule.code==='merchant';
    const answer=values.length?values.map((g,n)=>{
      const row=test(g);
      const name=(s.length?Number(s[n]).toFixed(2)+'% · ':'')+W.waterLabel(g);
      return name+(row.accepted?'可通过验货。':'不收，'+row.reason+'。');
    }).join(''):tourist?'只收纯水、优质水和基础水，标示或揭示后的水质低于 98% 就会拒收。':
      merchant?'空容器、六档水和“未知的水”都能过基础验货。按清仓价计算。':
      accepted.length?'收'+accepted.map(W.waterLabel).join('、')+'。':'这条收购分支不收普通容器里的水。';
    const grade=values[0]??accepted[0]??2;
    const first=test(grade);
    const notes=[tourist?'空容器不收。未揭示看标签，揭示后看实际纯度，门槛为 98%。':merchant?'普通商人按清仓价，不接受店铺零售加价。':'',
      !vessel?'下方用水桶举例，21 种已核容器都按当前水质判断。':'',
      '初始预算为 '+moneyRange(first.range)+'。成交还要看特性和余额。'].filter(Boolean);
    const name=tourist?'普通游客':r.name;
    return base('demand',{subject:'person:'+p.id,question:name+'收什么水？',answer:name+'，'+answer,
      notes,items:vessel?[vessel]:[],people:[p.id],initial:{item,who:p.id,grade},topics:['market','buyers','water-value'],
      refs:unique([...p.refs,...topics.get('buyers').refs]),related:['pure','water-grade','refusal'],prompts:['预算多少','什么时候来','收什么'],
      visitor:{id:p.id,kind:'check',item,grade}});
  }
  function selling(g,p,q,targets=[]){
    const code=g==='spring'?'spring':g==='ration'?'ration':'pure';
    if(g===-1&&!p)return ask('先确认卖的是哪种水','普通容器按水档验货，瓶装泉水、密封配给包另有条件。可以选一种继续。',[
      '纯水谁收','优质水卖给谁','基础水谁要','谁要幽灵水','瓶装泉水卖给谁','水配给包谁收']);
    if(g===-1){
      const b=buyers[p.buyer];
      return base(code,{subject:'person:'+p.id,question:p.name+'收什么水？',answer:'普通容器验收'+b.grades.map(k=>bands[k].name).join('、')+'。',
        notes:[p.summary,'瓶装泉水'+(b.spring?'可验收':'没有专门接收项')+'，水配给包'+(b.ration?'可验收':'没有专门接收项')+'。'].filter(Boolean),people:[p.id],refs:[b.ref],initial:{grade:b.grades[0]}});
    }
    const list=W.waterLeads(g),raw=W.willing(g),name=typeof g==='number'?W.waterLabel(g):g==='spring'?'瓶装泉水':'密封水配给包';
    const initial={grade:g},ok=list.filter(p=>buyers[p.buyer].max>0),zero=list.filter(p=>buyers[p.buyer].max===0);
    if(targets.length>1){
      return base(code,{question:'哪些人能验收'+name+'？',
        answer:targets.map(t=>t.name+(raw.includes(t)?buyers[t.buyer].max?'能验收':'能验收但初始预算为零':'不接收')+(t.pendingVisit?'（来访入口待核）':'')).join('，')+'。',
        notes:targets.map(t=>t.summary).filter(Boolean),people:targets.map(t=>t.id),refs:targets.map(t=>buyers[t.buyer].ref),initial});
    }
    if(p){
      const b=buyers[p.buyer],accept=raw.some(x=>x.id===p.id);
      const alternatives=ok.filter(t=>t!==p);
      if(/只收|只买/.test(q)&&typeof g==='number'){
        const labels=b.grades.map(k=>bands[k].name);
        return base(code,{subject:'person:'+p.id,question:p.name+'只收'+name+'吗？',
          answer:(accept&&labels.length===1?'是。':'不是。')+p.name+'的普通容器验收档位为'+labels.join('、')+'。',
          notes:[p.summary].filter(Boolean),initial,people:[p.id],refs:[b.ref]});
      }
      if(/只有|只能|唯一|只卖|除了|以外|还有谁|别的人|别的顾客/.test(q)&&alternatives.length){
        const lead=accept?'还可以找':'这位来客不收，可以找';
        return base(code,{question:name+'还可以卖给谁？',answer:lead+alternatives.map(t=>t.name).join('、')+'。',
          notes:[p.summary,'按初始预算可能大于零的分支列出，具体还要看事件及当次余额。'].filter(Boolean),
          people:unique([p.id,...list.map(t=>t.id)]),refs:unique([b.ref,...list.map(t=>buyers[t.buyer].ref)]),initial});
      }
      const money=p.pendingVisit?'来访入口待核，只能确认验货规则。':!b.max?'这个分支的初始预算为零。':'成交还要看本次预算、货物状态和来访条件。';
      return base(code,{subject:'person:'+p.id,question:p.name+'收'+name+'吗？',
        answer:(accept?'这个分支可以验收'+name+'。':'这个分支不接收'+name+'。')+money,
        notes:[p.summary,'普通容器可接收'+b.grades.map(k=>bands[k].name).join('、')+'。',!accept&&ok.length?'可换 '+ok.map(r=>r.name).join('、')+'。':''].filter(Boolean),
        people:unique([p.id,...list.map(r=>r.id)]),refs:unique([b.ref,...list.map(r=>buyers[r.buyer].ref)]),initial});
    }
    const count='核对了 '+Object.keys(buyers).length+' 个验水分支，'+(raw.length!==list.length?
      raw.length+' 个能验收，剔除 '+(raw.length-list.length)+' 个入口待核的分支后，'+list.length+' 个有来访线索，其中 ':list.length+' 个能收，其中 ')+ok.length+' 个初始预算可能大于零。';
    const conditions=typeof g==='number'&&g!==0?
      [zero.length?zero.map(x=>x.name).join('、')+'初始预算为零。':'','普通容器按当前水档核对，瓶装泉水和配给包另判。'].filter(Boolean):answers.get(code).conditions;
    const override=g===0?/都收|随便|任何人|人人|所有人|谁都/.test(q)?'并非人人都收。'+answers.get('pure').answer:answers.get('pure').answer:
      !ok.length?'已核对的 14 个分支里，没有明确接收'+name+'的水客。':
      typeof g==='number'?('可找'+ok.map(x=>x.name).join('、')+'。'):answers.get(code).answer;
    const extra=plainWaterOffers(g).map(r=>r.id);
    const howMany=/多少(?:个|人|种|位|条)|几个|几位|几种|几条/.test(q);
    return base(code,{question:name+'卖给谁？',answer:(howMany?name+'在专门验水表中有 '+list.length+' 条有来访线索的分支能收，其中 '+ok.length+' 条初始预算可能大于零。':'')+override+(typeof g==='number'?otherWaterCustomers(g):''),notes:[count,...conditions],
      initial,people:unique([...list.map(p=>p.id),...extra]),refs:unique([...topics.get('buyers').refs,...list.map(p=>buyers[p.buyer].ref),...extra.map(id=>data.purses[id].ref)]),
      related:['ordinary','showcase','return','spring','ration','fountain'].filter(id=>id!==code)});
  }
  function stats(q){
    const read=k=>{const s=q.match(new RegExp(k+'(?:加成|加|是|为|=)?([+-]?\\d+(?:\\.\\d+)?)'));return s?Number(s[1]):null;};
    return {performance:read('性能'),quality:read('质量'),efficiency:read('效率'),supply:read('(?:电量|电力|供电)')};
  }
  function waterParams(q){
    const v=stats(q);
    const volume=q.match(/(\d+(?:\.\d+)?)(ml|毫升|升|l)/);
    if(volume)v.ml=Math.round(Number(volume[1])*(/^(l|升)$/.test(volume[2])?1000:1)*1e6)/1e6;
    const exact=q.match(/(?:杂质|非水)(?:有|为|=)?(\d+)(?:μl|µl|ul|微升)/);
    if(exact)v.impurity=Number(exact[1]);
    const washed=q.replace(/(?:质量|效率|性能|上限|面板|供电)(?:加成|加|是|为|=)?[+-]?\d+(?:\.\d+)?%?/g,' ');
    const unlabelled=washed.replace(/(?:净到|达到|上到|一晚到|提到|能到|做到|净化到|变成|升到|目标|到达|为什么只有|最高)\d+(?:\.\d+)?%/g,'');
    const raw=washed.match(/(?:原水(?:纯度)?|起始(?:纯度)?|纯度|初始|起步)(?:是|为|=)?(\d+(?:\.\d+)?)%?/)||
      unlabelled.match(/(\d+(?:\.\d+)?)%(?!上限|质量|性能|效率|加成)/);
    if(raw&&!exact)v.purity=Number(raw[1]);
    return v;
  }
  function cleanDays(q){
    if(/(?:便携|微型|小型|随身)(?:式)?净水/.test(q))
      return unknown([],['clean-days'],'普通净水器的逐晚结算不适用于便携设备。');
    if(/自学习|换模组|分两次|中途加|不同机器|几台|两台|串联|多台/.test(q))
      return unknown(['water_purifier'],['clean-days'],'连续试算只覆盖一台普通净水器、固定属性、同一桶水。改变条件后要按当时的实际成分重新计算。');
    const targetMatch=q.match(/(?:目标(?:纯度)?|达到|净到|提到|升到|到达|净化到|到|净成|变成|才能|才有)(?:是|为|=)?(\d+(?:\.\d+)?)%(?!质量|性能|效率)/);
    const raw=targetMatch?q.replace(targetMatch[0],' '):q;
    const v=waterParams(raw);
    const target=targetMatch?Number(targetMatch[1]):/百分百|百分之百|完全净化|全部净化|全纯|满纯/.test(q)?100:
      /优质水/.test(q)?bands[1].min/100:/基础水/.test(q)?bands[2].min/100:bands[0].min/100;
    const charge=q.match(/(?:电池|总电量)(?:只有|剩余|只剩|还剩|有|剩)?(\d+)/);
    if(charge)v.supply=Number(charge[1]);
    const keys={ml:'水量',...(v.impurity==null?{purity:'起始纯度'}:{}),quality:'质量加成',performance:'性能加成'};
    if(v.supply!=null)keys.efficiency='效率加成';
    const blank=Object.keys(keys).filter(k=>v[k]==null);
    const initial={...v,mode:v.impurity==null?0:1,target,limited:v.supply!=null};
    if(/每天.*供电|每晚.*(?:供电|电池)|电池.*自动/.test(q))
      return base('clean-days',{type:'clarify',answer:'请确认供电方式。默认每天都有足够电量，勾选限制时只扣同一块不补电的电池。',blank,initial:{...initial,limited:false}});
    if(blank.length)return base('clean-days',{type:'clarify',answer:'还需要'+blank.map(k=>keys[k]).join('、')+'。当前目标为 '+target.toFixed(2)+'%，可在下方调整。',initial,blank});
    const r=W.waterNights({...initial,efficiency:v.efficiency??0});
    const lead=r.reached?(r.nights?`第 ${r.nights} 晚达标`:'起始就已达标'):`按当前条件不能达标，${r.reason}`;
    return base('clean-days',{question:'从 '+W.percent(r.start)+' 净到 '+W.percent(r.goal),initial,
      answer:`${lead}。${r.nights?'处理 '+r.nights+' 晚后':'当前'}纯度 ${W.percent(r.actual)}，剩余杂质 ${number(r.left)} µL。`,
      notes:[`标称上限 ${r.cap.toFixed(2)}%。共用 ${number(r.used)} 电，效率加成为 ${initial.efficiency??0}%。`,
        initial.limited?'按同一块不补电的电池估算。':'假设每晚供电充足，未注明的效率加成按 0% 演示。',
        '只算普通净水器，使用同一容器、固定属性。不换水、不重配。显示百分比可能已经截断，知道微升数时优先填杂质。']});
  }
  function purify(q){
    const v=waterParams(q),keys=['ml',v.impurity==null?'purity':'impurity','quality','performance'];
    const labels={ml:'水量（mL 或 L）',purity:'初始纯度',impurity:'杂质微升数',quality:'质量加成',performance:'性能加成',efficiency:'效率加成'};
    if(v.supply!=null)keys.push('efficiency');
    const missing=keys.filter(k=>v[k]==null);
    const initial={...v,mode:v.impurity==null?0:1};
    if(v.quality!==null&&!Number.isInteger(v.quality))throw new RangeError('质量加成请用整数百分数。');
    const cap=v.quality!=null?W.machine('water_purifier',0,v.quality).output.toFixed(2):null;
    if(missing.length)return base('purifier-night',{type:'clarify',question:'一晚能净到多少？',
      answer:(cap?'当前质量档的上限为 '+cap+'%。':'质量决定上限，性能影响一晚能去掉的杂质量。')+'还需要'+missing.map(k=>labels[k]).join('、')+'。可直接在下面补齐。',
      notes:['按原版常规机器试算。没有提供供电时按电力足够估算纯度，效率留空时不推断实际耗电。','示例问法为“净水器 6 L，初始 98%，质量 +200%，性能 0，一晚到多少”。'],initial,blank:missing});
    const r=W.purify({...v,efficiency:v.efficiency??0});
    return base('purifier-night',{question:'净水器一晚的实际结果',answer:`一晚后约 ${r.afterPurity.toFixed(2)}%（${r.after}），本次去掉 ${number(r.removed)} µL。质量档上限 ${cap}%。`,
      notes:[`总量 ${number(v.ml)} mL，起始 ${r.purity.toFixed(2)}%，质量 ${v.quality}%，性能 ${v.performance}%。${r.reason}。`,
        v.impurity==null?'按给定纯度精确配比后取整。游戏显示的纯度可能已截断，提供杂质微升数可以更精确。':'按给定杂质微升数算。',
        v.supply==null?'假设供电充足，未据此推断本局耗电。':'按给定电量和效率判定供电。'],initial});
  }

  // Keep an explicit list of boosts intact. Ambiguous inputs stay editable instead of
  // silently copying the first value to every machine.
  function farmValues(q,label,volume=false){
    const unit=volume?'(?:毫升|ml|升|l)':'%?';
    const number='[+-]?\\d+(?:\\.\\d+)?'+unit+'(?![\\d.台号升毫]|ml|l)';
    const join='(?:和|跟|与|及|\\||/|、)';
    const re=new RegExp('(?:'+label+')(?:加成)?(?:各|分别|都是|都|为|是|=|加|有|只剩|剩下)*('+number+'(?:'+join+number+')*)','g');
    return [...q.matchAll(re)].flatMap(m=>m[1].split(new RegExp(join)).map(s=>
      Number.parseFloat(s)*(volume&&/(?:^|[^毫m])(?:升|l)$/.test(s)?1000:1)));
  }
  function farms(q){
    const a=stats(q),p=farmValues(q,'性能'),quality=farmValues(q,'质量');
    const room=farmValues(q,'空位|余量|空间|剩余|只剩|还能装|只能装|还剩',true);
    const counts=[...q.matchAll(/(?<!第|停|关|掉|减|少|留|掉了)(\d+|[一二两三四五六七八九十])台/g)].map(m=>count(m[1]));
    const entries=Math.max(p.length,quality.length,room.length);
    const explicit=/第[一二两三四五六七八九十\d]+台.*第[一二两三四五六七八九十\d]+台|一台.*(?:另一台|一台)/.test(q);
    const k=explicit?Math.max(2,entries,...counts):counts[0]??(entries>=2?entries:
      /单机|单台|一部|只有一个|一晚.*(?:多少|产量)/.test(q)?1:null);
    const only=/只要纯水|仅纯水|只算纯水|只收纯水|只看纯水|纯水.*多少|多少(?:升|毫升|ml|l)?(?:的)?纯水/.test(q);
    const clarify=()=>base('air',{type:'clarify',question:'每台能产多少，又能装下多少？',
      answer:'要判断该停哪台，请逐台填写性能、质量和容器余量。机器相同也要按实际参与台数比较。',
      notes:['只比较有电、能工作的独立无滤芯容器。满瓶的空位填 0。'],blankFarms:true,count:k>0&&k<=12?k:2,initial:{grade:only?0:5}});
    if((k==null||k===1)&&/水质|哪档|纯水|什么水|质量|什么档|纯度/.test(q)&&!only&&!/停机|全开|关掉|产量|多少水|分摊/.test(q)){
      if(a.quality==null)return base('air-grade',{lab:'attributes',initial:{machine:'moisture_farm',quality:150,performance:0,efficiency:0}});
      const f=W.machine('moisture_farm',0,a.quality);
      return base('air-grade',{question:'集水器当前产水档位',answer:`质量 ${a.quality}% 时，新产的是${bands[5-f.tier].name}。+150% 起为纯水。`,
        notes:['混入容器内原有液体后，最终档位可能改变。'],lab:'attributes',initial:{machine:'moisture_farm',quality:a.quality,performance:a.performance??0,efficiency:a.efficiency??0}});
    }
    if(k!=null&&(k<1||k>12)||/十[一二三四五六七八九]|[二三四五六七八九]十/.test(q))return ask('要比较几台？','这里支持 1 至 12 台。请用阿拉伯数字填写台数。',[],['air']);
    if(k===null)return /我[的有]|该停|哪台|帮我|剩余|空位|弱机|性能[+-]?\d|只要纯水|分别|不同/.test(q)?clarify():base('air');
    const compare=counts.length===2&&/比|还是|对比|哪个|哪种/.test(q)&&!explicit&&entries<=1;
    const numbers=q.replace(/(?:第)?\d+(?:台|号)/g,'').match(/\d+(?:\.\d+)?/g)||[];
    const unmatched=numbers.length!==p.length+quality.length+room.length||
      /另一个|其中一个|一个.*一个/.test(q)||
      (explicit&&[p,quality].some(list=>list.length===1))||/(?:质量|性能)(?:减|负|加了|提高了|下降了)/.test(q);
    if((counts.length>1&&!explicit&&!compare)||[p,quality,room].some(list=>list.length>1&&list.length!==k)||
        (k>1&&(explicit||/第.{1,3}台|其中|另一|弱机|强机|一强一弱|有一台|不一样|不同/.test(q))&&entries!==k)||
        (k>1&&room.length===1&&!/都|各|每台/.test(q))||unmatched||
        (/剩余|余量|只剩|空位|还能装|只能装|还剩/.test(q)&&!room.length)||
        /快满|满了|瓶满|满瓶|缺电|没电|供电|滤芯|共用|串联/.test(q)||
        (only&&!quality.length)||(/分别/.test(q)&&entries!==k))return clarify();
    const read=(list,i,fallback)=>list[i]??list[0]??fallback;
    const make=n=>Array.from({length:n},(_,i)=>({performance:read(p,i,0),quality:read(quality,i,0),room:read(room,i,W.maxMl)}));
    const rows=make(k),target=only?0:5,result=W.air(rows,target);
    const initial={grade:target};
    rows.forEach(({performance,quality,room},i)=>Object.assign(initial,{['p'+(i+1)]:performance,['q'+(i+1)]:quality,['r'+(i+1)]:room}));
    const ml=n=>number(n/1000)+' mL';
    const gain=result.best.total-result.target;
    let answer=(entries<=1?`每台约 ${ml(result.rows[0].actual)}，`:'')+`全开合计 ${ml(result.all)}。`;
    if(only)answer+=`其中纯水 ${ml(result.target)}。`;
    if(compare){
      const other=counts[1];
      if(other<1||other>12)return clarify();
      answer=`同配置按${only?'纯水量':'总水量'}比较，${k} 台 ${ml(result.target)}，${other} 台 ${ml(W.air(make(other),target).target)}。`;
    }else if(gain>0)answer+=`只开 ${result.best.indices.join('、')} 号能得 ${ml(result.best.total)}，多 ${ml(gain)}。`;
    else if(k>1&&result.target)answer+='按这些条件，全开已达到最大量。';
    return base('air',{question:k+' 台集水器的产量',answer,
      notes:[entries>1?rows.map((r,i)=>`${i+1} 号性能 ${r.performance}%、质量 ${r.quality}%`).join('，')+'。':`按每台性能 ${rows[0].performance}%、质量 ${rows[0].quality}% 计算。`,
        '按供电充足、独立无滤芯容器试算。没有注明的加成用 0%，未给空位时按余量足够计算。可在下方逐台调整。'],count:k,initial});
  }
  function specific(e,q,ids){
    const prompt=base(e.id);
    const a=stats(q);
    if(e.id==='purifier-cap'&&a.quality!==null){
      const cap=W.machine('water_purifier',0,a.quality).output.toFixed(2);
      return base(e.id,{subject:'item:water_purifier',answer:`质量加成 ${a.quality}% 时，标称上限是 ${cap}%。`+(+cap>=99.9?'已达到纯水档的门槛。':'通常仍不足以净到纯水。'),
        notes:[e.answer,...e.conditions],initial:{quality:a.quality}});
    }
    if(e.id==='air'||e.id==='air-grade')return farms(q);
    if(e.id==='purifier-night')return purify(q);
    if(['module','efficiency'].includes(e.id)){
      const id=ids.find(k=>window.Assembler.profiles[k]);
      if(id&&a.efficiency!==null){
        const initial={machine:id,efficiency:a.efficiency,quality:a.quality??0,performance:a.performance??0};
        const r=W.machine(id,initial.performance,initial.quality,initial.efficiency);
        return base(e.id,{answer:`${items.get(id).name}在效率 ${a.efficiency}% 时，常规耗电为 ${r.power}。`,
          notes:['按普通运转、未注明的属性加成为零计算。专用模组和特殊状态另算。',e.answer],initial,items:unique([id,...e.items])});
      }
    }
    if(e.id==='property'){
      const d=q.match(/第?(\d+)天/),difficulty=Object.keys(data.processing.property).find(k=>{
        const r=data.processing.property[k];return q.includes(r.mode.slice(0,-2))||q.includes(r.name)||q.includes(k);
      });
      if(/自定义/.test(q))return ask('使用了哪套房价参数？','需要本局房价、首付比例、年利率和贷款周数。预设数值不能代替你的自定义规则。',[],['property']);
      if(d&&difficulty){
        const initial={difficulty,day:Number(d[1])},r=W.property(initial);
        return base(e.id,{question:data.processing.property[difficulty].mode+' · 第 '+initial.day+' 天的房价',
          answer:`买断 ${number(r.price)} ¢。按揭首付 ${number(r.down)} ¢，每周 ${number(r.payment)} ¢，共 ${r.weeks} 周。`,
          notes:[`本金 ${number(r.principal)} ¢，连首付合计 ${number(r.total)} ¢。`,e.answer],initial});
      }
      if(/多少|总价|报价|周供|怎么算/.test(q))return base(e.id,{type:'clarify',answer:'要算本局的价格，还需'+[!d?'店铺天数':'',!difficulty?'游戏难度':''].filter(Boolean).join('和')+'。请在下方选择。',initial:{difficulty,day:d?.[1]},blank:[...!d?['day']:[],...!difficulty?['difficulty']:[]]});
    }
    const att=q.match(/吸引力(?:加成|达到|是|为|=)?(\d+)/);
    if(e.id==='fountain'&&att){
      const attraction=Number(att[1]),r=W.fountain(attraction);
      return base(e.id,{answer:`吸引力 ${attraction} 时，纯水槽计划取 ${r.totals[0]} mL，优质水 ${r.totals[1]} mL，基础水 ${r.totals[2]} mL。`,
        notes:['假定均符合水档、水量足且电源能承担 '+r.power+' 点。实际取水受槽内余量限制。',e.answer],initial:{attraction}});
    }
    if(e.id==='fish'){
      const fish=Object.keys(data.processing.fish).filter(id=>ids.some(k=>data.processing.fish[id].ids.includes(k)));
      const ns=[...q.matchAll(/(\d+|[一二两三四五六七八九十])(?:条|组|群|尾|只)/g)];
      const explicit=W.stages.findIndex(x=>q.includes(x));
      const age=q.match(/(\d+)天/);
      if(!/需水|多少水|多少毫升|多少升|要几升|几毫升|几升水|水够|水量|水够不够/.test(q))return prompt;
      if(fish.length!==1||ns.length>1){
        return {...ask('要算哪一种、多少条、哪个阶段？','鱼卵或鱼苗按组，单鱼按条。混养需把各组需水相加，可把已算出的量填在“其他鱼需水”。',
          ['4条成年罗非鱼需要多少水','两组植皮罗非鱼苗要多少水','一条成年鲟鱼需要几升水'],['fish']),lab:'tank',blank:['species','count','age']};
      }
      const species=fish[0],cfg=data.processing.fish[species];
      const k=explicit>=0?explicit:/老龄|老鱼/.test(q)?5:/成年|成鱼|成熟/.test(q)?4:/幼年|幼体/.test(q)?2:null;
      if(k!=null&&!cfg.stageWaterNeedMl[k])return ask('请核对鱼的阶段','这种鱼没有可选的鱼卵或鱼苗组。请填实际鱼龄。',[],['fish']);
      if((k==null&&!age)||(!ns.length&&!/每条|单条|每组/.test(q))){
        const n=ns.length?count(ns[0][1]):/每条|单条|每组/.test(q)?1:null;
        return {...ask('还需要年龄或阶段、数量','不同阶段需水量不同。请补充鱼龄或阶段和条数，鱼卵、鱼苗单位用组。',[],['fish']),
          lab:'tank',initial:{species,age:age?+age[1]:k==null?null:cfg.stageStartDays[k],count:n},blank:[...(!n?['count']:[]),...(k==null&&!age?['age']:[])]};
      }
      if(k!=null&&age&&cfg.stageStartDays.findLastIndex(v=>v<=+age[1])!==k){
        return ask('阶段和鱼龄不一致','请核对当前物品是鱼卵、鱼苗组还是已经分开的单鱼，或者只填写一种阶段依据。',[],['fish']);
      }
      const v={species,age:age?+age[1]:cfg.stageStartDays[k],count:ns.length?count(ns[0][1]):1};
      const r=W.tank({...v,stage:k});
      if(r.k<=1&&ns.length&&!/组|群/.test(ns[0][0]))return ask('请按组填写','鱼卵和鱼苗组按整组计水，不能用尾数直接乘。默认每组 '+cfg.groupCount+' 尾。',[],['fish']);
      if(r.k>1&&ns.length&&/组|群/.test(ns[0][0]))return ask('请按条填写','分成单鱼后，需水量按实际条数算。',[],['fish']);
      return base(e.id,{answer:`${v.count} ${r.k<2?'组':'条'}${items.get(species).name}按${r.stage}阶段合计需水 ${number(r.needMl)} mL。`,
        notes:['只算所问鱼种的需水量。混养要加上其他鱼、鱼苗和鱼卵。下方水量和废物栏是演示值，可换成实际数值。',e.answer],
        subject:'item:'+(r.k<2?cfg.ids[r.k]:species),subjectView:r.k>=3?'age'+r.k:null,items:unique([...ids,r.k<2?cfg.ids[r.k]:species,'ras_water_tank','ras']),initial:v});
    }
    return prompt;
  }

  function crops(q,ids,has,focus){
    const kinds=[['bloomberry_seed',/荧光莓|莓果种子/],['hydroreed_seed',/芦苇/],['nutrifruit_seed',/营养果/],['fillerweed_seed',/填料草|填充草/],
      ['kotton_seed',/韧棉/],['coffee_bean',/咖啡豆/],['dream_cap_seed',/梦帽菇|梦魇化|食用帽菇/]];
    const seeds=kinds.filter(([k,pat])=>ids.includes(k)||pat.test(q)).map(([k])=>k);
    if(!seeds.length)return;
    const seed=seeds[0],c=data.processing.crops[seed],name=items.get(seed).name;
    const options={seed};
    const v=stats(q);
    if(seeds.length>1){
      if(/多久|几天|几晚|多少水|产量|收获量|几轮|耗水|几毫升|矿物|健康/.test(q))
        return ask('先选一种作物','每种作物的初始特性不同。可以逐一核对。',seeds.map(k=>items.get(k).name+'要几晚'),['growing','harvest-size']);
      return;
    }
    if(/酿酒|酒瓶|果酿|药片|种子包|一包|实际价格|售价|底价|基础价|占格/.test(q))return;
    const run=(id,params)=>base(id,{items:unique([...ids,seed,'hydroponic',items.get(seed).fields.harvest]),...params});
    if(has('freed'))return base('freed');
    const fertile=seed==='nutrifruit_seed'&&!/不育|旧库存|解放前|不可育/.test(q)&&
      (/可育|解放后新建/.test(q)||focus?.id===seed&&focus.variant?.key==='modified');
    if(seed==='nutrifruit_seed'&&(has('seedless')||/返(?:种|几粒种子|多少种子)|留种/.test(q)))
      return fertile?base('seedless',{answer:W.harvest({seed,fertile}).seedNote+'原有库存可能仍带不育，请看种子特性。',topics:['seedback','seedstory']}):base('seedless');
    if(has('reeds-mineral')&&!/多少矿物|营养|耗.*矿物|矿物.*(?:需要|范围|多少)/.test(q))return base('reeds-mineral');
    const health=q.match(/(?:健康|血量|生命)(?:度|值|分|是|为|剩|=)*([+-]?\d+(?:\.\d+)?)|([+-]?\d+(?:\.\d+)?)(?:分|%)?(?:的)?健康/);
    const h=health?Number(health[1]??health[2]):/满健康|满血/.test(q)?100:null;
    const harvestIntent=/收获量|产量|收成|能收|产几|出几|收几|出多少|收多少|巨型|超大|大型|几颗|几份|几支|几粒/.test(q);
    const mod=q.match(/(\d+|[零一二三四五六七八九十两])(?:个|块|片|枚)?(?:营养果|芦苇|滤芯|增产|中和|自动织造|织布|水培)*(?:模组|模块)/);
    if(/改造过|改过|改良|改种|编辑过|改了|改成多年生|加了特性|高产(?:[ivx\d]|[一二三四五六七八九十])/.test(q))
      return unknown([seed],['growing','harvest-size'],'这里只复算初始特性。改造后的数值需要核对当前特性与等级。');
    if(/几晚|多少晚|几天|多久|几轮|多少轮|多少天|几夜|耗时|多少进度|耗水|几毫升水|用多少水|多少水|一轮.*用水|需水|一茬.*耗电/.test(q)&&!/发酵|长保|保质|坏|新鲜|腐|种子.*卖|退货|死亡|保鲜|滤芯.*耐久|多久来/.test(q)){
      const again=/第二茬|后续|下一茬|再收|第[2-9二三四五六七八九]茬|收过|再次结果/.test(q);
      if(again&&!c.refruit)return ask('是重新种一颗，还是改过特性？','这类初始种子不是多年生，收后不能直接继续结果。',[name+'第一茬要几晚']);
      const initial={...options,again,performance:v.performance??0,efficiency:v.efficiency??0};
      const r=W.cropCycle(initial);
      return run(again?'perennial':'growing',{question:name+(again?' · 继续结果':' · 第一茬'),initial,
        answer:`每晚推进 ${r.speed}，目标 ${r.progress}，要 ${r.nights} 晚。每晚抽 ${r.draw} mL，整茬合计 ${number(r.water)} mL，耗电 ${r.totalPower}。`,
        notes:[`按初始特性、性能 ${initial.performance}%、效率 ${initial.efficiency}%，每晚正常运行。未提及的属性按零加成。矿物消耗另计。`]});
    }
    if(/矿物|营养值|扣血|掉健康|掉血|养分|营养不足|健康下降|不健康/.test(q)&&!/有没有矿物|售价|种子包/.test(q)){
      const initial={...options,performance:v.performance??0};
      return run('water-mineral',{question:name+'的矿物要求',initial,
        answer:`矿物与水成分比在 ${W.percent(c.target-c.range)} 到 ${W.percent(c.target+c.range)} 之间都合格。每点进度最多扣 ${c.use} µL 矿物。`,
        notes:['先按每点进度检查再扣矿物。分母只算水成分。下面请按实际水槽填写，杂质栏只表示一种计入损伤的杂质。'],
        blank:['water','mineral']});
    }
    if(has('no-filler')&&(!harvestIntent||/返种|留种|种子/.test(q)))return base('no-filler');
    if(/返种|留种|还种|掉种|剩几粒种子|不出种|不还种/.test(q)){
      if(seed==='bloomberry_seed')return base('perennial');
      if(seed==='hydroreed_seed')return base('reeds-filter');
      if(seed==='coffee_bean')return itemResult(items.get(seed),'use');
      return run('harvest-size',{question:name+'的返种',answer:seed==='kotton_seed'?'健康不超过 50 返一粒，51 至 80 返一到两粒，81 起返两粒。':'初始特性下返一份孢子，另有约 25% 概率多一份。',topics:['seedback','harvest'],refs:topics.get('seedback').refs,lab:null});
    }
    if(!harvestIntent||/种子.*哪里|概率|钱|怎么做|怎么获得|买|存放|格子|返还|酒|多少种/.test(q))return;
    if(has('huge-fruit')&&h===null&&v.quality===null)return base('huge-fruit');
    const modules=mod?count(mod[1]):/没装|没有|不装|无模组|不带/.test(q)?0:/中和|自动织造|织布|增产模组|装了滤芯/.test(q)?1:0;
    const initial={...options,modules,nightmare:/梦魇化/.test(q),quality:v.quality??0};
    if(fertile)initial.fertile=true;
    const needsHealth=!['hydroreed_seed','fillerweed_seed'].includes(seed);
    if(h==null&&needsHealth)return run('harvest-size',{type:'clarify',question:name+'采收时还有多少健康？',answer:'健康分会改变收成或大小。请在下方填采收时的整数健康分，并核对面板质量和模组。',initial,blank:['health']});
    if(seed==='hydroreed_seed'&&!mod&&!/没装|不装|不带|没有/.test(q))return base('reeds-filter');
    initial.health=h??100;
    const r=W.harvest(initial);
    const parts=r.parts?.map((n,i)=>n?['小型','普通','大型','巨型'][i]+' '+n:'').filter(Boolean).join('、');
    return run(has('huge-fruit')?'huge-fruit':'harvest-size',{question:name+'的收成',initial,
      answer:`${r.name} × ${r.count}。`+(parts?parts+'。':'')+(has('huge-fruit')&&r.parts[3]===0?'没有巨型。':''),
      notes:[`按初始特性${needsHealth?'、健康 '+initial.health:''}、质量 ${initial.quality}%${['bloomberry_seed','coffee_bean'].includes(seed)?'':'、对应增产或加工模组 '+modules+' 个'}，可在下方改成实际数值。`,r.note]});
  }

  const courierNames=[
    ['pharma',/药剂师|奥克西莫/],['mining',/采矿|矿商|矿场|矿石大单|矿石小单/],
    ['chem',/化学家|阿希什|梦尘/],['brewer',/酒厂|红魔鬼|啤酒订单/]
  ];
  function phoneQuestion(q,focus,prior){
    if(/退休|水商|水贩|冰矿工|博士|房东|警官|工程师|修改器|谁收|卖给|收购|预算|概率|bug|彩蛋/.test(q))return;
    const named=courierNames.filter(([,pattern])=>pattern.test(q));
    const card=Object.keys(data.delivery).find(k=>data.processing.phone[k].card===focus);
    const seller=people.get(prior?.id)?.delivery;
    const previous=prior?.order?.supplier||prior?.phone?.supplier||seller||card;
    const supplier=named[0]?.[0]||previous;
    const chem=supplier==='chem'||focus==='dream_dust'&&!named.length;
    if(chem&&!/电话|能接通|接听|能下单/.test(q)&&/空柜.*(?:没|零|0|空)|没(?:送|放)货|空手|一瓶也没|什么也没|黑市声望|没.*梦尘/.test(q)&&/声望|化学家|阿希什|梦尘|放货|送货|赠品|大单|小单/.test(q)){
      const value=q.match(/黑市声望(?:为|是|到|只有|=)?(负|[+\-])?(\d+(?:\.\d+)?)/);
      const rating=value?(value[1]&&value[1]!=='+'?-1:1)*Number(value[2]):null;
      if(rating!==null&&(rating< -200||rating>200||/\d\|\d|\d[亿万千k]/.test(q)))return ask('请核对黑市声望','请填放货时界面上这一个声望数值。');
      const gift=/赠品|赠样|免费|白送/.test(q);
      const tier=gift?2:/大单/.test(q)?1:/小单/.test(q)?0:prior?.order?.tier??0;
      const distrust=rating==null||rating<=-40;
      const v={supplier:'chem',tier,distrust,share:/股东/.test(q)&&!/(?:没|无).{0,3}股东/.test(q)},r=W.delivery(v);
      return base('delivery-blocked',{question:'化学家 · 放货时的声望',
        answer:rating==null?answers.get('delivery-blocked').answer:distrust?r.detail:
          '高于 −40，黑市声望不会挡下这批梦尘。'+(tier===2?'赠品不分页。':/钱|扣款|价格|批发/.test(q)?'按空柜、初始价、优惠 '+r.pct+'% 计算，'+r.detail:'付费余货可以翻页。'),
        notes:[rating==null?'下方用黑市声望限制已触发来演示，请按实际状态调整。':'按放货当时的黑市声望 '+rating+' 计算。','付费单第二句结束放货，赠品第一句结束放货。'],
        initial:v,people:[r.person],subject:'person:'+r.person});
    }
    const lower=q.match(/下层区?声望(?:为|是|到|只有|=)?(负|[+\-])?(\d+(?:\.\d+)?)/);
    const contact=/打不通|不接听|不接电话|没有人接|没人接|无人接|联系不上|电话簿|电话本|拨不通|接不通|接电话吗|接听吗|能接通|不能接通|不回电话|不理我|举报.*电话|冷却.*(?:接通|接听|打通)|狗嫌人厌/.test(q);
    if(!(contact||lower&&/电话|订单|能下单|接听/.test(q)))return;
    if(!supplier&&!/供货商|供应商|电话簿|电话本/.test(q))return;
    if(chem&&/举报|不接听|不接电话|联系不上|不理我|打不通/.test(q)&&!lower&&!/狗嫌人厌/.test(q)){
      if(/举报/.test(q))return base('phone-chem');
      return base('phone-chem',{answer:'先看下层区声望是否到 −80 或更低，再查是否举报过送货的阿希什。举报被受理后，联系人会改为不接听，等 4 天冷却也不会自动恢复。',
        question:'化学家为什么不接电话？',notes:['下面演示联系人处于不接听状态。请核对自己的联系阶段。']});
    }
    const rating=lower?(lower[1]&&lower[1]!=='+'?-1:1)*Number(lower[2]):null;
    if(rating!==null&&(rating< -200||rating>200||/\d\|\d|\d[亿万千k]/.test(q)))return ask('请核对下层区声望','请填这次打电话时的一个声望数值。');
    const avoided=rating===null?/狗嫌人厌/.test(q):rating<=-80;
    const state=/冷却/.test(q)?'Cooldown':/初次|介绍/.test(q)?'Introduction':'Regular';
    const gate=W.callGate({avoided,state});
    const info=/电话簿|电话本/.test(q)?'只有已经打过电话的常规或冷却联系人会列在电话簿。':'';
    const reason=rating!=null||avoided||state!=='Regular'?gate.message:answers.get('phone-silent').answer;
    return base('phone-silent',{question:'供货商电话 · 接听和下单',answer:info+reason,
      notes:['按已建立联系的原版供货商判断。冷却中可以接听，但不能重新下单。','化学家另有不接听状态，不随普通冷却重置。'],
      items:supplier?[data.processing.phone[supplier].card]:answers.get('phone-silent').items,
      initial:{supplier:supplier||'mining',state,avoided}});
  }
  function deliveryQuestion(q,focus,prior){
    const before=prior?.order||prior?.phone,guest=people.get(prior?.id);
    const sample=/赠品|赠样|免费样品|白送|首次免费|送的样品|免费送/.test(q);
    const space=/满柜|满了|空位|放不下|没放下|放得下|摆不下|不够放|没摆够|没摆全|没放全|没到齐|少[了送]?|不全|暂存|几格|翻页|下一页|第二页|只(?:有|来|送|放|摆|见|收|看)|另[外一]|还有一支|怎么腾|看不全/.test(q.replace(/多少/g,''));
    const promo=/股东|批发|整批|整单|折扣|打折|记账|优惠|进度|记多少|[扣付花记]\d|116.*120|189.*190/.test(q);
    const order=/大单|小单|大订单|小订单|电话订|订货|这单|送货/.test(q);
    const price=/多少钱|多贵|多少[¢钱]|贵吗|实付|实际付|扣款|总价|付多少|花多少|扣多少|算钱|单价|每[瓶箱支份](?:为|是|改成?|=)?\d/.test(q);
    const continued=before&&/^(?:那|换|改|如果|现在|我有|有股东|没有|没开|无股东|空柜|满柜|清空|腾空|大单|小单|赠品|免费|单价|累计|只|还有一支|另一支|股东|要是|用|开了|全满)/.test(q);
    if(/退休|冰矿工|博士|杰克逊|拾荒|水商|水贩|开店|几天|时间|当天|多久|冷却|时[候间]|收购|我卖|卖给|谁收|愿意收|行情|议价|讨价|压价|钱包|预算|声望|概率|解锁股东|股东怎么(?:升|开|买|解锁)|股东要(?:多少|几|花)|股东多少钱|长什么|什么人|是谁|现实|皮肤|退款|卡死|闪退|彩蛋|游戏崩|bug|下架|内部几格/.test(q))return;
    if(/怎么(?:解锁|开|下)|为什么没[有得]|没有大单|门槛|能下|买多少解锁|几次解锁/.test(q)&&!promo)return;
    const compare=/比较|对比|哪家|哪个|谁(?:更|便宜)|差多少/.test(q);
    const others=courierNames.filter(([,pattern])=>pattern.test(q));
    if(order&&(compare||price)&&(others.length>1||!others.length&&/供货商|电话订货|四家/.test(q))){
      const all=others.length?others:courierNames;
      const big=/大单|大订单/.test(q),small=/小单|小订单/.test(q);
      const share=/股东/.test(q)&&!/没有|没开|无股东/.test(q);
      if(big===small||sample||space||/单价|每[瓶箱支份]|优惠\d/.test(q)||/股东/.test(q)&&!/都|全|均/.test(q))
        return ask('按哪一档、哪种优惠比较？','请给同一档订单，说明是否都已开通股东。',['化学家和酒厂大单比较','采矿和酒厂都有股东小单差多少']);
      const rows=all.map(([supplier])=>W.delivery({supplier,share,tier:+big})).sort((a,b)=>a.cost-b.cost);
      const delta=rows[rows.length-1].cost-rows[0].cost;
      const desc=rows.map(r=>data.delivery[r.supplier].name+' '+r.count+' '+r.unit+'，付 '+r.cost+' ¢，累计加 '+r.credit+' ¢。').join('');
      const notes=['按'+(share?'都已开股东':'都未开股东')+'、空柜、能放货、初始单价和一次全买计算。品种和数量不同，单笔支出不能衡量用途。'];
      if(big&&rows.some(r=>r.variance))notes.push('药剂师菜单写 9 支，按空柜离线放入 10 支计算，实机到手净增待核。');
      return {type:'answer',subject:'question',question:'电话订货 · '+(big?'大单':'小单')+'支出比较',
        answer:desc+(delta?'最高和最低相差 '+delta+' ¢。':'整单实付相同。'),notes,items:rows.map(r=>r.item),
        people:rows.map(r=>r.person),stockViews:rows.some(r=>r.item==='beerCase')?{beerCase:['full_beer']}:undefined,
        topics:['delivery','phone'],refs:topics.get('delivery').refs};
    }
    if(!sample&&!space&&!promo&&!(price&&order)&&!/(?:药剂师|酒厂|化学家|采矿|矿场|阿希什)小单(?:呢|呢吗)?$/.test(q)&&!continued&&!(order&&/几支|几份|几瓶|几箱|送什么|送多少|多少[份瓶箱]/.test(q)))return;
    const labels=others;
    if(labels.length>1){
      if(order||promo||sample)return ask('要查哪一家的货？','每家单独计价和累计。请先选一家，再切换供货商比较。',['药剂师大单批发多少钱','化学家小单多少钱','采矿大单批发多少钱','酒厂大单有股东多少钱']);
      return;
    }
    const card=focus&&Object.keys(data.delivery).find(k=>data.processing.phone[k].card===focus);
    const direct=labels[0]?.[0];
    if(continued&&!direct&&mentions(norm(q)).some(k=>k!==data.delivery[before.supplier]?.id))return;
    const take=continued&&!direct&&!/计算器|电池|水桶|博士|背包|模块|模组|厨房|养殖|打印机|顾客|药片|医疗箱|磁带/.test(q);
    const supplier=direct||(take?before.supplier:null)||(guest?.delivery&&/^(?:这|他|她|那|放不下|送货|免费|大单|小单|怎么翻)/.test(q)?guest.delivery:null)||card;
    if(!supplier){
      if(sample&&/电话|供货商|送货|免费样品/.test(q)&&/放不下|给多少|送什么|翻页|几份|能留|额度|进度|有哪些|怎么领|能拿|没领/.test(q))return space?base('delivery-sample'):base('delivery-sample',{
        question:'首次介绍能收到什么样品？',answer:'药剂师 6 支注射器，采矿 8 份矿石，化学家 8 瓶梦尘，酒厂 1 满箱啤酒。',notes:['免费样品不分页。供货商人脉开局直接建立联系，跳过赠样。']});
      if(/电话.*(?:批发|放不下)|送货员.*(?:批发|放不下)/.test(q))return ask('请先选一家送货商','订货和免费样品处理不同。写上哪家、订单大小，是否有股东升级。',['药剂师大单只看到9支','采矿大单批发多少钱','酒厂赠品放不下','化学家小单多少钱']);
      return;
    }
    if(!sample&&!order&&!continued&&!guest?.delivery&&!/批发|整批|进度|股东|116.*120|189.*190/.test(q)&&!/药剂师.*(?:还有一支|另一支|只.*支|少一支)/.test(q))return;
    const charge=/大单|大订单|小单|小订单/.test(q);
    if(continued&&!direct&&!order&&!sample&&!promo&&!price&&!space&&!/空柜|腾空|清空|换成|改成|赠样|累计/.test(q))return;
    const marker=/只(?:看|见|有|来|收|放|送).*?[9九]支|另(?:外)?一支|还有一支|少(?:了)?一支/.test(q);
    const split=supplier==='pharma'&&!sample&&marker;
    if(supplier==='pharma'&&!sample&&!space&&!promo&&!price&&!continued&&/9支|九支|10支|十支|几支|多少支/.test(q))return base('pharma');
    if(/(?:要|怎么|哪里|如何|能否|能不能|多少[钱¢]|费用|条件).{0,3}(?:开通|解锁|成为|买|升).{0,3}股东/.test(q))
      return unknown([],[],'这里只核对已经开通股东后的订单。');
    if(/(?:大单.*小单|小单.*大单)/.test(q)&&!(promo||price))return;
    const s=data.delivery[supplier],same=before?.supplier===supplier;
    const current=same?before:{};
    const both=/大单.*小单|小单.*大单/.test(q);
    const full=/满柜|全满|已经满了|柜台满了|前柜满了/.test(q);
    const clear=/空柜|清空|腾空|全空/.test(q);
    const free=sample||!charge&&(!before&&guest?.id===s.free||current.tier===2&& !/付费|花钱/.test(q));
    const small=/小单|小订单|116.*120/.test(q),big=/大单|大订单|189.*190/.test(q)||split;
    const tier=free?2:small?0:big?1:before?.tier===1?1:0;
    if((small&&big&&!both)||(full&&clear)||(charge&&sample))return ask('请先核对订单','请选择小单、大单或首次赠样中的一种，再说明柜台有多少空位。');
    if((/优惠|折扣|打折/.test(q)&&/\d+%|[一二三四五六七八九0-9]折/.test(q)))return ask('这家开了股东升级吗？','批发通常优惠 20%，开通对应股东后为 35%。单价变化可以另填。');
    const share=/(?:没(?:有|开)?|无|取消|关掉|不带|不选).{0,4}股东/.test(q)?false:
      /股东/.test(q)?true:!!current.share;
    const per=q.match(/(?:单价|每[支份瓶箱])(?:为|是|改成?|=)?([+\-]?\d+(?:\.\d+)?)(?!\d)/);
    const spent=q.match(/(?:此前累计|已经累计|已累计|累计消费|累计)(?:为|是|了|=)?([+\-]?\d+(?:\.\d+)?)(?!\d)/);
    if((spent||per)&&/\d[万千k亿]|\d\|\d/.test(q))return ask('请写完整的整数金额','例如“化学家小单每瓶 18，已累计 280”。');
    const layout=full?'full':clear?'empty':split?'half':before?.layout||'empty';
    const blocked=Object.hasOwn(W.counterExamples,layout)?W.counterExamples[layout]:layout.split(',').map(Number);
    const v={supplier,tier,share,layout,blocked,distrust:supplier==='chem'&&!!current.distrust,each:per?+per[1]:current.each??null,spent:spent?+spent[1]:current.spent??null};
    const r=W.delivery(v),notes=[];
    const select=(id,answer,question=r.title)=>base(id,{question,answer,notes,lab:'delivery',initial:v,subject:'person:'+r.person,
      topics:['delivery','phone'],people:[r.person],items:[r.item],stockViews:people.get(r.person).stockViews,stockState:null,
      related:[...(free?[]:['orders','stock-pages']),...(supplier==='pharma'&&!free?['pharma']:[])],refs:topics.get('delivery').refs});
    if(r.denied)return select('delivery-blocked',r.detail);
    if(free){
      notes.push('首次接洽赠品在第 '+r.step+' 句主对话结束时放货。供货商人脉开局会跳过赠样。');
      return select('delivery-sample',s.name+'尝试送 '+r.count+' '+r.unit+(supplier==='brewer'?'啤酒（满装 8 瓶）':'')+'。'+
        (full?'满柜时一件也放不下。':'')+'样品不翻页，不增加大单进度。先腾出连续空位。');
    }
    if(split&&!clear&&!full&&!promo&&!price)return select('delivery-split',answers.get('delivery-split').answer+'菜单写 9 支，实机到手净增待核。');
    const id={pharma:'pharma',mining:'delivery-mining',chem:'delivery-credit',brewer:'delivery-beer'}[supplier];
    notes.push('按'+(layout==='empty'?'空柜':layout==='full'?'满柜':'所选占位')+'示例、'+(share?'已开通该家股东':'无该家股东')+'、每'+r.unit+' '+r.value+' ¢ 计算。实际单价不同请改填。');
    if(r.large)notes.push('大单须先累计 '+r.unlock+' ¢。'+(r.left?'此前还差 '+r.left+' ¢，以下仅预演。':''));
    if((!before&&!small&&!big)||both){
      const line=tier=>{const a=W.delivery({...v,tier});return (tier?'大单':'小单')+' '+a.count+' '+a.unit+'，全买付 '+a.cost+' ¢，累计加 '+a.credit+' ¢。';};
      return select(id,line(0)+line(1)+(supplier==='pharma'?'菜单写 9 支，按离线空柜放入 10 支计算，实机净增待核。':'')+(space?'付费余货在主对话后查库存页。':''),s.name+' · 两档送货');
    }
    if(space&&!clear&&!full&&!continued){
      const seen=q.match(/只(?:看见|看到|有|来|送|见|收|放|摆)(?:了)?([0-9]+|[一二两三四五六七八九十]+)(支|份|箱|瓶|块)/);
      const num=seen&&cnInt(seen[1]);
      const shape=items.get(s.id).shape;
      const quoted=seen&&(seen[2]===s.unit||supplier==='mining'&&seen[2]==='块')&&num>0&&num<r.count?
        '若只有 '+num+' '+r.unit+'在柜，这批付 '+W.bulkBill(num*r.value,r.pct).due+' ¢。':'';
      return select(id,r.order+'每'+r.unit+'占 '+shape[0].length+'×'+shape.length+' 格。'+quoted+'暂存货不计入本批。先结束主对话，查库存页，腾出连续空位。试算需按你的摆法标记。');
    }
    const progress=r.after===null||r.large?'':r.after?'全买后还差 '+r.after+' ¢ 开大单。':'全买后达到大单门槛。';
    const explain=r.first&&r.firstCredit!==r.bill.due?'扣款按这批的合计打折，进度按每'+r.unit+' '+r.price+' ¢ 分别记。':'';
    return select(id,r.order+r.line+'。'+(r.first?'整批优惠 '+r.pct+'%，':'')+r.detail+explain+progress);
  }
  function shopping(q,has){
    if((has('orders')||has('stamps')||has('today'))&&/\d[万千亿k]|\d\.\d|\d\|\d/.test(q))return ask('请用完整的整数金额','例如总资产 3000、现金 300，或采矿累计消费 350。');
    if(has('pharma'))return base('pharma');
    const ref=[['brewer',/酒厂|啤酒订单|红魔鬼/],['mining',/采矿|矿商|矿场/],['chem',/化学家/],['pharma',/药剂师|奥克西莫/]];
    if(has('stamps')&&!has('trash-money')){
      if(/多久过期|重新兑换|造假|伪造|回收价|辨别/.test(q))return unknown(['food_stamp'],['stamps']);
      const dow=q.match(/(?:星期|周|礼拜)([一二三四五六日天])/);
      const day=Number(q.match(/第(\d+)天/)?.[1]??(dow?Math.min(7,'一二三四五六日天'.indexOf(dow[1])+1):1));
      const total=q.match(/(?:总资产|总估值|总财富|身家|估值|总值|资产)(?:是|有|为|=)?(-?\d+)(?![.\d])/);
      const cash=q.match(/现金(?:是|有|为|=)?(-?\d+)(?![.\d])/);
      if(!total&&!cash&&!dow&&!/第\d+天/.test(q))return;
      const initial={day,cash:+(cash?.[1]??0),total:+(total?.[1]??0)};
      const r=W.welfare(initial);
      const missing=[...cash?[]:['cash'],...total?[]:['total']];
      if(!r.eligible)return base('stamps',{answer:`当天不发券。低保户只在周一开店检查。${dow?'下一次是下周一。':'下一次检查是第 '+r.next+' 天。'}`,lab:null});
      if(missing.length)return base('stamps',{type:'clarify',answer:'请补齐开店检查时的店铺总估值和其中的现金。总估值里已经包含现金。',initial,blank:missing});
      return base('stamps',{initial,answer:`若有低保户特性，周一开店计入的财富为 ${number(r.wealth)} ¢，${r.amount?'发放 '+r.amount+' ¢ 的食品券。':'超过上限，没有券。'}`});
    }
    if(has('service-pile')||/清运服务/.test(q)&&/几次|多少钱|怎么开|费用/.test(q))return base('service-pile');
    if(has('tools-pile'))return base('tools-pile');
    if(/休息堆|休息杂物堆/.test(q)&&/清|整理|几天|几晚/.test(q))return base('clear');
    if(!has('orders')&&!has('today'))return;
    const types=ref.filter(([,re])=>re.test(q));
    if(types.length!==1){
      if(/冷却/.test(q))return base('orders',{answer:'酒厂与化学家各冷却 4 天，采矿合作社 5 天，药剂师 7 天。冷却时间与订单配送时长分开计算。'});
      return base(has('today')?'today':'orders');
    }
    const supplier=types[0][0],p=data.processing.phone[supplier],label=items.get(p.card).name.slice(3,-1);
    const connected=/人脉/.test(q)&&!/(没|无|不带|没选|没有).{0,5}人脉/.test(q);
    const early=/早上|早晨|开门前|开店前|没开门|没开店|开卷帘门前/.test(q);
    const spent=q.match(/(?:累计|花费|消费|付了|买了|成交|花了)(?:了|过|满|是|为|=)?(\d+)(?![.\d])/);
    const large=/大单|大订单|第二档|大宗|大批|第二个/.test(q);
    const initial={supplier,connected,early,large,spent:spent?+spent[1]:large?p.unlock:0};
    const r=W.courier(initial);
    const prompt=(id,answer,more={})=>base(id,{question:label+' · 电话订单',answer,items:[p.card,p.item],initial,...more});
    if(/冷却/.test(q))return prompt('orders',`${label}的常规电话冷却 ${r.cooldown} 天。每个新的一天减 1，归零后恢复常规联系。`,{lab:null,notes:['冷却和送货是两套计时。']});
    if(has('today')||/几天|当天|多久/.test(q)){
      if(!large&&!/小单|次日|小订单|第一档/.test(q))return base('today',{initial});
      if(spent&&large&&!r.unlocked)return prompt('orders',`还差 ${r.left} ¢ 才能下大单。`);
      return prompt('today',`${label}${large?'大单':'小单'}按${connected?'有':'没有'}供货商人脉、${early?'开门前':'已开门'}下单计算，${r.delay?r.delay+' 天后':'当天'}加入来客队列。`,
        {notes:[`假定电话可以使用${large?'、已达到 '+p.unlock+' ¢ 的大单门槛':''}。没说明人脉和时段时按没有人脉、已开门演示。`]});
    }
    const result=spent?(r.unlocked?'已达到门槛。':'还差 '+r.left+' ¢。'):'';
    const amount=p.stock.join(' 和 ')+(supplier==='brewer'?' 瓶（1 和 2 满箱）':' '+data.delivery[supplier].unit)+(p.menu[1]!==p.stock[1]?'，大单菜单写 '+p.menu[1]+' 支，离线空柜放入 10 支，实机到手净增待核':'');
    return prompt('orders',`${label}累计成交 ${p.unlock} ¢ 后出现大单。${result}小单和大单分别尝试送 ${amount}。`,{notes:['各家单独累计，例表未给出消费额时按门槛演示。'],initial:{...initial,spent:spent?+spent[1]:p.unlock}});
  }

  function husbandry(q,has){
    if(!/老鼠|动物笼|鼠笼|笼子|养鼠|清洁机器人|扫地机器人|吸尘机器人|粪便/.test(q))return;
    if(has('robot')&&/电池|供电|耗电/.test(q))return base('robot',{answer:'清洁机器人不需要新电池，也不接受装入电池。请检查它与粪便是否在同一格区，以及内仓是否有空间。'});
    if(has('rat-portion')){
      const weight=q.match(/体重(?:为|是|=)?(\d+)(?![.\d])|(\d+)(?:克|g)/);
      if(!weight)return base('rat-portion');
      const initial={weight:Number(weight[1]??weight[2]),ill:/生病|患病/.test(q)&&!/没生病|没患病/.test(q)};
      const r=W.ratCuts(initial),text=r.quantities.map((n,i)=>n?items.get(['raw_meat','small_raw_meat','morsel','small_morsel'][i]).name+' × '+n:'').filter(Boolean).join('、');
      return base('rat-portion',{initial,answer:`按体重 ${initial.weight}、${initial.ill?'有':'无'}生病标记，折算为 ${r.base}。${text}。`});
    }
    if(has('escape')){
      if(/去哪里|去哪儿|哪里找|去哪找|跑哪|哪里去|哪里了/.test(q))return base('escape',{answer:'逃出判定成功后会随机尝试进入主物品栏、后柜或展示柜，先逐个查看这三个地方。放不下时也可能仍在笼内。',lab:null});
      const hp=q.match(/(?:笼子|笼|完好度|耐久度?|还剩)(?:剩下|为|是|剩|=)?([+-]?\d+)(?![\d.])/);
      if(hp){
        const health=Number(hp[1]),rows=Math.max(3,Math.ceil((health-100)/20)+3);
        const result=W.cage({rows,health});
        return base('escape',{answer:`按笼子完好度 ${health}，每只移动时尝试逃出的概率是 ${result.attempt}%。`,initial:{health,rows},blank:['live']});
      }
    }
    if(has('crowd')){
      const cells=q.match(/(?:占用|占|用了)(?:了)?(\d+)格/),nr=q.match(/([三四五六七八]|\d+)(?:排|行)/);
      if(cells){
        const rows=nr?count(nr[1]):3,live=+cells[1],r=W.cage({rows,live});
        return base('crowd',{initial:{rows,live,health:r.cap},answer:`按 ${rows} 排、全是活体，${live} / ${r.area} 格为拥挤 ${r.crowded} 级。普通磨损 ${r.wear}。`});
      }
    }
    if(has('cage-fix'))return base('cage-fix');
    if(has('cage-size')&&!/外框|本体|在背包/.test(q)){
      if(/几只|多少只|几条/.test(q))return base('cage-size',{answer:'没有单一只数上限。要看每只的实际形状和摆放。初始 30 格，扩满 80 格，格子没满也会拥挤。'});
      return base('cage-size');
    }
  }

  const ordinary=data.people.filter(p=>p.market);
  const marketNames=[
    ['维修工','lowerRepairman'],['下层修理工','lowerRepairman'],['发明家','lowerInventor'],
    ['维护工','maintenanceWorker'],['家长','familyMother'],['下层区医生','lowLevelDoctor'],
    ['下层医生','lowLevelDoctor'],['私人厨师','privateChef'],['医院供货商','hospitalAdmin'],
    ['废品收购','scrap_byer'],['仆从','upperMaid upperLevelServantHoboParty'],
    ['护士','clinicNurse'],['工程师','stationEngineer']
  ];
  function displayVisitQuestion(q,ids,focus,prior){
    const cfg=data.displayVisit,who=cfg.person;
    const named=/品味不凡|uldiscerningshopper/.test(q);
    const follow=prior?.display&&!named&&/^(?:那|如果|换成|改成|声望|冷却|跳|第|只摆|只放|多放)/.test(q);
    const active=ids.filter(k=>cfg.goods.includes(k));
    const shown=/展示柜|展柜/.test(q);
    if(!named&&!follow&&!(shown&&(/奢侈品|磁带|卡带/.test(q)||active.length)))return;
    if(/长相|外形|长什么|头像|图鉴|编号|议价|砍价|加价|吸引力.*预算|怎么解锁展示柜|展示柜怎么解锁|配给|灯牌/.test(q))return;
    if(named&&/普通|另一|相比|区别|差别|一样/.test(q)&&/奢侈品|访客|顾客/.test(q)&&!/序章|声望|冷却/.test(q))
      return base('taste-cash');
    if((shown||named)&&/磁带|卡带/.test(q)&&!active.length&&/买|收|能卖|放|展示|喜欢|引来/.test(q))
      return base('taste-tape');
    if(!shown&&/预算|能花|钱包|收什么|收哪些|会收|收不收|卖给|收.*吗|买.*吗|愿意买/.test(q))return;
    if(!shown&&!follow&&!/来|冷却|品味不凡$|排队|概率|几率|声望|展示|摆|放|触发|条件|解锁|几天|怎么出/.test(q))return;
    const code=active[0]||(focus&&cfg.goods.includes(focus.id)?focus.id:null);
    if(shown&&!code&&ids.length&&!ids.some(k=>k==='showcase')&&!/奢侈品/.test(q)){
      if(ids.length!==1||!W.tradeGoods.has(ids[0]))return;
      return base('taste-chance',{question:'这件商品能吸引品味不凡的访客吗？',answer:items.get(ids[0]).name+'的初始状态没有奢侈品分类，单独展示不能满足这条额外来访的要求。其他展示柜效果另查。',items:ids,lab:null});
    }
    const day=q.match(/第([零一二两三四五六七八九十百千\d]+)天/);
    const standing=q.match(/声望(?:是|为|有|到|改成|达到|只有)?([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+)/)||
      q.match(/([+\-]?\d+(?:\.\d+)?)点?(?:上层区)?声望/);
    const ticks=q.match(/冷却(?:还剩|剩下|剩|还有|为)?([零一二两三四五六\d]+)/);
    const reset=/刚来过|刚到过|刚到柜台|刚走/.test(q);
    const wait=/冷却|再来|几天|刚来过|隔多久|刚走/.test(q);
    if(wait&&!reset&&!ticks&&!day&&!standing&&!follow)return base('taste-wait');
    const v={day:14,standing:0,ticks:0,placement:1,skip:false,...(follow?prior.display:{})};
    if(day)v.day=cnInt(day[1]);
    if(standing)v.standing=/\d/.test(standing[1])?Number(standing[1]):cnInt(standing[1]);
    if(ticks||reset)v.ticks=reset?5:cnInt(ticks[1]);
    if(/无冷却|没冷却|冷却好了/.test(q))v.ticks=0;
    if(/跳过|跳了|跳序章|普通序章/.test(q))v.skip=!/没跳|未跳|普通序章|不跳/.test(q);
    if(/没摆|没有奢侈|没放|放在.*(?:包|箱|容器)里|放进.*(?:包|箱|容器)|藏在/.test(q))v.placement=0;
    else if(/多放|多摆|几件|[二两三四五六七八九2-9]件/.test(q))v.placement=2;
    else if(code||/一件|1件/.test(q))v.placement=1;
    if(code)v.model=code;
    const noValues=!day&&!standing&&!ticks&&!reset&&!follow&&v.placement!==0;
    const r=W.displayVisit(v),intro=code?items.get(code).name+'属于奢侈品。':'';
    const hint=noValues?'展示柜最外层放一件就够，声望达到 0 后每满 5 点多 1 个百分点，起点 1%。普通序章从第 14 天开始。':r.title+'。'+r.detail;
    return base(wait?'taste-wait':'taste-chance',{subject:'person:'+who,question:'上层区访客 · 品味不凡',answer:intro+hint,
      items:code?[code]:[],notes:['试算按开店前的状态。未指定时用内部第 14 天、上层区声望 0、没有冷却和最外层已放一件举例。'],initial:v,
      visitor:{id:who,kind:'arrival',display:v}});
  }
  function marketPeople(q){
    const match=ordinary.filter(p=>q.includes(p.market.name));
    if(!match.length){
      const shortcut=marketNames.find(([key])=>q.includes(key));
      return shortcut?shortcut[1].split(' ').map(k=>people.get('shopper-'+k)):[];
    }
    const longest=Math.max(...match.map(p=>p.market.name.length));
    return match.filter(p=>p.market.name.length===longest);
  }
  const moneyRange=([lo,hi])=>number(lo)+(lo===hi?'':' 至 '+number(hi))+' ¢';
  function marketResult(i,targets=[],day=0,again=false,ask=0,allBuyers=false,{fill=0,priorUnit=false,visual,investment=0}={}){
    if(!W.tradeGoods.has(i.id))return unknown([i.id],['refusal'],'这件货没有列入普通商品验货表。');
    if(!Number.isSafeInteger(day)||day<0||day>1000000||!Number.isSafeInteger(ask)||ask<0||ask>10000000)
      return unknown([i.id],[],'请用非负整数填写内部日和议价。');
    if(!visual&&i.variant&&data.trade.forms[i.id])visual=i;
    const variant=data.trade.forms[i.id]?visual?.variant?.key||'base':'base';
    const initial={item:i.id,day,again,ask,fill,priorUnit,investment,...(data.trade.forms[i.id]?{variant}:{})};
    const entries=targets.filter(p=>W.tradeById.has(p.id));
    const list=entries.length?entries.flatMap(p=>W.shopOffers({...initial,who:p.id})):W.shopOffers(initial);
    const pending=list.filter(r=>r.pending),leads=list.filter(r=>!r.pending);
    const active=leads.filter(r=>r.accepted),rejected=leads.filter(r=>r.reason);
    const show=r=>r.name+(r.conditional?'（有条件）':'')+(!r.range[1]?'（初始预算为零）':'');
    const name=visual?L.viewName(visual):i.name;
    const notes=[],parts=[];
    if(active.length)parts.push('按'+(fill?'原装内容和包装':i.waterTrade?'空容器':variant!=='base'?'所选形态':'初始状态')+'，'+name+'可查'+active.map(show).join('、')+'。');
    for(const reason of unique(rejected.map(r=>r.reason))){
      const who=rejected.filter(r=>r.reason===reason).map(r=>r.name).join('、');
      parts.push(who+(reason==='不收这件货'?'没有通过这件商品的基础收购检查。':'会拒收，原因是'+reason+'。'));
    }
    if(!list.length)parts.push(name+(data.trade.blocked[i.id]?'带有「'+data.trade.blocked[i.id]+'」标记，':'')+'在这 '+W.tradeRoutes.length+' 条收购分支中没找到有来访线索的买家。其他事件和委托另查。');
    if(pending.length&&!leads.length)parts.push(pending.map(r=>r.name+'（'+r.status+'）').join('、')+'。未核到普通来访入口。');
    if(entries.length>1)notes.push('同名来客可能有不同需求，请按这次对话确认分支。');
    if(i.waterTrade)notes.push('这里只按空容器验货。装水后切换下面的水质，倒空后再按日用品判断。');
    else if(i.fields.capacity&&!fill)notes.push('只查物品刚创建时的状态，装入内容物后请重新核对。');
    const varieties=active.filter(r=>r.variety);
    if(varieties.length)notes.push(varieties.map(r=>r.name).join('、')+'在同一轮不会再收已经成交的同款。');
    if(active.some(r=>r.conditional))notes.push('有条件表示这个分支当次可能拒收违禁品。');
    if(entries.length===1){
      const id=entries[0].id;
      initial.who=id;
      if(W.tradeNote(id))notes.push(W.tradeNote(id));
    }
    if(entries.length===1||ask||day)for(const r of active)
      notes.push(r.name+(r.code==='inventor'?'（'+['未投资','投资 I','投资 II'][investment]+'）':'')+'在内部第 '+day+' 天的初始预算为 '+moneyRange(r.range)+(ask?'，议价 '+number(ask)+' ¢，'+r.budget:'')+'。');
    if(variant!=='base'&&data.trade.forms[i.id]?.[variant]?.clients)notes.push(L.useOf(visual));
    if(pending.some(t=>t.code==='upperLevelServantHoboParty')||!entries.length&&W.shopOffers({...initial,who:'shopper-upperLevelServantHoboParty'})[0].accepted)notes.push('上层区仆从的食品分支没有核到常规入口，未作到店推荐。');
    notes.push('实际交易还要看固定标记、物品特性和剩余预算。');
    const links=(pending.length&&!leads.length?pending:leads).map(r=>r.id);
    const single=entries.length===1?entries[0]:null;
    return base('demand',{visual:visual||i,subject:'item:'+i.id,question:name+(entries.length?' · 顾客收购':'卖给谁？'),
      answer:(allBuyers?'并非所有顾客都收。':'')+parts.join(''),notes:unique(notes),initial,items:[i.id],people:links,
      ...(single?{visitor:{id:single.id,kind:'check',item:i.id,fill,variant},prompts:['收什么','预算多少','什么时候来']}:{}),
      topics:unique(['market',...(varieties.length?['variety']:[]),...(active.some(r=>r.delta||r.code==='merchant')?['counter-price']:[]),'budget',...(i.waterTrade?['buyers']:[])]),
      related:['refusal',...(varieties.length?['duplicates']:[]),'wallet'],
      refs:unique([i.source,...topics.get('market').refs,...(i.id==='wine_bottle'?data.trade.wineRefs:data.trade.forms[i.id]?data.trade.formRefs:[]),...links.flatMap(id=>people.get(id).refs)])});
  }
  // Match a buyer only when it is outside the product name. Prefer exact branch aliases
  // over a shared display name. Water grades and appointment questions have their own path.
  function buyRequest(q,prior,focus){
    if(/来访|概率|什么时候|哪天|为什么没来|没出现|随身|带来|几点|冷却|哪里买|找谁买|谁卖|会卖什么|卖些什么|卖什么|回收机|收水器|订货|如何制作|怎么做|配装|机器里/.test(q))return;
    const action=/收购|不收水|要.*水吗|[肯会能想愿可要]收|收不收|收吗|收.+吗|收.{2,}$|收[什么哪啥]|买不买|卖给|出给|给他卖|肯买|愿意买|接受|卖过|再卖|还收|拒收|能卖|要不要|要吗|买.*吗/.test(q);
    const more=prior?.kind==='check'&&(data.trade.forms[prior.item]&&/受精|授精|中和/.test(q)||prior.grade!=null&&/^(?:那|改成|换成|如果|换|是)?.*水呢$/.test(q)||/同款|那再|换成|第二件|第二个|还要|收过|卖过|换一个|再来一|再买一|还收/.test(q));
    if(!action&&!more)return;
    const clean=norm(q),V=window.PSVisits;
    const target=V.tradeTarget(clean,prior,more);
    if(!target)return;
    const {rows,word,code}=target;
    if(word==='工程师'||/水龙头|管道|水管|水槽|接的水/.test(q))return;
    const direct=rows.filter(p=>W.tradeById.has(p.id));
    if(rows.length===1&&(rows[0].eventStock||rows[0].farmStock&&/收|卖给|出给|买我/.test(q))||code==='junker2'||code==='lowerLevelChemistBarter'||code==='iceMiner')return V.answer(rows[0],'buy',null,code);
    if(!direct.length)return;
    const text=word?clean.replace(word,''):clean;
    const g=gradeIn(q);
    const liquid=Number.isInteger(g)&&g>=0||waterReadings(q).length||
      /装水|灌水|装满水|盛水|装.*水的|水质|危险水|未知的?水|纯度|收什么水|收哪(?:些|种)水|[收买]水(?:吗|呢|$)/.test(q);
    if(liquid){
      if(rows.some(p=>p.buyer)||word==='空间站工程师'||word==='上层区访客'||/水培|水管|集水器|净水器|售水机|检测费/.test(q))return;
      if(direct.length>1||rows.length>1&&word==='空间站游客')return ask('请先确认来访分支','同名来客不一定收同样的货。请按实际对话或出现条件选定买家。',direct.map(p=>W.purseLabel(p.id)+'收什么'));
      return namedWater(q,direct[0],prior);
    }
    if(rows.some(p=>p.buyer)&&(g==='spring'||g==='ration'||/好运水/.test(q)))return;
    const tag=unique(direct.flatMap(p=>W.tradeById.get(p.id).rule.route.split('、'))).find(s=>s&&text.includes(s));
    const preset=Object.keys(data.processing.packages).find(k=>{
      const name=data.processing.packages[k].preset;
      return norm(q).includes(norm(name))||k==='beerCase'&&/一箱啤酒|满箱啤酒|满装啤酒箱|整箱啤酒/.test(q);
    });
    const explicit=mentions(text);
    if(!explicit.length&&/空桶/.test(text))explicit.push('water_jug');
    if(!explicit.length&&/水配给包|配给水|密封配给包/.test(text))explicit.push(/小/.test(text)?'water_ration_small':'water_ration');
    const key=preset||explicit[0]||(more?prior?.item:focus?.id);
    const item=key==='meal_cap'&&/中和|大份|小份/.test(q)?'dream_cap':key;
    if(!item&&tag&&direct.length){
      const selected=direct.filter(p=>W.tradeById.get(p.id).rule.route.split('、').includes(tag));
      return base('demand',{question:'哪些分支收'+tag+'？',answer:'按收购类别，可查'+selected.map(p=>W.purseLabel(p.id)).join('、')+'。请再按具体商品验货。',
        items:[],notes:['同名来客的需求不同。'],lab:null,people:selected.map(r=>r.id),topics:['market'],related:['refusal'],refs:unique(selected.flatMap(p=>p.refs))});
    }
    if(!item||!W.tradeGoods.has(item)||restricted(items.get(item))||!preset&&explicit.length>1)return;
    if(word&&clean.includes(word)&&L.words.get(item).some(n=>n.includes(word)&&clean.includes(n)&&!text.includes(n)))return;
    if(!direct.some(p=>!p.market)&&!more&&word&&norm(direct[0].market?.name)===word&&!prior&&!data.trade.forms[item])return;
    if(!explicit.length&&!preset&&!more&&/收什么|收啥|收哪些|收哪种|愿意买什么/.test(text))return;
    const price=q.match(/(?:议价|开价|报价|喊价)(?:是|为)?(\d+)(?![.\d|万千])/);
    const t=q.match(/第?([零一二两三四五六七八九十百千\d]+)天/);
    if(/[-.]\d+天/.test(q)||/议价|开价|报价|喊价/.test(q)&&!price)return;
    const pack=data.processing.packages[item],n=pack&&text.match(/(?:装|有|剩)(?:了)?(\d+)(?:瓶|片|条|颗|粒)/);
    const fill=Number(n?.[1]??(preset?pack.count:focus?.id===item?focus.variant?.content?.[1]||0:more?prior.fill||0:0));
    if((pack&&fill>pack.count)||n&&preset&&fill!==pack.count)return ask('请核对装量','原装最多 '+pack.count+' 份。');
    const priorUnit=!!fill&&/先卖.*瓶|卖过.*瓶|单瓶|卖过.*内容/.test(text);
    const again=!priorUnit&&/第二件|第二瓶|第二箱|第二笔|又一|已经卖|重复|同款|再收|再卖|再来一|卖过|买过/.test(text);
    const variant=L.chooseForm(item,q,focus?.id===item?focus.variant?.key:more&&prior.item===item?prior.variant:'base');
    if(data.trade.forms[item]&&!Object.hasOwn(data.trade.forms[item],variant))return unknown([item],[],'没有核到这种形态，请按图鉴里的实际外形选择。');
    const visual=pack&&fill?W.packValue(item,fill).view:data.trade.forms[item]?L.viewOf(item,variant):null;
    const pick=p=>marketResult(items.get(item),[p],t?cnInt(t[1]):0,again,+price?.[1]||0,false,{fill,priorUnit,visual});
    if(direct.length===1&&(rows.length===1||direct[0].buyer))return pick(direct[0]);
    if(direct.length===rows.length&&direct.length>1&&direct.some(p=>p.id===data.displayVisit.person))
      return marketResult(items.get(item),direct,t?cnInt(t[1]):0,again,+price?.[1]||0,false,{fill,priorUnit,visual});
    if(rows.length>1&&direct.some(p=>!p.market)){
      const choices=V.tradeChoices(direct,id=>pick(people.get(id)),{item,fill,again,priorUnit,variant});
      if(direct.length<rows.length)choices.notes=['这里只列本表可验货的分支。其他同名人物可能只带货、专门验水或未核实普通商品需求。'];
      return choices;
    }
  }
  function market(q,ids,has,focus){
    if(/售货机|售水机|水配给|配给水|配给包|回头客|囤水|收水器|供货商人脉|回收机|电话订|谁卖|哪[里儿]?买到|谁那.*买|买家.*怎么来/.test(q))return;
    const direction=/人人都收|所有人.*收|每个顾客.*收|卖给谁|卖给哪|出给谁|卖谁|谁.*(?:要|买|收|拿)|谁肯收|哪(?:些|个|位|种).*?(?:收|买|要)|谁愿意|销路|有人(?:要|收|买)|什么人收|找谁卖|什么人买|买家|收购人|who(?:buys|wants)|sellto/.test(q);
    const budget=/预算|钱包|有多少钱|能花多少|带多少钱|有几块钱/.test(q);
    const water=gradeIn(q.replace(/普通水(?=瓶|罐|桶)/g,'水'))!==-1||/(?:装|盛|灌)(?:了|着|满)?水|桶里.*水|瓶里.*水|水质[达是为]?\d|水的纯度|(?:装有|装着).*水的/.test(q);
    if(water&&!(gradeIn(q)==='spring'&&q.includes('上层区访客'))){
      if(q.includes('空间站工程师')&&!/烦躁/.test(q))return unknown(ids,['pure','market-day'],'空间站工程师收材料、模组、节点、工具和电池。负责验水的是烦躁的工程师，不能把两者的收购条件混用。');
      return;
    }
    if(/烦躁的工程师|买水居民|寻水拾荒|口渴的星际客|普通星际客/.test(q)){
      if(ids.length&&ids.some(k=>items.get(k).shoppers.length)&&/收|卖给|愿意买/.test(q))return unknown(ids,['pure','refusal'],'这里点名的是买水分支。要核对普通商品，请查看对应的商品收购分支。');
      return;
    }
    if(has('different'))return base('different');
    if(has('duplicates'))return base('duplicates');
    if(has('maid')&&!ids.length&&!budget)return base('maid');
    if(!direction&&!budget&&!/收吗|买不买|会收|收不收|不收|再收|肯收|能收|能卖给|可以卖给|会买|收什么|收哪些|买什么|要什么|收哪种|收啥|这类货|第二件|要吗|收.*吗|买.*吗/.test(q))return;
    let targets=marketPeople(q);
    if(!targets.length&&!direction)return;
    if(q.includes('上层区访客')&&q.includes('奢侈'))targets=targets.filter(p=>p.route==='奢侈品');
    if(q.includes('工程师')&&!q.includes('空间站工程师')&&(!ids.length||q.includes('水'))){
      if(!ids.length&&/水/.test(q))return;
      return ask('是哪一位工程师？','空间站工程师收材料、模组、工具等，烦躁的工程师另有买水分支。',['空间站工程师预算多少','烦躁的工程师预算多少']);
    }
    if(ids.length&&ids.some(k=>restricted(items.get(k))))return;
    if(!ids.length&&/纯水|卖水|买水|水卖|收水|水谁|喝水|水客/.test(q))return;
    const d=q.match(/(?:第)?(\d+)天/),day=Number(d?.[1]||0);
    if(/[-.]\d+天|[一二三四五六七八九十两百千万]天|第[零一二三四五六七八九十两百千万]/.test(q))return ask('请用整数填写天数','例如，空间站工程师第 20 天预算多少？');
    if(budget&&targets.length){
      if(/吸引力|声望|剩余|还剩|奖励|加成|扣除|已经|买了|花了|今天还/.test(q))return base('wallet',{answer:'需要本次初始金额、加成和已花费金额才能算余额。按这次顾客实际显示的预算核对，不能只看初始区间。'});
      if(targets.length>1){
        const narrow=targets.filter(p=>p.route.split('、').some(name=>q.includes(name)));
        if(narrow.length)targets=narrow;
      }
      const text=targets.map(p=>p.name+' '+moneyRange(W.marketBudget(p.id,day))+(p.pendingVisit?'（来访入口待核）':'')).join('，');
      return base('market-day',{question:'初始预算',answer:(d?'按内部第 '+day+' 天':'以内部天数 0 为基准')+'，'+text+'。',
        notes:['只看创建时的区间，不含吸引力、声望、升级或事件修正。已经成交的商品会消耗预算。'],people:targets.map(p=>p.id),
        items:[],lab:'',topics:['market','budget'],refs:unique(targets.flatMap(p=>p.refs))});
    }
    if(!ids.length&&targets.length&&/收什么|收哪些|买什么|要什么|收哪种|收啥/.test(q)){
      return base('demand',{question:'这次想买什么？',answer:targets.map(p=>p.name+'收'+p.route+(p.market.blocked?'，拒收'+p.market.blocked:'')+(p.pendingVisit?'（来访入口待核）':'')).join('。')+'。',
        notes:['请按来访对话确认分支。下方人物页可查看已通过检查的初始商品。'],lab:'',items:[],people:targets.map(p=>p.id),refs:unique(targets.flatMap(p=>p.refs))});
    }
    if(!ids.length&&direction){
      if(q.includes('电子元件'))ids=['common_electronic','rare_electronic','hypertech_electronic'];
      else if(q.includes('水瓶')&&!/瓶装泉水|水瓶盖/.test(q))ids=['bottled_water','mini_bottle','large_bottled_water','small_bottled_water'];
      else {
        const route=unique(ordinary.flatMap(p=>p.route.split('、'))).find(r=>q.includes(r));
        if(!route)return;
        const found=ordinary.filter(p=>p.route.split('、').includes(route));
        return base('demand',{question:route+'可以查哪些顾客？',answer:'明确收'+route+'的有'+found.map(p=>p.name).join('、')+'。',
          notes:['按收购标签初筛，具体物品可能被拒收。可以选定一件商品再看。'],lab:'',items:[],people:found.map(p=>p.id),refs:unique(found.flatMap(p=>p.refs))});
      }
    }
    if(!ids.length)return;
    if(ids.length>1)return {type:'choice',question:'要卖的是哪一件？',answer:'选择具体物品，分别核对收购记录。',items:ids,kind:'market',
      pick:id=>market(q,[id],has)};
    if(!direction&&!targets.length)return;
    if(!targets.length&&/(?:某|这个|那位|该)顾客|特定|哪个剧情|[谁哪].*几率/.test(q))return;
    const price=q.replace(/(\d)\|(?=\d{3}(?:[^0-9]|$))/g,'$1').match(/(?:议价|开价|报价|喊价)(?:是|为)?(\d+)(?![.\d|万千])/);
    if(/议价|开价|报价|喊价/.test(q)&&!price)return ask('这次议价是多少？','例如，普通电子元件议价 770，第 20 天谁收？');
    const key=ids[0]==='meal_cap'&&/中和|大份|小份/.test(q)?'dream_cap':ids[0];
    const state=L.chooseForm(key,q,key===focus?.id?focus.variant?.key:'base');
    if(data.trade.forms[key]&&!Object.hasOwn(data.trade.forms[key],state))return unknown([key],[],'没有核到这种形态，请按图鉴里的实际外形选择。');
    const selected=data.trade.forms[key]?L.viewOf(key,state):items.get(key);
    return marketResult(selected,targets,day,/第二|又一|已经卖|重复|同款|两卷|两个|第二笔|再次|买过/.test(q),Number(price?.[1]||0),/谁都|所有人|都收|人人|每个顾客/.test(q));
  }
  const rankOf=q=>/大师|四级|4级/.test(q)?3:/高级|三级|3级/.test(q)?2:/初级|一级|1级/.test(q)?0:/认证|二级|2级/.test(q)?1:null;
  function appraisal(q,ids,has,kind){
    if(!/鉴定|真值|实际价值|估价|仿生手|机械手|肋明治|肋排|三明治|燃料匣|等离子燃料|证书|入会/.test(q))return;
    if(/基础价|图鉴.*价|底价|占几格|单位价格/.test(q))return;
    q=q.replace(/(\d)\|(?=\d{3}(?:[^0-9]|$))/g,'$1');
    const truth=q.match(/(?:真值|实际价值|正确价值|真实价值|真价|原值)(?:是|为|有)?(\d+)/);
    const quote=q.match(/(?:报价|估价|报了|报到|报成|我报|报)(?:是|为|了)?(\d+)/);
    const rank=rankOf(q),chart=data.processing.appraisal;
    const difficulty=/挑战|赤字连连/.test(q)?'challenge':/困难|微薄利润/.test(q)?'hard':/轻松|漫天要价/.test(q)?'cozy':'normal';
    const mode=chart.difficulty[difficulty].mode;
    const impatient=q.match(/(?:不耐烦值?|不耐度)(?:是|为)?(\d+)/);
    const progress=q.match(/(?:当前|已有|现在)?进度(?:是|为)?(\d+(?:\.\d+)?)/);
    const cash=p=>number(p)+' ¢';
    if(/(?:报(?:价|了|到)?|真值|进度|不耐烦值?)-\d|(?:真值|报价|报到|估价|我报|不耐烦值?)\d+\.\d|\d+[千万元亿k]\d|\d+[万千亿k]|\d\|\d/.test(q)&&(truth||quote||impatient||/报价|真值|我报|报到|估价/.test(q)))
      return ask('请用非负整数填写报价和真值','例如“初级鉴定，真值 300 报 315”。真值必须大于 0。');
    if((truth||quote)&&!/议价|拍卖|收购|顾客预算/.test(q)){
      const initial={truth:truth?+truth[1]:null,quote:quote?+quote[1]:null,rank,difficulty,impatience:+(impatient?.[1]||0),progress:+(progress?.[1]||0)};
      if(/进度.*%/.test(q))return ask('进度请填点数','鉴定进度的百分比显示会向下取整，不能精确还原点数。可查本级门槛后填写当前点数。');
      if(truth&&!quote&&/完美|范围|怎么报|报多少|最高能报/.test(q)){
        const r=W.appraise({truth:initial.truth,quote:initial.truth,rank:rank??0});
        return base('accuracy',{question:'真值 '+cash(initial.truth)+'，报多少算完美？',answer:'完美报价为 '+moneyRange(r.perfect)+'，含两端。',
          initial:{...initial,quote:r.perfect[1]},blank:rank===null?['rank']:[],notes:['下面先填入完美区间的上限。实际收费还要看职级与当前耐心。']});
      }
      const missing=['truth','quote','rank'].filter(k=>initial[k]===null);
      const labels={truth:'鉴定真值',quote:'你的报价',rank:'当前证书等级'};
      if(missing.length)return base('app-fee',{question:'补齐本次估价条件',type:'clarify',answer:'还需要'+missing.map(k=>labels[k]).join('、')+'。真值可用各鉴定物的试算核对。',initial,blank:missing,
        topics:['appraise','hand','sandwich','fuel'],notes:['可写“初级、认证、高级、大师”区分四个职级，未知的条件不会当作 0 报价。']});
      const r=W.appraise(initial);
      const pts=progress?'进度 '+initial.progress+' → '+number(r.progress)+'。':'按 0 进度演示，已有进度可在下方补填。';
      return base('app-fee',{initial,question:r.name+' · 报 '+cash(initial.quote),answer:
        r.accepted?`${r.label}，可以通过。底费 ${r.base} ¢ 加报价的 ${r.rate}% 舍去小数，这笔鉴定费 ${cash(r.fee)}。`:
        r.label+'，'+r.reason+'。没有鉴定费。'+(r.walkout?'顾客离开。':'不耐烦升到 '+r.after+'。'),
        notes:['真值 '+cash(initial.truth)+'，完美区间为 '+moneyRange(r.perfect)+'。',mode+'，不耐烦起点 '+initial.impatience+'。'+(r.threshold?pts:'已满级。')]});
    }
    if(has('lost-cert')&&!/指南|手册/.test(q))return base('lost-cert');
    if(/指南|手册|鉴定书/.test(q)){
      if(/丢了|不见|扔了|补发|弄丢/.test(q))return unknown(ids,['app-guide','lost-cert'],'只核到入会或对应晋级时交付指南。丢失证书的补发规则不能直接套到指南上。');
      if(/机械手|仿生手/.test(q)&&!/三明治|肋明治|燃料匣/.test(q)&&kind==='obtain')return itemResult(items.get('hand_guide'),'obtain');
      if(has('app-guide'))return base('app-guide');
      if(ids.length===1&&kind)return itemResult(items.get(ids[0]),kind);
    }
    if(has('app-wait'))return base('app-wait');
    if(has('delay')&&!/晋级|晋升/.test(q))return base('delay');
    const project=/燃料匣|等离子燃料/.test(q)?'plasma_fuel':/三明治|肋明治|肋排/.test(q)?'ribwich':/机械手|仿生手/.test(q)?'hand':null;
    const solo=/只(?:想|要|能|可)?(?:接|要|允许|挑|选|收|鉴定)|单接|只留/.test(q);
    const stop=/关掉|关闭|停接|不接|不想|禁用|拒收|不要|禁止|不收|屏蔽/.test(q);
    if(project&&(solo||stop)){
      const result=chart.ranks.map((r,k)=>{
        const {pool,fixed}=W.appraisalCareer({rank:k});
        if(!pool.includes(project))return '未解锁';
        if(stop)return pool.length===1?'不能关掉唯一项目':fixed.includes(project)?'最新项目不能停接':'可以停接';
        return fixed.every(t=>t===project)?'可以只接这一类':'不能只接这一类';
      });
      const id=stop&&project==='plasma_fuel'?'no-fuel':'choose-estimate',name=items.get(project).name;
      const line=k=>chart.ranks[k].name+' '+result[k];
      return base(id,{question:name+(stop?'能停接吗？':'能只接这一种吗？'),
        answer:rank===null?result.map((_,k)=>line(k)).join('。')+'。':line(rank)+'。',
        notes:['激活自有证书打开「待鉴定物品」。满级前最新解锁的类别必须保留，任何等级至少保留一种。'],
        items:[project,...chart.ranks.map(r=>r.certificateId)],...(rank!==null?{lab:'career',initial:{rank,difficulty}}:{})});
    }
    if(has('no-fuel'))return base('no-fuel');
    if(has('choose-estimate')&&/肋明治|肋排|三明治/.test(q))return base('choose-estimate');
    if(/证书|鉴定客|鉴定委托|鉴定物品|鉴定种类/.test(q)&&/落空|概率|几率|摆在|摆哪|放哪|展示|不来|怎么用|有什么用|挑选|关闭|招来|选择|吸引/.test(q)){
      const n=q.match(/(?:落空|没来|未出现|没出)(?:了)?(\d+)(?:天|次)/);
      if(n&&rank!==null){
        const initial={rank,missed:+n[1],difficulty};
        const r=W.appraisalCareer(initial);
        return base('cert-client',{answer:r.name+'连续落空 '+initial.missed+' 次后，抽取参数 '+r.chance+'%。当天还需有空余名额。',lab:'career',initial});
      }
      if(rank!==null){
        const r=W.appraisalCareer({rank,difficulty});
        return base('cert-client',{answer:'证书直接放在展示柜。'+r.name+'的基础抽取参数为 '+r.chance+'%，进入候选后连续落空会逐步上升。当天还要有名额。',lab:'career',initial:{rank,difficulty}});
      }
      return base('cert-client');
    }
    if(has('app-rank')&&!has('patience')){
      if(rank!==null&&/晋级费|晋升费|升级费|要多少钱|花多少|多少进度|要几分|多少点/.test(q)&&!/升到|升为/.test(q)){
        const initial={rank,difficulty},v=W.appraisalCareer(initial);
        return base('app-rank',{lab:'career',initial,question:v.name+'如何再晋一级？',
          answer:v.promotion===null?'鉴定大师已是原版最高职级。':mode+'下，当前等级需要 '+v.threshold+' 点，升到下一等级要 '+cash(v.promotion)+'。'});
      }
      return base('app-rank');
    }
    if(has('join-fee')){
      if(/专家/.test(q)&&!/学徒|一贫如洗|矿工|水商|水培|农夫|化学家|养殖|拾荒|其他开局|其他职业|黑市|没选专家|没有专家|无专家/.test(q)){
        const d=W.appraisalCareer({difficulty}).join;
        if(/困难|普通|轻松|挑战|微薄利润|赤字连连|漫天要价|加价销售/.test(q))
          return base('join-fee',{answer:mode+'带专家特质，学徒或一贫如洗开局为 '+cash(d)+'，其他开局为 '+cash(d*3)+'。',initial:{difficulty},notes:['下方可切换开局加价条件，默认按学徒组显示。']});
        return base('join-fee');
      }
      const specialist=/专家/.test(q)&&!/学徒|一贫如洗|没有专家|没选专家|无专家|没专家/.test(q);
      const initial={difficulty,specialist,rank:0};
      if(!/困难|普通|轻松|挑战|微薄利润|赤字连连|漫天要价|加价销售/.test(q))return base('join-fee');
      return base('join-fee',{initial,answer:mode+'，'+(specialist?'按专家三倍计':'按未触发专家加价计')+'，首次入会 '+cash(W.appraisalCareer(initial).join)+'。',
        notes:[answers.get('join-fee').answer,...answers.get('join-fee').conditions]});
    }
    if(has('join'))return base('join');
    if(has('patience')){
      if(impatient){
        const start=+impatient[1];
        if(start>100)return ask('请核对不耐烦值','用 0 至 100 的整数。');
        return base('patience',{answer:start>=100?'提交时不耐烦已达 100，会直接结束。':'当前不耐烦 '+start+'，没有其他变化时，再失败 '+Math.ceil((100-start)/49)+' 次就会离开。'});
      }
      return base('patience');
    }
    if(has('accuracy'))return base('accuracy');
    if(has('fake')||has('sandwich-value')||/三明治|肋明治/.test(q)&&/\d+(号|年)/.test(q)){
      const y=q.match(/(\d+)年/),p=q.match(/(\d+)号(?:厂|工厂)?/),m=q.match(/(\d+)月/);
      if(/已经?开封|拆封了|开过封/.test(q)||y&&!(+y[1]>=425&&+y[1]<=429||+y[1]>=432&&+y[1]<=438)||p&&(+p[1]<1||+p[1]>35)||m&&(+m[1]<1||+m[1]>12))
        return base('fake',{answer:'只值 40 ¢。开封、批次以外的年份、无效月份或无效工厂编号，任一项就会使其他加价失效。',lab:null});
      if(has('fake')&&!/没开封|未开封/.test(q))return base('fake');
      const initial={year:y?+y[1]:null,plant:p?+p[1]:null,month:m?+m[1]:null};
      if(p){
        const place=initial.plant,price=chart.plants.high.includes(place)?'加 50':chart.plants.low.includes(place)?'减 50':'不加不减';
        return base('sandwich-value',{answer:'工厂 '+place+' 号在有效范围内，正品价格'+price+(price.startsWith('不')?'。':' ¢。')+'还要查包装、日期和配料。',initial,blank:Object.keys(initial).filter(k=>initial[k]===null).concat('logo')});
      }
      return base('sandwich-value');
    }
    if(has('fuel-value')){
      if(/(?:有|带|做了|加了)加固/.test(q)&&!/没有|不带|未|无/.test(q))return base('fuel-value',{initial:{seal:4,color:2,reinforced:true},answer:'有加固就拿不到 IGN 的 +750 ¢。若为高级色、无磨损、未破裂且螺丝不外露，则为 510 ¢。'});
      return base('fuel-value',{initial:{seal:4,color:2}});
    }
    if(has('fuel-grade')){
      const seal=['','wld','zhs','rnr'].findIndex((name,k)=>k&&q.includes(name));
      if(seal>0)return base('fuel-grade',{answer:['','WLD 要标准色或低级色，满足时加 60 ¢。','ZHS 要标准色，且无磨损、无破裂、无外露，加 120 ¢。加固不影响这项标志加价。','RNR 要标准色且不能破裂，满足时加 120 ¢。磨损或外露不取消这项加价。'][seal],initial:{seal}});
      return base('fuel-grade');
    }
    if(has('hand-value'))return base('hand-value');
    if(has('app-fee'))return base('app-fee');
  }
  function cleaningResponse(initial){
    const r=W.janitorial(initial);
    return base('janitor-cost',{initial,question:'内部第 '+r.day+' 天 · 清洁服务',
      answer:r.title+'。'+r.line,notes:[(initial.friend?'带「索耶的伙计」':'没有「索耶的伙计」')+
        (initial.damaged?'，店铺遭到破坏。':'，店铺未遭破坏。')+'按黑市声望 '+r.standing+' 计。未注明时假设清洁已启用、交易所已开放。'],
      visitor:{clean:initial},prompts:['那店铺被破坏呢','那黑市声望−40呢','那索耶的伙计呢']});
  }
  function barterResponse(initial,id='card-box'){
    const r=W.barterNight(initial);
    const kinds=r.rows.filter(t=>t.active&&t.key!=='cmd').map(t=>t.name+'箱');
    const missing=r.missing.map(t=>t.name+'箱还差 '+t.need+' 份。').join('');
    const rule=(kinds.length?'假设本期有'+kinds.join('、')+'促销':'按常驻指挥换卡')+'，只算所填卡片。';
    const note=r.service.can?rule+'未填的卡和权限按零算。':r.service.applied?'当晚仍会清理普通物品。':'当晚不清桶。';
    const sub=r.paid.length===1&&r.paid[0].id!=='gift'?r.paid[0].id:null;
    const result=r.title+'。'+(r.service.can?r.line:'')+r.warning+r.risk+missing+
      (r.paid.some(t=>t.id==='gift')?'随机卡各从治安、工程、医疗中抽，可重复。':'');
    return base(id,{question:'地下交易所 · 当晚换卡与换箱',answer:result,initial,notes:[note],items:sub?[sub]:[],subject:sub?'item:'+sub:'question',
      prompts:['再加一张指挥卡呢','那黑市声望−40呢','那垃圾桶升级后呢'],topics:['card-barter','exchange'],
      refs:topics.get('card-barter').refs,lab:'cardBarter',visitor:{swap:initial},related:[]});
  }
  function exchangeQuery(q,prior,has){
    const old=prior?.swap,clean=prior?.clean;
    const request=/兑换|换(?:个|一[个只]?|到|取|成|来|回)?(?:箱|卡|物资|医疗|治安|工程|后勤|物证)|换什么|能换|交易所|促销|换回|换出|指挥(?:钥匙)?卡换|交换|地下交易|换货|几张.+卡/.test(q);
    const service=/清洁费|清洁服务|打扫费|清理费/.test(q);
    const fee=service&&/收费|多少|怎么算|贵|钱|翻倍|费用|成本|免费|几块|价格|付|清洁费/.test(q);
    const again=!!(old||clean)&&/^(?:那|如果|再|换成|改成|加|还有|只有|另|我把|有|现在|去掉|不用|移到|没)/.test(q);
    if(!request&&!again&&!fee&&!/垃圾桶|清桶|清走|余卡/.test(q))return;
    if(/博士|杰克逊|补(?!差|给)|普通空白卡|追加|备货|卡牌|银行卡|名片|电话卡|水费|修理费|卖价|买价|维修费|用.*卡开箱/.test(q))return;
    const standing=q.match(/黑市(?:声望|信誉|好感)?(?:为|是|到|只有|负)?([+\-]?\d+(?:\.\d+)?)/);
    const banned=/黑名单|拉黑/.test(q),off=/不开清洁|没(?:开|用|启用|勾)(?:了)?清洁|关闭清洁|不(?:用|启用|勾)清洁|停用清洁/.test(q);
    const state=(v)=>{
      if(standing)v.standing=(standing[0].includes('负')?-1:1)*Number(standing[1]);
      else if(banned)v.standing=/没.*黑名单|不在黑名单|解除|取消/.test(q)?0:-40;
      if(off)v.serviceMode=1;
      else if(/清洁(?:服务)?(?:还)?没解锁|未解锁清洁/.test(q))v.serviceMode=0;
      else if(/(?:使用|开|勾|启用)清洁/.test(q))v.serviceMode=2;
      if(/交易所.*(?:没开|未开|没解锁)/.test(q))v.closed=true;
      if(/交易所.*(?:开了|已开|已解锁)/.test(q))v.closed=false;
      return v;
    };
    const day=q.match(/(?:第|内部)?([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)天/);
    if(fee||clean&&again&&(day||standing||off||banned||/破坏|砸|索耶|清洁/.test(q))&&!/卡|换箱/.test(q)){
      if(/每周|一周|合计|共几天|一个月|上限|自定义|贷款|多个|涨幅|累计/.test(q)||q.match(/天/g)?.length>1)
        return ask('按哪一天算清洁费？','目前只核对了四种原版难度的单晚清洁报价。请填当天内部日。',[],['janitor-cost']);
      if(!day&&!clean)return base('janitor-cost');
      const v=state({...clean});
      if(day)v.day=cnInt(day[1]);
      if(/被砸|砸了|被打砸|破坏|遭殃/.test(q))v.damaged=!/未被|没被|没有|未遭|没遭|没破坏|没砸|正常|没被破坏/.test(q);
      if(/索耶/.test(q))v.friend=!/没有索耶|没选|不带|没带|去掉|取消/.test(q);
      return cleaningResponse(v);
    }
    const msg=q.replace(/一次性(?:钥匙)?卡\((医疗|工程|治安|指挥|服务|补给|研发)\)/g,'$1卡')
      .replace(/一次性|普通(?=医疗|工程|治安|指挥)/g,'').replace(/钥匙卡|门禁卡/g,'卡').replace(/工程铸造厂|医疗舱|治安部/g,k=>k.slice(0,2))
      .replace(/物资箱/g,'箱').replace(/已破解(?:的)?(?:空白)?卡(?:里|中|上)?/g,'已存');
    const typed=/医疗|工程|治安|指挥/.test(msg),box=/换箱|医疗箱|治安箱|工程箱|箱子|促销/.test(msg);
    const keying=typed&&/卡|权限|次数|已存|箱/.test(msg);
    const follow=old&&again&&(keying||standing||off||banned||service||/垃圾桶|升[了级]|左上角|第\d+列|大嘴巴|难度/.test(q));
    if(has('barter-room')||/换箱.*(?:退卡|没收到|丢失|消失)|(?:卡.*扣|已扣).*箱.*(?:没|少)/.test(msg))return base('barter-room');
    if(has('trash-left')||/垃圾桶.*(?:卡.*清|清.*卡)|(?:多余|多放|剩余)的?卡.*(?:清|拿回|留)/.test(msg))return base('trash-left');
    if(!request&&!follow)return;
    if(/促销/.test(q)&&/(?:这周|本周|本期|这期|明天|下周|下一期|下次).*(?:哪些|哪几|哪3|哪三|是什么|有啥|有什么|会出|会刷)/.test(q))
      return base('exchange-week',{answer:'无法读取这一局抽到的项目。请打开地下交易所清单看当前 3 项，下一期也不能按日期确定。'});
    if(/已存/.test(msg)&&!typed&&/换|交易所/.test(q))return ask('已破解卡里有什么权限？','要看各类型剩余次数。只放一张没有次数的已破解卡不能兑换。',[],['stored-command','card-box']);
    if(!follow&&/交易所|促销/.test(q)&&/刷新|更新|每周|几天换|几天一换|轮换|一周/.test(q))return base('exchange-week');
    if(/促销/.test(q)&&/几率|概率|可能性|一起出|同时出/.test(q))
      return base('exchange-week',{answer:'每期 7 项选 3 项。按等机会估计，指定 1 项出现约 3/7，指定 2 项同时出现约 1/7，三种换箱全有约 1/35。'});
    if(/声望|好感|信誉/.test(q)&&has('card-renown')&&!standing)return base('card-renown');
    if(!follow&&(!typed&&!box||!keying&&!/换箱/.test(msg))&&!/卡.*换(?:物证|后勤)|(?:物证|后勤).*卡.*换/.test(msg))return;
    if(/后勤箱|物证柜|服务卡|补给卡|研发卡/.test(msg)&&/换|交易所|促销/.test(msg))
      return base('card-box',{question:'这张清单能换什么箱子？',answer:'本版只有治安、医疗、工程三种换箱促销。后勤箱、物证柜不在清单内，服务、补给、研发卡也不能支付这三笔。',items:[],lab:null,subject:'question'});
    if(!follow&&/幸运|开箱|箱里|抽取|补给|开锁|刷卡锁|模组|滤水器|磁带|芯片|签名|鉴定|修好|制造|购买|库存|来访|收购|价格|门锁|密码机|博士|解序器|插卡|写入/.test(msg))return;
    if(!follow&&!/换|交易所|促销|交换|地下交易/.test(msg)&&!(box&&/几张/.test(msg)))return;
    const gift=/指挥/.test(msg)&&/两张|能换什么|重复|抽|随机|概率|几率|哪几|几张卡|换回/.test(msg)&&!box;
    if(gift&&!/[\d一二两三四五六七八九十]张指挥/.test(msg))return base('command-gift',{answer:/概率|几率/.test(msg)?
      '给两张卡，每张分别从治安、工程、医疗抽。至少一张是指定类型约 5/9，两张都是指定类型约 1/9，抽到任意同型约 1/3。':
      '每晚最多用一张指挥卡或一次已存指挥换两张卡，每张都从治安、工程、医疗中独立抽取，可以重复。'});
    if(/指挥/.test(msg)&&/通用|万能|优先|代替|替代|补差|抵扣/.test(msg)&&!/\d张|[一二两三四五六七八九十]张/.test(msg))return base('stored-command');
    const v=state(follow?{...old}:W.barterPreset('none'));
    if(/升级|扩建/.test(q))v.big=!/没|未|不升|初始/.test(q);
    if(/左上角/.test(q))v.col=v.row=1;
    const pos=q.match(/第?(\d+)列第?(\d+)行/);
    if(pos){v.col=+pos[1];v.row=+pos[2];}
    if(/大嘴巴/.test(q))v.loud=!/没有|不带|没带|去掉/.test(q);
    for(const [word,k] of [['轻松','cozy'],['普通难度','normal'],['困难','hard'],['挑战','challenge']])if(q.includes(word))v.difficulty=k;
    const chan=Object.fromEntries(data.barters.offers.map(o=>[o.name,o.key]));
    const add=/再加|加上|还有|另加|又放|再放|又加|再来|多放|多加/.test(msg);
    const channels=Object.keys(chan).filter(t=>msg.includes(t));
    const target=channels.filter(t=>t!=='指挥'&&(msg.includes(t+'箱')||msg.includes(t+'促销')));
    const none=/没有促销|无促销|没促销|不在促销|不在清单|没有.*促销/.test(msg);
    const nums='([+\\-]?\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百]+)',part='(医疗|治安|工程|指挥)';
    let changed=0,remainder=msg;
    const set=(word,n,stored)=>{
      const key=(stored?'held':'loose')+chan[word];
      const x=cnInt(n);
      v[key]=(add&&x>=0?v[key]||0:0)+x;changed++;
      return ' ';
    };
    remainder=remainder.replace(new RegExp('(已存|存了?|存有)?(?:有)?'+nums+'(张|次|份|个)(?:已存的?|存的)?'+part+'(?:卡|权限|次数)?','g'),
      (raw,prefix,n,what,k)=>set(k,n,!!prefix||what==='次'||/存|权限|次数/.test(raw)));
    remainder=remainder.replace(new RegExp('(已存|存了?)?'+part+'(卡|权限|次数)?(?:里|上)?(?:已存|有|剩余|还剩|存了)?'+nums+'(张|次|份|个)','g'),
      (raw,prefix,k,what,n,unit)=>set(k,n,!!prefix||unit==='次'||/存|权限|次数/.test(raw)));
    if(/(?:有|加|放|剩|存)?(?:\d+(?:\.\d+)?|[一二两三四五六七八九十百]+)(?:张|次|份|个)/.test(remainder)||/差\d|半张|半次|改写|改造|任意卡|无限次/.test(msg))
      return ask('卡片类型和数量还需核对','请分别写清一次性卡的张数与已存权限次数，例如“3 张医疗卡和 1 次已存指挥能换医疗箱吗”。',[],['card-box','stored-command']);
    if(!changed&&!follow){
      if(/指挥/.test(msg))return base(box?'stored-command':'command-gift');
      if(channels.length===1){
        const k=chan[channels[0]],n=data.barters.offers.find(t=>t.key===k).price;
        return base('card-box',{question:channels[0]+'箱怎么兑换？',answer:'本期有'+channels[0]+'箱促销时，用 '+n+' 份'+channels[0]+'卡或权限换 1 箱。每晚最多一次。',
          subject:'item:'+k+'_box',items:[k+'_box',k+'_keycard'],initial:W.barterPreset(k+'_box')});
      }
      return base('card-box');
    }
    for(const name of (target.length?target:channels.filter(t=>t!=='指挥')))v['deal'+chan[name]]=!none;
    if(none&&!target.length)for(const t of data.barters.offers)if(t.key!=='cmd')v['deal'+t.key]=false;
    return barterResponse(v,box&&/指挥/.test(msg)?'stored-command':channels.length===1&&channels[0]==='指挥'&&!follow?'command-gift':'card-box');
  }
  function trading(q,ids,has,kind){
    if(/基础价|底价|占几格|外框|价格表|英文名/.test(q))return;
    if(/集水器|净水器|机器/.test(q)&&/模组|模块/.test(q)&&/搭配|怎么配|用什么|选什么|什么好|换什么|先堆/.test(q))return base('module');
    if(has('exchange-week'))return base('exchange-week');
    if(/节点/.test(q)&&/换(?:成|回|到|取|一[个块件])?(?:模组|模块)|拿.*节点.*换|两[个件枚]?节点.*换/.test(q))return base('swap-node');
    if(/(?:滤水器|滤芯).*换(?:成|回|到|取)(?:高级|普通|新)/.test(q))return base('exchange-filter');
    if(/地下交易所/.test(q)&&/没开|没解锁|未开启|未开放|没开放/.test(q))return base('access-trade');
    if(has('swap-node'))return base('swap-node');
    if(/滤水器|旧滤芯/.test(q)&&/能换吗|能换不|换一个|换一件|换普通/.test(q))return base('exchange-filter');
    if(has('exchange-filter'))return base('exchange-filter');
    if(has('access-trade')&&!has('module-swap'))return base('access-trade');
    if((has('module-swap')||/换(?:出|回|成|到|质量|性能|效率|什么|啥)/.test(q)&&/模组|模块/.test(q))&&
        (!/集水|净水器|机器|配装|怎么装|怎么拆|装在|安装/.test(q)||/交易所|垃圾桶/.test(q))){
      if(/神经核心|受限核心/.test(q)&&!/性能|效率|质量|超频|环保|精炼/.test(q))
        return base('module-swap',{answer:'两件模组交换成功后，先有 1% 几率得到受限神经核心。即使交出过受限核心，这一步也不排除它。'});
      const parts=q.split(/(?:去|可以|有机会|能)?换(?:出|成|到|回|来|取)?/);
      const offers=mentions(norm(parts[0])).filter(k=>items.get(k).tags.includes('模组'));
      for(const [word,k] of Object.entries({性能:'performance',效率:'efficiancy',质量:'quality',超频:'overclock',环保:'eco',精炼:'fineness'})){
        const id='system_module_'+k;
        if(parts[0].includes(word)&&!offers.includes(id)&&!offers.some(a=>items.get(a).name.includes(word)))offers.push(id);
      }
      if(offers.length===1&&/两[块个件枚]|(?:2|二)个|同款|相同|一样|两个|一对/.test(parts[0]))offers.push(offers[0]);
      if(offers.length===2){
        const [one,two]=offers,r=W.exchangeModule(one,two);
        const groups=[...new Set(r.rows.filter(v=>v.weight>0).map(v=>v.weight))].sort((a,b)=>b-a);
        const text=groups.map(g=>{
          const matches=r.rows.filter(v=>v.weight===g);
          return matches.map(v=>items.get(v.id).name).join('、')+(matches.length>1?'各':'')+'约 '+matches[0].percent.toFixed(2)+'%';
        });
        const excluded=r.rows.filter(v=>v.weight===0).map(v=>items.get(v.id).name);
        return base('module-swap',{question:'交 '+offers.map(k=>items.get(k).name).join(' 和 '),initial:{one,two},
          answer:'受限神经核心 1%。'+text.join('，')+'。'+(excluded.length?'普通池排除'+excluded.join('、')+'。':''),
          notes:['按两件实物已成功交换估算，回报还要有空间放回垃圾桶。'],items:unique([...offers,...r.rows.map(v=>v.id)])});
      }
      if(offers.length===1||offers.length>2)return base('module-swap',{type:'clarify',question:'实际交给交易所哪两件？',answer:'需要选定两件实物。可以是两件同款，选中后按剩余权重计算。',
        initial:offers.length===1?{one:offers[0]}:{},blank:offers.length===1?['two']:['one','two']});
      return base('module-swap');
    }
    if(has('trash-trade'))return base('trash-trade');
    if(has('eleanor')&&!/剩|还要|已经过|恢复|回满/.test(q))return base('eleanor');
    if(has('perfume-stack'))return base('perfume-stack');
    if(has('perfume-regen')){
      if(/普通香水|普通同步|普通.*香水|本源|费洛蒙/.test(q)&&!/自动/.test(q))return base('perfume-regen',{lab:null,answer:'普通款没有自动补充。普通「同步」用空会销毁，每 3 晚恢复 1 次的是埃莉诺送的自动补充型。'});
      const a=q.match(/(?:还剩|剩余|剩下|剩|有)(\d+)次/),b=q.match(/(?:累计|进度|已经|已过|已等|等了)(\d+)(?:天|晚|夜)/);
      const n=q.match(/(?:再等|再过|之后过)(\d+)(?:天|晚|夜)/);
      if(a||b){
        const initial={uses:a?+a[1]:null,elapsed:b?+b[1]:null,nights:n?+n[1]:0};
        const blank=['uses','elapsed'].filter(k=>initial[k]===null);
        if(blank.length&&initial.uses!==5)return base('perfume-regen',{type:'clarify',initial,blank,answer:'还要核对当前剩余次数和这一轮累计补充进度。进度可填 0、1 或 2 晚。'});
        const r=W.perfume({...initial,elapsed:initial.elapsed||0});
        return base('perfume-regen',{initial,answer:'从现在起还需 '+r.fullAfter+' 晚回满。'+(n?'经过 '+initial.nights+' 晚后有 '+r.uses+' 次。':'')});
      }
      return base('perfume-regen');
    }
  }
  function storageAnswers(q,ids,kind,has) {
    const grids=ids.filter(k=>items.get(k).fields.storageGrid);
    if(grids.length===1&&items.get(grids[0]).expandedGrid&&/升级|扩容/.test(q)&&/格|容量|多大|装多少/.test(q))
      return itemResult(items.get(grids[0]),'inside');
    const packs=data.processing.packages;
    const packed=grids.filter(k=>Object.hasOwn(packs,k));
    const safe=ids.every(id=>!restricted(items.get(id)));
    if(!safe)return;
    if(has('bag-shop')&&!/军用|儿童/.test(q)){
      if(/上门|来店|来访|特殊库存/.test(q))return base('bag-shop');
      const d=q.match(/(?:第|内部)?(\d+)天/),m=q.match(/(?:投资(?:加成)?|加成)(?:为|是)?\+?(\d+)/);
      if(d||m){
        const day=Number(d?.[1]||0),bonus=Number(m?.[1]||0);
        if(!d||/投资\d+(?:块|¢|钱|元)|投资了\d+|天.*天/.test(q))
          return {...ask('需要当前天数和投资加成','填内部天数和已经计入的投资加成，投资花费不能直接作为点数。',[],['bag-shop']),lab:'backpacks',blank:['day','bonus']};
        const own=/已经有|已有|持有|我有|买过|有了/.test(q);
        const initial={day,bonus};
        if(own){
          if(grids.length!==1)return {...ask('已持有哪些背包？','请在下方勾选已经持有的具体款式。',[],['bag-shop']),lab:'backpacks',initial};
          for(const size of ['large','medium','small'])initial[size]=grids.includes('backpack_'+size);
        }
        const r=W.backpacks(initial);
        const list=r.options.map(o=>items.get(o.id).name+' '+(o.owned?'跳过':number(o.chance)+'%'));
        return base('bag-shop',{question:'内部第 '+day+' 天的博士常规背包库存',initial,
          answer:list.join('，')+'，三款都没入选 '+number(r.none)+'%。',
          notes:['按亲自到店、常规库存、投资加成 '+bonus+' 点计算。未注明的款式按未持有，可在下方修改。','小挎包单独判定。这里计算的是入选机会，不保证摆放成功。']});
      }
      return base('bag-shop');
    }
    if(!grids.length)return;
    if(/还剩|剩余|还空|还有几|还可以放几|还能装几|还能放几|还可以装几/.test(q)&&/格|片|瓶|条|粒|张/.test(q))
      return ask('当前已经放了多少？','这里只能查初始内部格位和满装预设。要算剩多少，还需要现有物品的数量、形状和位置。',[],['bag-size','strip-pack']);
    if((/更能装|哪个.*(?:容量|格|大|装得多)|差几格|多几格|多多少格|差多少格|比较|对比/.test(q)&&grids.length===2)||has('bag-size')){
      const [a,b]=has('bag-size')?['backpack_medium','backpack_large']:grids;
      const left=W.storage(a),right=W.storage(b);
      const diff=Math.abs(right.inner-left.inner),outside=Math.abs(left.outer-right.outer);
      return base('bag-size',{question:left.name+'和'+right.name+'的内部格位',
        answer:left.name+'内部 '+left.inner+' 格，'+right.name+'内部 '+right.inner+' 格，'+(diff?'相差 '+diff+' 格。':'内部格数相同。')+'外部占格相差 '+outside+' 格。',
        initial:{a,b},notes:['不扣当前已有内容，也不保证同一个物品在两种容器中都能放入。'],items:[a,b]});
    }
    const interior=/内部|里面|容量|多大空间|装(?:下|得下|得了|有)?(?:几|多少)格|放(?:下|得下|得了|有)?(?:几|多少)格|有(?:几|多少)格|多少个格子/.test(q);
    if(grids.length===1&&ids.length===1&&interior&&!/格.*(?:条|张|片|粒|瓶)|现在还剩|剩余空间|装了/.test(q))return itemResult(items.get(grids[0]),'inside');
    if(grids.length===1&&ids.length===1&&kind==='shape'&&!/占|外框|外面|本体|尺寸|几乘几/.test(q)){
      const i=items.get(grids[0]),s=W.storage(i.id);
      if(i.expandedGrid)return itemResult(i,'inside');
      return {...itemResult(i,'inside'),question:i.name+'的占格与内部格位',answer:i.name+'外部占 '+s.outer+' 格，内部为 '+L.fieldValue('storageGrid',s.grid)+'。'};
    }
    if(!packed.length&&/装|放|塞|套/.test(q)&&
       (grids.filter(k=>/^(?:backpack_|kids_backpack|fanny_pack|satchel)/.test(k)).length>=2||
       /(?:背包|挎包|腰包).*(?:套|装|放|塞).*(?:背包|挎包|腰包|机器)|机器.*(?:放进|装进|塞进).*(?:背包|腰包|挎包)/.test(q)))
      return base('nesting',{items:ids});
    if(!packed.length||!/(?:装|放|塞|收|填|几条|几张|几瓶|几粒|几片|多少条|多少张|多少瓶|多少粒|多少片|几份|多少份)/.test(q))return;
    if(packed.length>1)return base('box-label');
    const box=packed[0],pack=packs[box],other=ids.filter(k=>k!==box),seed=box==='nutrifruit_seed_packet';
    const subject=items.get(box).name;
    if(seed&&/(?:种子包|种子袋|一包营养果种子).*(?:种子包|种子袋|一包营养果种子)/.test(q))
      return base('seed-pack',{answer:'不能。种子包虽然带种子标记，但还带有容器标记，装填检查会专门排除容器。'});
    if(seed&&/背包|储藏区|机器区|腰包|挎包/.test(q)){
      const insideBag=/(?:种子包|种子袋|一包营养果种子).{0,6}(?:放|装|塞)(?:到|进|入|在)|(?:背包|腰包|挎包|储藏区|机器区).{0,7}(?:放|装|塞)(?:下|进)?(?:一包营养果种子|营养果种子包|种子包|种子袋)/.test(q);
      if(insideBag){
        if(/机器区|走私|专用|化学师/.test(q))return unknown(ids,['nesting'],'请核实具体容器，专用容器不能直接套用普通储藏区的规则。');
        return base('nesting',{answer:'整包种子可以放进自己的普通储藏区，不能直接塞进普通背包。单粒种子另算。',items:ids});
      }
    }
    const id=seed?'seed-pack':box==='water_test_container'?'strip-pack':'box-label';
    if(other.length>1)return ask('要检查哪件物品？','一次填一种包装和一件想放进去的物品。',[],[id]);
    const allowed=pack.allowed.map(k=>items.get(k).name).join('、');
    const otherId=other[0],yes=pack.allowed.includes(otherId);
    if(!otherId&&/(装|放|塞)(?:进|下)?[^几多少哪啥什满得回]*吗$/.test(q)&&!/装满|装几|装多少|还有|放几/.test(q))
      return ask('想放进去的是哪件物品？',subject+'核实可装的原版物品有'+allowed+'。请使用具体物品名称。',[],[id]);
    const note='满装预设是 '+pack.count+' 份'+items.get(pack.product).name+'。当前已有内容物和物品归属会影响实际放入。';
    return base(id,{question:subject+'的装填条件',
      answer:otherId?(yes?'可以，':'不行，')+items.get(otherId).name+(yes?'符合':'不符合')+subject+'的接收标记。':
        subject+'的内部格位是 '+L.fieldValue('storageGrid',items.get(box).fields.storageGrid)+'。满装预设为 '+pack.count+' 份'+items.get(pack.product).name+'。',
      notes:['可接受的原版物品有'+allowed+'。',...(otherId?[note]:['未标明的物品需要核对实际名称，不能按类似叫法推断。'])],
      items:unique([box,...other,...pack.allowed]),refs:[pack.ref,pack.rule,'DirectoryUtils.CreateInventoryWindow']});
  }
  function programming(q,ids,has,kind){
    if(!/编程[器机]|词条|自学习|挂载|过载|退化|改写|重洗|洗模组|能洗|洗出|洗练|洗炼|模组舱|模组仓|扩建套件|接收器|节点|提取器|卡住|空白模组|负反馈|互斥|共存/.test(q))return;
    if(['price','shape','obtain'].includes(kind)&&!/升级.*耗电|洗出|写入|改写|卡住|扩建.*几格/.test(q))return;
    if(has('program-blank'))return base('program-blank');
    const cfg=data.processing.programming;
    const part='(自学习算法|自学习|顶部挂载|侧边挂载|接收器|退化|过载|负反馈|优质|劣质)';
    const key=name=>Object.entries(cfg.names).find(([,label])=>name===label||name==='自学习'&&label==='自学习算法')?.[0];
    if(/同时|一起|互斥|冲突|共存|同一块|同一件|兼容/.test(q)){
      const matches=[...q.matchAll(new RegExp(part,'g'))].map(m=>key(m[1]));
      if(matches.length===2){
        const [kept,target]=matches;
        const ok=W.rewrite({kept}).options.includes(target);
        const names=cfg.names[kept]+'和'+cfg.names[target];
        return base('program-pair',{question:names+'能同时写入吗？',
          answer:names+(ok?'可以共存，实际仍须从合法候选中抽取。':kept===target?'是同名特性，不能写两遍。':'互斥，无法靠编程器同时写入。'),
          notes:['按七种可编程模组的原版规则核对。已经要改掉的旧特性不会再次选中。'],initial:{kept,current:''}});
      }
    }
    if(has('program-kept')){
      const held=q.match(new RegExp('(?:保留|留着|锁定|不动)(?:了|的|一个|一个是|的是)?'+part))?.[1]||
        q.match(new RegExp(part+'(?:保留|不动)'))?.[1];
      const old=q.match(new RegExp('(?:洗掉|改掉|洗去|换掉|重洗|改写)(?:的是|了)?'+part))?.[1];
      if(!held||old===held)return {...ask('要保留的是哪一条？','在下方选保留的特性和需要改写的旧特性。空槽请保持空槽。',[],['program-kept']),lab:'rewrite'};
      const kept=key(held),current=key(old)||'';
      const item=ids.find(k=>cfg.modules.includes(k));
      if(ids.some(k=>items.get(k).fields.mount&&!cfg.modules.includes(k)))return base('program-pool');
      const result=W.rewrite({kept,current,item});
      return base('program-kept',{question:'保留'+cfg.names[kept]+'时的候选',
        answer:(old?'改掉'+old:'另一槽为空时')+'可抽到'+result.names.join('、')+'。'+(old?'':'若有旧特性，还要从这些候选中删掉它。'),
        notes:[result.unusual?'这两条平常不能同时洗出，请重新核对面板。':'排除同名和与保留槽互斥的特性，剩余候选随机取一条。'],
        initial:{kept,current,item}});
    }
    for(const k of ['learning','mount-side','node-touch','bay-size','extractor'])if(has(k))return base(k);
    if(has('overvolted')&&!has('program-pool'))return base('overvolted');
    if(has('program-upgrade')&&!/耗电|多少电|电量|不充|没充|每晚|一晚/.test(q))
      return base('program-upgrade',{initial:{model:1,step:2,supply:48,stored:0}});
    if(has('program-start')&&!/耗电|多少电|没充|电量/.test(q))return base('program-start',{initial:{stored:0,model:+/超科技/.test(q)}});
    if(has('program-power')||(/编程[器机]/.test(q)&&/充能|攒几|攒多少|电池|存几/.test(q))){
      if(/上限|攒|存几|最多/.test(q)&&!/一晚|过夜|每晚/.test(q))return base('program-power',{answer:'普通型最多存 6 次，也就是 144 点。超科技型没有这条上限，储能按整数保存。'});
      const grade=q.match(/(\d+|[一二两三四五六七八九十])级/);
      if(grade&&/普通/.test(q)&&!/超科技/.test(q))return base('program-upgrade');
      if(/(?:[负\-]\d+|\d+\.\d+)级|\d+级.*\d+级|升了?\d+级|[一二三四五六七八九十]{2,}级/.test(q))
        return ask('请填当前等级','只填一台超科技编程器的当前等级，用正整数表示。',[],['program-power']);
      const hyper=/超科技/.test(q)||!!grade,step=grade?count(grade[1]):1;
      if(hyper&&!grade&&!/初始|刚买|没升级|新买|没升过|基础/.test(q)){
        return base('program-power',{initial:{model:1,stored:0},blank:['step'],answer:'超科技型每晚需要 24 × 当前等级 的电量。请补充当前等级，初始为 1 级。普通型每晚固定请求 24 点。'});
      }
      if(!hyper&&!/普通/.test(q))return base('program-power');
      const battery=q.match(/电池(?:的电量|电量)?(?:只剩下?|还剩下?|剩下?|只有|还有|为|是)?(\d+)(?![\d.])/);
      const rate=W.programmer({hyper,step}).rate;
      const supply=battery?Number(battery[1]):rate;
      const r=W.programmer({hyper,step,supply});
      const label=hyper?step+' 级超科技型':'普通型未满时';
      return base('program-power',{question:label+'的过夜供电',answer:label+'每晚需要 '+number(rate)+' 点电。'+
        (battery&&!r.paid?'电池只有 '+number(supply)+' 点，本晚不扣电也不充能。':'供足时可增加 '+step+' 次改写机会。'),
        initial:{model:+hyper,step,stored:0,supply},notes:['这里算一晚的新增次数。总次数还要看已存电量和当天成功改写的次数。','普通型上限 6 次，满额不再取电。']});
    }
    if(has('program-pool'))return base('program-pool');
  }
  function plumbingAnswers(q,ids,has){
    const table=data.processing.plumbing;
    if(has('tank-ras'))return base('tank-ras');
    if(has('planner-save'))return base('planner-save');
    if(/净水器|净化器|集水器|水培系统|售水机|蒸发器/.test(q)&&!/扩容|储水罐.*升级/.test(q))return;
    if(has('tap-sale')&&!/净化|滤芯|过滤|混合|旧水|加了|纯水/.test(q))return base('tap-sale');
    if(/卖给|谁收|收吗|谁要|能卖|收什么|买家|谁买/.test(q))return;
    if(has('pipe-cost')&&!/基础价|物品价格|卖给|收购/.test(q)){
      const from=/管道畅通|已开(?:通)?(?:了)?铁锈水/.test(q)?3:
        /已有沟渠|已开(?:通)?(?:了)?沟渠|有了沟渠|从沟渠水/.test(q)?2:
        /水商开局|已有水资源交易|已开(?:通)?(?:了)?水资源交易|从水资源交易之后/.test(q)?1:0;
      const to=/铁锈水|锈水|两条|两种水|全部|全开|两级|两根|全解锁|一共/.test(q)?3:
        /水资源交易/.test(q)&&!/接水|接通|水管|供水|直供|水龙头/.test(q)?1:from===2?3:2;
      const difficulty=Object.keys(table.difficulty).find(k=>q.includes(table.difficulty[k].mode.slice(0,-2))||q.includes(table.difficulty[k].name))||'normal';
      const favor=q.match(/恩惠(?:有|为|=|还剩)?(\d+)|(\d+)(?:点)?恩惠/);
      const initial={from,to,difficulty,pillar:/下层区传奇/.test(q),wild:/眼中钉/.test(q)?-1:/红人/.test(q)?1:0,favor:Number(favor?.[1]||favor?.[2]||0)};
      if(/自定义|专家|跨行|外行|折扣|没(?:有)?(?:王尔德的)?红人|没有下层区/.test(q))
        return base('pipe-cost',{type:'clarify',answer:'请先核对当前进度和优惠。专家需要确认水务是否已经开组、已开的其他外行组数。自定义倍率不在这里推算。',initial});
      const r=W.pipeCost(initial);
      const stage=from?'按已开通到'+table.upgrades[from-1].name:'按从零解锁';
      return base('pipe-cost',{question:table.upgrades[to-1].name+'的解锁费用',initial,
        answer:r.rows.length?`${table.difficulty[difficulty].mode}，${stage}计算，共 ${number(r.total)} ¢。恩惠抵扣 ${number(r.used)}，还需现金 ${number(r.cash)} ¢。`:'已开通目标，不必再付费。',
        notes:[r.rows.map(t=>t.name+' '+number(t.cost)+' ¢').join('，'),'未注明的优惠按无、难度按普通估算。未说明接哪条管时，先算能接水的第一条。',to===2?'继续开到铁锈水直供，合计需 '+number(W.pipeCost({...initial,to:3}).total)+' ¢，含本次。':''].filter(Boolean)});
    }
    const capacity=q.match(/(\d+(?:\.\d+)?)(ml|毫升|升|l)/);
    const ml=capacity?+capacity[1]*(/^(l|升)$/.test(capacity[2])?1000:1):null;
    const draws=q.match(/(?:接|灌|装)(?:了|水|满|过)?([零一二两三四五六七八九十]|\d+)(?:次|回)/);
    if(has('tap-change'))return base('tap-change');
    const refill=/(已有|还剩|混水|混合|剩下|原有|余液|里有水)/.test(q)&&/接水|续接|再接/.test(q)&&/水桶|水瓶|水罐|水龙头|管线|容器/.test(q);
    if(has('tap-fill')||refill||draws&&/水管|水龙头|水桶|水罐|空罐|接水/.test(q)){
      if(/滤芯|过滤/.test(q))return base('tap-fill',{type:'clarify',lab:null,
        answer:'装有滤芯时，接水每次最多注入 9,999,999 µL，实际留下的量还要看滤芯。不能用无滤芯的次数推断。'});
      if(refill||/已有|还剩|混水|混合|剩下|原有|余液/.test(q)){
        const old=q.match(/(?:已有|原有|还剩|剩下)(\d+(?:\.\d+)?)(ml|毫升|升|l)/);
        if(old&&capacity&&draws&&capacity.index<old.index&&/(?:桶|罐|瓶|容积|容量)/.test(q.slice(0,old.index))){
          const prior=+old[1]*(/^(l|升)$/.test(old[2])?1000:1),steps=count(draws[1]);
          const initial={capacity:ml,prior,steps},r=W.tapFill(initial);
          return base('tap-fill',{question:'已有余液，还要接几次？',initial,
            answer:`容量 ${number(ml)} mL，原有 ${number(prior)} mL。无滤芯接 ${steps} 次后，${r.room?'还差 '+number(r.room)+' µL':'已经装满'}。`,
            notes:['只知道原有液量时可以算空位。要算混合后的纯度，还需原有杂质总量和当天管线纯度。']});
        }
        return base('tap-fill',{type:'clarify',blank:['capacity','prior'],
          answer:'有余液也能继续接水。无滤芯时每次最多加 9,999,999 µL。请填总容量和接水前已有的液量，旧水会和新水混合。'});
      }
      const vessel=ids.map(k=>items.get(k)).find(i=>i.fields.capacity);
      const size=ml??(vessel?vessel.fields.capacity/1000:null);
      if(!size&&!capacity)return base('tap-fill',{type:'clarify',answer:'每次最多 9,999,999 µL。还需要空容器总容量。',blank:['capacity']});
      const steps=draws?count(draws[1]):Math.ceil(size*1000/table.dose);
      const r=W.tapFill({capacity:size,steps});
      return base('tap-fill',{question:'空容器要接几次？',initial:{capacity:size,steps},subject:vessel?'item:'+vessel.id:'item:faucet',subjectView:vessel?null:'changed',items:vessel?[vessel.id,'faucet']:['faucet'],
        answer:`空容器 ${number(size)} mL，完全装满要 ${r.full} 次。`+(draws?`接 ${steps} 次后，${r.room?'还差 '+number(r.room)+' µL':'已经装满'}。`:''),
        notes:['按空容器、同一水源、无滤芯计算。未给容量时按图鉴初始值估算。已扩容请在下方调整。','每日管线纯度不改变接水次数。下方的 90% 是成分试算示例。']});
    }
    if(has('tank-upgrade')&&!/哪里|谁卖|谁收|在哪|材料价格/.test(q)){
      const metal=/废金属压块|压实|压块/.test(q);
      if(metal)return base('tank-upgrade',{answer:'扩容入口核到的是单份废金属和金属锭。不能把压块直接按多份扩容量计算。'});
      const grades=['废金属','极低','低','中等','高','极高','完美'];
      const mat=/废金属/.test(q)?0:/极高/.test(q)?5:/极低/.test(q)?1:grades.findIndex((name,i)=>i>0&&q.includes(name)&&q.includes('锭'));
      const times=q.match(/(\d+|[一二两三四五六七八九十])(?:份|块|次)/);
      if(mat<0||/还是|对比|和.*锭|混用|再用|外观|标称/.test(q))return base('tank-upgrade');
      const v={current:ml??table.start,material:mat,count:times?count(times[1]):1};
      const r=W.reservoir(v);
      const name=mat?data.processing.ingots[mat-1].name+'金属锭':'废金属';
      return base('tank-upgrade',{initial:v,question:name+'给储水罐扩容',
        answer:r.actions?`从 ${r.current/1000} L 起，扩容 ${r.actions} 次后是 ${r.after/1000} L。${r.lost?'末次有 '+r.lost/1000+' L 超出上限。':''}`:'已达 50 L 上限，不能继续扩容。',
        notes:[`每次标称增加 ${r.gain/1000} L。从当前容量起，使用同一种材料一共 ${r.needed} 次可到顶。`,'按锭的真实纯度计算。没有注明起始容量时从初始 20 L 算起。']});
    }
    if(has('tank-size'))return base('tank-size');
    if(/铁锈水|沟渠水/.test(q)&&/每天|每日|刷新|重抽/.test(q))return base('tap-day');
    for(const key of ['tap-day','pipe-unlock','tap-source'])if(has(key))return base(key);
  }
  function fridgeAnswer(q,ids,has) {
    if(!ids.includes('fridge')&&!/冰箱|冷冻柜|冷藏区.*冷冻区|冷冻区.*冷藏区/.test(q))return;
    if(/基础耗电|占几格|占多少格|外框|外形|占格|多少钱买|哪[里儿]买|卖给谁|谁收/.test(q))return;
    const bill=/扣钱|收费|扣费|花钱|交钱|付费|收钱|账单|计费|服务费|扣款|电费/.test(q);
    const power=bill||/电量|用电|耗电|费电|扣电|取电|掉电|电耗|能耗|[几多](?:少)?[点度格]?电|电池/.test(q);
    const space=/几格|多少格|几行|能放多少|能装多少|最大容量|内部空间/.test(q);
    if(!bill&&/怎么.*省电|如何.*省电|省电.*怎么|降低.*耗电/.test(q))return base('fridge-upgrade');
    if(!power&&!space){
      if(has('fridge-goods')&&/能放|能不能放|可以放|放得进|放不进|放进去|能装/.test(q)&&/空瓶|酒瓶/.test(q)){
        return base('fridge-goods',{question:'哪些瓶子能放进冰箱？',
          answer:'先看物品归属和类型。酒瓶不能放，自己拥有、未被排除的液体容器可以放，空瓶也算一件物品。还要有足够的连续空格。'});
      }
      return;
    }
    const level=label=>{
      const v=q.match(new RegExp('(?:'+label+')(?:了|到|升到|升级|升了)?(满级|拉满|满|[-+]?\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十]+)(?![.0-9]|[点度格]电)'))||
        q.match(new RegExp('(满级|\\d+|[零一二两三四五六七八九十]+)(?:级|次)(?:'+label+')'));
      if(!v)return null;
      return /满/.test(v[1])?7:count(v[1]);
    };
    let storage=level('扩容|扩建|扩充'),efficiency=level('节能|省电|能效');
    const maximum=/最多|最大|满级|全满|满配|升满|到顶/.test(q);
    if(/全满|全升满|都满|双满|满配/.test(q))storage=efficiency=7;
    if(space&&storage==null&&maximum)storage=7;
    if([storage,efficiency].some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>7)))
      return ask('请核对冰箱升级次数','扩容和节能分别是 0 到 7 次的整数。',[],['fridge-upgrade']);
    const present=/空瓶|还有货|有饮料|有东西|放了|剩了|放着|留着|剩下|有货/.test(q)&&
      !/没(?:有)?(?:放|货|东西|空瓶)|一个.*(?:没有|没留)|没有任何|取走|清走/.test(q);
    const empty=!present&&/全空|都空|完全空|清空|空的|空冰箱|空了|没货|没有货|没东西|没有东西|没放|没装|啥也没|啥都没|什么也没|什么都没/.test(q)&&
      !/只有|只清空|只剩|其中一|一边空|不空|没清空/.test(q);
    const initial={storage:storage??0,efficiency:efficiency??0,empty};
    const r=W.fridge(initial);
    const settings=`扩容 ${initial.storage} 次、节能 ${initial.efficiency} 次`;
    if(space&&!power){
      return base('fridge-upgrade',{initial,question:'冰箱内部能放多少格？',
        answer:`按扩容 ${initial.storage} 次算，冷藏 ${r.chill} 格、冷冻 ${r.freeze} 格，共 ${r.chill+r.freeze} 格。两个区分开摆放。`,
        notes:['初始不扩容，每次扩容增加 8 格，最多扩容 7 次。冰箱本身在店内的外框另算。',...answers.get('fridge-upgrade').conditions]});
    }
    const entry=answers.get('empty-fridge');
    if(bill||/转换器/.test(q)){
      return base('empty-fridge',{question:'冰箱的电池和服务账单怎么分开查？',
        answer:'先查电流转换器。开启服务时，账单按额定需求和可抵扣储能结算，不看冰箱里有几件货。两个区域完全空才跳过本轮电池取电，空瓶也算一件。',
        notes:['请分开看普通电池的前后电量和转换器服务账单。账单不能证明冰箱实际扣了电。',entry.conditions[1]]});
    }
    if(/满级|升满|到顶|(?:升级|升了|升到)(?:了)?[\d一二三四五六七八九十]/.test(q)&&storage==null&&efficiency==null)
      return ask('升的是扩容还是节能？','扩容会加电耗，节能会减电耗。请分别给出升级次数。',['冰箱扩容7次，节能0次，耗电多少','冰箱两项全满耗电多少'],['fridge-upgrade']);
    if(storage==null&&efficiency==null&&!space&&!/多少电|几[点度格]电|多少[点度格]电|(?:电量|耗电|电耗|能耗)(?:是|为|量|量是)?多少|未升级|没升级|初始|原装/.test(q))
      return base('empty-fridge');
    return base('empty-fridge',{initial,question:'冰箱这一轮会扣多少电？',
      answer:`${settings}，额定耗电 ${r.power} 点。`+(empty?'两区完全空时本轮扣 0 点。':`只要任一区有物品，供电充足时本轮扣 ${r.cycle} 点。两区都空则扣 0 点。`),
      notes:['只算普通电池，未给出的升级次数按 0 演示。空瓶算一件物品。',...entry.conditions]});
  }
  const namesByID=new Map();
  for(const [id,names] of L.words)for(const name of names){
    if(!namesByID.has(name))namesByID.set(name,[]);
    namesByID.get(name).push(id);
  }
  // Match the complete noun phrase. A word such as “质量” in an item's name is not an intent.
  const simpleIntents={
    use:/^(?:有啥用|有什么用|干嘛的?|干什么|有何用|用途|用处|作用|怎么用|是什么|是啥|介绍|有啥作用|是干嘛的|是干什么的|怎么使用)$/,
    obtain:/^(?:哪里能获得|在哪(?:里|儿)?(?:买|拿|获得|找|能买到)?|哪(?:里|儿)?(?:能|可以)?(?:买到?|拿到?|获得|得到|找|有|搞到?|弄到?)|谁卖|哪里掉落|获取途径|如何(?:获取|获得|拿到|入手)|怎么(?:才|能|才能|可以)?(?:获取|获得|买到?|拿到?|得到?|弄到?|入手|刷到)|出处|来源|哪来的?)$/,
    shape:/^(?:几格|外框|外部占几格|占地|占几格|占多少格|占格|尺寸|形状|几乘几|多少格|外形)$/,
    price:/^(?:基础价(?:多少|是多少)?|价格|底价|单价|价值|多少钱|什么价|值多少钱|值几块|值多少|值几钱)$/,
    inside:/^(?:内部几格|内部多少格|内部容量|里面几格|有几格|能装几格|能装多少格|里面有几格)$/,
    capacity:/^(?:容量|容量多少|容量多大|能装多少水|能装多少|有几升|几升|能装几升|装多少毫升|多少毫升)$/,
    charge:/^(?:电量上限|储电上限|满电多少|能存多少电|容量多少电)$/,
    market:/^(?:卖给谁|谁收|哪(?:个|些)顾客收|哪个顾客买|谁买|怎么卖)$/
  };
  function objectRequest(s,focus){
    const raw=s.replace(/^(?:请问|请教|问一下|我想知道|想问一下|麻烦问下)/,'').replace(/(?:呀|啊|呢|吗|嘛|吧|哦|呀谢谢|谢谢)$/,'');
    const directName=(text,action)=>{
      const kind=Object.keys(simpleIntents).find(k=>simpleIntents[k].test(action));
      if(!kind)return;
      const preset=L.lookupPreset(text);
      if(preset){
        if(['use','obtain','price','shape','inside','market','capacity'].includes(kind))return itemResult(L.viewOf(preset),kind);
        return;
      }
      if(text==='水瓶'&&!['price','market','charge'].includes(kind)){
        const bottles=data.items.filter(i=>i.waterTrade&&i.name.startsWith('水瓶（')).sort((a,b)=>a.fields.capacity-b.fields.capacity);
        if(bottles.some(i=>i.id===focus?.id))return itemResult(focus,kind);
        return {type:'choice',kind,items:bottles.map(i=>i.id),question:'想查哪种水瓶？',
          answer:bottles.map(i=>i.name+' '+number(i.fields.capacity/1000)+' mL').join('、')+'。选一种继续查。'};
      }
      const matches=L.formSearch(text);
      if(matches.length&&!namesByID.has(text)&&/^(?:小份|大份|普通|巨大|特大|中和后?|未中和|已受精|未受精|受精|的|水培|梦帽菇|食用帽菇|填料草|韧棉纤维|营养果|阴沟罗非鱼卵|植皮罗非鱼卵|罗非鱼卵)+$/.test(text)){
        const selected=matches[0];
        if(['market','price','shape','use','overview','obtain'].includes(kind))return itemResult(selected,kind);
      }
      const ids=namesByID.get(text);
      if(!ids)return;
      const options=ids.map(k=>items.get(k));
      if(options.some(restricted)&&!['shape','price'].includes(kind))return;
      if(ids.length>1&&!ids.includes(focus?.id))return {type:'choice',kind,items:ids,
        question:'具体是哪一件？',answer:'这个名称有不止一个对应物品，请看编号和外形后选择。'};
      const i=ids.includes(focus?.id)?focus:options[0];
      if(kind==='market'&&!i.waterKind&&!W.tradeGoods.has(i.id))return;
      if(kind==='price'&&i.waterTrade&&/^(?:空|纯水)/.test(text)&&!action.includes('基础价'))return;
      if(kind==='capacity'&&i.id==='water_tank')return;
      if(i.fields.storageGrid&&['几格','多少格'].includes(action))return;
      if(kind==='inside'&&!i.fields.storageGrid)return;
      // These phrases directly ask for a specific acquisition or interaction covered in a reviewed FAQ.
      if(kind==='obtain'&&['fuel_guide','ribwich_guide'].includes(i.id)&&action.includes('获得'))return base('app-guide');
      if(kind==='obtain'&&i.id==='energy_credit_hyp'&&action.includes('买'))return base('smuggler');
      if(kind==='use'&&['module_extractor','module_extractor_advanced'].includes(i.id)&&action==='怎么用')return base('extractor');
      return itemResult(i,kind);
    };
    for(let end=raw.length-1;end>=1;end--){
      const r=directName(raw.slice(0,end),raw.slice(end).replace(/^(?:到底|要|的)/,''));
      if(r)return r;
    }
    const prefix=raw.match(/^(谁卖|哪里买|哪里能买到|怎么获得|如何获得|哪里能获得|谁收|怎么用|介绍|怎么使用)(.+)$/);
    if(prefix)return directName(prefix[2],prefix[1]);
  }
  function schedule(q,has){
    if(has('water-appointment'))return base('water-appointment');
    if(has('retired-intro')||/退休.*(?:提前来|还没到.*来|单独预约)|(?:为什么|怎么)(?:就|还)?来了?退休废料客/.test(q))return base('retired-intro');
    if(has('retired-sign')&&!/\d+天/.test(q))return base('retired-sign');
    if(!q.includes('退休')&&/^(?:养鼠人|水产养殖户)(?:第.*天|啥时候|什么时候|几号|哪天|多久|几天|隔几天).*来/.test(q))q='退休'+q;
    if(!q.includes('退休')||!/来|第.*天|隔几天|几天|排班|日程|几号|哪天|几时|什么时候/.test(q)||
      /哪里能买|库存|概率|几点钟|带什么|买到|几率|指南|带来什么/.test(q))return;
    const known=data.processing.weekly.filter(t=>q.includes(people.get(t.person).name));
    const dayText=q.match(/(?:第|今天|现在|内部|^)(\d+|[零一二两三四五六七八九十])天/);
    if(!known.length&&!/退休商人|退休来客|退休的?有哪些|退休的?人/.test(q))return;
    if(known.length>1||!dayText&&!known.length)return base('retired');
    const day=dayText?count(dayText[1]):0,merchant=known[0]?.person||'';
    const all=W.visitDates({day,merchant});
    if(!merchant){
      const today=all.filter(t=>t.today),next=all[0].next;
      return base('retired',{question:'内部第 '+day+' 天的退休商人',initial:{day},
        answer:today.length?'日期符合的有'+today.map(t=>people.get(t.person).name).join('、')+'。开局或解锁条件分别判断。':
          '这天没有退休商人排班。下一次是内部第 '+next+' 天。',people:(today.length?today:all.filter(t=>t.next===next)).map(t=>t.person)});
    }
    const t=all[0],p=people.get(merchant);
    const time=!dayText?'常规周表从内部第 '+t.first+' 天起，每隔 7 天查一次。例如第 '+t.first+'、'+(t.first+7)+'、'+(t.first+14)+' 天。':
      t.today?'内部第 '+day+' 天符合排班，下次是第 '+t.after+' 天。':
      '内部第 '+day+' 天没有这条排班，下一次是第 '+t.next+' 天。';
    const first=/解锁|第一次|首次|最早|预约|提前|初次|开局/.test(q);
    return base('retired',{question:p.name+'什么时候来？',answer:(first?t.extra:'')+time+'条件为'+t.gate+'，还要没有被缺货牌拒接。',
      initial:{day:dayText?day:t.first,merchant},subject:'person:'+merchant,people:[merchant],
      notes:[...(first?[]:[t.extra]),'日期只算常规排班。自有缺货牌的名单会合并。通过日程检查后仍有来客过滤。'],
      refs:unique([...answers.get('retired').refs,...p.refs]),related:['retired-sign'],topics:merchant==='retired-water'?['retired','supplier']:['retired']});
  }
  function bottleQuestion(q,has){
    if(/3d|芯片|大瓶啤酒|酒瓶/.test(q))return;
    const power=q.match(/(\d+)点?电(?!池|子)|(?:电量|余电|剩电|还有电)(?:为|是|剩|为止)?(\d+)/);
    const sizes=[/小号?瓶|小号水瓶/,/标准瓶|标准水瓶|中号?瓶/,/大号?瓶|大号水瓶/].flatMap((x,k)=>x.test(q)?[k]:[]);
    if(!has('bottle-power')&&!(sizes.length&&/打|制瓶/.test(q)&&/电|耗材|原料/.test(q)))return;
    if(!sizes.length||sizes.length>1)return base('bottle-power');
    const t=data.processing.bottles[sizes[0]],item=items.get(t.id);
    const upgrades=q.match(/(?:升级|升了?|升到|强化)(?:了|过|到|了几次)?(\d+|[零一二两三四五六七八九十])(?:级|次)?/);
    const amount=q.match(/(?:印|做|打|造|制|要|想要|出)(\d+|[一二两三四五六七八九十])(?:个|只|瓶|份|个装)?(?:小|中|标准|大|水瓶|瓶)/);
    const level=upgrades?count(upgrades[1]):/没升级|未升级|零升级|初始|出厂/.test(q)?0:/满级|升满/.test(q)?9:null;
    const energy=power?Number(power[1]||power[2]):null,n=amount?count(amount[1]):1;
    if(/(?:\d\.\d+|-\d+)点?电|(?:\d\.\d+|-\d+)(?:个|只|瓶)/.test(q))return ask('请核对整数','瓶数填正整数，电量和升级次数填非负整数。',[],['bottle-power']);
    const r=W.bottleRun({bottle:t.id,upgrades:level??t.level,power:energy??n*t.cost,quantity:n});
    const quantity=amount?n:energy==null?1:Math.max(1,r.possible);
    const initial={bottle:t.id,upgrades:level??t.level,quantity,power:energy??r.cost};
    const result=r.remaining?'还需升级 '+r.remaining+' 次，当前不能打印。':
      energy==null?(amount?n+' 只共需 '+r.cost+' 电。':'')+'请留出 '+t.w+' × '+t.h+' 的连续空位。':
      amount?'计划打 '+n+' 只共需 '+r.cost+' 电。'+(r.short?'还差 '+r.short+' 电。':'电量够，余 '+r.left+' 电。'):
      energy+' 电最多打 '+r.possible+' 只，余 '+(energy%t.cost)+' 电。';
    return base('bottle-power',{question:item.name+' · 打印用电',answer:(t.level?'累计升级 '+t.level+' 次解锁，':'无需升级，')+'每只 '+t.cost+' 电。'+result,
      notes:[(level==null?'未指定升级次数，按已解锁计算。':'')+'每次取走空瓶。打印不用耗材。输出区放不下时本次不扣电。'],initial,
      subject:'item:bottle_printer',items:['bottle_printer',t.id,'common_electronic']});
  }
  // Only typed, bounded parameters may carry over from one question on this page.
  // Never concatenate a previous question or infer the charge from a sprite.
  const valueIds=[...items.values()].filter(i=>i.waterTrade||i.cellValue);
  const quoteWords=valueIds.flatMap(i=>L.words.get(i.id).map(w=>[w,i.id])).sort(([a],[b])=>b.length-a.length);
  function quoteModels(q){
    let rest=norm(q);
    const found=[];
    for(const [name,id] of quoteWords){
      let at=rest.indexOf(name);
      while(at>=0){
        const end=at+name.length;
        if(!(/[a-z0-9]$/.test(name)&&/[a-z0-9]/.test(rest[end]||'')||
             /^[a-z0-9]/.test(name)&&/[a-z0-9]/.test(rest[at-1]||''))){
          found.push([at,id]);rest=rest.slice(0,at)+' '.repeat(name.length)+rest.slice(end);
        }
        at=rest.indexOf(name,end);
      }
    }
    return unique(found.sort(([a],[b])=>a-b).map(e=>e[1]));
  }
  const cnInt=word=>{
    if(Number.isFinite(+word))return +word;
    if(word.length===1)return count(word);
    if(!/^[零一二两三四五六七八九十百千]+$/.test(word))return NaN;
    let total=0,pending=0,place=1e4;
    for(const ch of word){
      const unit=({千:1000,百:100,十:10})[ch];
      if(!unit){if(pending)return NaN;pending=count(ch);continue;}
      if(unit>=place||(!pending&&(total||unit!==10)))return NaN;
      total+=(pending||1)*unit;pending=0;place=unit;
    }
    return total+pending;
  };
  const quoteDefaults={wear:0,actual:-1,market:0,event:0,final:100};
  function quoteSummary(v,lab,extra={}){
    const cell=lab==='cellQuote',item=items.get(v.model);
    const code=cell?(v.model==='energy_credit_dis'?'dis-value':'cell-value'):
      v.actual>=0?'water-fake-value':v.grade===6?'unknown-water-price':'water-value';
    const key=cell?'cell-value':'water-value';
    const req=cell?['model','charge']:['model','ml',...(v.ml===0?[]:['grade'])];
    const blank=req.filter(k=>v[k]==null||v[k]==='');
    const initial=Object.fromEntries(Object.entries(v).filter(([,x])=>x!=null&&x!==''));
    const group={lab,initial,blank,quote:{lab,...initial},items:item?[item.id]:[],subject:'question',subjectView:null,
      examples:[],topics:[key],refs:topics.get(key).refs,related:['price'],people:[],notes:[],
      question:(item?.name|| (cell?'储电电池':'水和容器'))+' · '+(cell?'余电估值':'装量与估值')};
    if(blank.length){
      const what=blank.map(k=>({model:cell?'电池型号':'容器型号',ml:'装入量',charge:'剩余点数',grade:'当前水质'})[k]).join('、');
      const range=cell&&item?item.name+'从空到满估值 '+item.cellValue[0]+'–'+W.cellPrice(item.id,item.fields.charge).value+' ¢。':'';
      return base(code,{...group,type:'clarify',answer:range+'还需要'+what+'。'+(cell?'看实际点数，外观只有分档。':'不同容量和水质不能套用同一个价格。'),
        ...extra});
    }
    const r=W.quoteBill(v);
    return base(code,{...group,subject:r.view?'item:'+item.id:'question',subjectView:r.view,
      answer:r.title+'。'+r.detail,notes:[cell?'未计市场、其他特性与议价。':'按单件实际装量估算，未计其他特性和议价。纯水按装量示意，其他档位只展示完整的满装样本，实际配比可能不同。'],...extra});
  }
  function quoteCompare(lab,list){
    const results=list.map(v=>W.quoteBill(v));
    const diff=results[0].value-results[1].value;
    const itemsList=unique(list.map(v=>v.model));
    const key=lab==='cellQuote'?'cell-value':'water-value';
    return base(key,{question:'按相同条件比较单件估值',subject:'question',subjectView:null,items:itemsList,
      lab:null,topics:[key],refs:topics.get(key).refs,related:['price'],people:[],examples:[],
      answer:results.map(r=>r.title).join('，')+'。'+(diff?'前者比后者'+(diff>0?'高':'低')+' '+number(Math.abs(diff))+' ¢。':'两者相同。'),
      notes:results.map((r,k)=>items.get(list[k].model).name+'　'+r.detail).concat('按单件估算，不保证实际成交金额。'),
      comparisons:list.map((v,k)=>({model:v.model,view:results[k].view}))});
  }
  function ticketQuestion(q){
    if(/预测|必中|稳赚|出什么号|中奖概率|中奖率|中奖几率|期望|硬币|食用帽菇|换刮刮|易物|售货机|刮刮乐叠|一叠|配方|头像|哪种外观|形象/.test(q))return;
    const rep=/彩票代表|lotteryrep/.test(q),scratch=/刮刮乐|刮刮卡/.test(q);
    if(/彩票说明/.test(q)&&/补|给我|回访|介绍|几份|重发|第几段|没收到/.test(q)||
       rep&&/送什么|给什么|发说明|没收到|送说明|第一次.*(收到|领|拿)|首次.*什么/.test(q))return base('lottery-guide');
    if(rep&&/收旧|收什么|收购|要什么票|收中奖|卖给/.test(q)&&/票|刮刮/.test(q))
      return base('prize-redeem',{question:'彩票代表收什么票？',people:['stock-CreateLotteryRep'],answer:'代表验货看中奖标记。没开奖的普通彩票、未中的旧票都不符合。自有的中奖彩票还可以直接使用领奖。'});
    if(!scratch&&(rep||/彩票|开奖/.test(q))&&/来吗|会来|哪天|时候来|上门|出不出|开奖|开吗|公布|有代表|来不来/.test(q)){
      const when=q.match(/第([零一二两三四五六七八九十百千\d]+)天/);
      const perk=/赌博成瘾/.test(q)&&!/没选|不选|没有|没拿|没带|没点/.test(q);
      if(rep&&!when&&!perk)return base('lottery-rep');
      if(when||perk&&rep){
        const day=when?cnInt(when[1]):4;
        if(!(day>0&&day<=1000000&&Number.isInteger(day)))return unknown();
        const initial={day,perk},r=W.lotteryVisit(initial);
        return base('lottery-rep',{question:'第 '+day+' 天 · '+(perk?'赌博成瘾':'普通开局'),initial,answer:r.title+'。'+r.detail});
      }
    }
    if((scratch||rep||q.includes('彩票'))&&!/硬币|整叠|换|抽奖|节日|旧票|旧彩票|中奖|刮几张/.test(q)&&
       /卖几张|摆几张|补货|补几张|补一张|补吗|补票|买完|买走|买不完|卖完|限购|又多|买了.+还[有剩]/.test(q)){
      const a=q.match(/([零一二三四五六七八九十两百\d]+)张(?:普通)?彩票/),b=q.match(/([零一二三四五六七八九十两百\d]+)张刮刮乐/);
      if(!a&&!b)return base('lottery-restock');
      const tickets=a?cnInt(a[1]):0,cards=b?cnInt(b[1]):0;
      if(!(tickets>=0&&tickets<=10000&&cards>=0&&cards<=5))return base('lottery-restock');
      const initial={tickets,cards},r=W.lotteryVisit(initial);
      return base('lottery-restock',{initial,question:'彩票代表 · 买走后补几张？',
        answer:'普通彩票尝试补 '+r.refill+' 张，刮刮乐不补。原来摆足 5 张的话还剩 '+r.remaining+' 张。买的这些按基础价共 '+number(r.bill)+' ¢。'});
    }
    if(!scratch)return;
    if(/重抽|重排|重新打开|幸运变化|幸运提高/.test(q))return base('scratch-luck');
    if(/两格|2格|显示|没刮完|还不能兑|能直接兑|领取|领奖|兑奖|兑不了|第三格/.test(q)&&!/[三3][个格]相同/.test(q))return base('scratch-pair');
    if(!/相同|一样|一对|三连|营养果|图案|奖金|果糊|杯子|猫咪|猫猫|小猫|合成肉|泥炭|汽水|红罐/.test(q))return;
    const count=q.match(/([二两三23])[个格枚只]?/);
    if(!count||/不是|除了|不含|不同|种子|果树/.test(q))return base('scratch-pay');
    const marks=[/营养果|紫果/,/果糊|杯子/,/猫咪|猫猫|小猫/,/合成肉|泥炭/,/汽水|红罐/];
    const index=marks.findIndex(re=>re.test(q));
    if(index<0||marks.filter(re=>re.test(q)).length!==1)return base('scratch-pay');
    const s=index+1,n=cnInt(count[1]),initial={s1:s,s2:s,s3:n===3?s:0};
    const r=W.scratchCheck(initial);
    return base('scratch-pay',{initial,question:'刮刮乐 · '+n+' 个'+data.scratchSymbols[index].label,answer:r.title+'。'+r.detail});
  }
  function unknownCell(q){
    if(/(?:\d+|[一二三四五六七八九十])(?:型|代)|电池[ivx]+/.test(q.replace(/(?<![\d一二三四五六七八九十])(?:2|二)(?:型|代)|电池ii(?![ivx])/g,''))||
      /(?:超级|太阳能|高级|巨型|核能|小型|锂|三号|四号|三代|强力|大号)电池/.test(q))
      return unknown([],[],'没有核实这个电池型号。可算普通、2 型、自充电和一次性四种储电电池。');
  }
  function batteryPicture(q,focus,prior){
    const last=prior?.lab==='cellQuote'?prior.model:focus?.cellValue?focus.id:null;
    if(!/电池|余电|energy_?credit/.test(q)&&!(last&&/^(?:那|改|换|其实|不对|剩|显示|图标|还有)/.test(q)))return;
    if(!/显示|图标|亮[几一二三四五六七八九\d]格|为什么.*空|空图|看起来|长什么样|有电却|像没电|电量条|点.*几格/.test(q)||
       /供电|放进|打开|带动|能带|开启|取电|充能器|升[级到]|每[天晚]|编程|博士|杰克逊|机器|坏掉|行情|折扣|市场|实际成交|占几格|满装|改装|假的|几块|水桶|充到|多少钱买|怎么获得|买入/.test(q))return;
    if(/超科|无限电池|energy_?credit_?hyp/.test(q))return base('cell');
    const bad=unknownCell(q);if(bad)return bad;
    const models=quoteModels(q).filter(k=>items.get(k).cellValue);
    const point=[...q.matchAll(/([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)(?:点|电(?!池)|度电)/g)];
    const percent=[...q.matchAll(/([+-]?\d+(?:\.\d+)?)%/g)];
    if(models.length>1||point.length>1||percent.length>1)return ask('按哪一节电池看？','请给出一节电池的型号和点数或显示的百分比。');
    const specific=/一次性/.test(q)?'energy_credit_dis':/自充/.test(q)?'energy_credit_breeder':
      /(?:2|二)型|二代|电池ii(?![ivx])/.test(q)?'energy_credit_ext':
      /普通|基础|能量电池|energy_?credit/.test(q)?models[0]||'energy_credit':null;
    const n=point.length?cnInt(point[0][1]):null;
    const pct=percent.length?+percent[0][1]:null;
    const id=specific||last;
    if(!id){
      if(/值多少|价|卖多少|值钱|多少钱/.test(q))
        return ask('是哪种储电电池？','相同百分比下，点数和底值都会随型号改变。请补充普通、2 型、自充电或一次性。');
      if(pct===0||/没电|空图|空了|空的/.test(q))return base('cell-picture');
      return ask('是哪种电池？','图标取决于型号和剩余点数。普通与自充电上限 100 点，2 型 250 点，一次性 1,000 点。');
    }
    const item=items.get(id),cap=item.fields.charge;
    if(n!=null&&(!Number.isInteger(n)||n<0||n>cap)||pct!=null&&(!Number.isInteger(pct)||pct<0||pct>100))
      return ask('请核对电量',item.name+' 的点数应为 0–'+cap+' 之间的整数，百分比应为 0%–100% 之间的整数。');
    const level=pct??(/没电|空图|空了|空的/.test(q)?0:null);
    if(n==null&&level==null){
      return base('cell-picture',{subject:'question',items:[id],question:item.name+' · 看电量图标',
        answer:cap+' 点满电。图标按剩余百分比向下取整后分档，依次从 0%、1%、10%、30%、50%、70%、90% 开始。请用实际点数确认。',
        notes:['图鉴可切换 7 档原版外观，充电和消耗时用同一组分界。']});
    }
    if(n==null)return batteryQuote(level+'%',[id],null,()=>false);
    const {view,value,pct:shown}=W.cellPrice(id,n);
    const band=item.view.states.find(x=>x.key===view);
    const warn=pct!=null&&pct!==shown?'给出的 '+pct+'% 和点数不符。':'';
    return quoteSummary({model:id,charge:n},'cellQuote',{question:item.name+' · 图标和余电',
      answer:warn+item.name+'剩 '+number(n)+' 点，占上限 '+number(cap)+' 点的 '+number(n*100/cap)+'%，取整后显示 '+shown+'%。'+
        (shown===0&&n?'空图仍有余电。':'')+'这一档对应 '+band.label+'。按实际点数估值 '+value+' ¢。',
      notes:['外观按上限的百分比分档，不能由图标精确反推点数。单件估值未计市场、议价和其他特性。']});
  }
  function batteryQuote(q,models,last,has){
    const bad=unknownCell(q);if(bad)return bad;
    if(has('cell-value')&&!/[值价钱]/.test(q))return base('cell-value');
    if(has('dis-value')&&/每点|怎么算价格|怎么估价/.test(q)&&!/\d+点/.test(q))return base('dis-value');
    if(/(?:2|二)型|二代|电池ii(?![ivx])/.test(q)&&models.length<=1)models=['energy_credit_ext'];
    if(!models.length&&/自充/.test(q))models=['energy_credit_breeder'];
    if(!models.length&&/一次性/.test(q))models=['energy_credit_dis'];
    if(!models.length&&/普通/.test(q))models=['energy_credit'];
    if(!models.length&&last?.model)models=[last.model];
    if(/(?:[2-9]|[一二两三四五六七八九十百千]\S*?)(?:块|个|节)(?:普通|一次性|自充电|能量|2型|二型)*电池/.test(q.replace(/(?:一|1)(块|个|节)/g,'')))
      return ask('先看每块的余电','每块电池单独取整。请给出每一块的型号和剩余点数。');
    if(/行情|特性|折扣|涨价|事件|二手|破旧|加价|打折/.test(q))
      return unknown(models,[],'余电估值只覆盖底值和剩余点数。没有把这项额外修正套进普通估值。');
    const raw=[...q.matchAll(/([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)(点|%|格|电量|电(?!池))/g)];
    if(raw.some(m=>m[2]==='格'))return ask('要看确切点数','图标的一格对应一段电量。请看剩余点数，或告诉我显示的百分比。');
    if(models.length>2||raw.length>1||raw.length&&/满电|空电|没电|半电/.test(q))
      return ask('两块电池要按什么条件比？','可以给两种型号和相同点数，或问两种都满电时的估值。');
    const full=/满电|充满|电量满|满的/.test(q),empty=/没电|空电|电量空|耗尽|用完|空的/.test(q);
    const plain=q.match(/(?:剩余|剩下|剩|余电|电量|改为|改成|换成)(?:了|是|为|=)?([+-]?\d+(?:\.\d+)?)(?![\d.型代])/);
    const n=raw.length?cnInt(raw[0][1]):plain?+plain[1]:null;
    if(raw[0]?.[2]==='%'){
      const i=items.get(models[0]);
      if(!i||models.length>1||!Number.isInteger(n)||n<0||n>100)return ask('请核对电量百分比和型号','请给出一块电池显示的整数百分比，范围为 0% 至 100%。');
      const cap=i.fields.charge,lo=Math.ceil(n*cap/100),hi=Math.min(cap,Math.ceil((n+1)*cap/100)-1);
      if(lo===hi)return quoteSummary({model:i.id,charge:lo},'cellQuote');
      const a=W.cellPrice(i.id,lo),b=W.cellPrice(i.id,hi);
      return quoteSummary({model:i.id},'cellQuote',{subject:'item:'+i.id,subjectView:a.view,
        answer:`${i.name} 显示 ${n}% 时，可能还剩 ${lo}–${hi} 点，估值 ${a.value===b.value?a.value:a.value+'–'+b.value} ¢。请填实际点数。`});
    }
    const list=(models.length?models:[null]).map(model=>{
      const cap=items.get(model)?.fields.charge;
      const charge=full?cap:empty?0:/半电|一半/.test(q)?cap/2:n??last?.charge;
      return {model,charge};
    });
    for(const v of list){
      const cap=items.get(v.model)?.fields.charge;
      if(v.charge!=null&&(!Number.isInteger(v.charge)||v.charge<0||v.charge>cap))
        return quoteSummary({model:v.model},'cellQuote',{answer:'请核对余电。'+(cap?items.get(v.model).name+'上限为 '+number(cap)+' 点。':'')+'点数需为非负整数。'});
    }
    if(list.length===2){
      if(list.some(v=>v.charge==null))return ask('按满电还是相同点数比？','给出相同余电点数，或选满电、空电再比。',[
        models.map(k=>items.get(k).name).join('和')+'满电谁更贵']);
      return quoteCompare('cellQuote',list);
    }
    return quoteSummary(list[0],'cellQuote');
  }
  function waterQuote(q,models,last,has){
    const lab='waterQuote';
    if(has('water-fake-value')&&!/桶|瓶|罐|\d/.test(q))return base('water-fake-value');
    if(has('unknown-water-price')&&!/桶|瓶|罐|\d/.test(q))return base('unknown-water-price');
    const vagueBottle=/一大瓶|一小瓶|一瓶|半瓶|满瓶|空瓶|水瓶|瓶子|瓶装/.test(q);
    if(!models.length&&/一大瓶|大瓶(?:水|纯水|优质水|基础水)/.test(q))models=['large_bottled_water'];
    if(!models.length&&/一小瓶|小瓶(?:水|纯水|优质水|基础水)/.test(q))models=['small_bottled_water'];
    if(!models.length&&/一桶|半桶|空桶|满桶|整桶|1桶|桶装/.test(q))models=['water_jug'];
    if(!models.length&&/一罐|半罐|空罐|满罐|整罐|1罐/.test(q))models=[last?.model==='water_tank'?'water_tank':'water_pitcher'];
    if(!models.length&&last?.model&&(!vagueBottle||/bottle/.test(last.model)))models=[last.model];
    if(/(?:[2-9]|\d\d+|[两二三四五六七八九十])(?:桶|瓶|罐)/.test(q))
      return ask('每件的装量和水质一样吗？','当前只估单件。请先给一件的容器、实际装量和水质。');
    const v={...quoteDefaults,...last};delete v.lab;
    if(/二手|旧的/.test(q))v.wear=-50;
    if(/破旧/.test(q))v.wear=-75;
    if(/全新|完好|无磨损/.test(q))v.wear=0;
    const mods=q.matchAll(/(行情|市场|事件|最终倍率)(?:上涨|下跌|升|涨|跌|修正|加成|含|为|是|=)?([+-]?\d+(?:\.\d+)?)%/g);
    let clean=q;
    for(const m of mods){
      const key=({行情:'market',市场:'market',事件:'event',最终倍率:'final'})[m[1]];
      v[key]=/跌/.test(m[0])?-Math.abs(+m[2]):+m[2];
      clean=clean.replace(m[0],'');
      if(key==='event'&&!/行情|市场/.test(q))v.market=v.event;
    }
    if(/折扣|打折|加价|降价|涨价|行情|市场|事件|最终倍率|升级|特殊|加固/.test(clean))
      return unknown(models,[],'这些修正需要单独核对。可在水价试算里填行情总修正、其中的事件修正和最终倍率。');
    const names=gradeAliases.concat([['未知的水','未知水质']]).flatMap((group,g)=>group.map(s=>[s,g])).sort(([a],[b])=>b.length-a.length);
    const appearances=[];
    let rest=clean.replace(/普通水(桶|罐|瓶)/g,'水$1');
    for(const [s,g] of names)if(rest.includes(s)){
      appearances.push([rest.indexOf(s),g]);rest=rest.replaceAll(s,' '.repeat(s.length));
    }
    for(const m of clean.matchAll(/([+-]?\d+(?:\.\d+)?)%/g)){
      const n=+m[1];
      if(n<0||n>100||!/^\d+(?:\.\d{1,2})?$/.test(m[1])||/装了?|装满|剩下?|折|售出|上调|下调/.test(clean.slice(Math.max(0,m.index-2),m.index))&&!/^(?:的)?水/.test(clean.slice(m.index+m[0].length)))
        return ask('这个百分数是水质还是装量？','纯度请填 0% 到 100%，最多两位小数。装入量用 mL 或 L 表示。');
      const g=waterBand(m[1]);appearances.push([m.index,g<0?6:g]);
    }
    let grades=unique(appearances.sort(([a],[b])=>a-b).map(x=>x[1]));
    const volumes=[...q.matchAll(/([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+|半)(毫升|微升|ml|μl|ul|l|升)(?!级)/g)];
    if(volumes.length>1||grades.length>2||models.length>2)return ask('要比较哪两种条件？','可以给两种容器和同一种水，或比较同一容器中的两档水质。');
    const full=/(?:一|1|整|满)(?:大|小)?(?:桶|瓶|罐)|装满|盛满|灌满|满装|满的/.test(q);
    const half=/半(?:桶|瓶|罐)|一半|半满/.test(q);
    const empty=/空(?:水桶|水瓶|水罐|桶|罐|瓶|的|容器)|没装|没水|倒空/.test(q);
    const per=/每升|每1l|每毫升|每公升/.test(q);
    const size=volumes[0];
    const amount=size?(size[1]==='半'?.5:cnInt(size[1]))*(/^(?:l|升)$/.test(size[2])?1000:/^m|毫升/.test(size[2])?1:.001):null;
    if(amount!=null&&(!Number.isFinite(amount)||amount<0||Math.abs(Math.round(amount*1000)-amount*1000)>1e-7))
      return ask('请核对体积','装入量不能为负，最小单位为 1 微升。');
    if(grades.length===2){
      if(/虚标|假冒|标成|标签|标示|揭示|识破|实际|伪装|标为/.test(q)){
        if(/标成|伪装成|冒充|标为/.test(q.slice(appearances[0][0],appearances.at(-1)[0]))||/实际|本来/.test(q.slice(0,appearances[0][0])))grades.reverse();
        v.actual=grades[1];grades=grades.slice(0,1);
      }else if(!/差|比|哪个|谁|和|贵|便宜|各|分别|对照|还是/.test(q))
        return ask('两种水质要怎样算？','可以说“纯水和基础水相差多少”，或说明标示和揭示后的两种水质。');
    }else if(/虚标|假冒|标成|标签|标示|揭示|识破|伪装/.test(q)){
      return base('water-fake-value',{type:'clarify',answer:'比较前后需要标示和实际两档水质。下面是示例，可按实际情况修改。'});
    }else if(grades.length)v.actual=-1;
    if(!grades.length)grades=[v.grade];
    if(per||(!models.length&&!vagueBottle&&amount!=null&&/水/.test(q)&&!/桶|罐|瓶/.test(q))){
      const ml=per?(/每毫升/.test(q)?1:1000):amount;
      if(ml>W.maxMl||!ml||v.wear||v.actual>=0||v.event||v.market||v.final!==100)return ask('请提供单件的容器和实际装量','只算液体时请给出大于零且不超过 50 L 的装量，不含其他修正。');
      const raw=W.vesselValue('water_tank',ml).liquid;
      const rows=grades[0]==null?bands.map((_,k)=>k):grades;
      const details=rows.map(g=>{
        const r=W.vesselQuote('water_tank',ml,g);
        return (bands[g]?.name||'未知的水')+' '+number(raw*(1+r.innate/100))+' ¢';
      });
      return base('water-value',{subject:'question',subjectView:null,question:'只看液体的价值',items:[],related:['price'],topics:['water-value'],lab:null,
        answer:number(ml)+' mL 的体积基值是 '+raw+' ¢。按水质修正后，'+details.join('、')+'。',notes:['这里保留中间小数。单件另加容器，再计行情、最终倍率并取整。']});
    }
    if(grades.length===2&&models.length===2)return ask('请先固定一个条件','可以按相同水质比较容器，或按同一容器比较水质。');
    const list=(models.length?models:[null]).flatMap(model=>grades.map(grade=>{
      const cap=items.get(model)?.fields.capacity/1000;
      const ml=empty?0:amount??(half?cap/2:full?cap:v.ml);
      return {...v,model,grade,ml:Number.isFinite(ml)?Math.round(ml*1000)/1000:undefined};
    }));
    for(const row of list){
      const i=items.get(row.model),cap=i?.id==='water_tank'?W.maxMl:i?.fields.capacity/1000;
      if(i&&row.ml>cap)
        return quoteSummary({...row,ml:null},lab,{answer:i.id==='water_tank'?'储水罐扩容后最多 50,000 mL。请核对实际装入量。':i.name+'初始容量只有 '+number(cap)+' mL。请核对实际装入量，升级扩容另算。'});
    }
    if(list.length===2){
      if(list.some(r=>!r.model||r.ml==null||r.ml&&r.grade==null))
        return ask('比较还缺少条件','请说明容器、装入量和水质。例如“水桶和水罐都装满纯水差多少”。');
      return quoteCompare(lab,list);
    }
    const row=list[0];
    if(!row.model&&vagueBottle&&(full||half))return quoteSummary(row,lab,{quote:{lab,...row,fill:half?.5:1},
      answer:'请先选容器型号。标准瓶 750 mL，大号 2 L，小号 450 mL，微型 250 mL。确认装入量后再算。'});
    if(!amount&&last?.fill&&row.model&&row.ml==null)row.ml=items.get(row.model).fields.capacity/1000*last.fill;
    delete row.fill;
    return quoteSummary(row,lab);
  }
  const general=data.processing.programming.modules;
  const modWord=new Map(general.map(k=>[items.get(k).name.replace(/模组$/,''),k]));
  const fitLabs=(row={})=>({machine:'moisture_farm',model:'system_module_quality:base',rival:'',stage:0,mode:0,quantity:1,
    performance:0,quality:0,efficiency:0,...row});
  function fitAnswer(v){
    const initial=fitLabs(v),r=W.modulePreview(initial);
    const machine=r.machine.id,one=r.configs.length===1;
    const detail=one&&initial.mode!==2;
    const plans=r.configs.flatMap(c=>c.fits?c.pieces.map(p=>p.item):[c.module]);
    const views=[...new Map(plans.map(i=>[i.id+':'+(i.variant?.key||'base'),i])).values()];
    const refs=unique([...data.machineRefs[machine],...data.boardRefs,r.machine.factory,
      ...views.flatMap(i=>[i.factory,...(i.view?.refs||[])])]);
    const title=one?(initial.mode===2?r.main.module.name+'混排':W.moduleName(r.main.module)):'两套模组比较';
    const id=machine==='water_purifier'&&r.main.module.id==='system_module_efficiancy'&&initial.mode===0&&initial.quantity===2&&initial.model.endsWith(':base')?'efficiency-two':
      machine==='moisture_farm'&&r.main.module.id==='system_module_quality'&&initial.mode===0&&initial.quantity===1&&initial.quality===42&&initial.model.endsWith(':c')?'quality-threshold':
      initial.mode===2&&r.main.module.id==='system_module_quality'?'quality-pack':'module-fit';
    const hint=initial.mode?'仅比较空板和初始属性。相同数字属于同一块模组。':
      '按装入前的属性合计计算，未填的项算 0。空板摆法只核新增模组，原有物品会占格。';
    const ok=r.configs.some(c=>c.fits);
    return base(id,{initial,fit:initial,lab:'moduleFit',refs,related:[],people:[],guides:['assembler.html'],
      subject:detail?'item:'+r.main.module.id:'item:'+machine,subjectView:detail?r.main.module.variant?.key:null,
      question:r.machine.name+' · '+title,answer:r.headline,
      notes:[hint,...(ok?[W.effects[machine]]:[])],items:unique([machine,...views.map(i=>i.id)]),examples:[],
      comparisons:[{model:machine,view:'base'},...views.map(i=>({model:i.id,view:i.variant?.key||'base'}))],
      topics:['module-fit','modules',...(machine==='water_purifier'?['purity']:machine==='moisture_farm'?['air']:[])]});
  }
  const fitsWords=/装|适合|扩建|净化上限|能省|能到|满板|能加|有区别|增产|有什么用|用在|用到|能用|搭配|起作用|生效|效果|有效|有用|改变|省几|省多少|省电|耗电|机器|槽|混排|装配区|区别|差多少|比较|跨档|多少|能出|加了|放|摆|哪种更|谁更|哪个|哪里用|支持|怎么样|有没有用|没用|不增产/;
  function moduleQuestion(q,focus,prior,has){
    if(/组装器|配装器|读档|存档|导入|提示错误|报错|攻略|事件|怎么拆|卡住|解卡|词条|改写|能洗|重洗|编程器|损坏|报废|修理|几率|概率|抽到|商人|哪里买|怎么获得|来源|哪里能获得|出售|谁买|谁收|交换|交易所|换回|换到|卖多少|多少钱|底价|价格|合成|随机形状|形状概率|邻接|相邻加成|自学习|改造/.test(q))return;
    const last=prior?.lab==='moduleFit'?prior:null;
    const raw=q.replace(/(?:模块|模組)/g,'模组').replace(/(初始|原来|原本|现有|已有|现在)([+-]?\d+)%?(质量|性能|效率)/g,'$1$3$2');
    const direct=mentions(norm(raw));
    const mods=direct.filter(id=>items.get(id).programmable);
    const machines=direct.filter(k=>items.get(k).generalSlot);
    const other=direct.filter(k=>!items.get(k).programmable&&!items.get(k).generalSlot);
    const target=raw.replace(/^(?:那|要是|如果|说错了?|其实|不对|我说的?|换|改|给|用|是|想装到|目标机器是|装到|装在|装进|放在|在|成|为)+/,'').replace(/(?:上|呢|吧|啊|吗)+$/,'');
    const singleTarget=machines.length===1&&L.words.get(machines[0]).includes(norm(target));
    const correction=/^(?:那|如果|说错了?|其实|不对|我说的?|换|改|是|成|为|装|加|只|放|再|到|现在|原有|目前|原来|当前|已有|按|先|板子|初始|要|用|还是|不|没|未|扩建|扩容|扩满|升满|升到|扩到|级|次|满|混排|混搭|同形|最多|几|质量|性能|效率|空板|同款|块|件|个|枚|加成|原形|方形|原型|[a-z](?:形|型|字)|呢|呢吗|吧|[零一二两三四五六七八九十百+\-.\d%])+$/.test(raw);
    const follow=!!(last?.model&&!other.length&&(singleTarget||correction||
      (machines.length+mods.length&&/^(?:那|换成|改成|改为|其实是|如果换|不对|更正)|呢$/.test(raw)&&
       (mods.length||/模组|扩建|装|上限|耗电|效果/.test(raw)))));
    const generic=/通用(?:模组|槽)|模组槽/.test(raw);
    const byName=[...modWord.keys()].filter(word=>new RegExp(word+'(?:和|跟|比|与|、|或|还是)(?:性能|质量|效率|超频|精炼|环保|优化)模组').test(raw));
    for(const word of byName)if(!mods.includes(modWord.get(word)))mods.unshift(modWord.get(word));
    if(!mods.length&&focus?.programmable&&fitsWords.test(raw)&&!direct.some(k=>items.get(k).fields.mount))mods.push(focus.id);
    if(!mods.length&&follow&&last.model)mods.push(last.model.split(':')[0]);
    if(!mods.length&&!generic)return;
    if(!follow&&!fitsWords.test(raw)&&!/(?:[cltsh](?:形|型|字))/.test(raw))return;
    if(has('no-quality')||/质量模组/.test(raw)&&/哪些|哪几|什么机器/.test(raw)&&/没用|没效果|白装|无效|不读|不起作用|没有用/.test(raw))return base('no-quality');
    if(other.some(k=>restricted(items.get(k))))return unknown();
    if(!machines.length&&!other.length){
      for(const [word,id] of [['水培','hydroponic'],['净水','water_purifier'],['集水','moisture_farm'],['警报','security_alarm'],['蒸发','evaporator'],['催陈','wine_rack']]){
        if(raw.includes(word)&&!machines.includes(id))machines.push(id);
      }
    }
    if(!machines.length&&focus?.generalSlot&&!other.length)machines.push(focus.id);
    if(!machines.length&&follow&&!other.length&&last.machine)machines.push(last.machine);
    const id=mods[0],m=items.get(id);
    const applicable=mods.length===1&&m;
    const simple=(title,answer,ids,extra={})=>base('module-fit',{question:title,answer,items:ids,examples:[],subject:applicable?'item:'+id:'question',
      notes:[],subjectView:null,lab:null,related:[],topics:['module-fit'],guides:[],...extra});
    if(other.length&&!machines.length&&/装|放|槽|适用|用在/.test(raw)){
      if(other.length!==1||/特性|节点/.test(raw))return ask('想装入哪一台机器？','请写具体机器名。');
      const k=other[0],name=items.get(k).name;
      return simple(name+'有通用槽吗？',name+'未列在这 14 类通用装配区里。不能按通用机器试算。',unique([k,...mods]),
        {refs:[items.get(k).factory,'MachineHelper.SetupModuleBay','ContainerHelper.AllowOnlyTaggedItemsOr'],related:['module-fit']});
    }
    if(mods.length>2||machines.length>2||machines.length>1&&(!id||mods.length>1||other.length))
      return ask('请缩小比较范围','可以在同一台机器上比较两套模组，或比较同一款模组在两台机器上的变化。');
    if(!id){
      if(machines.length)return simple(items.get(machines[0]).name+'的装配区','可接收七款通用模组。请指定具体模组后再核算效果和摆法。',[machines[0],...general]);
      return base('module-fit');
    }
    if(/哪些机器|什么机器|能装哪|装到哪|装在哪|适用机|哪几台|哪里用|什么设备|哪些设备|哪些机型|放哪|适合哪/.test(raw)&&!machines.length){
      return simple(m.name+'能用在哪些机器？',m.name+'能通过 14 类机器的通用槽筛选。'+data.generalSlots.map(k=>items.get(k).name).join('、')+'。',[id,...data.generalSlots],
        {subjectView:focus?.id===id?focus.variant?.key:null,notes:['议价设备常规来源待核。槽位允许还要检查归属、锁定和实际空位。',...(m.fields.quality>0?['警报系统和密码解序器的主要指标不受质量影响。']:[])],
          related:m.fields.quality>0?['no-quality']:[],guides:['assembler.html']});
    }
    const forms=unique([...raw.matchAll(/(?:原形|原型|方形|方块|正方形|([a-z])(?:形|型|字))/g)].map(m=>m[1]||'base'));
    if(forms.length>2||/特殊形|条形|直线形|三角形/.test(raw))return ask('先确认模组形状','一次可以比较两种原版形状。请按图鉴所列名称填写。');
    const namedShape=forms.length>0;
    if(!namedShape&&follow&&last.model.startsWith(id+':'))forms.push(last.model.split(':')[1]);
    if(!forms.length&&focus?.id===id&&focus.variant)forms.push(focus.variant.key);
    const model=id+':'+(forms[0]||'base');
    const rival=mods[1]?mods[1]+':'+(forms[1]||forms[0]||'base'):forms[1]?id+':'+forms[1]:
      follow&&last.rival&&last.model.startsWith(id+':')&&model!==last.rival?last.rival:'';
    if([model,rival].some(key=>key&&!Object.hasOwn(data.plans,key)))return simple('再确认一下形状','该款没有核实的这种形状。'+mods.map(k=>items.get(k).name+'有'+
      (items.get(k).view?.states.map(t=>t.label.split(' · ')[0]).join('、')||'原形')).join('。')+'。',mods,{type:'clarify',subject:'question'});
    const counts=[...raw.matchAll(/([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+)(?:个|块|件|枚)/g)];
    if(counts.length>1)return ask('请按同样的件数比较','暂时一次比较两种方案，每套填写同一个新增数量。');
    const qcount=counts[0];
    const quantity=qcount?cnInt(qcount[1]):follow?last.quantity??1:1;
    const before=stats(raw.replace(/([+\-]?\d+(?:\.\d+)?)%?(质量|效率|性能)(?!模组)/g,'$2$1'));
    const explicit=['performance','quality','efficiency'].some(k=>before[k]!=null);
    const mix=/混排|混搭|混放|最高能加|摆到|最大加成|能堆多少|最高多少|最多.*加多少/.test(raw);
    const fill=/装满|放满|满板|同形|能装几|能放几|可以装几|能塞几|放几块|装几块|能装多少|可以放多少|(?:最多|至多)(?:能|可以|可)?(?:装|摆|塞|放|几|多少块)|最多呢?$/.test(raw);
    if(qcount&&/混排|混搭|混放/.test(raw))return ask('要混排还是指定数量？','混排计算整块空板的最高主属性。指定件数时请先选一种形状。');
    const mode=qcount?0:mix&&!namedShape?2:fill||mix?1:explicit?0:follow&&!(last.mode===2&&namedShape)?last.mode??0:0;
    const stageText=raw.match(/(?:扩建|扩容|升到|扩到)(?:了|到)?([+\-]?\d+(?:\.\d+)?|[一二三四五六七八九十零两]+)(?!个|块|件|枚)/);
    const stage=stageText?cnInt(stageText[1]):/升满|满扩建|扩满|二级扩建|两次扩建/.test(raw)?2:/一级扩建|扩建一次/.test(raw)?1:
      /未扩建|不扩建|初始|没扩建/.test(raw)?0:follow?last.stage??0:0;
    if(!machines.length&&has('quality-pack')&&mods.length===1&&!qcount&&!explicit&&!namedShape&&!stage&&!/蒸发/.test(raw))return base('quality-pack');
    if(!Number.isInteger(quantity)||quantity<1||quantity>100||!Number.isInteger(stage)||stage<0||stage>2)
      return ask('请核对件数和扩建阶段','件数填 1 至 100 的整数。标准装配区有未扩建、扩建 1 级和扩建 2 级。');
    if(!machines.length&&/装到|放进|装进|装在|能给|用到|用在/.test(raw)&&!/哪|什么|几个|能不能/.test(raw))
      return ask('没有查到这台机器','请填写游戏内的完整机器名。');
    const initial=fitLabs({machine:machines[0],model,rival,mode,stage,quantity});
    for(const key of ['quality','performance','efficiency'])initial[key]=mode?0:before[key]??(follow?last[key]??0:0);
    if(/装后|装完后|装上后/.test(raw)&&/(?:质量|性能|效率)[+-]?\d/.test(raw)&&!/已有|当前|原来/.test(raw)||
       /模组(?:本身|自带)?[+-]\d+(?:\.\d+)?%/.test(raw)||/(?:词条|等级|满级|升级版|变异|[3-9]级模组|损坏的|强化的|完美的)/.test(raw))
      return ask('请分开写装入前的总属性和模组形状','这里按原版初始形状计算。额外属性、词条和节点用模块组装器按本局物品核对。');
    if(mode&&(explicit||/已有|当前质量|原有|之前/.test(raw)))return ask('要查空板还是追加几块？','空板极限不计现有模组。已有模组时，请指定新增件数并自行核实空位，或到模块组装器读取本局布局。');
    if(!machines.length){
      const list=[model,...(rival?[rival]:[])].map(k=>W.moduleOf(k));
      const detail=list.map(i=>W.moduleName(i)+'占 '+L.area(i)+' 格，'+W.moduleStats(i.fields)).join('。')+'。';
      const type=rival?'answer':'clarify';
      const names=unique(list.map(i=>i.id));
      const question=rival?'两种模组的初始数值':'想装到哪台机器？';
      const extra=/质量/.test(raw)&&/效率/.test(raw)?'质量改变机器各自的效果，效率通常降低耗电。':'';
      return simple(question,detail+extra+'选择目标机器后再看实际变化。',names,{type,subject:rival?'question':'item:'+id,subjectView:list[0].variant?.key,
        comparisons:list.map(i=>({model:i.id,view:i.variant?.key||'base'})),
        lab:'moduleFit',initial,fit:initial,blank:['machine'],topics:['module-fit','modules'],guides:['assembler.html']});
    }
    if(machines.length===2){
      if(rival||/分别|一台.*另一台|各自|另一套/.test(raw)&&explicit)
        return ask('请先统一两台机器的条件','比较不同机器时，先选一种模组和一组共同的初始属性。');
      const rows=machines.map(machine=>fitAnswer({...initial,machine}));
      const ids=unique(rows.flatMap(r=>r.items));
      return simple(m.name+'在两台机器上的变化',rows.map((r,n)=>items.get(machines[n]).name+'用'+r.answer).join(''),ids,
        {refs:unique(rows.flatMap(r=>r.refs)),topics:unique(rows.flatMap(r=>r.topics)),
         comparisons:rows.flatMap(r=>r.comparisons),subject:'question',
         notes:[mode?'两台机器分别用空板求解，按各自的可用面积计算。':'对比相同的新增件数和装入前属性。没填的属性按 0 算。需另核对实际空位。',...machines.map(k=>items.get(k).name+'　'+W.effects[k])]});
    }
    return fitAnswer(initial);
  }
  function quoteQuestion(q,focus,prior,has){
    const sentence=q.replace(/^(?:请问|那|如果|麻烦|算一下|帮我算算|帮我算一下|请帮我算)/,'');
    if(/旧版|直供|开通|接入|供水|管道|怎么获得|怎么解锁|供电|充能器|阵列|配给|好运水|泉水|买家|收购|用电|成本|售货机|售水机|打印|净水器|集水器|水管|水龙头|水培|养殖|预算|耗电|要不要|能带|什么用|解锁|酒|一晚|多久|第\d+天|什么时候|卖给谁|谁收|谁买|谁卖|哪里|哪儿|容量|上限|买到|多少钱买|购买|花了|入手|买入|买价|几点|基本价格|基础价|底价/.test(sentence))return;
    if(/(?:接|灌)(?:了|水|过)?(?:[一二两三四五六七八九十]|\d+)(?:次|回)/.test(sentence)&&/差多少/.test(sentence)&&!/价|钱|卖|估值|贵|便宜/.test(sentence))return;
    const price=/每升多少|每毫升多少|价|值几|值多少|多少钱|几块钱|卖多少|卖几|贵|便宜|估值|差多少|怎么算钱|值钱|卖个?啥|能卖多/.test(sentence);
    const state=/满装|装满|满电|余额|电量|剩|半桶|空桶|半罐|空罐|空瓶|满桶|一桶|满罐|满瓶|半瓶|没电|空电|二手|破旧|虚标|揭示|[零一二两三四五六七八九十百千\d]点|%|[\d半](?:升|毫升|微升|[μm]?l)/.test(sentence);
    const follow=prior&&(!price||/^(?:那|改|换|其实|不对|应该|更正|剩|是|还|半|满|装|余电|说错|刚才|现在)/.test(q))&&!sentence.replace(/(?:那|改成|改为|再算|换成|换|现在|如果|我说的?是|其实是|说错了|更正|刚才是|按|算|还是|应该是|只有|仅有|实际是|就|是|只|才|还|还有|剩下?|余电|电量|装满|装了?|水质|了|为|有|的|个|再|呢|吗|呀|吧|啊|呢|不对|对了|以|算一下|仍然|显示|外壳|半满|满的|满电|半电|没电|空电|充满|满装|装满|空|满|桶|瓶|罐|水(?!壶|桶|罐)|纯水|优质水|基础水|幽灵水|铁锈水|沟渠水|壳|二手|破旧|完好|全新|标准瓶|大号瓶|微型瓶|小号瓶|大水瓶|水壶|储水罐|水桶|水罐|电池|能量|型号|自充电?|普通|一次性|型|代|一半|[零一二两三四五六七八九十百千半\d.+%\-]|点|格|电|升|毫升|微升|ml|l|μl|值多少|多少钱|钱|值|价格|呢)/g,'');
    const example=focus?.waterTrade&&L.waterExample(focus);
    const useSample=example?.ml&&/^(?:那|只剩|还剩|改成|换成|装了?|如果)?(?:半瓶|半桶|半罐|一半|半满|满装|[0-9.]+(?:升|毫升|微升|ml|l|μl))(?:呢|了|吗)?$/.test(sentence);
    if(!price&&!follow&&!useSample&&!has('cell-value')&&!has('dis-value')&&!has('unknown-water-price')&&!has('water-fake-value'))return;
    const normalized=sentence.replace(/^.*?(?:不对|说错了|改成|改为|其实是|应该是)(?=.+)/,x=>follow?'':x);
    const models=quoteModels(normalized);
    const battery=/电池|余电|满电|半电|空电|自充|能量电|二型|2型/.test(normalized)||models.some(k=>items.get(k).cellValue);
    const water=/水|[一半满空整1][桶罐瓶]|(?:大号|微型|小号|标准)瓶/.test(normalized)||models.some(k=>items.get(k).waterTrade);
    if(battery&&water)return ask('想查电池还是水价？','这两类物品估值方式不同。可以一次问一类。');
    const lab=battery?'cellQuote':water?'waterQuote':follow?prior.lab:focus?.cellValue?'cellQuote':focus?.waterTrade?'waterQuote':'';
    if(!lab||!['cellQuote','waterQuote'].includes(lab))return;
    if(/超科|无限电池/.test(normalized)){
      if(/电池|余电|电量/.test(normalized)){
        const hyp=items.get('energy_credit_hyp');
        return {...itemResult(hyp,'price'),answer:'超科技能量电池按输出上限判定供电，不能用余电点数估价。创建单位基础价 '+L.price(hyp)+'。',topics:['cell','value']};
      }
      return;
    }
    const sample=lab==='waterQuote'&&example&&(example.ml||/^(?:这[个件桶罐瓶]|它)?(?:值多少(?:钱)?|多少钱|价格|估值)(?:呢|吗)?$/.test(normalized))&&
      (!models.length||models.length===1&&models[0]===focus.id)&&!/每升|每毫升|每公升/.test(normalized);
    const last=follow&&prior.lab===lab?prior:sample?{model:focus.id,ml:example.ml,grade:example.grade}:null;
    if(normalized.includes('电池')&&/充到|充成|充满/.test(normalized)&&/要多少钱|花多少|多少费用|多少电费/.test(normalized))
      return unknown([],['charging'],'充电费用要看供电方式和实际消耗，不能把充完之后的电池估值当成费用。');
    if(!models.length&&!last&&((lab==='cellQuote'&&focus?.cellValue)||(lab==='waterQuote'&&focus?.waterTrade)))models.push(focus.id);
    if(!last&&!models.length&&!battery&&!water&&!state)return;
    if(lab==='cellQuote')return batteryQuote(normalized,models,last,has);
    if(!last&&!models.length&&!/纯水|基础水|优质水|幽灵水|铁锈水|沟渠水|未知的水|水质|水价|一桶|半桶|水瓶|一大瓶|一小瓶|一瓶|半瓶|满瓶|一罐|每升|灌水|瓶水|罐水|桶水|空桶|空瓶|空罐|水多少钱/.test(normalized))return;
    const result=waterQuote(normalized,models,last,has);
    if(sample&&result?.quote?.model===focus.id&&result.quote.ml===example.ml&&result.quote.grade===example.grade&&result.quote.actual<0){
      result.visual=focus;result.subject='item:'+focus.id;
      if(example.component)result.notes.unshift('按图示单一成分举例。实际水质请查标签，不能只看颜色。');
    }
    return result;
  }
  function fillResponse(initial){
    const {box,targetItem:id}=initial;
    const r=W.crateRolls(initial),name=items.get(box).name;
    const tape=id==='anyDamagedTape',row=tape?r.tape:r.rows.find(v=>v.id===id);
    const target=tape?'损坏磁带':items.get(id)?.name;
    if(!row)return unknown([box],['crate-content'],'这组箱子和内容物还没核实。');
    const pre=(r.refill?'整箱重抽，':'')+'按幸运 '+r.luck+'，';
    let answer,key='crate-content',extra=[],notes=[];
    if(tape){
      answer=pre+'14 首共享一次机会，命中任意一盘损坏磁带约 '+W.rollPct(row.prob)+'。';
      extra.push('tape-stock');
    }else if(row.wine){
      key='crate-wine';
      const chance=row.locked?W.crateRolls({...initial,wine:true}).rows.find(i=>i.id===id).prob:row.prob;
      answer=(initial.wine?'已解锁酿酒。':'没解锁酿酒就不会放入。解锁后，')+pre+'有 2 次独立尝试，至少命中一次约 '+W.rollPct(chance)+'。';
      notes.push('这两次排在最后。'+(initial.wine?'':'解锁后可以勾选下方的酿酒人脉。'));
    }else{
      const label=W.crateLabel(box,id);
      if(row.food){
        key='crate-food';
        answer='食品表抽两次，每次抽中'+target+'约 '+W.rollPct(row.food)+'，至少一次约 '+W.rollPct(row.prob)+'。允许重复，权重不随幸运改变。';
      }else if(row.charges){
        if(box==='med_box')key='crate-med-power';
        answer=pre+label+'。';
        if(row.rates.length)answer+='至少命中一次约 '+W.rollPct(row.prob)+'，平均 '+number(row.expected)+' 节。';
        if(box==='eng_box'&&id==='energy_credit')notes.push('另固定尝试一节 0–125 点的 2 型电池，上限是 250 点。');
        if(id==='energy_credit_ext')notes.push('2 型的上限是 250 点，这里最多只有一半。');
        notes.push('电池实物占相邻两格，图标上的电量档位另算。');
      }else if(row.real!=null){
        key='crate-genuine';
        answer=row.real?'医疗箱固定尝试放入一支真品免疫宁，已核对的布局都放得下。':
          pre+'命中约 '+W.rollPct(row.prob)+'，抽中的免疫宁是仿冒品。';
      }else{
        if(id==='blood_bag'&&box==='med_box')key='crate-med-space';
        if(row.preset?.startsWith('full_'))key='crate-wrap';
        if(row.preset?.startsWith('random_')||row.plain){key='crate-engine';extra.push('random-orders');}
        answer=pre+'有 '+row.rates.length+' 次独立尝试，至少命中一次约 '+W.rollPct(row.prob)+'。';
        if(row.preset||row.plain||row.life)answer+='基准为'+label+'。';
        if(row.preset?.startsWith('random_')&&id!=='node_medium')notes.push('跳过序章或从第 21 天起才会抽随机词条。');
        if(key==='crate-wrap')notes.push(answers.get('crate-wrap').answer);
      }
    }
    if(row.landed!=null){
      answer+='算上格位，至少装入一件约 '+W.rollPct(row.landed)+'。';
      if(box==='med_box'&&['energy_credit','blood_bag','bandage_item'].includes(id))
        notes.push('先放的物品会挤占后面的空位。提高幸运时，入箱率可能下降。');
    }else notes.push('只算触发机会，抽中也可能没有空位。');
    const match=W.crateMatch(initial,row);
    if(match){
      notes.unshift('不限'+(row.charges?'电量':'形状与词条')+'时，'+answer,match.reason);
      answer=pre+W.matchLine(match)+(initial.boxEffect&&initial.boxEffect!=='any'?match.reason:'');
    }
    if(initial.boxCount!=null&&!match){
      const n=initial.boxCount,exact=initial.boxCountExact;
      const portion=arr=>exact?arr[n]||0:arr.slice(n).reduce((sum,p)=>sum+p,0);
      const chance=portion(row.drawAmounts);
      answer=pre+(exact?'恰好 ':'至少 ')+n+' 件的命中率约 '+W.rollPct(chance)+'。';
      if(row.amounts)answer+='计入空间后约 '+W.rollPct(portion(row.amounts))+'。';
      if(row.locked)answer='需先解锁酿酒人脉。'+answer;
    }
    if(initial.scanned||initial.forced)notes.push('已扫描或走强制开启时不会重抽。');
    return base(key,{question:name+' · '+target,answer,notes,subject:'item:'+box,initial,lab:'crates',
      items:tape?[box]:[box,id],topics:['crates',...extra],refs:topics.get('crates').refs,
      visitor:{filling:initial},related:box==='med_box'?['crate-med-power','crate-med-space','crate-genuine']:['crate-luck','crate-scan']});
  }
  function vendorQuestion(q,ids,has){
    if(!/黄牛|scalper|综合卖家|可检查物品|scavinspectable|批量食品|批量出售食物|整批食品|scavcrate|食品券|食物券|饭票|scavstamp/.test(q)||
       /缺货|拒接|低保|预约|回收|收购|卖给谁|生日|结局|彩蛋|bug|报错|能不能来|买我的/.test(q))return;
    const days=[...q.matchAll(/第?([+\-]?\d+(?:\.\d+)?|[一二两三四五六七八九十百千零]+)天/g)].map(m=>cnInt(m[1]));
    const day=days[0];
    if(/黄牛|scalper/.test(q)&&/加价|涨|贵|多少|价格|初遇|初次/.test(q)&&!ids.some(k=>k!==data.scavGoods.types[2])){
      const mode=/挑战|赤字连连/.test(q)?'challenge':/困难|微薄利润/.test(q)?'hard':/轻松|漫天要价/.test(q)?'cozy':'normal';
      const label={normal:'普通',cozy:'轻松',hard:'困难',challenge:'挑战'}[mode];
      const [start,rate]=data.scavGoods.markup[mode];
      if(days.length>2)return ask('请只写两个日期','先写初次交谈日，再写查询日，例如“困难黄牛第 6 天初遇，第 20 天加价多少”。');
      if(days.length===2&&/初遇|初见|初次|第一[回次]|首次|见到|见面/.test(q)){
        const initial={day:days[1],first:day,difficulty:mode},r=W.scalperVisit(initial);
        return base('scalper-rise',{initial,question:label+'难度 · 黄牛第 '+day+' 天初遇',
          answer:(r.next===r.day?'第 '+r.day+' 天':'第 '+r.day+' 天不在周表上，下一次是第 '+r.next+' 天')+'，黄牛加价 '+r.markup+'%。',
          notes:['起价加 '+start+'%，已过 '+(r.next-day)+' 天，每天加 '+rate+' 个百分点，累计日增舍去小数。','需要「哨兵崩溃综合征」。这项加价不能单独决定最终成交价。']});
      }
      if(!days.length&&mode==='normal')return base('scalper-rise');
      return base('scalper-rise',{question:label+'难度 · 黄牛加价',initial:{difficulty:mode},blank:days.length?['day','first']:[],
        answer:'从初次交谈时的 '+start+'% 起，每过一天加 '+rate+' 个百分点，累计日增舍掉小数。'+(days.length?'要算当次加价，请填写初次交谈和查询两个日期。':''),
        notes:['内部第 6 天起每隔 7 天安排一次。只计黄牛的加价，实际报价还受其他修正影响。']});
    }
    if(days.length>1)return;
    if(/批量食品|批量出售食物|整批食品|scavcrate/.test(q)&&/数量|几件|多少件|几包|几板|几瓶|加量|概率|几率|几成|多[少几]|几种/.test(q)){
      const selected=ids.filter(k=>W.batchIds.includes(k));
      if(ids.length!==selected.length||selected.length>1)return;
      if(day==null&&!selected.length)return base('batch-count');
      const initial=day==null?{}:{day};
      if(selected.length)initial.model=selected[0];
      const r=W.foodBatch(initial);
      const low=r.rows[0].count;
      if(!selected.length)return base('batch-count',{initial,question:'第 '+r.day+' 天 · 批量食品',
        answer:'先尝试 '+(low-r.extra)+' 或 '+(low+1-r.extra)+' 件，各半。第 20 天起数量就不再升档。'});
      return base('batch-count',{initial,items:selected,subject:'item:'+r.model,question:items.get(r.model).name+' · 批量食品',
        answer:'整批抽中这款约 '+number(100*r.odds)+'%。'+(day==null?'前柜第一件是它时，第 20 天前尝试 '+(low-1)+' 或 '+low+' 件，之后尝试 '+low+' 或 '+(low+1)+' 件。':'第 '+r.day+' 天前柜第一件是它时，尝试 '+low+' 或 '+(low+1)+' 件，各半。'),
        notes:['首件基础价 '+r.price+' ¢，'+(r.extra?'结果已含多试的 '+r.extra+' 件。':'不额外加件。')+'实际摆上几件还取决于空间。','整批优惠 15%–25%。']});
    }
    if(/综合卖家|可检查物品|scavinspectable/.test(q)){
      if(has('inspect-fruit'))return base('inspect-fruit');
      if(has('inspect-count')){
        if(day==null)return base('inspect-count',{question:'综合卖家带几件？',answer:'初始尝试 1 件，内部第 15、40、75 天起分别变成 2、3、4 件。'});
        const initial={kind:1,day},r=W.inspectCargo(initial);
        return base('inspect-count',{initial,question:'第 '+day+' 天 · 综合卖家',answer:'有可供种类时，选中一种货并尝试摆 '+r.count+' 件。'});
      }
      if(/真|假|仿冒|过期|概率|几率|几成/.test(q)&&[has('inspect-dose'),has('inspect-smoke'),/食品券|食物券|饭票/.test(q)].filter(Boolean).length>1)
        return ask('请选一种货','综合卖家每次只抽一种。请分别问食品券、香烟或免疫宁。',[],['coupon-real','inspect-smoke','inspect-dose']);
      if(has('inspect-dose')&&/真|假|仿冒|过期|概率|几率|几成/.test(q))return base('inspect-dose');
      if(has('inspect-smoke')&&/真|假|仿冒|概率|几率|几成/.test(q))return base('inspect-smoke');
    }
    if(/食品券|食物券|饭票|scavstamp/.test(q)&&/几张|多少张/.test(q)&&day!=null){
      const initial={kind:0,day},r=W.inspectCargo(initial);
      return base('coupon-days',{initial,question:'第 '+day+' 天 · 食品券专卖',
        answer:'若专卖的拾荒客已经到店，尝试摆 1–'+(r.odds.length-1)+' 张，至少一张假券的概率约 '+number(100*r.any)+'%。'});
    }
    if(has('coupon-real')){
      const amount=q.match(/(\d+)(?:信用)?点/);
      if(!amount)return base('coupon-real');
      const face=Number(amount[1]),changed=face%40===10;
      if(face<40||face>210||(!changed&&face%40))return ask('请核对这张券的面额','拾荒客出售的只有 40、80、120、160、200 点及各加 10 点的变体。');
      return base('coupon-real',{question:face+' 点食品券能否兑换？',answer:(changed?'这张是假券，不能兑换。':'这种面额可能是真券，也可能是假券。自己持有的真券才能兑换。')+'基础价为 '+Math.floor(.75*face)+' ¢。',notes:['仅限拾荒客出售的食品券。低保发放的另算。']});
    }
    if(has('coupon-days'))return base('coupon-days');
  }
  function fillingQuestion(q,ids,focus,prior,has){
    const boxes=data.crateContents,prev=prior?.filling;
    const named=unique([...ids.filter(k=>Object.hasOwn(boxes,k)),...Object.keys(reserveBoxes).filter(k=>new RegExp(reserveBoxes[k]).test(q))]);
    const generic=/物资箱|箱子|开箱/.test(q),ref=focus&&Object.hasOwn(boxes,focus.id)&&/这[个只件]箱|这里|它|这箱|里面/.test(q);
    const follow=prev&&!named.length&&/^(?:那|如果|改|换|还|现在|开箱|未扫|已扫|扫了|没扫|幸运|运气|有了|解锁|未解锁|没解锁|已经|不扫)|呢$/.test(q);
    if(!named.length&&!follow&&!ref&&!generic&&!has('crate-scan')&&!has('crate-luck'))return;
    if(/磁带|录音|歌词|博士|杰克逊|特供|刷卡锁|空白卡|解序器|破解|持有|预约|补缺|补卡|补货|补几|再补|加货|卖给|谁收|怎么卖|买家|在哪买|来源|怎么拿|怎么得|怎么获得|哪里获得|能获得吗|来访|换一箱|估价|几块钱|能卖|基础价|自己放|怎么放|自己装|本局一定|我这[只个箱]|彩蛋|真实|颜色|存档|贴图|bug|崩溃/.test(q))return;
    if(/开箱后|已经开过|开过的|开完了|已打开/.test(q)&&/重抽|幸运|运气|刷新/.test(q))
      return base('crate-luck',{answer:'开过后再提高幸运不会补抽。原版先检查是否重抽，随后留下已扫描标记。',lab:null});
    const hit=ids.filter(k=>!Object.hasOwn(boxes,k)&&k!=='xray_scanner');
    const qualitative=!/幸运|运气|[0-9]|几率|概率|入箱率|抽中率/.test(q);
    if(named.length>1){
      if(named.length===2&&named.includes('med_box')&&named.includes('evidence_box')&&hit.includes('large_purple_injector')&&qualitative)return base('crate-genuine');
      return /抽|开出|几率|概率|入箱|幸运|真假/.test(q)?ask('要核对哪个箱子？','一次选一个箱子和一个商品。'):undefined;
    }
    const box=named[0]||(ref?focus.id:follow?prev.box:null);
    if(!box&&!/重抽|重置|重新|刷新|幸运|运气|扫描/.test(q)){
      if(hit.length&&/里|内|开出|能出|概率|几率/.test(q)){
        const list=L.crateSources(items.get(hit[0]));
        if(list.length)return ask('按哪种物资箱查？','查到的线索有'+list.map(k=>items.get(k).name).join('、')+'。请写明箱名。',list.map(k=>items.get(k).name+'出'+items.get(hit[0]).name+'的概率'));
      }
      return;
    }
    const values=crateInputs(q);
    if(!values)return ask('请核对两次幸运值','请分别写生成时与开箱时的整数，例如生成幸运 0、现在幸运 25。');
    const old=follow?prev:{};
    const {scanned,forced,spawn,current,both}=values;
    const roll={spawn,current,scanned,forced};
    if(follow){
      if(!/幸运|运气|生成|开箱|现在|提高到|升到|捡到/.test(q)){roll.spawn=old.spawn;roll.current=old.current;}
      if(!both&&/现在|开箱|提高到|升到|开启/.test(q))roll.spawn=old.spawn;
      if(!/扫|查阅|看过/.test(q))roll.scanned=old.scanned;
      if(!/强制|正常|普通开/.test(q))roll.forced=old.forced;
    }
    const gate=/解锁|已开通|还没开|没开酿酒|酿酒开了/.test(q)?!/(?:没|未|没能|没有|还没|不)(?:有)?(?:解锁|开通|开酿酒)|要解锁|需解锁|解锁.+吗$/.test(q):!!old.wine;
    if(box==='service_box'&&qualitative&&has('crate-wrap')&&hit.length>1)return base('crate-wrap');
    if(box==='service_box'&&!hit.length&&(has('crate-food')||/食品|食物/.test(q)&&/几|多少|抽|重复|表/.test(q)))return base('crate-food');
    if(box==='evidence_box'&&hit[0]==='wine_yeast'&&!/普通/.test(q))
      return ask('是想问合成酵母吗？','物证柜核实到的是合成酵母。它和普通酵母是两件商品。',['物证柜出合成酵母概率']);
    if(box==='eng_box'&&has('crate-engine')&&!hit.length)return base('crate-engine');
    if(hit.length>1&&box&&/抽|几率|概率|装入|能出|出吗|入箱/.test(q))
      return ask('先看其中哪一件？','各件的命中次数和装入空间不同，请一次问一件。',hit.filter(k=>boxes[box].goods[k]).map(k=>items.get(box).name+'出'+items.get(k).name+'概率'));
    const target=hit[0]||(follow?prev.targetItem:null);
    const query=/几率|概率|入箱|几次|多少|能出|能开出|会出|出吗|出不出|出什么|出啥|保底|必出|一定出|捡到|抽[中到取]|掉落|没[有出]|不出|开不到|放不|装[不进]|几节|几片|几粒|几条|几份|几格|几[个包瓶件]|拿到|出几|[0-9一二两三四五六七八九十百]点|满的|空的|满装|满电|电量|耐久|真假|真[的品吗]|假[的货吗]|仿冒|原形|随机|词条|形状|解锁|幸运|运气|钥匙卡|有.+吗|给.+吗|里面有|里有|有啥|有什么|有哪些|能开到/.test(q);
    if(box&&target&&(query||follow)&&(!/重抽|重置|重新|刷新/.test(q)||/概率|几率|入箱/.test(q))){
      if(!Object.hasOwn(boxes[box].goods,target)||/激光电池|水晶电池|核电池|蓝色电池|金电池|(?:火星|外星|红色)血袋/.test(q))
        return unknown([box,...hit],['crate-content','crate-luck'],'未核实这个箱子与该物品的组合。不能据此断言一定没有。');
      const v={box,targetItem:target,...roll,wine:box==='evidence_box'&&gate};
      const same=old.targetItem===target,rule=boxes[box].goods[target];
      if(rule.charges){
        const qn=[...q.matchAll(/([+-]?\d+(?:\.\d+)?|[一二两三四五六七八九十百零]+)点(?:电量|电)?(?!幸运|运气)/g)];
        if(qn.length>1||/介于|到\d+点|点以[下内]|(?<!不)低于|大于|高于|超过|小于|少于|不满电/.test(q))
          return ask('要找哪一种电量？','现在支持恰好多少点和至少多少点，请只填一个目标。');
        if(qn.length||/满电|充满|空电池|没电/.test(q)){
          v.energyTarget=qn.length?cnInt(qn[0][1]):/满电|充满/.test(q)?items.get(target).fields.charge:0;
          v.energyRule=/至少|以上|不低于/.test(q)?'min':'exact';
        }else if(same&&!/不限|随便/.test(q))Object.assign(v,{energyRule:old.energyRule,energyTarget:old.energyTarget});
      }
      if((rule.preset?.startsWith('random_')||rule.plain)&&target!=='node_medium'){
        const selectors=unique([...q.matchAll(/([a-z])(?:字[形型]?|形|型)|原[形型]|三格/g)].map(m=>m[1]||(m[0]==='三格'?'c':'base')));
        if(selectors.length>1)return ask('要看哪一种形状？','请一次只写一种出厂形状。');
        const shape=selectors[0]||(same&&!/不限|随便/.test(q)&&old.boxShape);
        if(shape&&shape!=='any'){
          if(!items.get(target).view.states.some(s=>s.key===shape))
            return ask('这款没有该形状',items.get(target).name+'可查'+items.get(target).view.states.map(x=>x.label.split(' · ')[0]).join('、')+'。');
          v.boxShape=shape;
        }
        const tags=[...q.matchAll(fxPattern)].map(m=>fxWords[m[0]==='自学习'?'自学习算法':m[0]]);
        const day=q.match(/(?:第|内部)?([+-]?\d+(?:\.\d+)?)天/);
        if(tags.length>1)return ask('先看哪一条词条？','装箱试算可以按一条词条或条数筛选。要核对两条的冲突和顺序，请用出厂试算。',[],['crate-engine']);
        const num=q.match(/([0-9零一二两三])条(?:词条|特性|属性)?/);
        if(tags.length){
          v.boxEffect=tags[0];
          v.boxOnly=/仅有|只带|只有|只有一条|单词条|单独/.test(q);
        }else if(/无词条|没有词条|没词条|不带词条|白板/.test(q))v.boxEffect='zero';
        else if(num){
          const n=cnInt(num[1]);
          if(![0,1,2].includes(n))return ask('请核对词条数','原版随机模组最多两条词条。');
          v.boxEffect=['zero','one','two'][n];
        }else if(same&&!/不限|随便/.test(q))Object.assign(v,{boxEffect:old.boxEffect,boxOnly:old.boxOnly});
        if(v.boxEffect&&v.boxEffect!=='any'){
          v.boxDay=day?+day[1]:old.boxDay??21;
          v.boxSkip=/跳过|跳了|跳序章/.test(q)?!/(?:没|未|不|没有)跳/.test(q):!!old.boxSkip;
          if(rule.plain){
            const result=base('crate-engine',{question:items.get(target).name+'能从工程箱带词条出厂吗？',answer:'不会。工程箱里的这款直接生成原形，不走随机形状与词条抽取。',subject:'item:'+box,items:[box,target],initial:{...v,boxEffect:'any'},notes:[]});
            return result;
          }
        }
      }
      const count=q.match(/(至少|只有|恰好|刚好|正好|仅有)?([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十]+)(?:件|节|份|卷|支|张|个)(?!模组槽)/);
      if(count&&!rule.preset?.startsWith('full_')&&!/一卷厕纸|一卷纸巾/.test(q)){
        if(v.energyRule&&v.energyRule!=='any'||v.boxShape&&v.boxShape!=='any'||v.boxEffect&&v.boxEffect!=='any')
          return ask('想先核对哪项条件？','件数、特定电量和模组条件分开计算，请一次指定一类。');
        v.boxCount=cnInt(count[2]);
        if(!Number.isInteger(v.boxCount)||v.boxCount<0||v.boxCount>100)return ask('请核对件数','请写 0 到 100 之间的整数。');
        v.boxCountExact=!v.boxCount||!!count[1]&&count[1]!=='至少';
      }
      return fillResponse(v);
    }
    const initial=box?{...roll,box}:undefined;
    if(has('crate-scan')&&scanned||/扫描|查阅/.test(q)&&/重抽|提高幸运/.test(q)&&!/没扫|未扫|不扫|没有扫/.test(q))
      return base('crate-scan',{initial:initial?{...initial,scanned:true}:undefined});
    if(/重抽|重置|重新|刷新|幸运变|运气升/.test(q)&&!both){
      if(forced||scanned)return base('crate-luck',{answer:'这次不会重抽。已扫描或强制开启都会跳过幸运提高的重抽。',initial});
      return base('crate-luck',{initial});
    }
    if(both&&/重抽|幸运|运气|刷新|生成/.test(q))
      return base('crate-luck',{initial,answer:!scanned&&!forced&&current>spawn?'会整箱重抽。旧内容清掉，改用幸运 '+current+'。':'保留旧内容，按生成时幸运 '+spawn+'。'});
    if(box&&!target&&/必出|必得|固定|保底/.test(q)){
      const summary={eng_box:'固定装一节 100 点普通电池和一节 0–125 点的 2 型电池。另有一次 50% 基准的 0–100 点普通电池判定。',
        med_box:'真品免疫宁固定装入。普通电池固定尝试，空间不足会跳过。',
        sec_box:'普通电池固定装入，电量 50–100 点。',
        service_box:'最后固定抽两次食品，品种随机，空间不足会跳过。',
        evidence_box:'没有固定放入的商品。所有放入尝试都要先过判定。'};
      return base('crate-luck',{question:items.get(box).name+'有固定内容吗？',answer:summary[box],items:[box],notes:['只适用于随机填充的预制箱。'],initial,refs:topics.get('crates').refs});
    }
    if(box&&!target&&/(?:有哪些|有啥|有什么|出什么|出啥|里面是啥|掉落表|内容物列表|装了什么)/.test(q)){
      const goods=Object.keys(boxes[box].goods);
      return base('crate-luck',{question:items.get(box).name+'里会有什么？',
        answer:'已核对 '+goods.length+' 种普通商品。'+(box==='service_box'?'含食品表中的 13 种。':'')+(data.tapeSupply.crates[box]?'另有一次损坏版磁带抽取。':'')+'点开同箱商品表，可以逐件看条件。',
        items:[box,...goods],notes:[],initial,refs:topics.get('crates').refs});
    }
    if(box&&!target&&/抽到|开出|会出|能出|入箱率|掉落率|出.+概率|放得下/.test(q))return unknown([box],['crate-content'],'没认出你要查的具体物品。请写出图鉴名，再查对应的抽取和空间。');
    if(has('crate-luck'))return base('crate-luck',{initial});
  }
  function crateInputs(q){
    const scanned=/扫描过|已扫|扫过|看过|扫描了|先扫|扫了/.test(q)&&!/没有扫|还没扫|没扫|未扫|不扫/.test(q);
    const forced=/强制/.test(q)&&!/不用强制|非强制/.test(q);
    const spawn=q.match(/(?:生成|拿到|原始|原来|以前|初始|出厂|之前|捡到)(?:时|的|时候)?(?:的)?(?:幸运|运气)?(?:值|是|为)?([+\-]?\d+)/);
    const current=q.match(/(?:现在|开箱|开启|当前|后来|开的时候|打开|升到|提高到)(?:时|的|时候)?(?:的)?(?:幸运|运气)?(?:值|是|为)?([+\-]?\d+)/);
    const simple=q.match(/(?:幸运|运气)(?:值|是|为)?([+\-]?\d+)/);
    if((spawn||current||simple)&&/[-+0-9]\d*\.\d|[%万千]|[0-9]\|[0-9]/.test(q))return;
    const values={scanned,forced,spawn:+(spawn?.[1]??simple?.[1]??0),current:+(current?.[1]??simple?.[1]??0)};
    if(Math.abs(values.spawn)>10000||Math.abs(values.current)>10000)return;
    return {...values,both:!!(spawn&&current)};
  }
  function tapeSupplyQuestion(text,q,{no,rank,chosen,tune,prior,continued}){
    if(/^(?:神秘)?仰慕者/.test(text)&&!/磁带|繁星果糊|送礼|礼物/.test(text))return;
    if(/磁带迷|开局|开场|初始发放|一贫如洗/.test(text)&&!/能播|修理|价格|怎么卖/.test(text)){
      const start=base('tapehead');
      if(chosen){
        const pre=data.tapeSupply.bonus.includes(chosen.id)?'「磁带迷」会尝试发这一版，另带「破旧」。':
          data.tapeSupply.defaults.includes(chosen.id)?'非「一贫如洗」且未选「磁带迷」时，尝试发这一版。':'两种开局发放清单都没有这一版。';
        return base('tapehead',{tune,subject:'item:'+chosen.id,question:L.tapeTitle(chosen)+' · 开局能拿到吗？',
          answer:pre,items:[chosen.id,'cassette_player'],notes:[start.answer,...start.notes]});
      }
      if(no){
        const song=W.tuneRows[no-1];
        return base('tapehead',{tune,subject:'question',items:song.map(i=>i.id),question:'《'+song[0].tape.title+'》开局有吗？',
          answer:(no<=7?'「磁带迷」会尝试发这首的完好版，带「破旧」。':'「磁带迷」的开局清单没有这首。')+
            (no>=3&&no<=6?'未选「磁带迷」且并非「一贫如洗」时，尝试发这首的损坏版。':'普通开局的四盘损坏版里也没有它。')});
      }
      return start;
    }
    const explicit=/供应商|杰克逊|博士|发明家|lowerinventor|夜访|特别供货|周一特供|仰慕者|搜寻|垃圾场|物资箱|后勤箱|工程箱|医疗箱|治安箱|物证[柜箱]|补货|补缺|补齐|刷不出|刷出来|刷到|刷新|重复出|掉[落率]|概率|几率|抽到|选曲|收齐|集齐|还缺|只缺|最后一盘|有货|没货|有卖|哪天|几天|保底/.test(text);
    if(!explicit&&!(continued&&prior?.tune?.stock&&/天|日|换|受损|完好|损坏|缺|集齐|概率|几率|送礼/.test(text))&&!/哪里|哪儿|获得|收集|哪买|怎么[找拿得]|谁卖|来源|从哪|几天出/.test(text))return;
    if(/卖给|谁收|愿意收|收购价|预算|议价|售价|成色|能播|能听|怎么放|交易价|哪首最长|第几首|写的歌|在哪里买.*播放器|磁带机|播放器(?!里|中)/.test(text))return;
    if(/能修|改造|合成|升级|分解|特定种子|必出哪|保证出现|明天一定|开过的|已经开过|已打开|开完了/.test(text))
      return unknown([],['tape-missing'],'目前能核实原版的来源和抽取逻辑，无法据此判断这个情况。');
    if(/发明家|lowerinventor/.test(text)&&!/杰克逊|博士/.test(text))
      return base('tape-jackson',{question:'下层区发明家会带磁带吗？',answer:'下层区发明家是来收购的顾客。会尝试补磁带的是另一位商人杰克逊博士。',people:['shopper-lowerInventor','jackson'],subject:'question',items:[],lab:null,notes:[]});
    const qprev=continued?prior?.tune?.stock:null;
    const gift=/神秘仰慕者|仰慕者|送礼/.test(text);
    const monday=/(?:周一|星期一|特别供货)/.test(text)&&/博士|杰克逊|特供|特别供货/.test(text);
    const night=monday||/夜访|夜里|晚上|夜间|特别供货/.test(text);
    const options=[/供应商/.test(text)&&'supplier',night?'night':/杰克逊|博士/.test(text)&&'jackson',
      /搜寻|垃圾场|捡到/.test(text)&&'scavenge',gift&&'gift',/后勤(?:服务部)?(?:物资)?箱/.test(text)&&'service_box',
      /物证[柜箱]/.test(text)&&'evidence_box'].filter(Boolean);
    if(options.length>1)return ask('想算哪一种来源？','每种来源各算一次。可以只写一个来源、曲名和品相。',options.every(k=>['supplier','jackson'].includes(k))?
      ['供应商的磁带怎么补货','杰克逊会带磁带吗']:['垃圾场能捡到磁带吗','神秘仰慕者送磁带的机会多大？']);
    if(/工程箱|医疗箱|工程铸造厂|医疗舱|治安(?:部)?(?:物资)?箱/.test(text))
      return unknown([],['tape-find','crate-luck'],'只在后勤服务部物资箱和治安部物证柜的随机装填中核实到损坏磁带抽取。');
    if(!options.length&&/物资箱|宝箱|开箱/.test(text))return base('tape-find');
    const dayWords=[...q.matchAll(/(?:第|内部)?([+\-]?[零一二两三四五六七八九十百千\d.]+)(?:天|日)/g)];
    const miss=q.match(/(?:连续|已经|连着|上次送礼后)?([零一二两三四五六七八九十百千\d.]+)(?:天|次)(?:都)?(?:没|未|没有)送/);
    const dates=dayWords.filter(m=>!miss||!miss[0].includes(m[0])||m[0].startsWith('第'));
    const day=dates.length?cnInt(dates[0][1]):null;
    const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
    if(dates.length>1||dates.length&&(!valid(day)||dates[0][1].includes('.'))||miss&&!valid(cnInt(miss[1])))
      return ask('请核对日期和次数','请写一个非负整数天数，连续未送礼另用次数表示。');
    const source=options[0]||qprev?.source||(day!=null?'supplier':null);
    if(day!=null&&!options.length&&!qprev?.source&&rank==null&&!no){
      const when=W.tapeDate(day);
      return base('tape-supplier',{question:'第 '+day+' 天 · 磁带货单',subject:'question',people:data.tapeSupply.sellers,
        answer:(when.supplier?'供应商当天有安排。':'供应商下一次安排在第 '+when.nextSupplier+' 天。')+
          (when.regular?'杰克逊当天有常规安排。':'杰克逊下次常规安排在第 '+when.nextRegular+' 天。'),
        notes:['按没有「狗嫌人厌」的常规周表计算。启用序章来客时另查第 8、12 天。安排不代表实际拿到。'],
        prefill:{day,source:when.regular?'jackson':'supplier'}});
    }
    if(!source){
      if(/补货|哪天|什么时候|几天|有货|没货|刷新/.test(text)){
        return base('tape-supplier',{question:'卖磁带的商家哪天来？',tune,subject:'question',
          answer:'供应商内部第 7 天首次介绍，此后每 7 天一次。杰克逊常规来店从内部第 12 天起每 7 天一次，受「狗嫌人厌」限制，序章另有入口。',
          notes:['当天有安排也不代表一定能买到目标。先选择来访，再勾选实际收藏。'],people:data.tapeSupply.sellers,
          prefill:{source:'supplier',model:chosen?.id||W.tuneRows[(no||2)-1][rank??0].id}});
      }
      if(chosen&&!explicit)return {...itemResult(chosen,'obtain'),tune};
      const keys=no?W.tuneRows[no-1].filter(i=>rank==null||i.tape.rank===rank).map(i=>i.id):[];
      const msg=/哪里|哪儿|获得|来源|哪买|谁卖|怎么[拿找得]|从哪/.test(text)?
        '供应商普通抽取和杰克逊的常规库存都有三种品相。供应商另补受损和完好版。'+
        (rank==null||rank===2?'损坏版还可通过垃圾场、随机后勤箱与物证柜、神秘仰慕者送礼尝试获取。':''):'';
      return base('tape-missing',{tune,...(msg?{question:(no?'《'+items.get(keys[0]).tape.title+'》':'磁带')+'从哪里来？',answer:msg,people:data.tapeSupply.sellers}:{}),
        ...(keys.length?{items:keys,prefill:{model:keys[0]},subject:chosen?'item:'+chosen.id:'question'}:{})});
    }
    const group=source==='supplier'?'tape-supplier':['jackson','night'].includes(source)?'tape-jackson':source==='gift'?'tape-gift':'tape-find';
    const generic=base(group),crate=Object.hasOwn(data.tapeSupply.crates,source);
    const damaged=crate||source==='gift'||source==='scavenge';
    const targetRank=rank??(damaged?2:null);
    const model=chosen||W.tuneRows[(no||2)-1][targetRank??0];
    const d=day??qprev?.day??(source==='jackson'?12:28);
    const initial={...qprev,model:model.id,source,day:d};
    if(miss)initial.miss=cnInt(miss[1]);
    if(/序章/.test(text))initial.story=!/没开序章|没有序章|不开序章|跳过序章/.test(text);
    if(/狗嫌人厌/.test(text))initial.avoided=!/没(?:有|触发)?狗嫌人厌/.test(text);
    if(monday||source==='night'&&day!=null&&day%7===1){
      return base('tape-jackson',{question:'博士周一能补磁带吗？',subject:'person:jackson',
        answer:'日初已发现博士商店时，周一默认休店。开通周一特供后换成「特别供货」，也查不到磁带抽取。换个常规营业日再去。',
        notes:['新认识博士的当天以实际事件为准。'],related:['jackson-open','tape-missing'],lab:null});
    }
    if(/特别供货/.test(text))initial.special=!/没有特别供货|没开特别供货/.test(text);
    if(crate){
      const box=crateInputs(q);
      if(!box)return ask('请核对幸运值','请用整数分别写生成时和开箱时的幸运。');
      const {scanned,forced,spawn,current}=box;
      Object.assign(initial,{scanned,forced,spawn,current});
    }
    const p=qprev?.owned,except=no&&targetRank!=null&&/只缺|就差|还差最后|只差/.test(text);
    if(except)initial.owned=data.tapeIds.filter(k=>k!==model.id);
    else if(/全部集齐|全收齐|都集齐|42(?:版|盘|个)?齐了/.test(text))initial.owned=data.tapeIds;
    else if(/还没有收藏|一盘都没|完全没收|一盘没有/.test(text))initial.owned=[];
    else if(no&&/(?:只有|手里只有|我仅有)(?:这首|这张|这盘)?(?:完好|受损|损坏)/.test(text)&&targetRank!=null)initial.owned=[model.id];
    else if(p)initial.owned=p;
    const r=W.tapeStock(initial);
    const id=source==='supplier'?data.tapeSupply.sellers[0]:['jackson','night'].includes(source)?'jackson':null;
    const subject=no&&targetRank!=null?'item:'+model.id:crate?'item:'+source:id?'person:'+id:'question';
    const labels={supplier:'供应商',jackson:'杰克逊来店',night:'夜访杰克逊',gift:'神秘仰慕者',scavenge:'垃圾场'};
    const label=crate?items.get(source).name:labels[source];
    const title=(no?'《'+model.tape.title+'》':'')+(targetRank!=null?model.tape.condition+'版':'')+'磁带';
    const conditional=day!=null||miss||crate||initial.avoided||initial.special||initial.story||except||p;
    if(!conditional&&!no&&rank==null&&source!=='night')return {...generic,tune:{no:null,rank:targetRank,stock:initial}};
    const notes=[],pool=targetRank!=null?model.tape.condition+'版':'';
    let answer='';
    if(damaged&&targetRank!==2)answer='这条来源只尝试损坏版，查不到'+pool+'抽取。';
    else if(!r.scheduled||source==='night'&&initial.special||r.gift?.fixed)answer=r.gate;
    else if(no&&targetRank!=null){
      const basis=except?'按只缺这一版':initial.owned?.length?'按已勾选的收藏':'以没有收藏为例';
      answer=basis+'，'+(['supplier','jackson','gift'].includes(source)?'内部第 '+d+' 天':'这次')+
        '抽中《'+model.tape.title+'》'+pool+'约 '+number(r.hit)+'%。';
      if(r.bonus)notes.push(r.pool.candidates.length?'本轮优先「'+r.pool.reason+'」，共 '+r.pool.draw.length+' 盘。'+(r.chosen?'目标在内。':'目标不在其中。'):
        targetRank===2?'损坏已齐，改在 14 盘中随机。':'该品相已齐，补缺跳过。');
    }else if(damaged)answer='本轮任意一盘损坏磁带合计约 '+number(r.bonus)+'%。先判定有没有，再按收藏选曲。';
    else if(targetRank!=null)answer=pool+'的整组机会，'+(r.common?'普通随机 '+number(r.common)+'%，':'')+(r.bonus?'有补缺候选时另抽 '+r.bonus+'%。':'没有额外补缺。');
    else answer=day!=null?r.gate+generic.answer:generic.answer;
    if(!answer.includes(r.gate))notes.push(r.gate);
    if(day==null&&['supplier','jackson','gift'].includes(source))notes.push('天数未指定，表单先用内部第 '+d+' 天。');
    if(source==='gift'&&!miss&&!qprev?.miss&&!r.gift.fixed)notes.push('连续未送礼次数按 0 计算。');
    notes.push('仅按到达相应判定时的生成机会估算，未计剩余空间。下方可更换目标并勾选实际收藏。');
    const keys=unique([...(crate?[source]:[]),...(no?(targetRank!=null?[model.id]:W.tuneRows[no-1].map(i=>i.id)):[])]);
    return base(group,{question:label+' · '+title,answer,notes,subject,items:keys,people:id?[id]:[],initial,
      tune:{no,rank:targetRank,stock:initial},topics:crate?['tape-stock','crates']:source==='scavenge'?['tape-stock','scavenge']:['tape-stock']});
  }
  const weeklyWords=[
    ['水培营养片|营养片瓶|营养片药瓶','nutrient_tablet_container'],['净水药片|净水片','water_tablet_container'],
    ['水质检测|试纸盒|水质试纸|试剂盒','water_test_container'],['营养果种子|营养果种子包','nutrifruit_seed_packet'],
    ['滤水器','water_filter'],['填料草种','fillerweed_seed'],['韧棉种','kotton_seed'],
    ['空酒瓶|酿酒瓶','wine_bottle'],['棉织物|韧棉布','kotton_fabric'],['酵母','wine_yeast'],
    ['微型水瓶|微型瓶|迷你瓶','mini_bottle'],['(?:50(?:毫升|ml))?量筒','50ml_cylinder'],
    ['满电电池|普通电池|能量电池|电池','energy_credit'],['基础模组提取器|提取器','module_extractor'],
    ['基础绷带|绷带','bandage_item'],['助熔剂','flux_agent'],['打印耗材|打印塑料','printer_plastic'],
    ['空水罐|水罐','water_pitcher'],['大号水瓶|大号瓶|大瓶水|大水瓶|大瓶|基础水|有水吗|的水是|带什么水|卖什么水','large_bottled_water']];
  // Buying from Jackson and selling to him have different item sets. A stock
  // calculation describes a generated order, never the odds of meeting him.
  const doctorName=/杰克逊|杰克森|博士|jackson/;
  function jacksonGoods(q,previous){
    const clean=q.replace(/(?:二手|用过的|用旧的)(?:海德拉科技)?(?:微型|便携)?净水器/g,'海德拉科技微型净水器')
      .replace(/(?:可编程|编程用的)芯片/g,'可编程3d打印机芯片').replace(/(?:果酿|空啤酒)瓶(?:的)?芯片/g,w=>w[0]==='果'?'printerchipwinebottle':'printerchipemptybeerbottle')
      .replace(/解序器芯片[（(]?(工程|医疗|治安|服务|指挥)[）)]?/g,'$1芯片')
      .replace(/(?:坏掉的|坏了的|坏的|损坏的)模组/g,'损坏模组').replace(/报废的模组/g,'报废模组')
      .replace(/大(?:号)?背包/g,'背包大').replace(/小(?:号)?背包/g,'背包小').replace(/基础背包/g,'背包基础');
    const models=mentions(norm(clean));
    const chosen=models.filter(id=>Object.hasOwn(data.jackson.stock,id));
    if(chosen.length>1&&chosen.includes('desequencer')&&/(?:持有|有|没|缺)(?:[一1]台)?(?:密码)?解序器(?!芯片)/.test(q)&&
       chosen.some(id=>['blank','chip'].includes(data.jackson.stock[id].regular?.kind)))return chosen.filter(id=>id!=='desequencer');
    if(chosen.length>1&&/芯片/.test(q)&&chosen.includes('printer'))return chosen.filter(id=>id!=='printer');
    if(['programmable_printer_chip','printer_chip_empty_beer_bottle','printer_chip_wine_bottle'].includes(previous)&&
       models.length===1&&models[0]==='printer'&&/^(?:那|如果|现在)?(?:我有|已有|已经有|买了|没有?|未持有|有了)(?:一台)?(?:3d)?打印机(?:呢|了)?$/.test(q))return [previous];
    if(!models.length&&previous&&/这件|这款|改成|换成|还是|那|有了|已经|持有|投资|投满|周一|特供|上门|跳过|夜访|第.+天|补货|卖给|他收|多少钱|水资源交易|开了水商|解锁水商/.test(q))return [previous];
    return models;
  }
  function stockTerms(q,old={}){
    const day=q.match(/(?:第|内部|^|改成|换成|那)([零一二两三四五六七八九十百千]+|[+-]?\d+(?:\.\d+)?)天/);
    const tier=q.match(/投资(?:了|到)?([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十]|i+)(?:级)?/);
    const investment=/未投资|没有?投资|取消投资|没投|零投资/.test(q)?0:/投满|满投|投了?两级|(?:两|二|2)级(?:投资|都开|了|呢|$)/.test(q)?2:
      /(?:一|1)级(?:投资|了|呢|$)/.test(q)?1:tier?(/^i+$/.test(tier[1])?tier[1].length:cnInt(tier[1])):old.investment;
    const difficulty=['轻松','普通难度','困难','挑战'].findIndex(x=>q.includes(x));
    const v={...old};
    if(day)v.day=cnInt(day[1]);
    if(investment!=null)v.investment=investment;
    if(difficulty!==-1)v.difficulty=difficulty;
    if(/没(?:有)?跳过|不跳|保留序章/.test(q))v.skip=false;
    else if(/跳过|跳序章/.test(q))v.skip=true;
    if(/没(?:有)?(?:买|拿|这|同款|持有)|未持有|没了|卖掉了|已卖掉|不再持有/.test(q))v.held=false;
    else if(/持有|已有|(?:买过|买了|有了|拿了)|我有|已经有/.test(q))v.held=true;
    if(/开通水|水资源交易|解锁水商|开了水商/.test(q))v.water=!/没|未|没有|没开通/.test(q);
    if(/(?:我有|已有|买了|持有|有了|已经有|^有)(?:一台)?(?:3d)?打印机(?!芯片)/.test(q))v.printer=true;
    if(/(?:没有?|未持有)(?:3d)?打印机/.test(q))v.printer=false;
    if(/(?:有了?|持有)(?:一台|1台)?(?:密码)?解序器(?!芯片)/.test(q))v.decoder=true;
    if(/没(?:有)?(?:密码)?解序器(?!芯片)/.test(q))v.decoder=false;
    if(/专家/.test(q))v.expert=!/没(?:有)?专家|没有?带专家|不是专家/.test(q);
    if(/地下交易所/.test(q))v.exchange=!/没|未/.test(q);
    if(/黑市声望/.test(q)){const n=q.match(/黑市声望(?:是|为|有)?([+-]?\d+(?:\.\d+)?)/);if(n)v.black=+n[1];}
    const origin=['其他开局','销赃人','化学家开局','学徒','一贫如洗'].findIndex(x=>q.includes(x));
    if(origin!==-1)v.start=origin;
    return v;
  }
  function stockSummary(v,monday=false){
    const r=W.jacksonStock(v),rule=data.jackson.stock[v.model];
    const regular=(rule.regular?.night?'夜访普通营业时，':'常规货单，')+W.jacksonLine(r.regular);
    const special=rule.special?'开通周一特供后'+W.jacksonLine(r.special):'周一特供不带这件';
    const sentence=s=>s.endsWith('。')?s:s+'。';
    return monday?'周一默认休店。'+sentence(special)+(rule.regular?sentence(regular):''):
      (rule.regular?sentence(regular):rule.special?'常规货单不带这件。':'')+
      (rule.special?sentence(special):!rule.regular&&r.lesson?r.lesson.rule:'');
  }
  const factoryTopics=r=>['random-orders',...(r.learn||r.degrade||r.risk?['learning']:[]),
    ...(r.piece.node||r.tags.some(k=>/MOUNT|RECEIVER|NEGATIVE_FEEDBACK/.test(k))?['mounts']:[]),'jackson-stock'];
  function orderResponse(input,options={}){
    const r=W.randomOrder(input);
    const {id,shape,node,label}=r.piece,item=items.get(id),name=item.name+(node?'':' · '+label);
    const stats=v=>v.map((x,i)=>['性能','效率','质量'][i]+(x>0?' +':' ')+x+'%').join('，');
    const first=input.first;
    const example=options.sample?'没有指定形状，属性按'+label+'举例。':'';
    const context=node?'':input.skip?'已跳过序章。':'按内部第 '+r.day+' 天、未跳过序章算。';
    const notes=[context,example].filter(Boolean);
    let answer='';
    if(r.reason)answer=r.reason+(r.effective.length&&input.first!==input.second?'这时只会保留'+W.fxNames[first]+'。':'');
    else if(node)answer='随机节点只出中型，必带辅助节点。没有第 21 天的限制。';
    else if(options.overview){
      answer=r.available?'能抽词条。没有约 33.33%，一条约 38.89%，两条约 27.78%。':'没有跳过序章，第 21 天前不抽普通词条。';
      notes.push('下方先展示无词条的出厂状态。');
    }else if(options.count!=null){
      const n=options.count;
      answer='最终恰好 '+n+' 条的概率是 '+W.rollPct(r.byCount[n]/r.ways)+'。';
      if(!r.available)answer+='未跳序章，第 21 天前不抽词条。';
      notes.push('下方可另选想要的完整词条组合，查指定形状的单件概率。');
    }else if(options.shapeOnly){
      answer=name+'的形状概率为 '+r.piece.weight+'/101，约 '+W.rollPct(r.piece.weight/101)+'。不限词条。';
      notes.push('下方用无词条的情况举例。');
    }else{
      answer=r.label+'，出厂'+stats(r.stats)+'，基础价 '+r.price+' ¢。';
      if(r.reverse)answer+='换序后'+stats(r.reverse.stats)+'。';
      if(r.learn||r.degrade)answer+='触发 '+r.uses+' 次后'+stats(r.after)+'。第 '+r.duration+' 次起不再变化。';
      if(r.risk)answer+='每次触发有 10% 的销毁风险。'+(r.uses?'触发 '+r.uses+' 次仍存留的概率约为 '+W.rollPct(.9**r.uses)+'。':'');
      const chance=options.sample?r.exact:r.p;
      const which=options.sample?'不限形状':'连同这种形状';
      if(r.tags.length===1){
        const any=r.totals.find(t=>t.key===first).any/r.ways*(options.sample?1:r.piece.weight/101);
        answer+=which+'，仅这一条约 '+W.rollPct(chance)+'，只要含有它约 '+W.rollPct(any)+'。';
      }else if(r.reverse)answer+=which+'，按此顺序约 '+W.rollPct(chance)+'，不分先后约 '+W.rollPct(2*chance)+'。';
      else answer+=which+'，没有词条的概率约 '+W.rollPct(chance)+'。';
      if(r.risk)notes.push('触发后的属性以模组仍存留为前提。');
      notes.push('只算永久属性。位置、邻居、改写、行情与成交另算。');
    }
    if(!options.overview&&!r.reason&&options.shop&&options.count==null&&!options.shapeOnly){
      const tier=['未投资','投资 I','投资 II'][r.investment];
      answer+='博士一单至少出一件'+(options.sample?'示例形状的':'')+'指定款，常规（'+tier+'）约 '+W.rollPct(r.regular)+'，周一特供约 '+W.rollPct(r.special)+'。';
      notes.push('只算进入货单后，按每件独立抽取估算。');
    }
    return base(node?'random-node':r.learn&&r.raw.some(n=>n<0)?'learn-negative':r.reverse?'random-order':r.learn?'random-learn':'random-count',{
      question:name.replace(' 形','\u00a0形')+' · 随机出厂',answer,notes,items:[id],subject:'item:'+id,subjectView:node?null:shape,
      refs:topics.get('random-orders').refs,topics:factoryTopics(r),related:[],initial:input,lab:'randomOrder',
      prompts:r.reverse?['换个顺序呢']:r.learn||r.degrade||r.risk?['那触发 10 次呢']:[]});
  }
  const fxWords=Object.fromEntries(data.randomOrders.order.map(k=>[W.fxNames[k],k]));
  const fxPattern=new RegExp(Object.keys(fxWords).join('|')+'|自学习','g');
  function factoryQuestion(q,focus,prior){
    const last=prior?.orderRoll?.model?prior.orderRoll:null;
    if(!last&&!focus?.programmable&&!/模组|模块|词条|节点|自学习|random_|system_module/.test(q))return;
    if(/编程器|改写|洗|重抽|升级|相邻|贴边|组件|组装器|装进去|装配|保留槽|撤销|收不收|卖给|收购|教学|几何|换到|交易所|交换|报废|卡住|维修|读取|存档|概率加成|修改|bug|删除/.test(q))return;
    if(/随机节点|中型节点|中节点|节点\(中\)/.test(q)&&/特性|词条|必带|辅助节点|小节点|带什么|出什么/.test(q))return base('random-node');
    if(/没涨|不涨|不增长|为什么没加|为什么没涨|能共存|互斥|冲突|可以共存/.test(q)&&!/(?:出厂|随机|概率)/.test(q))return;
    const named=mentions(norm(q)),keys=named.filter(k=>data.randomOrders.models.includes(k));
    const shapes=unique([...q.matchAll(/([clths])(?:字[形型]?|形|型)|原[形型]|三格/g)].map(m=>m[1]||(/三格/.test(m[0])?'c':'base')));
    const words=[...q.matchAll(fxPattern)].map(m=>fxWords[m[0]==='自学习'?'自学习算法':m[0]]);
    const number='([+-]?\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百千]+)';
    const day=q.match(new RegExp('(?:内部)?(?:第)?'+number+'天(?!后)'));
    const times=q.match(new RegExp(number+'次'));
    const rank=q.match(/投资(?:了|到)?([+-]?\d+(?:\.\d+)?|[一二两三四五六七八九十]|ii?)(?:级)?/);
    const swap=/反过来|反着|反序|倒过来|倒序|互换|颠倒|换(?:个|一下)?顺序|调换/.test(q);
    const noTags=/无词条|没有词条|没词条|不带词条|白板|不要词条|0条|零条/.test(q);
    const amount=!noTags&&q.match(/([1-9一二两三四五六七八九十]|双)条(?:词条|特性|属性)?/);
    const targeted=/词条|随机|出厂|概率|几率|形状|跳过序章|触发|带什么|出现率|能抽|抽到|能出|能带|谁先|顺序|先后|一起出/.test(q);
    const other=named.filter(k=>!keys.includes(k));
    if(other.some(k=>items.get(k).fields.mount||items.get(k).generalSlot||items.get(k).waterTrade))return;
    const follow=!!last&&!other.length&&!/来访|营业|预约|什么时候来|水价|哪天来|声望|关门|开门|购买|送货|柜台|商人|星期几/.test(q)&&(swap||!!shapes.length||!!words.length||noTags||!!rank||!!day||!!times||
      /序章|投资|周一特供|只要第一条|第二条去掉|不要第二条|只留第一条|换成.*模组|改成.*模组/.test(q));
    if(!follow&&!keys.length&&!shapes.length&&(!focus||!W.factoryCode(focus.id))){
      if(/自学习/.test(q)&&/负属性|负值|负数|负的|减益/.test(q))return base('learn-negative');
      if(/自学习/.test(q)&&/概率|几率|出现率/.test(q)&&!day)return base('random-learn');
      if(/词条/.test(q)&&/先后|顺序/.test(q)&&words.length===0)return base('random-order');
      if(!doctorName.test(q)&&/模组|模块/.test(q)&&/词条/.test(q)){
        if(!day&&/前期|开局|几天|哪天|跳过序章|什么时候/.test(q))return base('random-early');
        if(!day&&!words.length&&/随机|出厂|双词条|概率|几率|几条/.test(q))return base('random-count');
      }
      if(!day||!targeted||!/模组|模块|词条/.test(q))return;
    }
    if(!follow&&!words.length&&shapes.length&&!/形状概率|出厂|概率|几率|词条|随机/.test(q))return;
    if(!follow&&!words.length&&!noTags&&!amount&&!shapes.length&&!/词条|形状概率|随机形状/.test(q))return;
    if(!follow&&words.length<2&&!targeted&&!/属性|初始|数值|多少钱|基础价|负数|负值|负性能|几次|反过来|变化/.test(q)&&!(times&&words.length))return;
    if(!follow&&!keys.length&&!focus?.programmable&&(!targeted||!day))return;
    if(!follow&&!keys.length&&/博士|杰克逊/.test(q)&&!day)return;
    if(keys.length>1||shapes.length>1||words.length>2)
      return ask('具体想查哪一款？','请一次给一种随机模组、一个形状和最多两条词条。可在试算里互换先后。');
    if(/(?:天|晚|夜)后|[0-9一二两三四五六七八九十]+晚/.test(q)&&words.some(k=>/LEARNING|DEGRADING|OVERVOLTED/.test(k)))
      return ask('实际触发了几次？','过夜次数与机器实际触发次数可能不同。请按触发次数填写。');
    const previous=follow?last:prior?.jackStock;
    const id=keys[0]||(follow&&last.model.split(':')[0])||(W.factoryCode(focus?.id)&&focus.id)||
      (W.factoryCode(previous?.model)&&previous.model);
    if(!id){
      if(!day||words.length||shapes.length)return ask('是哪种模组？','请提供具体名称和形状，例如 L 形性能模组。');
      const n=cnInt(day[1]),skip=/跳过序章/.test(q)&&!/(?:没|不|未)跳/.test(q);
      if(!Number.isInteger(n)||n<0||n>100000)return ask('请核对内部日','内部日需为 0 到 10 万的整数。');
      return base('random-early',{question:'第 '+n+' 天的随机模组有词条吗？',answer:skip||n>=21?
        '这时能抽。没有词条约 33.33%，一条约 38.89%，两条约 27.78%。':'这时不抽词条。未跳序章要到第 21 天。',initial:{model:'system_module_quality:base',day:n,skip},notes:['下面用原形质量模组演示。']});
    }
    const keep=follow&&id===last.model.split(':')[0];
    const shape=shapes[0]||(keep?last.model.split(':')[1]:focus?.id===id?focus.variant?.key:null)||'base';
    if(id==='node_medium')return words.length?unknown([id],['random-node'],'随机中型节点只带辅助节点，不能抽普通模组词条。'):base('random-node');
    const model=id+':'+shape;
    if(!Object.hasOwn(data.plans,model))
      return ask('这款没有该形状',items.get(id).name+'可选'+items.get(id).view.states.map(s=>s.label.split(' · ')[0]).join('、')+'。');
    if(/没词条|没有词条/.test(q)&&/为什么|怎么|怎么会|为何|为啥/.test(q)&&!day&&!shapes.length&&!words.length&&!follow&&!doctorName.test(q))
      return base('random-count',{answer:'没跳序章且还没到第 21 天时，不抽词条。能抽时也有三分之一概率一条都没有。'});
    if(!words.length&&!follow&&/自学习|过载|退化|暴击|神话|传说|吸血|幸运|稀有|金色|修复|隐形/.test(q))return unknown([id],[],'这类随机词条或来源尚未核实。');
    if(!words.length&&!follow&&!shapes.length&&!noTags&&!amount&&!/第.*天|几条|词条概率|双词条|跳过序章/.test(q))return;
    const now={model,day:day?cnInt(day[1]):previous?.day??21,skip:/(?:没|未|不)跳/.test(q)?false:/跳过序章|跳了序章/.test(q)||!!previous?.skip,
      uses:times?cnInt(times[1]):keep?last.uses??0:0,investment:rank?({i:1,ii:2}[rank[1]]??cnInt(rank[1])):/(?:未|没|不)投资/.test(q)?0:previous?.investment??0,
      first:words[0]||(!noTags&&follow?last.first:'')||'',second:words[1]||(!words.length&&!noTags&&follow?last.second:'')||''};
    if(!words.length&&/只要第一条|第二条去掉|不要第二条|只留第一条/.test(q))now.second='';
    if(swap&&now.second)[now.first,now.second]=[now.second,now.first];
    if(/第二条(?:换|改|是)/.test(q)&&keep&&words.length===1){now.first=last.first;now.second=words[0];}
    if(!/DEGRADING|LEARNING|OVERVOLTED/.test(now.first+now.second))now.uses=0;
    if(times&&!Number.isSafeInteger(cnInt(times[1])))return ask('请核对触发次数','请按实际触发次数填写非负整数。');
    const count=!now.first&&(amount||/双词条/.test(q))?(amount&&amount[1]!=='双'?cnInt(amount[1]):2):null;
    if(count!=null&&![1,2].includes(count))return ask('普通随机模组最多两条','请选择一条或两条，或写明想找的词条。');
    return orderResponse(now,{sample:!shapes.length&&!keep&&!focus?.variant?.key,count,shop:doctorName.test(q)||!!rank||/特供/.test(q),
      overview:!now.first&&count==null&&!shapes.length&&!noTags&&(!follow||!!day||/序章/.test(q)),
      shapeOnly:!now.first&&!noTags&&!!shapes.length&&!follow&&/形状|概率|几率/.test(q)});
  }
  const reserveBoxes={eng_box:'工程(?:铸造厂)?(?:物资)?箱|铸造厂箱',med_box:'医疗(?:舱)?(?:物资)?箱',
    sec_box:'治安(?:部)?(?:物资)?箱',evidence_box:'(?:治安部)?物证[柜箱]',service_box:'(?:后勤(?:服务部)?|服务)(?:物资)?箱'};
  const reserveTypes=Object.entries(data.jackson.reserve.types);
  const reserveCount='(?:[+-]?\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百千]+)';
  function reserveQuestion(q,focus,prior){
    const old=prior?.crate;
    if(/收购|收不收|谁收|卖给|收吗|[逊森士](?:会|要)?收|(?:博士|杰克逊)(?:会)?买|释放|打印|3d|瓶子|编程|配给|超科技|改造|问卷|模式|模组|程序|设备升级|归还|烟|酒厂/.test(q))return;
    if(/磁带|录音|播放|彩票|厕纸|水商|电话|水质|黑市声望|议价|制作时间|耗电|配装|升级|箱里能出|幸运|重抽|什么颜色|多少钱|价值|尺寸|价格|bug|崩溃|闪退|哪天|百分百|肯定|真实|现实|存档|彩蛋|配方|猜|第几天/.test(q))return;
    const doctor=doctorName.test(q),monday=/周一|特供|特别供货/.test(q);
    const refill=/补(?:缺|货|卡|多少|几|芯片|空白|解序器|什么|啥|哪些|些|够|齐|吗|不|呢|机)|追加|备货|多带|再带|还补|会补|没补|少补|补了|不补|带了|带两|送的|白送|免费/.test(q);
    const typed=reserveTypes.find(([,t])=>new RegExp(t+'(?:型)?(?:钥匙)?卡|'+t+'(?:型)?芯片').test(q));
    const hasBox=/工程(?:铸造厂)?(?:物资)?箱|医疗(?:舱)?(?:物资)?箱|治安(?:部)?(?:物资)?箱|物证[柜箱]|后勤(?:服务部)?(?:物资)?箱|服务(?:物资)?箱|铸造厂箱/.test(q);
    const reference=focus&&Object.hasOwn(reserveBoxes,focus.id)&&/这个箱|这件|这个|这只|它/.test(q);
    const cards=/解序器|密码机|钥匙卡|指挥权限|指挥次数|指挥卡|已破解|空白卡|刷卡锁|芯片|[一1]张卡/.test(q)||typed;
    const follow=old&&(monday||refill||hasBox||cards||/一次|1次|^(?:那|再|换回|改成|普通|常规).*(?:来店|夜访|常规|普通)/.test(q));
    if(/补给(?:型|的)?芯片|解序器芯片[（(]?补给|crypto_module_sup/.test(q)){
      if(/服务芯片|后勤芯片/.test(q)&&/一样|一个|区别|一回事|不同|区分/.test(q))
        return base('chip-supply',{question:'服务芯片和补给芯片是一件吗？',subject:'question',
          answer:'是两件。后勤服务部物资箱用服务芯片对应的卡。服务芯片在博士常规和特供货单里都有，补给芯片还没核到正常入口。',
          items:['crypto_module_ser','crypto_module_sup','service_box'],notes:[]});
      if(/哪|买|卖|获得|来源|博士|特供|刷到|获取/.test(q))return base('chip-supply');
      return;
    }
    if(hasBox&&/(?:箱|柜)(?:子)?(?:用的|的|要的|对应的)?(?:钥匙卡|识别卡|卡)(?:怎么|从|在哪|去|获|谁|哪|找|来)/.test(q)){
      const boxes=Object.keys(reserveBoxes).filter(k=>new RegExp(reserveBoxes[k]).test(q));
      if(boxes.length===1)return itemResult(items.get(data.jackson.reserve.boxes[boxes[0]]+'_keycard'),'obtain');
    }
    if(/(?:未开箱|没开箱|没开封|未开封|没开|箱[内里]|箱子里|箱内|里面的卡|封在)/.test(q)&&/持有|也算|会算|算不算|算有|算我的|看不到卡|影响补货|补货.*看|有没(?:有)?卡.*补/.test(q)&&/卡/.test(q))return base('crate-inside');
    if((doctor||/货里|货单|上架|上了|卖了|怎么有/.test(q))&&/(?:[两二2][个台](?:密码)?(?:解序器|密码机)|解序器.*(?:[两二2]台|重复)|重复.*解序器)/.test(q)&&!hasBox&&!monday)
      return base('crate-double');
    if(/刷卡锁/.test(q)&&/几率|概率|多大|什么型|权重|怎么出|不出|没有|来源|在哪|什么机器|只有|一定/.test(q)&&!hasBox)return base('crate-parts');
    if(monday&&(follow||/补卡|物资箱|补缺|解序器(?!芯片)|普通空白卡/.test(q))&&(cards||hasBox||refill||follow)){
      const special=base('crate-special');
      if(old)special.visitor={id:'jackson',crate:old};
      return special;
    }
    if((doctor||refill||cards)&&/白送|免费|要付钱|收钱/.test(q)&&/解序器|普通空白卡|空白钥匙卡|补缺/.test(q))
      return base('crate-double',{id:null,lab:null,question:'博士补的货要付钱吗？',answer:'要。补缺是在普通货单上追加可购买的商品，价格和其他在售货一样另算。',notes:[],items:[],subject:'person:jackson'});
    if(!refill&&/开出|掉落|抽到|几率|概率|能出|开箱|怎么用|能开|需要什么|几格|出什么|箱里有/.test(q))return;
    if(!hasBox&&!reference&&!follow&&!monday&&/报废机器/.test(q)&&/补|卡/.test(q))return base('crate-parts');
    if(!hasBox&&!reference&&!follow&&!monday&&/(?:[五5]个|[五5]种|所有|全部)(?:物资)?箱子?各[1一](?:个|件|只)/.test(q)&&refill)
      return reserveQuestion('工程箱医疗箱治安箱物证柜后勤箱各一件'+q,focus,null);
    if(!hasBox&&!reference&&!follow&&/解序器/.test(q)&&/(?:已经?有|有了?|持有)(?:一台|1台)?(?:密码)?解序器/.test(q)&&/上架|还会|再带|再卖/.test(q)&&!/芯片|空白卡/.test(q))
      return doctorStockQuestion('我已有解序器博士还卖吗',null,null);
    if(!follow&&!refill&&!(hasBox&&(cards||doctor))&&!(reference&&cards)&&!/^[持有我手上里只张一1了]*指挥卡(?:呢|吗)?$/.test(q)&&!/已破解.*指挥/.test(q))return;
    if(!follow&&!reference&&!hasBox&&!cards&&!/物资箱|附加货|几个芯片/.test(q))return;
    if(!hasBox&&!reference&&!follow&&/指挥卡|指挥次数|指挥权限|已破解.*指挥/.test(q))return base('crate-command');
    if(!hasBox&&!reference&&!follow&&/刷卡锁/.test(q)&&!/(?:[型类]|工程|治安|医疗|服务|指挥)刷卡锁/.test(q))return base('crate-parts');
    if(!hasBox&&!reference&&!follow&&/空白(?:钥匙)?卡|物资箱|箱子.*芯片/.test(q)&&/补几|补多少|按几|补缺|物资箱|箱子/.test(q))return base('crate-blank');
    if(!hasBox&&!reference&&!follow&&/解序器/.test(q)&&/什么情况下|什么时候补|怎么才|多带|追加|额外|补缺|不补|没补/.test(q))return base('crate-double');
    if(!hasBox&&!reference&&!follow&&!/刷卡锁/.test(q))return;
    if(/卖给|谁收|解锁日期|交易所|掉落|卖多少钱|翻页|抽什么/.test(q))return;
    const v=follow&&!/重新算|清空|从头/.test(q)?{...old}:{};
    if(reference&&!hasBox)v[W.boxField(focus.id)]||=1;
    const boxes=Object.entries(reserveBoxes).filter(([,expr])=>new RegExp(expr).test(q));
    if(/换成|改成|其实是|不是.*而是/.test(q)&&boxes.length===1&&old&&!v[W.boxField(boxes[0][0])])
      for(const id of Object.keys(reserveBoxes))delete v[W.boxField(id)];
    const each=q.match(new RegExp('各(?:有)?('+reserveCount+')[只个件箱]?'));
    const qty=(name,unit,required)=>{
      const match=new RegExp('('+reserveCount+')'+unit+'?(?:的)?(?:'+name+')').exec(q);
      const after=new RegExp('(?:'+name+')(?:有|改成|改为|还剩|剩下|只剩|各)?('+reserveCount+')'+unit).exec(q);
      if(match&&(!after||!/[柜箱]$/.test(q.slice(0,match.index))))return cnInt(match[1]);
      if(after)return cnInt(after[1]);
      if(new RegExp('(?:没有?|零|没了|去掉|不算|不是)(?:'+name+')').test(q))return 0;
      return required;
    };
    for(const [id,expr] of boxes){
      const opened=new RegExp('(?:'+expr+')(?:已经|刚|都)?(?:开过|开了|打开|已开|已打开|解锁了?|开完)|(?:开过|开了|已开|打开的?|解锁的?|开完)(?:的)?(?:'+expr+')').test(q);
      const key=W.boxField(id);
      v[key]=opened?0:each?cnInt(each[1]):qty(expr,'[只个件]',v[key]||1);
    }
    if(/已经?开箱|箱子开了|已经开了|全部打开|都开完/.test(q)&&boxes.length===0)for(const id of Object.keys(reserveBoxes))v[W.boxField(id)]=0;
    if(/两个?半|个半|十几|好多|几个箱|一些箱|若干/.test(q))return ask('还需要箱子的实际件数','请分别填入每种仍上锁的箱子数量。');
    const held=(name,unit)=>!new RegExp('(?:没有?|没带|还缺|不是|去掉|不用|空的|0|零)'+unit+'?(?:'+name+')|(?:'+name+')(?:已|刚|已经)?(?:用完|用掉|没了|为0|次数用光|次数为0)').test(q);
    if(/没(?:有)?(?:一台)?(?:密码)?解序器(?!芯片)|解序器卖了|没有?密码机/.test(q))v.device=false;
    else if(/(?:我有|也有|已持有|已有|已经有|持有|我买了|有了|有[一1][个台]|^有)(?:[一1][个台])?(?:密码)?解序器(?!芯片)|解序器(?:也)?有了|已有密码机/.test(q))v.device=true;
    const ordinary='(?:普通|一次性)?空白(?:钥匙)?卡';
    if(!/已破解(?:的)?空白(?:钥匙)?卡/.test(q)){
      const blanks=qty(ordinary,'张',null);
      if(blanks!==null)v.blanks=blanks;
      else if(/(?:已有|我有|还有)(?:普通)?空白(?:钥匙)?卡/.test(q))v.blanks=1;
    }
    if(/没(?:有)?(?:任何)?卡|一张卡也没有|都没卡|没有钥匙卡/.test(q))
      for(const [k] of reserveTypes){v['card'+k]=false;v['uses'+k]=false;}
    let swiper=false;
    const unified=q.replace(/后勤(?:服务)?(?=(?:钥匙)?卡|芯片|型刷卡锁)/g,'服务');
    for(const [k,name] of reserveTypes){
      const card=name+'(?:钥匙)?卡|一次性(?:钥匙)?卡[（(]?'+name+'[)）]?';
      const chip=name+'(?:型)?(?:解序器)?芯片|解序器芯片[（(]?'+name+'[）)]?';
      const uses='(?:已)?破解(?:的)?(?:空白)?(?:钥匙)?卡(?:上|里|中)?(?:还|只|仅)?(?:剩余|有|剩|存了|余|已有)?(?:'+reserveCount+')?次?(?:的)?'+name+'|'+name+'(?:权限|次数)|(?:'+reserveCount+')次'+name;
      const slot=name+'(?:型|类)?刷卡锁|刷卡锁(?:是|为)?'+name+'型?';
      if(new RegExp(slot).test(unified)){v['slot'+k]=qty(slot,'[个件把]',1);v.parts=true;swiper=true;}
      if(new RegExp(chip).test(unified)&&new RegExp('(?:没有?|持有|[我只也已还]?有|不是|带着|去掉|[0-9一两二三][个枚块]|解序器和|解序器还有)(?:[一1][个枚块])?(?:'+chip+')|(?:'+chip+')(?:已有|有了|没了|用完)').test(unified))
        v['chip'+k]=held(chip,'枚');
      if(new RegExp(uses).test(q)){
        const usedUp=new RegExp('(?:零|0)次'+name+'|'+name+'(?:权限|次数)(?:为|是|还剩)?(?:零|0|用完|耗尽)|没(?:有)?'+name+'(?:权限|次数)|(?:没有|没了)已破解').test(q);
        v['uses'+k]=!usedUp;
      }else if(new RegExp(card).test(unified))v['card'+k]=held(card,'张');
    }
    if(/刷卡锁/.test(q)&&!swiper&&!hasBox)return base('crate-parts');
    if(/(?:一|1|两|2)张卡/.test(q)&&!typed&&!/空白|破解|没卡|也没有/.test(q)){
      const types=unique(Object.entries(data.jackson.reserve.boxes).filter(([id])=>v[W.boxField(id)]>0).map(([,key])=>key));
      if(types.length!==1)return ask('这张卡是哪一类？','请说明是工程、医疗、治安、服务、指挥，还是尚未写入的普通空白卡。');
      v['card'+types[0]]=true;
    }
    const r=W.crateStock(v);
    const selected=Object.keys(reserveBoxes).filter(id=>v[W.boxField(id)]>0);
    const key=/指挥卡|指挥次数|指挥权限|已破解.*指挥/.test(q)?'crate-command':swiper?'crate-parts':/治安卡|治安钥匙卡/.test(q)?'crate-cards':'crate-blank';
    let answer=r.line;
    if(/指挥/.test(q))answer+=v.usescmd?'已破解卡的指挥次数在盘点时对所有类型有效。':'一次性指挥卡在备货时只抵指挥型。';
    if(r.rows.some(row=>row.n>1&&row.held))answer+='同一张卡或一次权限会被反复查到，实际使用时仍会消耗。';
    if(/开了|已开|开过|打开|解锁/.test(q))answer+='已开的箱子不参与检查。';
    if(/总共|合计|一共|会带|会卖|到手|总数|能买/.test(q)){
      const [dev,blank]=r.goods,qty=g=>g.min===g.max?String(g.min):g.min+'–'+g.max;
      answer+='加上常规抽取，共有解序器 '+qty(dev)+' 台、普通空白卡 '+qty(blank)+' 张。';
    }
    if(/怎么没|看不见|没补|为什么没|不补货/.test(q))answer+='少货时还要查未开箱内的卡、已破解卡剩余次数、特供和库存页。';
    const notes=['按普通来店或普通夜访计算。没有写明的物品按未持有算，常规抽取另加。'];
    if(/(?:一|1|两|2)张卡/.test(q)&&!typed)notes.push('这里先把卡当作箱子所对应的同型一次性卡，可以在下方改。');
    const ids=unique([...selected,...(r.parts?['rm_card_swiper']:[]),...r.goods.filter(x=>x.more).map(x=>x.model)]);
    return base(key,{question:'杰克逊博士 · 这次会额外备什么货？',answer,notes,initial:v,lab:'crateStock',subject:'person:jackson',
      items:ids,topics:['crate-stock','jackson-stock'],refs:topics.get('crate-stock').refs,visitor:{id:'jackson',crate:v},
      prompts:['那周一特供呢','有一张指挥卡呢','已破解卡里有一次指挥呢'],related:[]});
  }
  function doctorStockQuestion(q,focus,prior){
    const old=prior?.jackStock,shopping=prior?.id==='jackson',named=doctorName.test(q)||/周一特供/.test(q);
    if(!named&&!old&&!(shopping&&/卖给他|他收|有这|他卖|他带/.test(q)))return;
    if(/发明家|供应商|哪个版本|实测|贴图|容量|尺寸|多大|配装|怎么用|怎么装|怎么升级|是什么效果|怎么扩|升级几级|几格(?!电)|猜|皮肤|彩蛋|作者|必来|一定来|回补|预算|钱包|我付|付给|议价(?!设备)|还价|冷却|背包.*周一|周一.*背包|周一.*挎包/.test(q))return;
    if(!named&&!/^(那|改|换|还|有|我|他|这|已|未|卖给|买了|没|不|投资|投满|如果|周一|特供|第|跳|什么时候|也|从|才|其实|不是|水资源交易|开了水商|解锁水商|上门|常规|夜访|有了|普通|困难|轻松|挑战)/.test(q))return;
    if(/翻页|下一页|第二页|换页|几页/.test(q))return base('stock-pages');
    const doctor=people.get('jackson'),V=window.PSVisits;
    if(!old&&named&&/^(?:杰克逊|杰克森|博士|杰克逊博士)(?:投资(?:到)?[12一二两]级?|投满|[一二两12]级投资)$/.test(q))
      return base('jackson-money',{question:'杰克逊投资后，货单和预算各加多少？',subject:'person:jackson',
        answer:'一级投资给常规收购预算加 100 ¢，两级合计加 300 ¢。进货单独看商品。基础模组每级多一件，储水罐每级多一次 50% 抽取。周一特供还要另外开通。',notes:[],lab:null,items:[],topics:['jackson-stock','budget','jackson-night']});
    const tutorial=/教学(?!页)|教程|介绍|初次|第一次|首次|第[六6]天|送什么|送几|赠送|刚拿到机器|第一次拿到机器/.test(q);
    const moduleDemo=tutorial&&/模组|模块|拿到机器|有了机器/.test(q);
    let models=jacksonGoods(q,old?.model);
    if(!models.length&&focus&&/这个|这件|这款|他收|卖给|收吗|收不收|卖吗|买得|哪里买|会卖|有卖|带吗/.test(q))models=[focus.id];
    if(models.some(k=>restricted(items.get(k))))return;
    let model=models.length===1?models[0]:null;
    const fromDoctor=/(向|跟|找|去|在|从)(?:杰克逊|杰克森|博士|jackson)|(?:杰克逊|博士|杰克森)(?:这|那|店|处)|(?:杰克逊|博士|杰克森)卖给我|我买|我想买/.test(q);
    const buyer=/(?:卖|出|给)给(?:杰克逊|杰克森|博士|jackson|他)|收购|会收|收不收|愿不愿意收|收吗|收我的|拒收|(?:博士|杰克逊|杰克森|jackson|他)(?:现在|会|能不能|能|不)?收(?!集)/.test(q)||
      !fromDoctor&&/(?:博士|杰克逊|杰克森|jackson|他)(?:会|想|愿意|要|肯|能)?买(?:不买)?(?!卖)/.test(q);
    if(!buyer&&(/磁带|卡带|cassette/.test(q)||models.some(k=>items.get(k).tape)))return;
    if(buyer){
      if(tutorial||/推销/.test(q))return V.answer(doctor,'buy',null,moduleDemo?'inventorModuleIntro':tutorial?'inventorIntro':'inventorStorage');
      if(!model&&models.length>1&&models.every(k=>W.tradeGoods.has(k)))return {type:'choice',
        question:'想卖给博士哪一件？',answer:'请按具体商品核对常规收购条件。',items:models,pick:k=>marketResult(items.get(k),[doctor])};
      if(!model&&/磁带|卡带/.test(q))return base('tape-jackson',{id:null,question:'博士会收我手中的磁带吗？',items:[],
        answer:'不会。42 种曲目和品相都没有通过博士的收购检查。博士会卖磁带，收购只看材料类、损坏模组和报废模组。',
        lab:null,notes:[],topics:['market','tape-stock'],related:['jackson-money'],refs:doctor.refs});
      if(!model||/材料$|材料吗/.test(q))return;
      const terms=stockTerms(q,prior?.kind==='check'?prior.initial:old);
      if(terms.investment!=null&&(!Number.isInteger(terms.investment)||terms.investment<0||terms.investment>2))return ask('博士投资开到了哪一级？','请填写未投资、投资 I 或投资 II。');
      const check=marketResult(items.get(model),[doctor],terms.day,false,0,false,{investment:terms.investment});
      if(check.initial){
        check.visitor.initial=check.initial;
        if(terms.day==null)check.notes=check.notes.filter(t=>!t.includes('在内部第 0 天的初始预算'));
      }
      return check;
    }
    if(/有(?:了)?熔炉.*(?:还会|会|还|再)来/.test(q))return base('jackson-gift',{question:'已经有熔炉，博士还会来吗？',
      answer:'已有熔炉不会取消第 6 天的序章介绍，也不挡后面的常规排期。常规货单单独检查是否有熔炉，已有时再带一台的机会为 25%。',
      initial:{model:'furnace',held:true},notes:['启用序章来客才有第 6 天的教学。常规排期还受声望和队列影响。'],items:['furnace'],subject:'person:jackson',topics:['jackson-visit','jackson-stock'],related:[]});
    if(moduleDemo){
      const pre=stockTerms(q);
      const choice=data.jackson.stock[model]?.lesson==='module'?model:'system_module_performance';
      const price=W.jacksonLesson(choice,pre.difficulty);
      return base('jackson-modules',{question:/价|钱|几块/.test(q)?'博士模组教学 · '+items.get(choice).name+'多少钱？':'博士何时介绍模组，会送什么？',
        answer:price.rule+(pre.difficulty!=null?
        ['轻松','普通','困难','挑战'][pre.difficulty]+'难度每件 '+price.price+' ¢。':'轻松和普通每件 18 ¢，困难 46 ¢，挑战 63 ¢。'),
        initial:{model:choice,difficulty:pre.difficulty??1},notes:['熔炉算标准机器。跳过序章也会记作已认识博士。','单价按初始 70 ¢ 和教学折扣计算，未叠加其他市场修正。']});
    }
    if(tutorial&&/送|给什么|赠|带什么|卖什么|熔炉|电池|助熔剂/.test(q)){
      const p=stockTerms(q);
      const rule=W.jacksonLesson('furnace',p.difficulty);
      const price=p.difficulty!=null?'按所选难度为 '+rule.price+' ¢。':'轻松和普通 50 ¢，困难 130 ¢，挑战 180 ¢。';
      return base('jackson-gift',{question:'博士的首次熔炉教学 · 售价和赠品',answer:rule.rule+price+base('jackson-gift').answer,
        notes:['按尝试放到柜台的数量计算。柜台已满时，实际拿到多少还要核对。'],
        initial:{model:/熔炉.*(?:多少钱|价格)|(?:多少钱|价格).*熔炉/.test(q)?'furnace':'energy_credit',difficulty:p.difficulty??1}});
    }
    if(/打印机/.test(q)&&/(?:和|跟|一起|同单|同时)(?:.*)芯片/.test(q)&&!/可编程|瓶/.test(q))return base('jackson-chip');
    if(/词条|随机属性|几条属性/.test(q)&&/模组|节点/.test(q)&&!model){
      const first='system_module_quality';
      return base('jackson-goods',{question:'为什么博士卖的模组没有词条？',subject:'person:jackson',
        answer:'未跳过序章且未到第 21 天，常规随机模组不抽词条。此后也可能抽中 0 条。第二条和第一条冲突时会跳过。教学用的是原形款，随机中型节点固定带辅助节点。',
        initial:{model:first,day:21},items:[],examples:[first],notes:['下方用质量模组举例，按你的内部天数和序章设置修改。'],related:['jackson-modules']});
    }
    if(/推销|第几天来|什么时候来|有熔炉.*还会来|来访条件|带什么扩建|扩建.*来吗/.test(q))return;
    const monday=/周一|星期一|特供/.test(q),byNight=/夜访|夜间|晚上/.test(q);
    if(!model||/卖什么样的电池|带什么电池/.test(q)){
      const group=(message,keys=[],links=['jackson-stock'])=>base('jackson-goods',{id:null,question:'杰克逊博士 · 货单',answer:message,
        items:keys,people:['jackson'],topics:links,subject:'person:jackson',lab:null,prefill:null,notes:[],related:[],
        stockViews:doctor.stockViews,visitor:{id:'jackson',kind:'goods'},prompts:['博士卖质量模组吗','博士什么时候来','博士收什么']});
      if(/水|饮料/.test(q)&&/带什么水|卖什么水|饮料/.test(q))return group('已核到的是水处理、储存和检测用品。水资源交易解锁后查这些设备。已核的博士货单里没有找到成品饮料或装水出售的记录。',
        Object.keys(data.jackson.stock).filter(k=>data.jackson.stock[k].regular?.gate==='water'),['jackson-stock','supplier']);
      if(/卖什么样的电池|带什么电池/.test(q))return group('常规有满电和空电各一节，另有 50% 机会再摆一节满电。教学赠送的是 50 点那一节。自充电和一次性款查周一特供。',
        ['energy_credit','energy_credit_ext','energy_credit_breeder','energy_credit_dis']);
      if(/带什么模组|卖什么模组|哪些随机模组/.test(q))return group('基础三款和中型节点各抽一次 33%，每级投资各多一件。超频、环保和精炼各抽 16%，投资 II 各多一件。周一特供七种各五件。设备专用模组另查货单。',
        Object.keys(data.jackson.stock).filter(k=>['basic','advanced'].includes(data.jackson.stock[k].regular?.kind)));
      if(monday&&/有(?:什么|啥)|带什么|卖什么|货单|卖些啥/.test(q))return group('周一通常休店。解锁特供后用单独的清单，核到 27 种非磁带商品。七种随机模组或节点各五件，两种扩建各一件。进出料斗要到第 21 天，可编程芯片看你已有的打印机。磁带、背包不在这张单。',data.jackson.bays,['jackson-stock','jackson-night']);
      if(/每天|补货|刷新|什么时候进货|换货|多久进货/.test(q))return group('常规来店在第一句对话开始时备货。扩建推销到第四句开始才重查日期和件数。夜访在抵达时根据营业状态生成货单，周一通常关门。切换库存页不会重新抽货。',[],['jackson-stock','jackson-visit','jackson-night']);
      return;
    }
    if(!/卖|带|买|会有|有|备货|补|投|几件|几率|概率|在哪|哪里|一单|抽|特供|多少钱|价格|天|什么时候|词条|节点|拿了|上门|要多|应该|改成|换成|那|周一|跳过|水资源交易|开了水商|解锁水商/.test(q))return;
    if(/几级|升级|为什么停|拆(?!解机)|做法|电量多少|多少格|多少电|里面|供电|如何用|效果|配方|养殖时间|保质期|如何设置/.test(q)&&!/卖|持有|投资/.test(q))return;
    const rule=data.jackson.stock[model];
    if(!rule){
      if(!named||!/卖|带|有|买/.test(q))return;
      const missing=unknown([model],[],'在已核实的杰克逊货单里没有查到'+items.get(model).name+'。其他来源请看物品的获取线索。');
      return {...missing,topics:['jackson-stock'],people:['jackson'],subject:'person:jackson'};
    }
    if(rule.regular?.kind==='bag'&&/天/.test(q)&&!/投资|卖|带|买/.test(q))return;
    if(rule.regular?.kind==='bag'&&/上门|来店|来我|怎么不卖/.test(q))return base('bag-shop');
    if(model==='black_lamp'&&/怎么不卖|为什么不卖/.test(q)&&!old&&!/专家|声望|已持有/.test(q))return base('lamp-source');
    const now=stockTerms(q,old);
    if(old?.model!==model){
      delete now.held;
      now.held=stockTerms(q).held??false;
    }
    if(monday&&now.day!=null&&now.day%7!==1&&!/天/.test(q)){
      const next=now.day+((8-now.day%7)%7);
      // A follow-up asking about Monday refers to the next such evening.
      now.day=next;
    }
    now.model=model;
    const w=rule.regular,notes=[];
    if(w?.gate==='water'&&now.water==null){
      now.water=true;notes.push('以下按已经解锁水资源交易计算。没解锁时常规不摆。');
    }
    if(w?.kind==='bag'&&now.held)now[model.split('_')[1]]=true;
    if(w?.kind==='lamp'&&now.black==null)notes.push('加货概率先按黑市声望 0 计算。带「专家」请核对开局和准入资格。');
    const r=W.jacksonStock(now);
    const date=now.day,tag=items.get(model).name;
    if(date!=null){
      const actual=W.jacksonVisit({day:date,story:!now.skip});
      const night=W.jacksonNight({day:date});
      if(monday&&date%7!==1)return ask('请核对内部日期','内部第 '+date+' 天不是周一。可以只写天数，或只问周一特供。');
      if(!byNight&&!monday)notes.push(actual.time.regular?'这天有常规来店排队条件，还要看声望与队列。':actual.time.intro?'这天看序章来客。':'这天不走常规上门排期。');
      if(night.closed)notes.push('夜访时，周一通常休店。已解锁特供才换成特供清单。');
    }
    const type=w?.kind;
    const mode=now.investment!=null&&['converter','basic','advanced','moduleKit','storageKit','tank','chem','disk','bag'].includes(type)?['未投资','投资 I','投资 II'][now.investment]:'';
    const scenario=[date!=null?'第 '+date+' 天':'',mode,now.held&&(w?.held!=null||type==='lamp'||model==='portable_water_purifier')?'已持有':''].filter(Boolean).join('，');
    const entry=({water_tank:'jackson-water',portable_water_purifier:'jackson-used',programmable_printer_chip:'jackson-chip'})[model]||'jackson-goods';
    let answer=stockSummary(now,monday||date!=null&&date%7===1);
    if(/上门|来店|来我/.test(q)&&w?.night)answer='博士来店不带这件。'+answer;
    if(w?.gate==='water'&&now.water)answer=answer.replace('常规货单，','解锁水资源交易后，常规货单');
    if(['chip','blank'].includes(type)){
      const baseline=type==='blank'?'已有密码解序器时常规备 2 张。没有时随抽中的解序器配 1 张（66%）。周一特供不带普通空白卡。':r.summary;
      answer=(now.decoder==null?baseline:answer)+'另外还要看物资箱补货。';
      if(now.decoder==null)notes.push('表单先按没有密码解序器演示，可勾选已有机器。');
    }
    if(type==='tank'&&now.held)answer+='已有储水罐不影响抽取。';
    if(!r.regular.reason){
      if(model==='energy_credit')answer+='满电和空电各一节，另有 50% 机会多一节满电。';
      if(model==='node_medium')answer+='这里的节点是中型，必带辅助节点。';
      if(model==='portable_water_purifier')answer+='这次卖的是二手预设，耐久 15–50。持有普通款不影响这次抽取。';
      if(model==='black_lamp')answer+='这里看开局特性、准入和黑市声望，投资不会提高概率。';
    }
    if(/词条/.test(q)&&r.detail)answer+=r.detail;
    if(/多少钱|价格|要几块/.test(q)){
      const raw=items.get(model).price;
      if(raw>0&&!['basic','advanced'].includes(type)&&!items.get(model).fields.capacity&&!['makeshift_reactor','portable_water_purifier'].includes(model)){
        const markup=[0,15,50,100][now.difficulty??1];
        const basePrice=W.jacksonPrice({raw,markup,extra:monday||!w&&rule.special?150:date!=null&&date%7===0&&byNight?-10:0});
        if(monday&&!rule.special)notes.push('周一特供没有这件，不能按特供价格购买。');
        else answer+='单位基础价 '+raw+' ¢。以'+['轻松','普通','困难','挑战'][now.difficulty??1]+(monday||!w&&rule.special?'难度的特供':'难度')+'计算，未计其他修正约 '+basePrice.quote+' ¢。';
      }else notes.push('实际价格受形状、状态或内容物影响，这里只核对货单。');
    }
    if(type==='moduleKit'||w?.day||type==='projection'||type==='bag'||w?.gate==='toolbox'){
      if(date==null)notes.push('没有指定日期，先按内部第 12 天演示。');
    }
    if(scenario)answer=scenario+'。'+answer;
    if(type==='basic'||type==='advanced'||type==='tank')notes.push(r.summary);
    if(data.jackson.reserve.models.includes(model)&&model!=='hacked_blank_keycard')notes.unshift('只算普通抽取。手上有上锁物资箱或刷卡锁时，另查物资箱补货。');
    if(w?.gate!=='water'||!now.water)notes.push('未填写的解锁和已有情况使用表单示例，可以逐项改。');
    if(/什么时候|哪天/.test(q))notes.unshift('普通来店从第 12 天起每 7 天检查一次。启用序章来客还有第 8 天。夜访看开店状态。');
    const prompts=unique([...(type==='tank'||type==='basic'||type==='advanced'?['那两级投资呢']:[]),
      ...(w?.held!=null?['那已经持有呢']:[]),...(monday?[]:['那周一呢']),...(W.tradeGoods.has(model)?['博士收这件吗']:[])]);
    return base(entry,{question:'杰克逊博士 · '+tag+'的备货条件',answer,subject:'person:jackson',lab:'jacksonStock',
      ...(entry==='jackson-goods'&&model!=='system_module_quality'?{id:null}:{}),notes:unique(notes),people:['jackson'],items:[model],
      initial:now,visitor:{id:'jackson',kind:'goods',jackStock:now},prompts,stockViews:doctor.stockViews,
      related:[],topics:['jackson-stock',...(data.jackson.reserve.models.includes(model)?['crate-stock']:[]),...(rule.special||monday?['jackson-night']:[]),...(w?.night?[]:['jackson-visit'])]});
  }
  // Prefer a dated shop answer only when the player has named the appointment,
  // one of the two exact extensions, or a specific night. Leave other item intents alone.
  function jacksonQuestion(q,prior){
    const old=prior?.jackson,profile=prior?.id==='jackson';
    if(/lowerinventor|发明家/.test(q)&&!/杰克逊|博士/.test(q))return;
    if(/^inventorstorage(?:带什么|带什么来|卖什么|柜台|来访条件|什么时候来|收什么|预算多少)$/.test(q))return;
    if(/^inventor(?:storage|intro|moduleintro)?$/.test(q)||profile&&!old&&/^(?:收什么|预算多少|什么时候来|带什么|这是谁)$/.test(q))return;
    if(/^(?:inventorintro|inventormoduleintro)/.test(q))return;
    const named=/杰克逊|杰克森|博士|jackson|inventor/.test(q);
    if(named&&/^(?:请问)?(?:杰克逊|杰克森|博士|杰克逊博士)(?:今天)?(?:哪天|几天|啥时候|什么时候|何时|多久|隔多久)?(?:会不会|会|还会|怎么不|为什么没)?(?:来|上门|来店|到店|来访)(?:一次|吗|呢)?$/.test(q))
      return window.PSVisits.answer(people.get('jackson'),'arrival');
    if(named&&/投资/.test(q)&&/加多少|增加多少|多多少|预算提升|多了多少|奖励|有什么用/.test(q)&&!/(?:第|内部).+天/.test(q))return base('jackson-money');
    if(named&&/收(?:不收|购)?(?:我的)?(?:材料|损坏模组|报废模组)|(?:材料|损坏模组|报废模组)(?:能不能|能|可以)?卖给/.test(q)&&!/扩建|教学|介绍/.test(q))
      return base('jackson-money');
    const stock=/周一特供|特别供货/.test(q);
    if((named||stock)&&/(?:周一|星期一|特别供货|特供)/.test(q)&&/挎包|背包/.test(q))
      return base('bag-shop',{answer:'周一通常休店。开通「周一特供」以后改卖特别供货，清单里也没有背包。要亲自到店，等常规营业再看。',notes:['这里按日初就已发现博士商店计算。'],lab:null});
    const bay=/(?:储藏区|仓储区|机器区|机器舱|仓库|储物区)[(（]?扩建(?!套件)|扩建(?:机器区|储藏区|仓库|仓储区)|inventorstorage/.test(q);
    if(!named&&!bay&&!stock&&!old&&!profile)return;
    if(/磁带|卡带|背包|挎包|储水|扩建套件|模组舱|展示柜|笼子|水箱|外观|哪里放|形状|尺寸|几格|编号|多大|能放|怎么装|自定义模组|猜|实测|确保|保证会来|一定来|mod|哪个版本/.test(q))return;
    const extension=bay||/扩建|推销|仓库升级/.test(q);
    if(extension&&/预算|钱包|回补|议价|收购|收什么|买我的|卖给他/.test(q))
      return base('jackson-cash',{question:'博士来推销扩建，也收东西吗？',answer:'扩建推销只卖不收，不能议价，没有常规收购预算。要卖材料、损坏模组或报废模组，请找常规买卖分支。',subject:'person:jackson',lab:null,notes:[],items:[],related:['jackson-bays','jackson-money']});
    if(/投资|预算|钱包|收什么|收购|回补|我付|又付|收不收|卖给/.test(q)&&!stock){
      if(!extension&&(profile||named)&&!/不收|收不收|卖给|什么水|不买/.test(q)&&
          /(?:收|买)(?:什么|啥|哪些)(?:东西|物品|货)?$|投资(?:有什么用|加多少|多少|怎么算)|(?:预算|钱包)(?:多少|怎么算)?$/.test(q)&&
          !/\d|第|吸引力|王尔德|担保|好评如潮|可靠供应商|两级|二级|投资i/.test(q))return base('jackson-money');
      return;
    }
    const follow=old&&/^(?:那|我|如果|改成|换成|现在|第|还|有|现金|冷却|周|星期|已经|开了|没开|传奇|下层区|机器区|储藏区|困难|普通|挑战|轻松|当天|特供|原价|基础价|算|再|\d)/.test(q);
    const night=stock||/夜访|夜间|晚上|关门|休店|开门|营业|周[一日天]|星期[一日天]|特供|周末/.test(q)||follow&&old.lab==='jacksonNight'&&!extension;
    if(!named&&!stock&&!bay&&!profile&&!follow)return;
    if(!named&&!bay&&!stock&&/(供应商|水商|矿工|租金|买家|埃莉诺|模组|谁收|电池|什么水)/.test(q))return;
    if(/其它|其他|打架|掉率|概率|几率|一定|保底|多少个|怎么用|效果|合成|拆解|对话选|赚|修复|养殖|上层区|收水|怎么刷|收集/.test(q))return;
    if(!extension&&!night&&!follow&&!/(?:什么时候|何时|第.+天|几天|多久|哪天|今天|怎么不|下次|还会|啥时候).*(?:来|上门|到店)|来访条件/.test(q))return;
    if(!extension&&!night&&!follow&&/带什么|卖什么|货单|库存|有卖|卖不卖/.test(q))return;
    const token='([零一二两三四五六七八九十百千]+|[+-]?\\d+(?:\\.\\d+)?)';
    const read=pat=>{const x=q.match(new RegExp(pat.replace('@',token)));return x?cnInt(x[1]):undefined;};
    const day=read('(?:第|内部|^|改成|换成|那)@天');
    const cash=read('(?:现金|只有|只剩|有钱|我有|身上有|手里有|余额)(?:有|是|还剩|剩|到|只有|改成)?@')??read('@(?:¢|块钱)现金');
    const cooldown=read('冷却(?:还有|剩下?|是|改成|有)?@');
    const counts=names=>read('(?:'+names+')(?:\\(扩建\\)|扩建)?(?:有|已经有|已有|各|是|改成|剩|买了)?@(?![零一二两三四五六七八九十百千0-9天¢])')??
      read('@(?:个|件|座|间)(?:'+names+')');
    const storage=counts('仓库|储藏区|仓储区|储物区'),machine=counts('机器区|机器舱');
    const raw=read('(?:原价|基础值|底价|标价|基础价)(?:是|为|改成)?@');
    const standing=/没有狗嫌人厌|没(?:有|触发)?传奇|正常声望/.test(q)?0:/狗嫌人厌/.test(q)?1:/下层区传奇|有传奇|加传奇/.test(q)?2:undefined;
    const entries=(dest,args)=>{for(const [k,n]of Object.entries(args))if(n!=null)dest[k]=n;};
    const priorForm=old?.lab===(night?'jacksonNight':'jacksonVisit')?old:{};
    const dayOrOld=day??old?.day;
    try{
      if(night){
        if(!stock&&!extension&&!/开门|休店|关门|营业|优惠|折扣|加价|价格|几折|周一|周日|星期一|星期天|星期日|卖什么|进不去|能去|夜访|周天/.test(q)&&!follow)return;
        if(!extension&&/夜访.*(?:卖|有|能买).+/.test(q)&&!/营业|优惠|折扣|加价|哪些|什么|几折/.test(q))return;
        const weekday=/周[日天]|星期[日天]/.test(q)?0:/周一|星期一/.test(q)?1:null;
        const level=/未解锁|没(?:有)?开|没(?:有)?解锁|没买|不开特供/.test(q)?0:
          /当天|今天才|刚(?:刚)?(?:开通|解锁)/.test(q)?2:/特供|特别供货|开通|解锁|开了/.test(q)?1:undefined;
        const markup=/困难/.test(q)?50:/挑战/.test(q)?100:/轻松/.test(q)?0:/普通难度/.test(q)?15:read('(?:难度加价|自定义加价)@%');
        const v={day:29,level:0,access:1,standing:0,markup:15,raw:70,...priorForm};
        entries(v,{level,standing,markup,day:day??(weekday==null?dayOrOld:28+weekday),raw:raw??(bay?/机器/.test(q)?1200:850:undefined)});
        if(/跳过序章/.test(q))v.access=2;
        if(/还没认识|未介绍/.test(q))v.access=0;
        if(!follow&&day==null&&weekday==null&&!stock&&!bay)
          return base(/折扣|加价|价格|贵/.test(q)?'jackson-price':'jackson-open');
        const r=W.jacksonNight({...v,avoided:v.standing===1,pillar:v.standing===2});
        const quote=r.opened?'店内活动 '+(r.extra>0?'+':'')+r.extra+'%，合计修正 '+(r.market>0?'+':'')+r.market+'%。基础值 '+L.number(v.raw)+' ¢ 的示例价为 '+L.number(r.quote)+' ¢。':'';
        const notes=['以日初已介绍博士、无额外修正为例。可在表单里更换实际进度、难度和基础值。'];
        if(day==null&&!follow)notes.unshift('这里用第 '+v.day+' 天举例。请按实际日期和事件核对。');
        return base(r.special||r.extra?'jackson-price':'jackson-open',{question:'杰克逊博士 · 夜间营业',answer:r.lead+'。'+r.note+quote,initial:v,notes,
          subject:'person:jackson',items:r.special?data.jackson.bays:[]});
      }
      if(!follow&&[day,cash,storage,machine,cooldown].every(n=>n==null)){
        if(extension)return base('jackson-bays');
        return;
      }
      if(dayOrOld==null&&!follow)return cash===850?base('jackson-cash'):base('jackson-bays',{prefill:{cash,storage,machine,cooldown,standing}});
      if(!extension&&!follow&&!/来|上门|到店/.test(q))return;
      const v={day:30,cash:850,machine:0,storage:0,cooldown:0,standing:0,...priorForm};
      entries(v,{day:dayOrOld,cash,storage,machine,cooldown,standing});
      if(/没冷却|冷却好了/.test(q))v.cooldown=0;
      if(/序章/.test(q))v.story=!/跳过|不开|关闭/.test(q);
      if(/换成|改成|现金|件数|储藏区|机器区/.test(q))v.changed=false;
      const r=W.jacksonVisit({...v,avoided:v.standing===1,pillar:v.standing===2});
      if(!follow&&!r.ordinary&&!v.cooldown&&!v.standing&&cash==null&&storage==null&&machine==null)
        return base('jackson-bays',{question:'杰克逊博士 · 第 '+v.day+' 天的安排',
          answer:'第 '+v.day+' 天没有常规货单。'+(v.day<12?'还不到首件扩建的日期门槛。':'能否推销扩建还要看日初现金、已有件数和冷却。'),
          notes:['以下按 850 ¢、两项都是 0 件、没有冷却举例。请改成本局实际条件。'],prefill:v,items:extension?data.jackson.bays:[],subject:'person:jackson'});
      const notes=['日初按现金 '+L.number(v.cash)+' ¢、储藏区扩建 '+v.storage+' 件、机器区扩建 '+v.machine+' 件、冷却 '+v.cooldown+' 计算。未说明的请改为实际条件。'];
      const next=r.next?'条件不变，下一次可检查扩建是第 '+r.next+' 天。':'';
      return base(cash===850?'jackson-cash':'jackson-bays',{question:'杰克逊博士 · 日初排队与摆货',answer:r.lead+'。'+r.detail+next,
        notes,initial:v,subject:'person:jackson',items:extension?data.jackson.bays:r.goods.map(x=>x.id)});
    }catch(e){return ask('请核对博士商店的条件',e.message,[],['jackson-bays','jackson-open']);}
  }
  function retiredStockQuestion(q,prior){
    const S=data.retiredStock;
    if(/收购|谁收|收什么|收不收|收我的|卖给|卖掉|议价|抬价|供电|发电|充电|开局|日程|排班|哪天|第.+天|什么时候|拒接|缺货牌|前置|头像|外观|编号|多大|图鉴|基础价|炒价|几格|孵|鱼苗|捕鼠|挨饿|产出|饲料|喂|电击|伤害|体重多少|怎么养|能养|有什么用|鱼子酱|怎么做|养鱼要|换水|耗水|水量|几升|几毫升|鲟鱼卵|罗非鱼肉|鳗鱼肉|老鼠肉|卖价|成交价|购买力|预算|声望|BUG|bug/.test(q))return;
    if(/(?:解锁|开通|^开|购买)水产养殖(?:[12一二]级?|ii?)?(?:以后|后|能|会|有|都|还)*(?:送|给|获得|领到)(?:什么|啥|哪些东西|哪些物品)/.test(q)){
      if(/水产养殖(?:2|二|ii)/.test(q))return base('fish-shop');
      return base('ras-unlock',{question:'开通水产养殖能收到什么？',answer:topics.get('stockfish').sections[0].blocks[0],
        items:['ras','ras_water_tank','tilapia_roe','industrial_fish_feed'],notes:['首次解锁和后续周表的货单分开。开通 II 另送一对普通幼鳗。']});
    }
    const aquatic=/水产养殖户|鱼卵商人|水产商人|水产养殖|鱼商/.test(q);
    const rancher=/养鼠人|鼠商/.test(q);
    const egg=/受精卵|罗非鱼卵|鱼卵/.test(q);
    const fish=egg||/鳗鱼|电鳗|幼鳗|普通鳗|鲟鱼|雄鲟|雌鲟/.test(q);
    const rat=/老鼠|雄鼠|雌鼠|公鼠|母鼠/.test(q);
    if((fish||aquatic)&&(rat||rancher))return;
    if(/繁殖|孵卵|配种|育种|生小鱼|产卵|生宝宝/.test(q))return;
    const follow=prior?.farm;
    const endpoint=fish||aquatic?S.fish:rat||rancher?S.ranch:follow&&prior.id;
    if(!endpoint||/供应商|水贩|诊所|志愿者|冰矿|杰克逊|退休水商|农夫|房东|买家|营养片|磁带/.test(q))return;
    const fromFish=endpoint===S.fish;
    const prev=prior?.id===endpoint?follow:null;
    const asking=/全中|[零0]条|概率|几率|机率|机会|保底|追加|额外|出现|抽到|凑齐|抽出|同一份|看几份|一对|两档|雌雄|雄性|雌性|雄鲟|雌鲟|雄电|雌电|公电|母电|进货|备货|几只|补货|加价|几条|几组|一共|多少钱|要花|要付|价格|575|138|500|%/.test(q);
    const buying=(aquatic||rancher)&&/会卖|有卖|有货|会带|带来/.test(q)||/哪里买|在哪买|谁卖|买.*多少钱|卖的|能买吗|能买|来买|买到|卖不卖|商人卖|卖哪些|卖几|买.*卵/.test(q);
    if(!aquatic&&!rancher&&!fish&&!rat&&!(prev&&/^(?:那|换|改|如果|看|雄|雌|每|困难|轻松|普通|挑战|预期产仔|生长|[一二两三四五六七八九十\d])/.test(q)))return;
    if(!asking&&!buying&&!(prev&&(/呢$|轻松|普通模式|挑战|困难|份货单|次货单/.test(q))))return;
    if(!prev&&!aquatic&&!rancher&&!buying&&!/雌电鳗|雄电鳗|[雌雄]鲟鱼|一对.*鳗|鳗.*一对|来.*次|货单|补货|供货商|575|额外.*鼠|鼠.*额外|卖的|抽[到出]/.test(q))return;
    if(/解锁.*送|解锁给|怎么解锁/.test(q)&&!egg)return;
    const quant=q.match(/([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+)(?:份(?:货单|合看)|次(?:货单|来访|电鳗货单|合起来|一起|鳗鱼货单)|次(?=呢|合计|合看|能|$)|批)/);
    const changed=q.match(/([+\-]?\d+(?:\.\d+)?)%/);
    if(changed&&!/加价|难度|自定义/.test(q))return;
    const mode=/轻松/.test(q)?0:/挑战/.test(q)?45:/困难/.test(q)?30:/普通模式|普通难度/.test(q)?15:null;
    const visits=quant?cnInt(quant[1]):prev?.visits??1,markup=changed?Number(changed[1]):mode??prev?.markup??15;
    const pair=/一对|配对|雌雄|公母|一雌一雄|一雄一雌|两性|凑齐/.test(q);
    const quantity=/一条(?:电鳗|鳗鱼|普通幼鳗|普通鳗鱼|鲟鱼|鱼)(?:也|都)?(?:没有|没|不)|没一条|[零0]条|一[条只]也?都?不|一[条只]也?都?没|没追加|没有追加|全没|全不中|没抽到|只带两只|全空|全都?落空/.test(q)?4:
      /全中|全是|全出|全抽到|六只|6只|三条都|[三3]条(?:电鳗|普通鳗鱼|鳗鱼|鲟鱼)/.test(q)?5:
      /至少[两2二][条只]|[两2二]条(?:电鳗|普通鳗鱼|鳗鱼|鲟鱼)/.test(q)?6:null;
    const gender=quantity??(pair?3:/雌|母/.test(q)?2:/雄|公[鼠鳗电鲟鱼]/.test(q)?1:/不分|任意|随便|至少一[只条]/.test(q)?0:null);
    const visitor={id:endpoint,kind:'goods'};
    if(fromFish){
      if(!fish&&!prev&&!/大鱼|哪几种鱼/.test(q))return;
      if(!egg&&/[四五六七八九]|[4-9]/.test(q.replace(/\d+%/g,''))&&/(?:[四五六七八九]|[4-9])条/.test(q)&&visits===1)
        return base('fish-shop',{question:'一份货单最多几条大鱼？',answer:'解锁水产养殖 II 后，每份只抽三条大鱼，即使都抽中同一种也最多三条。',lab:null,visitor});
      const species=egg?3:/鲟/.test(q)?2:/电鳗/.test(q)?1:/普通鳗|普通幼鳗|鳗鱼|幼鳗/.test(q)?0:prev?.species??1;
      const level=/没开.*(?:ii|二|2)|(?:还没|没有|未)解锁.*(?:ii|2|二)|只开.*一|一级|只开.*1级/.test(q)?1:/水产养殖(?:ii|2|二)|二级|开了ii/.test(q)?2:prev?.level??2;
      const initial={species,level,goal:gender??prev?.goal??0,markup,visits};
      const r=W.fishStock(initial),out=W.farmSummary(r);
      const subject=egg||species===3?'person:'+endpoint:'item:'+r.id;
      visitor.farm=initial;
      if(egg&&/受精|能买|卖的|商人卖什么/.test(q)&&!changed&&mode==null&&!prev&&!/价|钱/.test(q))return base('fish-eggs-buy',{visitor,initial,
        answer:'能买到已受精的鱼卵。每份有两组普通罗非鱼卵、一组阴沟罗非鱼卵和一组植皮罗非鱼卵，一级水产养殖就有。'});
      const eggPrice=egg?[...r.eggs].reverse().find(x=>q.includes(items.get(x.id).name)):null;
      const key=species===3?'fish-eggs-buy':initial.goal?'fish-pair':'fish-shop';
      const notes=species===3?['普通两组、阴沟和植皮各一组，都是受精卵。']:
        ['报价只算把货物放入交易区顶层时的供货商加价，实际还要看行情和交易条件。'];
      return base(key,{visitor,initial,subject,subjectView:r.id?people.get(endpoint).stockState[r.id]:null,
        question:r.id?items.get(r.id).name+' · 水产养殖户货单':'退休水产养殖户 · 受精卵',items:r.id?[r.id]:S.eggs,
        stockState:people.get(endpoint).stockState,notes,answer:(eggPrice?items.get(eggPrice.id).name+'每组 '+eggPrice.price+' ¢。':'')+(r.id&&level===2?'水产养殖 II 已解锁。':'')+out.title+'。'+out.detail,
        prompts:[...(species===1?['那雌电鳗呢','看两份货单凑齐一对呢']:['换成电鳗呢']),...(species===2?[]:['换成鲟鱼呢']),
          ...(species===3?[]:['四组受精卵多少钱']),'退休水产养殖户什么时候来']});
    }
    if(!rat&&!prev&&!asking)return;
    if(!rat&&!prev&&/多少钱|有多少|带多少|有几率|什么时候/.test(q)&&!/鼠商|几只|一对|保底|雌|雄|追加|额外/.test(q))return;
    if((!prev&&/几只|带多少|有多少/.test(q)&&!/额外|生长|产仔|雌|雄|公鼠|母鼠|概率|几率/.test(q)))return base('rat-shop',{visitor});
    const trait=/生长|成长/.test(q)?1:/产仔|产崽|一窝/.test(q)?2:/任意|随便|任何/.test(q)?0:prev?.trait??0;
    const sex=gender??(trait&&prev?.sex>=4?0:prev?.sex??0);
    const initial={trait:sex>=4?0:trait,sex,markup,visits};
    visitor.farm=initial;
    const r=W.ranchStock(initial),out=W.farmSummary(r);
    const prices=/一对多少|钱|价格|两档|加价|付|575|138|500|贵|困难|挑战|轻松/.test(q)&&!/概率|几率|机会/.test(q);
    const answer='固定两只各 '+r.base+' ¢，一对 '+r.base*2+' ¢。额外每只 '+r.extra+' ¢。';
    return base(prices?'rat-price':'rat-shop',{visitor,initial,subject:'person:'+endpoint,subjectView:null,
      question:'退休养鼠人 · '+(prices?'交易区报价':'老鼠货单'),stockState:people.get(endpoint).stockState,
      answer:prices?'只计 '+markup+'% 加价。'+answer+'两档都是 5 龄，额外的有指定属性。':
        '每单 2–6 只，保底一雄一雌。'+out.title+'。'+out.detail,
      notes:[prices?'未计行情、议价或其他加成。':answer,'四种额外个体独立抽取，各有 25% 的机会。配图只展示一例。'],
      prompts:['那生长速度的雌鼠呢','看两份货单呢','困难模式买一对老鼠多少钱','退休养鼠人什么时候来']});
  }
  function eventQuestion(q,prior){
    const {ice,clinic,water,gift}=data.eventOffers;
    if(/头像|外观|长什么|来访编号|是谁|预算|卖给|收物质|买我的|买物质|议价|改造人|药剂师|攻略|声望倍率/.test(q))return;
    const miner=/冰矿工|冰矿归来|供水过剩|矿工从冰小行星回归|iceminer/.test(q);
    const medic=/诊所志愿者|clinicvolunteer|志愿者|奥克西莫成瘾|奥克西莫事件/.test(q);
    if(miner&&medic||/普通矿工|一次性矿工|供应商|水贩|黑市|退休水商/.test(q))return;
    if(/水桶|供应|水罐|集水器|模组|纯水|水龙头|水培|过滤器|能量电池|利息|随机名额|磁带|粮站|配给站/.test(q))return;
    const transfer=/转交|转卖|转手|卖掉|倒卖|扣声望|加声望|掉声望|送出去|声望变化/.test(q);
    const named=/纳洛通|naloxgone/.test(q);
    const continuing=/^(?:那|换|改|如果|现在|今天|到|第|他|她|声望|下层区声望|优惠|批发|打折|合计|总价|按|带|免费|多少|给|第|\d|卖掉|转手|转交|转卖|有几|几支|几瓶)/.test(q);
    const iceFollow=!medic&&!named&&prior?.id===ice&&continuing;
    const medFollow=!miner&&prior?.id===clinic&&continuing;
    if((medic||medFollow||named)&&transfer)return base('clinic-transfer',{visitor:{id:clinic,kind:'goods'}});
    if(medic||medFollow||named&&/免费|几支|送几|声望/.test(q)){
      const visitor={id:clinic,kind:'goods'};
      if(/没来|没有来|不来|出现概率|来访概率|怎么触发|几率|概率|来不来|几天|没遇到|刷出/.test(q))return base('clinic-visit',{visitor});
      if(!/声望|几支|多少支|几瓶|几针|领多少|给多少|送多少|免费|要钱|收费|多少个|有几个|赠品|送几|纳洛通|给几|几份/.test(q)&&!(medFollow&&/\d/.test(q)))return;
      if(/安全|现实|效果|怎么用|如何用|剂量|治|解毒|针头/.test(q))return;
      if(/上层|其他声望|治安|天|%|难度/.test(q))return ask('按下层区声望核对','数量看交谈结束时的下层区声望，请单独给这个数值。');
      const t=q.replace(/(?:\d+|[一二两三四五六七八九十]+)(?:支|针|个|份|瓶)/g,'');
      const hits=[...t.matchAll(/(?:负|[+\-])?(?:\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)/g)];
      const target=q.match(/(\d+|[一二两三四五六七八九十]+)(?:支|针|个|份)/);
      const want=target?cnInt(target[1]):null;
      const prompts=['那声望 99 呢','声望 149 能领多少','奥克西莫事件志愿者为什么没来','纳洛通转交会加声望吗'];
      if(hits.length>1)return ask('请给一个下层区声望','请一次核对一个声望档。');
      if(!hits.length&&want!=null&&/多少声望|声望多少|要多高|怎么拿|门槛|才能/.test(q)){
        const entry=[null,null,-200,33,66,99,149][want];
        return base('clinic-count',{question:'诊所志愿者 · '+want+' 支',answer:entry==null?'这一份货单只会尝试 2 至 6 支。':want===2?'下层区声望低于 33 时尝试 2 支。':'要到 '+want+' 支，下层区声望门槛为 '+entry+'。',initial:{standing:Math.max(0,entry??0)},visitor,prompts});
      }
      if(!hits.length&&(prior?.id!==clinic||prior.event?.standing==null))return base('clinic-count',{question:'诊所志愿者 · 免费赠品',answer:'交谈结束时按下层区声望给 2–6 支纳洛通注射器，每支 0 ¢。33、66、99、149 各多 1 支。',visitor,prompts,items:[gift],subject:'person:'+clinic});
      const standing=hits.length?cnInt(hits[0][0].replace('负','-')):prior.event.standing;
      if(!Number.isInteger(standing)||Math.abs(standing)>200)return ask('请给下层区声望','按显示的整数填写，范围为 −200 到 200。');
      const r=W.clinicGifts({standing});
      const answer=(want!=null&&want!==r.count?'这次不是 '+want+' 支。':'')+'下层区声望 '+standing+'，尝试摆出 '+r.count+' 支纳洛通注射器，每支 0 ¢。'+(r.next?'到 '+r.next+' 再加一支。':'已经达到上限。');
      return base('clinic-count',{question:'诊所志愿者 · 免费赠品',answer,visitor:{...visitor,event:{standing}},prompts,initial:{standing},items:[gift],subject:'person:'+clinic});
    }
    if(!miner&&!iceFollow)return;
    if(/(?:哪[天日]|第.+天|今天|明天|这次|这局|本局|下次|一定|肯定|必)(?:一定|肯定|会|能|才|还|再|来不|会不会)?(?:来|遇到|出现|刷出)/.test(q))
      return base('ice-day',{question:'冰矿工 · 来访条件',answer:'单看日期无法确定。要在生成来客时有“供水过剩”事件生效，才会尝试安排冰矿工。第 15 和 45 天改变的是带水数量。',notes:['普通事件持续 2 天，排入队列后还要实际轮到他。'],lab:null,visitor:{id:ice,kind:'arrival'}});
    if(/供水过剩/.test(q)&&/水价|行情|折价|降价|便宜|降低|下跌|涨价|降多少/.test(q)&&!/批发|整批|优惠/.test(q))
      return base('ice-bill',{question:'供水过剩 · 行情',answer:'水和水配给的行情各 −25%，饮品 −20%，净水用品 −15%。装水时瓶壳不跟着降。只计这项行情，大号优质水从 129 ¢ 变成 99 ¢，标准瓶从 50 ¢ 变成 39 ¢。',lab:null,notes:['冰矿工的批发优惠另算，其他行情和交易修正需按本局核对。'],items:water,stockState:people.get(ice).stockState});
    if(/来几天|持续多久|持续几天|什么时候结束|事件.*几天|有几天/.test(q))
      return base('ice-day',{question:'供水过剩 · 持续时间',answer:'普通事件的初始时长为 2 天。若另有同一事件延长记录，剩余天数按本局显示。',lab:null,notes:[]});
    if(/虚标|假水|水质|是假|真的假的|掺假|标错/.test(q))return base('ice-water',{visitor:{id:ice,kind:'goods'},items:water,stockState:people.get(ice).stockState});
    if(!/几瓶|来多少|水量|多少瓶|多少升|带多少|几升|[天日]|优惠|批发|整批|打折|折扣|贵吗|多少钱|几块|水价|多少水|便宜|总价|合计|标准瓶|大号瓶|几件|能省|多少[¢钱]|^[那改]\d+%/.test(q))return;
    if(/为什么没|什么时候来|多久来|何时|怎么触发|几天来|哪天来|第几天来|当天来|能来|会来|必来|还有几天|下次|具体哪天/.test(q))return;
    const old=(iceFollow||miner&&prior?.id===ice)?prior.event:null;
    const dates=[...q.matchAll(/(?:第|(?<![.\d]))([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)(?:天|日)/g)];
    const cuts=[...q.matchAll(/([+\-]?\d+(?:\.\d+)?)%/g)];
    const costs=[...q.matchAll(/(?:合计|总价|加起来|共|总共)(?:为|是)?([+\-]?\d+(?:\.\d+)?)/g)];
    if(dates.length>1||cuts.length>1||costs.length>1||/天后|天前|天以后|\d折|[一二三四五六七八九]折|折扣率/.test(q))
      return ask('请给一组批发条件','写内部第几天和界面显示的优惠百分数，例如“冰矿工第 45 天优惠 20%”。');
    const day=dates.length?cnInt(dates[0][1]):old?.day??15;
    const pct=cuts.length?+cuts[0][1]:old?.pct??20;
    const actual=!!costs.length||!dates.length&&!!old?.actual;
    const total=costs.length?+costs[0][1]:old?.total??138;
    if(/\d(?:\.\d+)?(?:¢|块|元)/.test(q)&&!costs.length)return ask('这是合计金额吗','按当前前后柜的未购合计计算，例如“冰矿工合计 138 ¢，优惠 20%”。');
    const initial={day,pct,total,actual};
    const r=W.iceCargo(initial),[a,b]=r.rows;
    const price=iceFollow&&old?.pct!=null||/优惠|批发|整批|打折|折扣|贵吗|多少钱|几块|水价|多少[¢钱]|便宜|能省|总价|合计|%/.test(q);
    const timing=dates.length||old?'第 '+day+' 天固定 1 瓶大号，另有 '+a.n+' 或 '+b.n+' 瓶标准装，共 '+(a.n+1)+' 或 '+(b.n+1)+' 瓶。':
      '大号优质水固定 1 瓶。标准瓶最初有 0 或 1 瓶，第 15 天和第 45 天起各多 1 瓶。';
    const bill=r.bill;
    const chosen=cuts.length||old?'优惠 '+pct+'%':'优惠范围 15%–25%，用 20% 举例';
    const quote=bill?'前后柜未购合计 '+bill.total+' ¢，'+chosen+'，减 '+bill.saved+' ¢，实际扣 '+bill.due+' ¢。':
      timing+(price?'只计供水过剩，大号 99 ¢，标准 39 ¢。'+chosen+'，'+(!dates.length&&!old?'第 15 天示例':'这两种货量')+'整批付 '+a.due+' 或 '+b.due+' ¢。':'');
    return base(price?'ice-bill':'ice-day',{question:'冰矿工 · '+(price?'整批报价':'优质水货单'),answer:quote,initial,items:water,
      visitor:{id:ice,kind:'goods',event:initial},subject:'person:'+ice,notes:['日数只决定追加几瓶，先要实际遇到冰矿工。每瓶大号 2 L，标准装 750 mL。实际柜价不同可按合计价重算。'],
      prompts:['那第 45 天呢','优惠改为 25%','冰矿工的水会虚标吗','冰矿工会买我的物质吗']});
  }
  function supplierQuestion(q,ids,prior){
    const source=data.weeklyStock.person;
    const explicit=/供应商|^周供/.test(q)&&!/可靠供应商|粮站供应商|探险供应商/.test(q);
    const carried=prior?.id===source,old=carried?prior.weekly:null;
    const pages=/库存页码|商[人家].*(?:翻页|下一页|第二页|放不下|没摆全)|交易.*(?:切页|翻页)|柜台.*(?:翻页|没摆全)|货单.*(?:翻页|没摆全)/.test(q);
    if(!explicit&&!carried&&!pages)return;
    if(/可靠供应商|粮站供应商|探险供应商|上次|下个版本|临时供应商/.test(q))return;
    if(/皮肤|版本|彩蛋|现实|退款|卡死|闪退|修改游戏|改代码|源码|修改器|bug|彩蛋|武器|违禁品|磁带|卡带|博士|杰克逊|夜访|送货员|犯罪|治安|批发价|折价|价格|多少钱|售价|议价|预算|打折|收购|卖给|谁收|谁买|卖多少|看人|头像|长什么|什么人|辨认|来访编号|是谁|交易条件|id$/.test(q))return;
    if(pages||/(?:货物|货单|柜台|供应商).*(?:看不到|没摆全|放不下|翻页|在哪切|下一页|第二页)/.test(q))return base('stock-pages');
    if(!explicit&&(!carried||!/^(?:那|换|改|如果|我|就|只|有|没|已经|开了|全开|四项|都开|全部|都没|第|解锁|还|他|带什么|什么时候|哪天|量筒|微型瓶|水资源交易)/.test(q)))return;
    if(!/第.+[天日]|多久|来吗|来一次|补货|常规货|供货|有没有|库存|货单|件|卖|带|几天|哪天|什么时候|解锁|为什么|哪里|有货|多少|有水|全开|都开|的水|开了|有.+吗|营养片|量筒|微型瓶|赠送|免费|白送|赠品|补哪些|水资源交易|大号瓶|大号水瓶|基础水|第一次|首次/.test(q))return;
    const dates=[...q.matchAll(/(?:第|(?<![.0-9]))([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)(?:天|日)(?!后|前|以后)/g)];
    const day=dates.length?cnInt(dates[0][1]):old?.day??7;
    if(dates.length>1||!Number.isInteger(day)||day<0||day>1000000||/第.+(?:天|日)(?:前|后|以后)/.test(q))
      return ask('请给一个内部天数','一天一天查，用 0 到 100 万之间的整数。');
    const gates=data.weeklyStock.gates;
    const flags=Object.fromEntries(gates.map(g=>[g.key,!!old?.[g.key]]));
    const all=/全部(?:解锁|开了|开)|全(?:开|解锁)|都(?:已解锁|开了|解锁)/.test(q);
    const none=/只开|只有|只解锁|都没|都未|全没|都不开|都不解锁|全部关闭|未解锁任何|全未/.test(q);
    if(all||none)for(const g of gates)flags[g.key]=all&&!none;
    const names=gates.filter(g=>q.includes(g.title));
    for(const g of names){
      const chunks=q.split(g.title),prefix=chunks[0],post=chunks[1]||'';
      const latest=[...prefix.matchAll(/未解锁|没有解锁|没解锁|没开|没买|不解锁|没点|解锁了?|开了|买了|点了|有了|只有/g)].at(-1)?.[0]||'';
      if(/^(?:没开|没解锁|未解锁|还没开|还没解锁)/.test(post)||/没|未|不/.test(latest))flags[g.key]=false;
      else if(latest||/^(?:已解锁|解锁了?|开了)/.test(post))flags[g.key]=true;
    }
    const unavailable=ids.filter(k=>!L.weeklyRows.has(k));
    const skip=/25(?:毫升|ml)量筒|100(?:毫升|ml)量筒|储水罐|高级|二型|三型|超科技|改良|小号瓶|标准瓶|大型电池|二代/.test(q);
    const entry=skip?[]:unique([...ids.filter(k=>L.weeklyRows.has(k)),...weeklyWords.filter(([rx])=>new RegExp(rx).test(q)).map(([,id])=>id)]);
    if((skip||!entry.length&&unavailable.length&&!names.length)&&/卖|供应商有|带|出|哪里买|买到/.test(q)){
      if(!unavailable.length)return;
      return base('supplier-days',{question:'供应商有这件货吗？',answer:'这份周供清单里没有核到'+unavailable.map(k=>items.get(k).name).join('、')+'。'+
        (/量筒/.test(q)?'供应商解锁后只带 50 毫升量筒。':/水桶|储水罐/.test(q)?'水资源交易增加的是空水罐。':''),
        items:unavailable,notes:['这只说明普通供应商的货单。其他来源可查物品图鉴。'],lab:null,subject:'person:'+source});
    }
    if(skip)return;
    if(!entry.length&&!names.length&&!/白送|赠品|赠送|免费|第一次|首次|补货|哪天|多久|几天|第.+天|什么时候|卖什么|带什么|库存|货单|全开|都开|都没|解锁|开了|缺货|没货|没有货|几件|多少件|常规供货|多少货|带哪些/.test(q))return;
    const model=entry[0]||(!names.length&&!/什么|整张|全部|多少件|几件/.test(q)?old?.model:'')||'';
    const v={day,model,...flags},r=W.supplierPlan(v);
    const stated=dates.length||old;
    const date=stated?r.date.supplier?'第 '+day+' 天有'+(r.date.first?'首次介绍':'常规供货')+'。':'第 '+day+' 天没有周供，下一次在第 '+r.next+' 天。':
      '内部第 7 天首次介绍，之后每隔 7 天供货。';
    const goods=entry.length?entry:model?[model]:[];
    const explain=id=>{
      const line=L.weeklyRows.get(id),gate=L.weeklyGate(line.gate),desc=L.weeklyDetail(id);
      return items.get(id).name+'，'+(gate?'解锁「'+gate.title+'」后':'固定')+'尝试 '+line.n+' 件'+(desc?'（'+desc+'）':'')+'。';
    };
    const fixed=goods.length?goods.map(explain).join('')+
      (goods.includes('large_bottled_water')?'不依赖水资源交易，走基础水灌装，不走水贩的虚标抽取。':'')+
      (goods.some(k=>['50ml_cylinder','mini_bottle'].includes(k))?'只解锁退休化学家不会触发。':''):
      (names.length?names.map(g=>'「'+g.title+'」解锁后增加'+data.weeklyStock.lines.filter(x=>x.gate===g.key)
        .map(x=>items.get(x.item).name+' × '+x.n).join('、')+'。').join(''):'');
    const summary=!goods.length||all||none?'固定 14 件，四项全开共 35 件。按下方勾选计算，'+(r.date.supplier?'本次':'下次')+'尝试 '+r.planned+' 件。':'';
    const note='按摆货前统计，磁带另抽。未说明的解锁沿用本次问答选择，首次按未解锁演示。';
    const guide=/为什么没有|没货|缺货|找不到|为什么没/.test(q)?'先查解锁。主对话结束后看“库存页码”，有多页时再翻页。':'';
    const gift=/白送|赠品|赠送|免费/.test(q)?'这批是商家出售的货。人脉购买时发到后仓的物资另算。':'';
    const regular=!fixed&&/带什么|卖什么|有哪些|卖啥|第一次|首次/.test(q)?'两条分支的固定货物相同，有基础绷带、满电电池、基础模组提取器、基础助熔剂、3D 打印耗材、韧棉织物和装基础水的大号瓶。':'';
    const answer=date+gift+guide+regular+fixed+summary;
    const topic=model==='large_bottled_water'?'supplier-bottle':['50ml_cylinder','mini_bottle'].includes(model)?'supplier-chem':'supplier-days';
    return base(topic,{question:'供应商 · '+(model?items.get(model).name:'日常货单'),answer,notes:[note],
      visitor:{id:source,kind:'goods',weekly:v},initial:v,items:[],people:[source],subject:'person:'+source,
      prompts:['那第 14 天呢','四项全开有多少件','供应商带什么水','库存页码在哪里']});
  }
  function liquidQuestion(q,ids,focus){
    if(!/液面|水位|显色|颜色|水色|配色|混色|变色|发黑|深色|蓝色|看不[见到]水|显示水|空/.test(q))return;
    const relevant=id=>Object.hasOwn(data.water.mix.examples,id);
    const listed=unique([...quoteModels(q).filter(relevant),...ids.filter(relevant)]);
    const color=/水色|液体颜色|配色|混色|颜色|变色|水.{0,4}(发黑|深色|蓝色)/.test(q);
    const level=/液面|水位|显色|空图|装.{0,6}水.{0,6}空|还.{0,4}像空|看不[见到]水|不显示水|没显示水|看着空|看起来是空/.test(q);
    if((!color&&!level)||!listed.length&&!/水色|水[的]?颜色|水质|水样|水位|液面|液体|瓶里|容器|滴管|量筒|纯度|水瓶/.test(q))return;
    if(/虚标|测试纸|试纸|标签|价格|多少钱|酒瓶|药瓶|装扮|衣服|水培|水龙头|鱼|能量|净水器|集水器|换皮|模组|涂装|发光|彩蛋|源码|崩溃|改图|作者/.test(q))return;
    if(/颜色|变色/.test(q)&&!level&&!/水|液体|液面|纯度|量筒|滴管|移液/.test(q))return;
    if(listed.length>1)return base(level?'water-level':'water-color');
    const id=listed[0];
    if(!id)return base(level?'water-level':'water-color');
    if(!level&&!/水质|纯度|水色|液体|混色|配色|装水|瓶里|液面|显色|变色/.test(q)&&/是什么颜色|外壳|盖子|瓶身|桶身|涂色/.test(q))return;
    const item=items.get(id);
    const grade=focus?.id===id?focus.variant?.grade??focus.sampleGrade??2:2;
    const initial={model:id,grade,...(focus?.id===id&&L.waterExample(focus)?.component?{view:focus.variant.key}:{})};
    const extras={items:[id],initial,examples:[],subject:'question',question:item.name+' · '+(level?'何时显示液面？':'能用颜色认水质吗？')};
    if(!level&&id!=='water_tank')return base('water-color',extras);
    const cap=item.fields.capacity,threshold=Math.ceil(cap/100);
    const describe=n=>n<1000?number(n)+' µL':number(n/1000)+' mL';
    let answer=id==='water_tank'?'储水罐不画液面，无法凭外壳判断装量或水色。':
      '初始容量 '+describe(cap)+'，至少装 '+describe(threshold)+' 才显色。'+
      (item.view.states.some(s=>s.key==='blue')?'显色后只有一种高度，不能凭高度读数。':'达到 91% 就画最高一档，外观相同也可能还有空位。');
    // "1 毫升滴管装了 8 微升" names a model before specifying the amount.
    const amountText=q.replace(/(?:1|5)(?:毫升|ml)滴管|(?:25|50|100)(?:毫升|ml)量筒|\d+(?:\.\d+)?(?:升|l)的?(?:水桶|水罐|水瓶|储水罐)(?=里|装|剩|还|为什么|能|看)/g,'');
    const hits=[...amountText.matchAll(/([+\-]?\d+(?:\.\d+)?)(微升|毫升|升|[μum]?l)(?!级)/g)];
    if(hits.length===1&&id!=='water_tank'){
      const [,amount,unit]=hits[0];
      const ul=+amount*(/^(微升|[μu]l)$/.test(unit)?1:/^(升|l)$/.test(unit)?1000000:1000);
      if(ul<0||Math.abs(ul-Math.round(ul))>1e-7||ul>cap)return ask('请检查装量','按初始容量，最小单位 1 µL，最多 '+describe(cap)+'。');
      const v=W.waterLook(id,[Math.round(ul),0,0,0,0,0,0]);
      answer=describe(v.volume)+' 占比取整为 '+v.pct+'%，'+(v.pct?'能显色。':v.volume?'看着像空的，实际还有液体。':'已空。')+answer;
    }
    return base('water-level',{...extras,answer,notes:['按初始容量计算。试算中的满装水样仅供配色对照，实际颜色要按各组分微升数来算。']});
  }
  function tapeQuestion(s,focus,prior,q){
    const text=s.replaceAll('卡带','磁带');
    const given=text.match(/(?:cassette|磁带第?)(\d+)([ld]?)(?![a-z0-9天日次])|第?([零一二两三四五六七八九十\d]+)(?:号磁带|首(?:磁带|歌|曲目)?)/);
    const ids=[...text.matchAll(/cassette\d+[ld]?(?![a-z0-9])/g)].map(m=>m[0]);
    const editions=['完好','受损','损坏'];
    const ranks=editions.map((label,i)=>text.includes(label)?i:-1).filter(i=>i>=0);
    const time=/时长|多久|几分钟|几秒|多少分钟|多长|一样长|长度|长了|更长|几分几秒/.test(text);
    const credits=/作曲|谁写|作者|署名|谁的歌|音乐人|制作人/.test(text);
    const compare=/区别|不同|一样|差多少|比较|对比/.test(text);
    const named=unique(L.tapes.filter(i=>text.includes(norm(i.tape.title))||text.includes(norm(i.tape.en))).map(i=>i.tape.no));
    const artist=L.tapes.find(i=>text.includes(norm(i.tape.artist)))?.tape.artist;
    const explicit=/磁带|cassette|播放器|歌名|曲目/.test(text)||!!artist||!!given&&/首歌|第.{1,3}首/.test(text);
    const carried=prior?.tune||(focus?.tape?{no:focus.tape.no,rank:focus.tape.rank}:null);
    const follow=carried&&(/^(?:它|那|这首|这盘|同曲|其他|换成|那如果|是|的|版|本|呢|啊|吗|呀|普通|完好|受损|损坏|多长|时长|多久|几分钟|作者|谁写的|署名|值多少|基础价|多少钱|哪里买|怎么获得|能播|能播放|有啥区别)+$/.test(text)||
      /^(?:换|那|如果|我|就|只|还|有|缺|差|剩|这|盘|一|版|改|现在|呢|吗|的|是|损坏|完好|受损|第|[零一二两三四五六七八九十百千\d]+|天|日|几率|概率|多大|是多少|来店|供应商|杰克逊|夜访|怎么补|哪里找|谁卖|集齐|全|了|补缺|还有|会来|多少|那如果|垃圾场|后勤箱|物证柜|仰慕者|损坏版|这首|这盘|交给|抽到|补货|有没有|怎么拿)+$/.test(text));
    if(!explicit&&!follow&&named.includes(3)&&/犯罪|治安|市场|罪|暴动|投资|风险等级/.test(text))return;
    if(/仰慕者/.test(text)&&/第[2二]天/.test(text)&&/送什么|给什么|送啥|给啥|果糊|有礼物/.test(text))return base('tape-gift',{
      question:'仰慕者第 2 天送什么？',answer:'内部第 2 天开店时，尝试在柜台放一份自有繁星果糊，连续未送礼次数归零，当天不抽磁带。',subject:'item:galaxy_blend',notes:[],lab:null});
    if(!explicit&&!follow&&!(named.length&&(time||credits||ranks.length||compare||/谁卖|哪里买|怎么获得|来源|补缺|补货|磁带迷|供应商|杰克逊|仰慕者|物证柜|后勤箱|垃圾场/.test(text)||named.some(n=>
      L.tapes.some(i=>i.tape.no===n&&[norm(i.tape.title),norm(i.tape.en)].includes(text))))))return;
    if(/破解|作弊|旧版本|测试版|未来|beta|mod|旧规则|旧版|原声下载|下载|歌词|翻唱|修理|修复|修好|修吗|还原|材质|背景故事|为什么.*(?:短|长)|音质|bug|皮肤|音色|崩溃/.test(text))
      return unknown([],['tapes','tape-play'],'只能核对原版磁带条目、曲长、播放与收藏规则。没有查到这个问题的可靠答案。');
    const supplied=given&&cnInt(given[1]||given[3]);
    const no=supplied??named[0]??(follow?carried.no:null);
    if(given&&(!Number.isInteger(no)||no<1||no>14)||ids.some(id=>!items.get(id)?.tape))
      return unknown([],['tapes'],'原版曲目编号是 1 到 14。可按曲名或具体磁带编号查询。');
    if(named.length>1||given&&named.length&&no!==named[0]||ids.length>1&&new Set(ids.map(k=>items.get(k).tape.no)).size>1){
      const choices=L.tapes.filter(i=>named.includes(i.tape.no)||no===i.tape.no||ids.includes(i.id));
      if(time&&/哪首长|更长|各多长|分别|对比|比较|哪个长/.test(text)&&!ranks.length&&!ids.length){
        return base('tapes',{question:'曲长对照',answer:choices.filter(i=>!i.tape.rank).map(i=>'《'+i.tape.title+'》'+
          (i.tape.no===2?'完好 2:45，受损和损坏 3:05':L.tapeTime(i.tape.ms))).join('。')+'。',items:choices.map(i=>i.id),notes:['按游戏音轨长度四舍五入到秒。']});
      }
      return ask('你想查哪首磁带？','请写一个曲名或一盘磁带的编号，可加上品相。',choices.filter(i=>!i.tape.rank).map(i=>'《'+i.tape.title+'》时长'));
    }
    const variants=L.tapes.filter(i=>i.tape.no===no);
    if(ranks.length>1&&/补|概率|几率|抽到/.test(text))
      return ask('要补哪一个版本？','请选一个目标品相，再在试算中勾选手里已有的版本。',variants.map(i=>i.name+'补缺'));
    const pick=ids.length===1?items.get(ids[0]):null;
    if(pick&&ranks.length===1&&ranks[0]!==pick.tape.rank)
      return ask('编号和品相不一致',pick.id+' 对应'+pick.tape.condition+'版。请选择想查的版本。',variants.map(i=>i.name));
    const rank=ranks.length===1?ranks[0]:!ranks.length&&!compare?(pick?.tape.rank??(given?.[2]?['','l','d'].indexOf(given[2]):follow?carried.rank:null)):null;
    const chosen=variants[rank];
    const choose=chosen?[chosen]:variants;
    const tune=no?{no,rank}:undefined;
    const model=chosen?{model:chosen.id}:undefined;
    const deck=(id,extra={})=>base(id,{...extra,...(chosen?{items:['cassette_player',chosen.id],prefill:model}:{}),tune});
    if(!credits&&(!time||/补货|进货|来一次/.test(text))&&(!/播放器|磁带机/.test(text)||/磁带迷|补缺|收齐/.test(text))){
      const supply=tapeSupplyQuestion(text,q,{no,rank,chosen,tune,prior,continued:follow});
      if(supply)return supply;
    }
    if(/读档|重进|载入|加载|存档/.test(text))return deck('tape-load');
    if(/下一首|上一首|顺序|切歌|拿走|取走|循环|取出|跳歌|曲序/.test(text))return deck('tape-order');
    if(/仓库|能放多少|最多.*[盘个首张]|容量|可以放几|能装几|放几盘|格子|放几张|放不下|分区/.test(text)&&!/没声音|没响|不出声/.test(text))return deck('tape-space');
    if(!time&&!credits&&/能播|能放|播放不了|播放吗|没声音|没有声音|怎么放|绿框|听歌|没响|放进去|不出声|能听|怎么播|暂停|停止/.test(text))return deck('tape-play');
    if(!no&&(credits||artist)){
      const groups=unique(L.tapes.map(i=>i.tape.artist)).filter(a=>!artist||artist===a);
      const rows=L.tapes.filter(i=>groups.includes(i.tape.artist));
      return base('tapes',{question:'磁带的原版署名',answer:groups.map(a=>a+' · '+rows.filter(i=>!i.tape.rank&&i.tape.artist===a).map(i=>i.tape.title).join('、')).join('。')+'。',
        notes:['按原版物品显示的署名分组。'],items:rows.map(i=>i.id),refs:data.tapeRefs});
    }
    if(!no&&time)return ask('想查哪一首？','原版有 14 首。请补曲名或编号，若想查某一版可以加上品相。',['数据领域时长','第14首磁带多长'],['tapes']);
    if(!no&&!/实际|商人|卖给谁|行情|二手|议价|词条/.test(text)&&/艺术品|奢侈品|基础价|底价|基础价格/.test(text))return base('tape-price');
    if(!no)return;
    const title='《'+variants[0].tape.title+'》';
    const price=/底价|基础价|多少钱|值多少/.test(text);
    if(chosen&&/怎么获得|哪里买|哪里能获得|哪里找|谁卖/.test(text))return {...itemResult(chosen,'obtain'),tune};
    if(price&&/实际|商人|行情|二手|议价|破旧|成色|词条|卖出/.test(text))return;
    if(/抽|开局|垃圾场|哪里|获得|谁卖|补齐|补缺|供应商|刷出|概率|卖给|有几率|几率|修|破旧|谁收|损耗|语音/.test(text))return;
    if(!time&&!credits&&!compare&&!price&&!follow&&!/哪首|曲名|歌名|叫什么|什么歌|是什么|第几|磁带\d|第.{1,3}首|完好版|受损版|损坏版/.test(text)
       &&![norm(variants[0].tape.title),norm(variants[0].tape.en)].includes(text))return;
    if(no===2&&time&&!ranks.length&&!chosen)return base('tape-length',{tune});
    const {artist:credit,no:track}=variants[0].tape;
    const desc=choose.map(i=>i.tape.condition+' '+L.tapeTime(i.tape.ms)+' · '+L.price(i));
    const question='第 '+track+' 首 '+title+(chosen?' · '+chosen.tape.condition:'');
    const answer=credits?'原版署名 '+credit+'。':desc.join('，')+'。';
    return base('tapes',{id:null,question,answer,tune,notes:credits?['署名取自游戏中这盘磁带的物品信息。']:
      ['署名 '+credit+'。时长四舍五入到秒，价格是单位基础价。实际成交另算。',
       '同曲三版共用原画，分别对应不同音轨。只有完好版另有奢侈品类型。'],items:choose.map(i=>i.id),
      topics:['tapes','tape-player'],related:['tape-play','tape-price'],refs:data.tapeRefs,
      subject:chosen?'item:'+chosen.id:'question',prompts:credits?[title+'的三版时长']:chosen?[title+'三个版本区别']:[]});
  }
  function answer(input,context,prior){
    const raw=String(input||'').slice(0,500),s=norm(raw);
    if(!s)return ask('想查哪件物品或哪个现象？','输入物品名、游戏 ID 或一句完整的问题。');
    if(data.build!==window.AssemblerOperations.rev5)return unknown([],[],'规则与资料版本不一致，已暂停回答。');
    const exact=byQuestion.get(tidy(raw));
    if(exact)return base(exact.id);
    if(/(破解版|作弊|修改器|现实中|真实世界|枪械|弹药|武器|爆炸物|电击枪|制毒|火药|炸药|榴弹)/.test(s))return unknown([],[],'问答只提供已核实的游戏经营、图鉴基础数据与站内工具信息。');
    const focus=typeof context==='string'?L.viewOf(context):context;
    context=focus?.id;
    if(focus?.waterTrade&&simpleIntents.market.test(s.replace(/^(?:那|这个|这件|这桶|这罐|这瓶|它)/,'').replace(/[吗呢呀啊]$/,''))){
      if(prior?.lab==='waterQuote'&&prior.model===context&&prior.ml===0)return itemResult(L.viewOf(context),'market');
      if(prior?.lab==='waterQuote'&&prior.model===context&&prior.ml>0&&prior.grade>=0){
        const result=selling(prior.grade,null,'');
        return {...result,items:[context],question:focus.name+' · '+result.question};
      }
      return itemResult(focus,'market');
    }
    if(data.trade.forms[context]){
      const short=s.replace(/^(?:这个|这件|它)/,'').replace(/[吗呢呀啊]$/,'');
      if(/^(?:还)?(?:能|可以|可|算|是|算是)?(?:当作?|按|算作?)?食物(?:卖|验货)?$/.test(short))return itemResult(focus,'use');
      const kind=Object.keys(simpleIntents).find(k=>simpleIntents[k].test(short));
      if(['use','obtain','shape','price','market'].includes(kind))return itemResult(focus,kind);
    }
    if(prior?.lab==='moduleFit'&&prior.model&&!prior.machine){
      const selected=data.generalSlots.find(id=>L.words.get(id).includes(s));
      if(selected)return fitAnswer({...prior,machine:selected});
    }
    if(prior?.lab&&!prior.model){
      const selected=valueIds.find(i=>L.words.get(i.id).includes(s));
      if(selected&&((prior.lab==='cellQuote'&&selected.cellValue)||(prior.lab==='waterQuote'&&selected.waterTrade))){
        const v={...prior,model:selected.id};
        if(v.fill&&v.ml==null)v.ml=v.fill*selected.fields.capacity/1000;
        delete v.lab;delete v.fill;
        return quoteSummary(v,prior.lab);
      }
    }
    // A named slip has its own source even when the base item has several other uses.
    if(/^(?:请问|我想知道)?情报(?:纸条|单|凭单)(?:怎么|哪里|在哪|获得|有什么用|来源|谁卖|是啥|是什么|哪能)/.test(s)&&!/(?:旧版|版本|测试|mod|退款)/.test(s)){
      const receipt=window.PSVisits.informationQuestion(tidy(raw),mentions(s),{base,cnInt,ask,has:()=>false});
      if(receipt)return receipt;
    }
    if(focus&&items.has(context)){
      const names=[...L.words.get(context),norm(focus.lookup),norm(focus.preset?.label)];
      for(const word of promptsFor(focus)){
        const end=norm(word),prefix=s.slice(0,-end.length);
        if(s===end||(s.endsWith(end)&&names.includes(prefix)&&(!L.lookupPreset(prefix)||L.lookupPreset(prefix)===focus.lookup))){
          const field=word==='卖给谁'?'market':word==='内部几格'?'inside':itemIntent(word);
          return itemResult(focus,field||'overview');
        }
      }
      if(names.includes(s)&&(!L.lookupPreset(s)||L.lookupPreset(s)===focus.lookup))return itemResult(focus);
    }
    const preset=L.lookupPreset(s);
    if(preset)return itemResult(L.viewOf(preset));
    const suffix=s.match(/(有什么用|占几格|基础价多少|哪里能获得|哪里买|怎么获得|怎么拿|来源|谁卖|内部几格|里有几瓶|有多少瓶|装几瓶|有几瓶|装的是什么|里面有什么|是什么)$/);
    if(suffix){
      const name=s.slice(0,-suffix[0].length),entry=L.lookupPreset(name);
      if(entry){
        const obj=L.viewOf(entry);
        const field=suffix[0]==='内部几格'?'inside':itemIntent(suffix[0]);
        if(!field||['shape','price','use','inside','obtain'].includes(field))return itemResult(obj,field||'overview');
        return unknown([obj.id],[],obj.preset.detail);
      }
    }
    if(s.includes('电池')&&!/编程器|改写|装配|升级|解锁|配装/.test(s)){
      const bad=unknownCell(s);if(bad)return bad;
    }
    if(s.includes('小偷')){
      const offer=window.PSVisits.regularThiefQuestion(tidy(raw),mentions(s),{base,cnInt,unknown,ask});
      if(offer)return offer;
    }
    if(/(?:一叠|整叠).*刮刮|刮刮(?:乐|卡)(?:彩票)?(?:一|整)?叠/.test(s)&&/几张|几份|几次|张数|拆|幸运|重排|重抽|使用|打开/.test(s)&&!/中奖|预测|概率|兑奖|硬币/.test(s))return base('scratch-stack');
    if(/彩票|lotteryrep|刮刮乐|刮刮卡/.test(s)){
      const ticket=ticketQuestion(tidy(raw));if(ticket)return ticket;
    }
    if(/面色惨白|苍白拾荒客|scavblood|水贩|^waterseller/.test(s)){
      const counter=window.PSVisits.counterVisitQuestion(tidy(raw),{base,cnInt,unknown});
      if(counter)return counter;
    }
    if(/李北文|wanted6|奥克莫吸配方/.test(s)){
      const li=window.PSVisits.liVisitQuestion(tidy(raw),mentions(s),{base,cnInt,unknown});
      if(li)return li;
    }
    if(/可疑的?农场主|shadyfarmer/.test(s)){
      const farmer=window.PSVisits.farmerVisitQuestion(tidy(raw),mentions(s),{base,cnInt,unknown});
      if(farmer)return farmer;
    }
    if(/扒手|pettythief/.test(s)){
      const answer=window.PSVisits.pettyQuestion(tidy(raw),mentions(s),{base,cnInt,unknown,ask});
      if(answer)return answer;
    }
    if(/胡安|下层区劳工|wanted7|食[物品]窃贼|foodthief/.test(s)){
      const packed=window.PSVisits.foodRouteQuestion(tidy(raw),mentions(s),{base,cnInt,unknown,ask});
      if(packed)return packed;
    }
    if(/证书|新证|旧证|换证|鉴定进度|晋级|晋升|升为|升到|升大师|鉴定证|指南|鉴定书/.test(s)){
      const rank=window.PSVisits.rankQuestion(s,mentions(s),{base});
      if(rank)return rank;
    }
    if(/鉴定委员会|入会|加入鉴定|第[九9]天|教学委托|第一单鉴定|鉴定客/.test(s)){
      const board=window.PSVisits.boardQuestion(s,mentions(s),{base,cnInt});
      if(board)return board;
    }
    if(/卢|营业证|营业执照|营业许可|经营执照|办证|贸易委员会|官员|许可提醒/.test(s)){
      const permit=window.PSVisits.permitQuestion(s,mentions(s),{base,cnInt});
      if(permit)return permit;
    }
    if(/房契|买断|贷款|首付|按揭|高利贷|最后一期|末期|只剩(一|1)期/.test(s)){
      const ownership=window.PSVisits.propertyQuestion(s,mentions(s),{base,cnInt});
      if(ownership)return ownership;
    }
    if(/房东|租金|房租|交租|售货机|贩卖机/.test(s)){
      const landlord=window.PSVisits.landlordQuestion(s,mentions(s),{base,cnInt});
      if(landlord)return landlord;
    }
    if(/王尔德|8376|人脉提醒|周转帮助/.test(s)){
      const wild=window.PSVisits.wildQuestion(s,mentions(s),{base,cnInt});
      if(wild)return wild;
    }
    if(/序章|教学|预约|剧情|香烟|海明威|假烟|真烟|storywater|story_water_buyer|解锁.*水/.test(s)){
      const lesson=window.PSVisits.tutorialQuestion(s,mentions(s),{base});
      if(lesson)return lesson;
    }
    if(/贫穷|换|易物|foodbarter/.test(s)){
      const named=mentions(s);
      if(!named.some(k=>restricted(items.get(k)))){
        const food=window.PSVisits.foodTradeQuestion(tidy(raw),named,{base,ask});
        if(food)return food;
      }
    }
    if(/埃莉诺|eleanor/.test(s)){
      const named=mentions(s);
      if(!named.some(k=>restricted(items.get(k)))){
        const scene=window.PSVisits.eleanorQuestion(tidy(raw),named,{base,ask,cnInt});
        if(scene)return scene;
      }
    }
    const inPerson=/稀有(?:货物)?的?药剂师|上层区?药商|下层区?化学家|常规化学家|药剂师.*(?:卖几支|带几支|带什么货|卖哪些|卖什么|卖多少|赛纳普斯|芬太片)/.test(s)
      &&!/电话|送货|来送|订单|下单|大单|小单|订购|联系人|免费样品|赠品|阿希什|接听|打不通|送来/.test(s);
    const delivery=!inPerson&&(phoneQuestion(tidy(raw),context,prior)||deliveryQuestion(tidy(raw),context,prior));
    if(delivery)return delivery;
    const shopQuery=doctorName.test(s)||s.includes('周一特供')||prior?.jackStock||prior?.id==='jackson'&&/卖给他|他收|他卖|有这|他带/.test(s);
    if(/^(?:远古)?外星遗物(?:是什么|有啥用|能干嘛|怎么用|是真的吗|有用吗)$/.test(s))return base('geo-ancient');
    if(/^(?:100%?)?脱水纯水(?:是什么|里面有水吗|为什么没水|能喝吗|装了多少水|是空的吗)$/.test(s))return base('geo-water');
    if(/报废机|废料客|废料拆解工|灯牌拾荒客/.test(s)&&!shopQuery){
      const named=mentions(s);
      if(!named.some(k=>restricted(items.get(k)))){
        const junk=window.PSVisits.junkerQuestion(tidy(raw),named,{base,cnInt,ask});
        if(junk)return junk;
      }
    }
    if(/种子|工头|建设项目|工程建设|流星雨|市场|行情|短缺|食物过剩|医疗过剩|过剩商人|过剩卖家|歉收/.test(s)&&!shopQuery){
      const named=mentions(s);
      if(!named.some(k=>restricted(items.get(k)))){
        const branch=window.PSVisits.marketQuestion(tidy(raw),named,{base,cnInt,ask});
        if(branch)return branch;
      }
    }
    if(/日用品过剩|大丰收|歉收|医疗[用物][品资]短缺|材料过剩|供水危机|供水过剩|水处理故障|拾荒客/.test(s)&&!shopQuery){
      const named=mentions(s);
      if(!named.some(k=>restricted(items.get(k)))){
        const event=window.PSVisits.eventQuestion(tidy(raw),named,{base,cnInt,ask});
        if(event)return event;
      }
    }
    const direct=shopQuery||/电池.*点.*几格/.test(s)&&!s.includes('占')?null:objectRequest(s,focus);
    if(direct)return direct;
    let ids=mentions(s);
    const implicitPack=!!data.processing.packages[context]&&!s.replace(/这[个箱包盒瓶]|它|那|如果|只|里[面头]?|改成?|现在|还有|还剩|剩下?|装(?:了|有)?|放了?|有|空的?|满的?|没装|[箱盒包瓶]|[0-9.零一二两三四五六七八九十百]+[瓶颗粒条片份支]|的|能|可以|总共|一共|合计|总|到底|基础价|价格|底价|多少[钱¢]?|值几块|值|卖给谁|卖|谁收|收不收|[呀吗呢啊]/g,'');
    if(!ids.length&&items.has(context)&&(!data.processing.packages[context]||!/(?:价|多少[钱¢]|值多少|卖多少|谁收|卖给谁|收不收)/.test(s)||implicitPack))ids=[context];
    const primary=focus&&ids.length===1&&ids[0]===focus.id?focus:items.get(ids[0]);
    const product=primary&&L.words.get(primary.id).includes(s);
    if(product&&ids.length===1)return itemResult(primary);
    const phrased=raw.normalize('NFKC')
      .replace(/(?:^|(?<=[\s,、，:器机]))([+\-−]?\d+(?:\.\d+)?)%\s*(性能|品质|质量|效率)(?![+\-−\d])/g,'$2$1%')
      .replace(/(?<![能率量质\d])([1-9]\d{0,2}(?:,\d{3})+)(?=\s*(?:毫升|微升|ml|μl|µl|ul))/gi,s=>s.replaceAll(',',''));
    let q=tidy(phrased)
      .replace(/淨|净化装置/g,k=>k==='淨'?'净':'净水器').replace(/純/g,'纯').replace(/賣/g,'卖').replace(/買/g,'买')
      .replace(/水分(采集器|收集器)|空气(集水器|取水器)|收水器|收集水机|moisture_?farm/g,'集水器')
      .replace(/water_?purifier|净化机|净水机|纯水机/g,'净水器').replace(/纯净水/g,'纯水')
      .replace(/(的)?(一宿|一夜|一个晚上|一晚上)/g,'一晚').replace(/品质(?=加成|[+\-0-9])/g,'质量');
    if(primary&&!product){
      if(items.has(context)&&ids.includes(context)&&!L.words.get(primary.id).some(w=>norm(q).includes(w)))q=primary.name+q;
      if(primary.id==='moisture_farm'&&!q.includes('集水器'))q='集水器'+q;
      if(primary.id==='water_purifier'&&!q.includes('净水器'))q='净水器'+q;
    }
    const {hits}=closest(q),kind=itemIntent(q),personsInText=waterPeople(q),person=personsInText[0];
    const related=unique(hits.map(x=>x.id).concat(ids.length===1?corresponding(data.faq,'items',ids[0]):[]));
    const unknownHere=msg=>unknown(ids,related,msg);
    if(/(?:旧版|老版本|旧demo|旧规则|测试版|自制mod|模组服|装了mod|devbuild|beta|未来版本|b(?:uild)?\d{7,})/.test(q.replace(/(?:build|b)27316719/g,''))&&!/旧档|老档|配装器|组装器/.test(q))
      return unknownHere('当前答案只核对了原版 '+data.version+'。请标明具体版本和改动，旧版攻略另有适用范围。');
    if(!ids.some(id=>restricted(items.get(id)))){
      const display=displayVisitQuestion(q,ids,focus,prior);if(display)return display;
      const sale=window.PSVisits.saleQuestion(tidy(phrased),ids,{base,cnInt,ask,has:id=>hits.some(e=>e.id===id)});
      if(sale)return sale;
    }
    if(!/本局.*(随机|哪天一定|下一个|下一位)|现实|源码|彩蛋|版本|皮肤|材质|修改游戏|退款|联机/.test(q)&&!ids.some(id=>restricted(items.get(id)))){
      const news=window.PSVisits.informationQuestion(tidy(phrased),ids,{base,cnInt,ask,has:id=>hits.some(e=>e.id===id)});
      if(news)return news;
      const mentor=window.PSVisits.mentorQuestion(tidy(phrased),ids,{base,cnInt,ask,has:id=>hits.some(e=>e.id===id)});
      if(mentor)return mentor;
      const lot=window.PSVisits.lotQuestion(tidy(phrased),ids,{base,cnInt,ask,has:id=>hits.some(e=>e.id===id)});
      if(lot)return lot;
      const early=window.PSVisits.earlySupply(tidy(phrased),ids,{base,cnInt,ask,has:id=>hits.some(e=>e.id===id)});
      if(early)return early;
      const minorSale=window.PSVisits.minorSaleQuestion(tidy(phrased),ids,{base,has:id=>hits.some(e=>e.id===id)});
      if(minorSale)return minorSale;
      const vendor=vendorQuestion(tidy(phrased),ids,id=>hits.some(e=>e.id===id));
      if(vendor)return vendor;
      const once=window.PSVisits.minorQuestion(tidy(phrased),{base,ask,cnInt,has:id=>hits.some(e=>e.id===id)});
      if(once)return once;
      const scheduled=window.PSVisits.storyOffer(tidy(phrased),ids,prior,cnInt);
      if(scheduled)return scheduled;
      const offerPath=window.PSVisits.offerQuestion(tidy(phrased),ids);
      if(offerPath)return offerPath;
      const barter=exchangeQuery(tidy(phrased),prior,id=>hits.some(e=>e.id===id));
      if(barter)return barter;
      const filling=fillingQuestion(tidy(phrased),ids,focus,prior,id=>hits.some(e=>e.id===id));
      if(filling)return filling;
      const factory=factoryQuestion(tidy(phrased),focus,prior);
      if(factory)return factory;
      const reserve=reserveQuestion(tidy(phrased.replace(/[,，、；;]+/g,'|')),focus,prior);
      if(reserve)return reserve;
      if(shopQuery&&!/本局.*(一定|保证)|具体哪一天|联机|修改|无限(?!制)|哪个版本|彩蛋|崩溃|闪退|报错|生日|作者|隐藏剧情|掉帧|卸载|bug/.test(q)){
        const stock=doctorStockQuestion(tidy(phrased),focus,prior);
        if(stock)return stock;
      }
      const picture=batteryPicture(tidy(phrased),focus,prior);
      if(picture)return picture;
      const liquid=liquidQuestion(tidy(phrased),ids,focus);
      if(liquid)return liquid;
      const tape=tapeQuestion(s,focus,prior,tidy(phrased));
      if(tape)return tape;
      const doctor=jacksonQuestion(tidy(phrased),prior);
      if(doctor)return doctor;
      if(/受精|授精|中和|食用帽菇/.test(q)&&/收(?!成|获|割)|卖给|会买|愿意买|买不买|谁买|肯买/.test(q)){
        if(/梦帽菇/.test(q)&&/食用帽菇/.test(q)&&/收了|收过|还能收|也收/.test(q))
          return base('demand',{question:'梦帽菇和中和后的食用帽菇能卖给同一位顾客吗？',
            answer:'目前验货表里，两种形态没有共同买家。未中和的梦帽菇按原类别验货，中和的收成改按食物验货。',
            items:['dream_cap'],people:[],topics:['market'],related:[],initial:{item:'dream_cap',variant:'meal_cap'},refs:data.trade.formRefs,notes:['切换下方的当前形态，分别查收购分支。']});
        if(!focus&&!prior?.item&&!/罗非|鲟/.test(q)&&/鱼卵|受精卵/.test(q)&&/谁收|谁买|卖给谁/.test(q)){
          const eggs=Object.keys(data.trade.forms).filter(k=>data.trade.forms[k].fertilized);
          if(L.chooseForm(eggs[0],q)==='fertilized'){
            const result=marketResult(L.viewOf(eggs[0],'fertilized'));
            return {...result,question:'受精鱼卵卖给谁？',items:eggs,stockState:Object.fromEntries(eggs.map(k=>[k,'fertilized'])),
              answer:'已核对普通、阴沟和植皮三种罗非鱼卵。受精后都只有普通商人通过验货，按清仓条件成交。'};
          }
          return {type:'choice',kind:'market',items:eggs,question:'是哪一种未受精的罗非鱼卵？',answer:'未受精的植皮罗非鱼卵还带医疗分类。选一件核对买家。'};
        }
        const sale=buyRequest(q,prior,focus)||market(q,ids,id=>hits.some(e=>e.id===id),focus);
        if(sale)return sale;
      }
      const farm=retiredStockQuestion(tidy(phrased),prior);
      if(farm)return farm;
      const event=eventQuestion(tidy(phrased),prior);
      if(event)return event;
      const weekly=supplierQuestion(tidy(phrased),ids,prior);
      if(weekly)return weekly;
    }
    if(/本局.*(随机|哪天一定|下一个|下一位)|现实|源代码|源码|无限金币|彩蛋|剧情结局|售价预测|具体哪一天|下个版本|更新日期|皮肤|颜色|配色|修改游戏|bug|崩溃|闪退|报错(?!几次|了?多少次)|退款|材质|哪年|作者|历史|联机|多人生存|叫什么梗|生日|老婆|结婚|繁体|改名/.test(q))
      return unknownHere();
    if(primary&&restricted(primary)&&!['price','shape'].includes(kind))return unknownHere();
    if(shopQuery){
      const delayed=objectRequest(s,focus);
      if(delayed)return delayed;
    }
    const has=(id)=>hits.some(e=>e.id===id);
    if(has('wallet-ice'))return base('wallet-ice');
    if(has('variety-box'))return base('variety-box');
    if(has('charity-price')&&!/议价|抬价/.test(q))return base('charity-price');
    if(has('merchant-cut')&&!/可疑|黑市|议价/.test(q))return base('merchant-cut');
    if(has('tourist-extra')&&/废品|纪念品|30%|三成/.test(q)&&!/抬价|压价|议价/.test(q))return base('tourist-extra');
    if(has('tourist-price')&&!/抬价|压价|议价|成功|[0-9]%/.test(q))return base('tourist-price');
    if(has('tourist-water')&&/门槛|测过|拒收.*水/.test(q)&&!waterReadings(q).length&&gradeIn(q)===-1)return base('tourist-water');
    if(has('empty-water')||/桶底|残液|刚倒过水/.test(q)&&/日用品|卖给/.test(q))return base('empty-water');
    if(has('water-direction')||/(?:退休水商|水商|水贩|教学卖家).*(?:会收|收不收|收.*水|收吗|买我的水)|卖给(?:退休水商|水商|水贩|教学卖家)/.test(q)&&!/买家|顾客|速查/.test(q))
      return base('water-direction');
    const purchase=buyRequest(q,prior,focus);if(purchase)return purchase;
    if(has('pack-price')&&!/二手|过期|额外|词条|损坏|行情|折扣|加价|[0-9]瓶/.test(q))return base('pack-price');
    const packed=packagingQuestion(tidy(phrased),implicitPack?focus:null);if(packed)return packed;
    const fit=moduleQuestion(tidy(phrased),focus,prior,has);if(fit)return fit;
    const followCash=window.PSVisits.followCashChoice(tidy(phrased),prior);
    if(followCash)return followCash;
    const randomGuest=window.PSVisits.poolQuestion(tidy(phrased),prior,{base,ask,cnInt,has});
    if(randomGuest)return randomGuest;
    const offer=window.PSVisits.bargainQuestion(tidy(phrased),prior,{base,ask,cnInt,has});
    if(offer)return offer;
    const funds=window.PSVisits.budgetQuestion(tidy(phrased),prior,{base,ask,cnInt,has});
    if(funds)return funds;
    const flow=window.PSVisits.flowQuestion(tidy(phrased),prior,{base,ask,cnInt,has});
    if(flow)return flow;
    const stock=window.PSVisits.supplyQuestion(tidy(phrased),prior,{base,ask,cnInt,has});
    if(stock)return stock;
    const cost=quoteQuestion(tidy(phrased).replace(/纯净水/g,'纯水'),focus,prior,has);if(cost)return cost;
    const date=schedule(q,has);if(date)return date;
    const story=window.PSVisits.storyQuestion(tidy(phrased),prior,{base,ask,has,cnInt,mentions,focus});
    if(story)return story;
    const visitor=window.PSVisits.identify(phrased,prior?.id?prior:null,cnInt,()=>market(tidy(phrased),[],has));
    if(visitor)return visitor;
    const print=bottleQuestion(q,has);if(print)return print;
    if(has('mentor-note')||/导师手册/.test(q)&&/鉴定笔记|鉴定说明|教学页/.test(q))return base('mentor-note');
    if(has('ration-rank'))return base('ration-rank');
    if(has('display-slots'))return base('display-slots');
    if(has('ordinary-display'))return base('ordinary-display');
    if((has('clean-days')||/水/.test(q)&&/质量|性能/.test(q)&&/纯度|纯水/.test(q)&&/几晚|几天|多久|多少天|多少晚/.test(q)&&!/集水|水培|养鱼/.test(q))&&
        !/哪里|购买|到货|买到|来一次|解锁|等多久来|报废/.test(q))return cleanDays(q);
    if(has('low-performance')&&!/一晚|一次|上限|质量-100|效率-100/.test(q))return base('low-performance');
    const plumbing=plumbingAnswers(q,ids,has);if(plumbing)return plumbing;
    const cold=fridgeAnswer(q,ids,has);if(cold)return cold;
    const storage=storageAnswers(q,ids,kind,has);if(storage)return storage;
    const programmed=programming(q,ids,has,kind);if(programmed)return programmed;
    const estimate=appraisal(q,ids,has,kind);if(estimate)return estimate;
    const night=trading(q,ids,has,kind);if(night)return night;
    const readings=waterReadings(q);
    if(readings.some(s=>+s<0||+s>100||(s.split('.')[1]?.length||0)>2))
      return ask('请核对水质数值','请输入 0 到 100 之间的实际纯度，最多两位小数。',[],['water-grade']);
    const trade=market(q,ids,has,focus);if(trade)return trade;
    const currency=/低保|资产|估值|食品券|饭票|食物券|消费|花费|累计成交/.test(q)?q.replace(/(\d)\|(?=\d{3}(?:\||[^0-9]|$))/g,'$1'):q;
    const shop=shopping(currency,has);if(shop)return shop;
    const plant=crops(q,ids,has,focus);if(plant)return plant;
    const animal=husbandry(q,has);if(animal)return animal;
    if(/彩票|开奖|刮刮乐/.test(q)&&/预测|必中|稳赚|开奖号码是|明天.*几号|下一期.*号码|今晚.*号码|出什么号|中奖概率|中奖率|中奖几率/.test(q))
      return unknownHere('游戏中的抽取有随机性。可以核对已知命中数对应的奖金，不能据此推断本局下一期的结果。');
    if(/彩票|乐透/.test(q)&&!/刮刮/.test(q)){
      const matches=q.match(/(?:中|猜对|中了|命中|对了)(?:了)?([零一二两三四五六七八九十]|\d+)(?:个|号|码|给|钱|拿|能|奖|得|有|$)/);
      if((matches||/全中|全对/.test(q))&&!/期|等[级奖]|张|次|天|星期/.test(q)){
        const n=matches?count(matches[1]):6;
        const {prize}=W.lottery({matches:n});
        return base('prize',{question:`这张彩票命中了 ${n} 个号码`,initial:{matches:n},
          answer:prize?`命中 ${n} 个号码，奖金 ${number(prize)} ¢。`:`命中 ${n} 个，没有奖金。旧票本身价值改为 1 ¢。`});
      }
      if(/开奖.*多少|中奖.*多少钱|奖金多少/.test(q)&&!matches)return base('prize');
    }
    if(has('no-fry'))return base('no-fry');
    if(has('eel-stopped'))return base('eel-stopped');
    if(has('fish-shop')&&!/水量|多少水|电量|供电|发电/.test(q))return base('fish-shop');
    if(has('eel-power')&&!/供电不足.*掉血/.test(q)){
      const ns=[...q.matchAll(/(\d+|[一二两三四五六七八九十])(?:条|尾|只)/g)];
      const stage=/亚成/.test(q)?3:/老年|老龄/.test(q)?5:/成年|成体|成鱼/.test(q)?4:/幼鱼|幼年|幼体/.test(q)?2:null;
      if(ns.length>1||[/亚成/,/老年|老龄/,/成年|(?<!亚)成体|成鱼/,/幼鱼|幼年|幼体/].filter(re=>re.test(q)).length>1)
        return {...ask('有几个阶段的电鳗？','请分别填幼鱼、亚成体、成年及老年三栏，没有的阶段填 0。',[],['eel-power']),
          lab:'ras',blank:['juvenile','adolescent','adult']};
      if(stage&&ns.length<=1&&!/没吃|挨饿|饿死|饿肚子|几条|几只|多少条/.test(q)){
        const group=stage===2?'juvenile':stage===3?'adolescent':'adult';
        const v={juvenile:0,adolescent:0,adult:0,[group]:ns.length?count(ns[0][1]):1};
        const r=W.ras(v);
        return base('eel-power',{answer:`${ns.length?v[group]+' 条':'每条'}合格${W.stages[stage]}电鳗每轮供 ${r.output} 电。未扩容、未节能的鱼缸需要 5 电。`,initial:v});
      }
      return base('eel-power');
    }
    if(has('ras-power')&&!/基础耗电|原始耗电|初始耗电/.test(q)){
      if(/扩满|满扩|全扩/.test(q))return base('ras-power',{answer:'扩满 12 × 8 格时，没有节能升级要 25 电。节能升满十二次后剩 1 电。',
        initial:{width:4,height:4,efficiency:/节能.*满/.test(q)?12:0,adult:0}});
      return base('ras-power');
    }
    if(has('fish')&&/需水|多少水|多少升|几升水|水量|水够|几毫升|多少毫升/.test(q))return specific(answers.get('fish'),q,ids);
    if(has('wine-value'))return base('wine-value');
    if(has('berry-space'))return base('berry-space');
    if(has('cellar')&&/奶酪|芝士|发酵|放不进/.test(q))return base('cellar');
    if(has('age')&&!/买|入手|掉落|成本/.test(q)){
      const quality=stats(q).quality;
      if(quality!=null){
        const m=q.match(/(\d+|[一二两三四五六七八九十])瓶/);
        const n=m?count(m[1]):1;
        const r=W.ageWine({quality,count:n});
        return base('age',{initial:{quality,count:n},question:'只算催陈器增加的部分',
          answer:n?`质量 ${quality}% 时，每瓶额外陈化 ${r.extra} 天，每瓶账面价值多 ${r.perBottle} ¢。${m?n+' 瓶合计多 '+r.total+' ¢。':'按一瓶合格成品展示。'}`:'没有合格瓶子，不触发这轮催陈。'});
      }
    }
    if(/酒瓶|发酵|酿酒|果酿/.test(q)&&/发酵|启动|卡在|够不够|可以吗|差多少/.test(q)){
      const match=q.match(/(\d+(?:\.\d+)?)(?:ml|毫升)/);
      if(match&&!/酵母.*多少|纯度|评分|装得下/.test(q)){
        const ml=Math.floor(+match[1]);
        if(ml>750||Number(match[1])>750)return ask('请核对酒瓶水量','当前普通酒瓶最多 750 mL。请填单瓶的体积。',[],['wine-start']);
        return base('wine-ml',{question:'普通果酿的体积门槛',initial:{ml},
          answer:ml<749?`瓶内按 ${ml} 整毫升判断。至少要 749 mL，按整毫升计还差 ${749-ml} mL。`:
            '已经达到 749 mL 的门槛。普通果酿还需要至少一颗荧光莓，且瓶子尚未开始发酵。'});
      }
    }
    if(has('ore'))return base('ore');
    if(has('smelt-grade')&&!/助熔|垃圾/.test(q))return base('smelt-grade');
    if(has('fridge-upgrade'))return base('fridge-upgrade');
    if(has('empty-fridge')&&!/基础耗电/.test(q))return base('empty-fridge');
    if(primary&&/^(price|shape|calories|capacity|charge)$/.test(kind)&&!/(?:多少[钱¢]|价格).*(?:来一次|解锁|怎么升)|周供|首付|高级页|房贷|房租|房价|升级费|买房|吸引力|耗电|储量0/.test(q)&&
        !(primary.id==='vending_machine'&&kind==='capacity')&&!(primary.id==='energy_credit_hyp'&&kind==='charge')){
      if(ids.length===1)return itemResult(primary,kind);
    }
    const wantsSale=/卖|拒收|不收|没人收|买家|谁(?:肯|愿意)?(?:收|买|要)|会收|只收|要吗|给谁|有人收/.test(q);
    if(readings.length&&!person&&!wantsSale&&(has('water-grade')||/区别|差别|算|属于|几档|哪档|什么档|哪种水|什么水|是.*水|水质.*档/.test(q))){
      const initial={ml:1000,impurity:(10000-Math.round(+readings[0]*100))*100};
      return base('water-grade',{question:readings.length>1?'这些纯度分别属于什么水档？':'这个纯度属于什么水档？',
        answer:readings.map(s=>Number(s).toFixed(2)+'% 是'+W.grade(Math.round(+s*100))).join('，')+'。纯水从 99.90% 起。',
        initial});
    }
    if(has('return')||/囤水.*(?:回头|回购|再来)/.test(q))return base('return');
    if(has('mislabel'))return base('mislabel');
    if(has('showcase')&&!/售水机/.test(q))return base('showcase');
    if(has('fountain')||/自动.*卖.*水|水.*自动.*卖|自动.*出售.*水|水.*自动.*出售/.test(q))return specific(answers.get('fountain'),q,ids);
    if(/水商买家|买水的顾客|卖水找谁|买水的有谁|水客有哪些|找哪些水客/.test(q)&&!person&&gradeIn(q)===-1)return selling(-1,null,q);
    if(has('water-gear')&&!/回购|回头|纯水.*谁|去除|只要|售水机/.test(q)&&/(买|哪[儿里天]|获得|谁卖|怎么弄|去哪|怎么来|获取|进货|什么时候来|几天)/.test(q))return base('water-gear');
    if(!/水产|水培|买到|哪里买|哪买|怎么获得|获得|水箱|水槽|水缸|水管|收水器|水瓶盖|售水机|售货机|回头|卖水机|卖价|多少钱|解锁|试纸|分装|蒸发|展示柜|机器|净水器|集水器|水瓶打印/.test(q)){
      const g=/未知的?水/.test(q)?6:gradeIn(q);
      const intent=wantsSale||!!person&&/买.*水|水.*买|只收|有没有人|只有|能给|会要|肯要/.test(q)||/谁.*(?:要|买|收|需要|喝|拿)|收.*水|愿意买|收吗|能给|能买|要不要|出手|出给|销路|谁能要|有人要|谁要|哪(?:些|个).*顾客|给谁|买不买|^谁|sell|buyer/i.test(q);
      if((g!==-1||person||/水/.test(q))&&intent&&!/预算|多久|价格|值多少|出多少|具体时|赚多少|售卖价格|几钱/.test(q)){
        if(!person&&/(?:拾荒客|星际客)/.test(q))return ask('是哪一种来客？','多个分支共用显示名，验货要求不同。可以按来访对话或事件选择。',
          ['寻水拾荒客收纯水吗','老拾荒客收纯水吗','普通居民收纯水吗','恐慌采购者收纯水吗'],['pure','ordinary']);
        if(readings.length===1&&g===-1)return base('water-grade',{question:'这种水有对应的验收档位吗？',
          answer:Number(readings[0]).toFixed(2)+'% 属于未知的水。已核过的普通容器验水分支没有这个档位，普通商人可以按清仓规则验货，普通游客拒收。',
          people:['visit-merchant','visit-cluelessTouristBuyer'],refs:topics.get('buyers').refs,topics:['grades','buyers','market'],
          initial:{ml:1000,impurity:(10000-Math.round(+readings[0]*100))*100}});
        const grades=readings.length>1?readings.map(waterBand):gradeAliases.flatMap((set,i)=>set.some(t=>q.includes(t))?[i]:[]);
        if(grades.length>1){
          const subject=person&&personsInText.length===1?person:null;
          if(!subject&&person)return ask('想比较哪一种水？','请按水档分别查各位顾客，先选需要核对的水质。',unique(grades.filter(i=>i>=0).map(i=>bands[i].name+'谁收')));
          const named=grades.filter(i=>i>=0);
          return base('pure',{subject:subject?'person:'+subject.id:'question',question:'几档水分别能卖给谁？',answer:grades.map((i,n)=>{
            const value=readings.length>1?Number(readings[n]).toFixed(2)+'% ':'';
            if(i<0)return value+'属于未知的水，专门验水分支不接收'+(subject?'':'，普通商人可按清仓规则验货')+'';
            const rows=W.waterLeads(i),active=rows.filter(p=>buyers[p.buyer].max>0);
            const response=subject?subject.name+(W.willing(i).includes(subject)?buyers[subject.buyer].max?'能验收':'能验收但初始预算为零':'不接收')+(subject.pendingVisit?'（入口待核）':''):
              active.length?'可找'+active.map(t=>t.name).join('、'):'没有明确可付款的验水分支';
            return value+bands[i].name+'，'+response+(subject?'':'。'+otherWaterCustomers(i).slice(0,-1));
          }).join('。')+'。',...(named.length?{initial:{grade:named[0]}}:{lab:null}),
            notes:['按普通容器核对，成交还要看实际来访和剩余预算。'],
            people:subject?[subject.id]:unique(named.flatMap(i=>W.shopOffers({item:'water_jug',grade:i}).map(t=>t.id))),refs:topics.get('buyers').refs});
        }
        const result=selling(g,person,q,personsInText);
        if(g>0&&/纯水|纯净水/.test(q)&&readings.length)result.answer='这个纯度属于'+W.waterLabel(g)+'，还没到 99.90% 的纯水门槛。'+result.answer;
        else if(readings.length===1&&g>=0)result.answer=Number(readings[0]).toFixed(2)+'% 属于'+W.waterLabel(g)+'。'+result.answer;
        return result;
      }
    }
    if(has('payoff'))return base('payoff');
    if(has('advanced')&&!/走私商/.test(q))return base('advanced');
    if(has('reset'))return base('reset');
    if(has('fixer'))return base('fixer');
    if(has('press')&&/污泥|饲料|压粒/.test(q))return base('press');
    if(/净水器|净化器|集水器/.test(q)&&/性能/.test(q)&&/质量|品质/.test(q)&&/优先|先堆|还是|哪个好|先加|怎么选/.test(q))return base('module',{initial:{machine:q.includes('集水器')?'moisture_farm':'water_purifier'}});
    if(!/便携|随身|微型|小型/.test(q)&&/净水器|净化器/.test(q)){
      if(/上限|面板/.test(q)&&/区别|有何不同|怎么区分|有什么不同|为何|为什么|怎么只有|怎么才|等于|是不是|一样吗|就能|保证/.test(q)&&
          !/\d+(?:\.\d+)?(?:ml|l|毫升|升)/.test(q))return base('purifier-night');
    }
    if(has('purifier-stuck')&&!/便携|随身|微型|小型/.test(q))return base('purifier-stuck');
    if(has('display'))return base('display');
    if(has('purifier-night')&&!/便携|随身|微型|小型/.test(q))return purify(q);
    if(/便携净水|随身净水|微型净水|小型净水/.test(q)&&/上限|一晚|净到|产量|怎么用|处理|不涨|没变化|上不去/.test(q))return unknownHere('这不是普通净水器的夜间处理分支，不能套用普通净水器公式。');
    if(has('efficiency')&&/效率/.test(q)&&ids.some(k=>Object.hasOwn(window.Assembler.profiles,k)))return specific(answers.get('efficiency'),q,ids);
    if(has('purifier-cap')&&!/购买|机器.*格|试纸/.test(q))return specific(answers.get('purifier-cap'),q,ids);
    if(has('air-grade')||has('air'))return farms(q);
    if(has('vend-space'))return base('vend-space');
    if(has('smuggler'))return base('smuggler');
    if(primary&&kind==='energy'&&aMachine(q,primary))return itemResult(primary,'energy');
    const acceptedHits=hits.filter(e=>!/^tap-|^pipe-|^tank-/.test(e.id)).filter(e=>e.id!=='module-swap'||!/集水|净水器|机器|配装|怎么装|怎么拆|装在|安装/.test(q));
    if(acceptedHits.length)return specific(acceptedHits[0],q,ids);
    if(ids.length>1)return {type:'choice',question:'要查的是哪一件？',answer:'匹配到多个物品。请按名称和游戏 ID 选择，或补充具体条件。',items:ids,kind,related};
    if(primary&&kind&&!/能不能.*(出售|翻倍|复制)|哪里.*种子.*掉率|概率|掉率|有多少种|能否.*改|材料.*哪种|哪里.*下载|上限.*多少天/.test(q))return itemResult(primary,kind);
    if(primary&&[primary.name+'呢','请问'+primary.name,'查'+primary.name].map(norm).includes(s))return itemResult(primary);
    if(person&&/预算|钱包|多少钱/.test(q)){
      const d=q.match(/第?(\d+)天/),day=Number(d?.[1]||0);
      const [lo,hi]=W.budget(person.buyer,day);
      return base('wallet',{lab:null,subject:'person:'+person.id,question:person.name+'的初始预算',answer:`${d?'内部第 '+day+' 天':'按内部天数 0 计算基准'}，初始预算 ${lo}${hi===lo?'':' 至 '+hi} ¢。`,
        notes:['不含吸引力、声望及后续事件。',person.summary].filter(Boolean),people:[person.id],refs:[buyers[person.buyer].ref]});
    }
    if(/^(?:怎么|怎么弄|多少钱|卖给谁|怎么用|怎么卖|谁收|多少|卖多少|一晚多少|机器|水|纯度)$/.test(q))
      return ask('还需要知道具体物品或现象','可以填物品名、机器名、角色名或完整问句。',['纯水卖给谁','净水器如何到纯水','集水器为什么要停机']);
    if(!primary){
      const candidates=L.findItems(raw);
      if(candidates.length>0)return {type:'choice',question:'可能是下面这些物品',answer:'按名称和游戏 ID 选择要查的条目。',items:candidates.map(i=>i.id),kind,related};
    }
    return unknownHere();
  }
  function aMachine(q,item){
    return item.fields.energy!=null&&!/升级|吸引力|容量|效率|空耗|每行/.test(q);
  }
  function resolve(input,context,prior){
    try{return answer(input,context,prior);}
    catch(error){
      if(error instanceof RangeError)return ask('数值还需要核对',error.message);
      throw error;
    }
  }
  function packagingQuestion(q,focus){
    if(!/价|多少钱|值多少|卖多少|值几|收不收|卖给谁|谁收/.test(q)||/二手|额外|词条|损坏|剩余价值|行情|折扣|加价|成本|空瓶/.test(q))return;
    const packs=data.processing.packages;
    const pattern=/(?:装(?:有|了)?|还剩|剩下?|内有|里面有|只放|有)?([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+)(瓶|颗|粒|条|包|片|份|支)/g;
    const names=[['啤酒箱|一箱啤酒|满箱啤酒|满装啤酒箱?|整箱啤酒','beerCase'],['水培营养片药瓶|营养片瓶|一瓶营养片','nutrient_tablet_container'],
      ['营养果种子包|一包营养果种子','nutrifruit_seed_packet'],['净水药片瓶|一瓶净水药片|净水片药瓶|净水片瓶','water_tablet_container'],
      ['水质检测试剂盒|试纸盒|试剂盒|水质测试盒','water_test_container']];
    const hit=names.filter(([re])=>new RegExp(re).test(q));
    if(hit.length>1||hit.length&&/(?:加[上了]?|还有|和|跟|外加|以及|另有|\+)(?:一|两|\d+)?(?:瓶|盒|包|个|箱|罐)/.test(q))
      return ask('分开核算包装','请一次只问一件包装，写明它里面的实际装量。');
    if(!hit.length&&!packs[focus?.id])return;
    const id=hit[0]?.[1]||focus.id,pack=packs[id],obj=items.get(id);
    const raw=q.replace(/一包营养果种子|一瓶(?:水培)?营养片|一瓶净水药片/g,'');
    const known=[...raw.matchAll(pattern)];
    const sold=/卖给谁|谁收|收不收/.test(q);
    const many=/(?:两|[二三四五六七八九十]|[2-9]|\d{2,})(?:满?箱|盒|包|个(?:水质检测|试纸|试剂|红魔鬼|营养果|啤酒箱|净水药|水培营养)|瓶净水药片)/.test(q);
    if(many)return ask('先算一个包装','请写一箱、一包或一盒里实际有多少份。');
    const full=/满装|装满|满箱|整箱|满盒|满包|满瓶|一箱啤酒/.test(q);
    const empty=/空箱|空的|空盒|空包|空啤酒箱|没装/.test(q);
    if(!full&&!empty&&!known.length)return;
    const contents={beerCase:/(?:红魔鬼)?啤酒/g,water_test_container:/(?:水质检测)?试纸/g,
      nutrifruit_seed_packet:/营养果种子/g,water_tablet_container:/净水药?片/g,nutrient_tablet_container:/(?:水培)?营养片/g};
    const residual=raw.replace(new RegExp(hit[0]?.[0]||'(?!)','g'),'').replace(contents[id],'').replace(pattern,'')
      .replace(/红魔鬼|请问|如果|这个|这[箱盒瓶包]|只|才|现在|目前|还有|还|剩下?|里[面头]?|装了?|放了?|有|满的?|一[箱盒瓶包]|空的?|没|是|不|能|可以|总共|一共|合计|总|到底|的|价格?|多少|钱|¢|卖给谁|谁收|收不收|卖|值|几块|[呀吗呢啊]/g,'');
    if(known.length&&residual||/咖啡|孢子|荧光|芦苇|填料|韧棉|别的种子|不同种子|混装/.test(q)||known.length>1||
      known.length&&!({beerCase:['瓶'],water_test_container:['条','支'],nutrifruit_seed_packet:['颗','粒']}[id]||['片']).concat('份').includes(known[0][2]))
      return ask('请核对内容物','目前只核了原版预设中的单一内容物。'+obj.name+'按'+items.get(pack.product).name+'计算。');
    const amount=known.length?cnInt(known[0][1]):full?pack.count:0;
    if((full&&amount!==pack.count)||(empty&&amount!==0))return ask('装量与描述不一致','这件包装的原版满装数量为 '+pack.count+'。');
    const r=W.packValue(id,amount);
    if(r.view)return itemResult(r.view,sold?'market':'price');
    return {type:'answer',question:obj.name+' · '+amount+' 份',answer:sold?r.check:r.title+'。'+r.line,
      noArt:true,notes:['这种装量没有单独核实的外观，查看基础物品时请以这里填写的数量为准。','按包装和单一原装内容物的初始值估算，未计额外特性、行情和议价。'],items:[id,pack.product],
      people:sold?r.leads.map(p=>p.id):[],topics:['package'],refs:[pack.ref,pack.rule,...data.packRefs]};
  }
  window.PSAnswers={resolve,cleaningResponse,barterResponse,fillResponse,orderResponse,stockSummary,fitAnswer,quoteSummary,base,itemResult,mentions,itemPrompts,promptsFor};
})();
