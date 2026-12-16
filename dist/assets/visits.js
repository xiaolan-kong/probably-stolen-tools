'use strict';
// The directory and the answer form share identities. Only a profile key may travel in the URL.
(() => {
  const L=window.PSL,W=window.PSWork;
  const {data,people,items,norm,personWords,personLabel,unique,corresponding,number}=L;
  const profiles=new Map(),byName=new Map(),byCode=new Map();
  for(const p of people.values()){
    profiles.set(norm(p.id),p);
    for(const value of personWords.get(p.id)){
      if(!byName.has(value))byName.set(value,[]);
      byName.get(value).push(p);
    }
    for(const code of p.appearance.codes)byCode.set(norm(code),code);
  }
  const offerOwners=new Map();
  const offersByName=new Map();
  for(const p of people.values())for(const [code,rule] of Object.entries(p.offers||{})){
    offerOwners.set(code,p);
    for(const word of rule.names){
      const term=norm(word);
      // A sales alias must not shadow a distinct buyer with the same displayed name.
      if(!rule.isMinor||!byName.get(term)?.some(other=>other.id!==p.id))byCode.set(term,code);
      if(rule.isMinor)offersByName.set(term,code);
    }
  }
  for(const [word,code] of [...byCode].sort(([a],[b])=>b.length-a.length))if(offerOwners.has(code))offersByName.set(word,code);
  const terms=[...byName.keys()].sort((a,b)=>b.length-a.length);
  const headings={about:'人物与分支',arrival:'来访条件',buy:'收购条件',goods:'随身物品与柜台',money:'初始预算',face:'辨认外观',code:'来访编号'};
  const buttons={about:'这是谁',arrival:'什么时候来',buy:'收什么',goods:'带什么',money:'预算多少',face:'长什么样',code:'来访编号'};
  const actions={
    about:/^(?:是谁|这是谁|叫什么|谁是|是哪[个位]|是干什么的|是做什么的|是什么人|介绍|详情|资料|有什么用|什么来头|哪个分支|是谁啊|有什么剧情|剧情)$/,
    face:/^(?:(?:有|共|一共有)?(?:几种|几个|多少种|多少个)(?:头像|形象|外观)|外观|头像|形象|样子|长相|贴图|长啥样子?|长什么样子?|长得什么样|怎么认|怎么辨认|怎么识别|如何认出|是随机外观|外观随机|会换头像|是同一个人)$/,
    code:/^(?:角色|人物|来客|来访|内部|创建)?(?:id|编号|代码)(?:是多少|是什么|有几个)?$/,
    arrival:/^(?:什么时候|啥时候|何时|几时|哪天|第几天|几天|多久|几号|周几|星期几|隔几天|多少天|什么时候才|每隔多久)(?:能|才|还|会|再)?(?:再|过)?(?:来访|来店|来|到店|到|出现|回访|登场|刷新|触发)(?:一次|一回|找我)?$|^(?:来访|出现|预约|事件|触发|解锁|到店|回访|登场)(?:条件|时间|日期|日程|规则)?$|^(?:怎么|如何|怎样)(?:让|才能?|能)?(?:出现|来店|来访|过来|遇到|碰到|触发|解锁|找到|才来|把他招来|招来|再来|会来)$|^(?:怎么|为什么|为啥)?(?:一直|还|总是|总|从来|这几天|都)?(?:不|没|没有|不再|不再会|没再)(?:来过?|出现|回访|触发|来访|来店)$|^(?:还|会|还会|能|会不会|能不能|有没有)(?:再|来不)?(?:来|来店|出现|回访|来访|到店|常规入口|正常来访)$|^(?:(?:每|一)周几次|多久一次|几天一次|几天一回|几天来一趟|周几|哪天|日程|排班|能不能遇到|怎么请来|怎么来|什么条件来|什么条件才来|如何遇到|怎样遇到|怎么遇到|怎么才能遇到|怎样才能遇到|如何找到|怎么找到|怎么才会来|怎么不出现|什么事件|什么事件会来|在哪里|在哪|什么时候)$/,
    money:/^(?:初始|到店|收购|开局|有)?预算(?:有|是|为|有多少|是多少|多少|多大|多少[钱币]|怎么算|怎么算的|多少¢)?$|^(?:有|带|能花|身上有|会带)(?:多少[钱币]|多少¢|多少钱的预算|多少预算)$/,
    buy:/^(?:会|能|肯|只|都|可以|想|要|一般|愿意)?(?:收购|收|要|买|接受|验收|需要)(?:哪些东西|哪些物品|哪些商品|哪些货|什么水|哪种水|哪些水|什么东西|什么物品|什么商品|什么货|哪类|啥|哪些|什么|啥东西)$|^(?:验货|收购|需求|交易|收货|验收)(?:条件|规则|要求|类别)?$|^卖什么给$/,
    goods:/^(?:一般|都|会|能|可以)?(?:卖|带|摆|出售|供应|卖给我|带来)(?:哪些东西|哪些物品|哪些商品|什么水|哪些水|什么东西|什么物品|什么商品|什么货|哪类|货|啥|哪些|什么|啥东西)$|^(?:随身物品|柜台物品|柜台|货单|货物|商品|库存|供货|带什么来|柜台有什么|有什么货|有哪些货物|有哪些商品|有什么商品|卖哪些东西)$/
  };
  const classify=s=>!s?'about':Object.keys(actions).find(k=>actions[k].test(s));
  function prompts(p,skip=''){
    const opts=['arrival',...(p.market||p.buyer?['buy','money']:(p.kind==='柜台记录'||p.supplier||p.eventStock||p.offers)&&!/武器|枪械|弹药/.test(p.name)?['goods']:[]),'face','code'];
    if((W.saleById.has(p.id)||p.id==='jackson')&&!opts.includes('buy'))opts.splice(1,0,'buy');
    if(p.followup==='buyer'&&!opts.includes('buy'))opts.splice(1,0,'buy');
    if((data.purses[p.id]||p.followup==='buyer')&&!opts.includes('money'))opts.splice(1,0,'money');
    return opts.filter(k=>k!==skip).map(k=>buttons[k]);
  }
  const nameIndex=text=>profiles.has(text)?[profiles.get(text)]:byName.get(text)||[];
  const canteen=p=>p.kind==='柜台记录';
  function details(p,code){
    if(!code)return;
    if(p.id==='jackson'){
      const [label,items]=({
        inventor:['常规买卖'],inventorStorage:['扩建推销',data.jackson.bays],
        inventorIntro:['熔炉介绍',['furnace']],inventorModuleIntro:['模组教学',['system_module_performance','system_module_efficiancy','system_module_quality']]
      })[code]||[];
      if(label)return {label,items,code};
    }
    const a=p.appearance.stock?.find(x=>x.code===code);
    const b=p.stages?.find(x=>x.code===code);
    return {code,label:a?.name||b?.label||'',items:a?.items};
  }
  function arrival(p){
    const a=p.appearance;
    if(p.pendingVisit&&Object.values(p.routeChecks||{}).includes('market'))return '常规来访入口待核实。'+data.visitLimits.market.text;
    if(p.pendingVisit)return '这个分支的常规来访入口待核实，不能按已有编号或验货条件推定会出现。'+p.summary;
    if(p.draws?.length===1){
      const row=data.clientPools.entries.find(r=>r.code===p.draws[0]);
      const sign=data.clientPools.switches[row.off];
      return '普通随机补位从'+W.poolNames[row.pool]+'组抽取，选中后冷却 '+row.cooldown+'，每次普通来客更新减 1。'+
        (sign?'缺货牌拒接「'+sign+'」会拦住这条随机来访。':'')+(a.visit||p.summary);
    }
    if(a.visit)return a.visit+'这是选人条件，符合时也不保证来店。';
    if(canteen(p))return a.notes[0]||'已核实柜台记录。具体日期和触发条件仍待核实。';
    return p.summary;
  }
  function budget(p,day,code){
    const rule=data.purses[p.id];
    if(code==='farmerMinor')return '一次性来访只卖营养果，没有收购预算。常规买卖才会收种子。';
    if(p.id==='visit-iceMiner')return '冰矿工只开放你向他买货的方向。虽然设置了 65–75 ¢ 的预算，不能用这笔钱来出售你的货。';
    if(code==='lowerLevelChemistBarter')return '这是以物易物分支，没有启用现金收购预算。普通买卖的化学家初始预算为 75 ¢。';
    if(p.id==='jackson'){
      if(code&&code!=='inventor')return '扩建推销和两次教学只卖不收，不启用收购预算。';
      return '只算常规买卖。'+(day==null?'初始为 50 ¢ 加内部天数的两倍':'第 '+day+' 天未投资的初始预算为 '+number(50+day*2)+' ¢')+
        '。投资 I 再加 100 ¢，两级合计加 300 ¢，吸引力等另算。';
    }
    if(rule?.limits){
      const [a,b]=W.initialCash(p.id,day??0);
      const plus=rule.daily&&day==null?'，再加内部天数'+(rule.divisor>1?'整除 '+rule.divisor:rule.per>1?' × '+rule.per:''):'';
      return rule.label+'，'+(day!=null&&rule.daily?'内部第 '+day+' 天，':'')+'初始预算 '+number(a)+(a===b?'':'–'+number(b))+' ¢'+plus+'。'+
        (rule.code==='lowerLevelChemist'?'只算现金买卖，不含以物易物。':'')+'创建时的加成和已成交的收支另算。';
    }
    if(p.id==='stock-CreateJunker'){
      if(code==='junker2')return '仅出售分支不启用收购预算。另一个买卖分支单独核算。';
      const range=day==null?'50–75 ¢ 加内部天数':'内部第 '+day+' 天为 '+(50+day)+'–'+(75+day)+' ¢';
      return '买卖分支初始预算 '+range+'，跳过常规预算加成。仅出售分支不启用收购预算。';
    }
    if(!p.buyer&&!p.market)return;
    const b=data.water.buyers[p.buyer],m=p.market;
    const [low,high]=b?W.budget(p.buyer,day||0):W.marketBudget(p.id,day||0);
    const base=(low===high?number(low):number(low)+'–'+number(high))+' ¢';
    const div=b?.days||m?.divide,per=b?(b.days?1:0):m.perDay;
    const plus=!per?'':' ＋ 内部天数'+(div>1?'整除 '+div:per>1?' × '+per:'');
    return (day!=null?'内部第 '+day+' 天，':'')+'初始预算 '+base+(day==null?plus:'')+'。'+
      (high===0?'这项记录的预算为零。':'已成交会消耗预算，实际能出的金额还要看剩余预算。');
  }
  function demand(p){
    if(p.buyer){
      const b=data.water.buyers[p.buyer];
      const water=b.grades.map(n=>data.water.bands[n].name);
      return (water.length?'普通容器里的水收'+water.join('、')+'。':'没有普通容器水的验收档位。')+
        (b.ration?'收':'没有单独分支收')+'水配给包和好运水，'+(b.spring?'收':'没有单独分支收')+'瓶装泉水。'+W.tradeNote(p.id);
    }
    const checkout=W.saleById.get(p.id);
    if(checkout&&!p.market){
      const r=checkout.rule;
      const fixed=data.purses[p.id]?.limits;
      const cash=fixed&&fixed[0]===fixed[1]&&!data.purses[p.id].daily?'初始预算 '+fixed[0]+' ¢。':'';
      return checkout.name+'，收'+r.route+'。'+cash+'按初始状态，有 '+checkout.inventory.size+' 件通过基础验货。'+W.tradeNote(p.id)+
        (r.refusal?'另有 '+r.conditional.length+' 件可能因当次拒收违禁品被挡住。':'')+'装入内容物或改变状态后要重新检查。';
    }
    if(p.market){
      const m=p.market;
      return '这条收购记录看'+p.route+'。'+(m.blocked?'额外排除'+m.blocked+'。':'')+p.summary+
        W.tradeNote(p.id)+'实际交易还看物品状态、内容物与剩余预算。';
    }
  }
  function looks(p,selected){
    const a=p.appearance;
    if(a.mode==='沿用成交记录')return '沿用原交易的人像。要对照上次的成交记录，不能用一种固定长相判断。';
    if(a.mode==='剧情变化')return '这里显示初遇形象。详情中可展开 '+a.groups.length+' 种剧情外观，后续随剧情和选择变化。';
    if(a.mode==='分段外观')return '不同阶段会重新选取外观。请展开人物详情，逐段看名称与候选。';
    const group=selected&&a.groups.find(g=>g.codes.includes(selected.code))||a.groups[0];
    const n=data.portraitPools[group.pool].length;
    if(a.mode==='柜台汇总'&&!selected&&a.example)return n===1?'这些来访编号共用同一个固定形象，货单与交易条件请按分支看。':'这些来访编号共用 '+n+' 种候选。这里只展示其中一种，实际来访可能换人像。';
    if(a.mode==='柜台汇总'&&!selected)return '这里按柜台汇总多个来访编号。详情中按每个分支列出外观和随身物品，不能把整组认成同一个人。';
    return (group.fallback||a.fallback?'指定图片不可用，游戏会另选回退外观。':'')+
      (n>1?group.label+'有 '+n+' 种候选。实际来访可能换人像，结合对话和交易需求辨认。':'这一分支的基础外观固定。其他来访也可能共用相同形象。')+
      (a.aug?'改造人事件可能改变实际形象，详情中有额外候选。':'');
  }
  function answer(p,kind='about',day,code){
    const a=p.appearance,part=details(p,code);
    const route=p.offers?.[code||a.codes.length===1&&a.codes[0]];
    const saleOnly=p.id==='jackson'&&code&&code!=='inventor'||code==='farmerMinor';
    const base=byName.get(norm(p.name))?.length>1?personLabel(p):p.name;
    const heading=base+(part?.label&&!base.includes(part.label)?' · '+part.label:'');
    const common={type:'visitor',subject:'person:'+p.id,question:heading+' · '+headings[kind],
      visitor:{id:p.id,kind,code},prompts:prompts(p,kind),people:[p.id],items:[],refs:p.refs,
      stockViews:p.stockViews,stockForms:p.stockForms,stockState:p.stockState,filledWater:p.filledWater,topics:unique([...(p.topics||[]),...corresponding(data.articles,'people',p.id)]),
      related:corresponding(data.faq,'people',p.id)};
    const notes=[];
    let result;
    const one=p.oneTime?.includes(code)?code:!code&&a.codes.length===1?p.oneTime?.[0]:null;
    const limit=code&&p.routeChecks?.[code];
    if(p.id==='estimates'&&code==='scavAppraisal'&&['goods','arrival'].includes(kind)){
      result=L.answers.get('board-first-job').answer;common.lab='boardVisits';common.items=['hand'];common.topics=['board-visits'];
    }else if(p.id==='appraisers'&&!code&&['arrival','goods'].includes(kind)){
      result=kind==='arrival'?L.answers.get('join').answer:L.answers.get('board-kit').answer;
      if(kind==='goods')common.items=data.boardVisits.goods;
      notes.push(L.answers.get('board-return').answer,'晋级只换证和检查新项目对应的指南，按晋级分支另算。');
      common.lab='boardVisits';common.topics=['board-visits','promotion'];
    }else if(p.id==='visit-lou'&&(!code||code==='wanted5')&&kind==='arrival'){
      result=p.visitNotes[0];notes.push(...p.visitNotes.slice(1));common.lab='louFirst';
      common.prefill=day>=38?{day}:{};common.topics=['lou-first'];
    }else if(p.id==='visit-mentor'&&code==='mentor_permit'&&['goods','arrival'].includes(kind)){
      result=L.answers.get('permit-mentor').answer;common.lab='businessPermit';common.prefill={day:24};common.topics=['business-permit'];
    }else if(p.id==='visit-loan_shark'&&!route&&['arrival','goods','money'].includes(kind)){
      const intro=code==='loan_shark',offer=code==='loan_shark2';
      result=intro?p.visitNotes[0]:offer?p.visitNotes[1]:kind==='goods'?p.visitNotes[2]:p.summary;
      if(kind==='goods'&&!code)common.items=['deed'];
      if(!code)notes.push(...p.visitNotes.filter(n=>n!==result));
      if((offer||intro)&&kind==='goods')notes.push('这次不交房契。');
      common.lab='propertyVisits';common.prefill={phase:intro?0:1,...(day?{day}:{})};
    }else if(p.id==='visit-landlord'&&!route&&['arrival','goods'].includes(kind)){
      result=code==='landlord'?p.visitNotes[0]:p.summary;
      if(!code&&kind==='goods')common.items=unique(Object.values(p.offers).flatMap(r=>Object.keys(r.lines)));
    }else if(p.id==='visit-wild'&&!route&&['arrival','goods'].includes(kind)){
      const other={insuranceIntroduction:0,wild_upgrade_reminder:1,wild_bailout:2};
      result=code&&Object.hasOwn(other,code)?p.visitNotes[other[code]]:kind==='goods'?'乔·王尔德的名片有三次剧情发放机会。跳过序章时直接尝试放入档案箱。':p.summary;
      if(!code&&kind==='goods')common.items=['joe_card'];
      if(code&&kind==='goods')notes.push('这一分支不送名片。');
      if(code==='wild_bailout'||code==='wild_upgrade_reminder'){
        common.lab=code==='wild_bailout'?'wildHelp':'wildVisits';
        if(code==='wild_upgrade_reminder')common.prefill={before:5};
      }
    }else if(p.id==='visit-shadyCustomerInformation'&&['arrival','goods','money','buy'].includes(kind)){
      result=kind==='arrival'?p.summary:kind==='buy'?'只卖消息，不向玩家收购商品。':'一条情报 50 ¢。听完介绍才能付款，成交后收到一张情报纸条。';
      notes.push(...p.visitNotes);
      if(kind!=='buy'){
        common.lab='information';common.prefill=day!=null?{day}:{};
        if(kind!=='arrival')common.items=['slip'];
      }
    }else if(p.followup&&['arrival','goods','money','buy'].includes(kind)){
      const buyer=p.followup==='buyer';
      const note=p.visitNotes;
      if(kind==='arrival')result=p.summary;
      else if(!buyer)result=kind==='money'?note[0]:'这次来访只谈上笔交易的退款与补偿，不进行买卖。';
      else if(kind==='money')result=note[0];
      else if(kind==='buy')result=note[1];
      else result='这次回来买货，不向你出售上次的商品。';
      if(kind==='money'||buyer&&kind==='buy'){
        common.lab='saleFollowup';common.prefill={branch:p.followup,...(day!=null?{day}:{})};
      }
      notes.push(...note);
    }else if(kind==='arrival'&&limit){
      result='常规来访入口待核。'+data.visitLimits[limit].text;
      notes.push('这里只指 '+code+' 这一分支。');
    }else if(kind==='arrival'&&one){
      const guest=data.minorVisits[one];
      result='属于一次性特殊名单，最早从内部第 11 天开始抽。跳过序章时从第 3 天开始。无尽模式不抽。';
      notes.push('首批连续 5 天各抽一位，之后依次降到 50%、25%、10%。每次从剩余位置中等概率抽取。','这个位置抽走后不再回到这张名单。');
      common.face=guest.face;common.lab='minorVisits';common.prefill={guest:one,day:11};
      common.visitor.code=one;
    }else if(route&&['goods','arrival'].includes(kind)){
      common.question=route.title+' · '+headings[kind];
      result=kind==='arrival'?route.when:route.offer;
      notes.push(kind==='arrival'?route.offer:route.when,route.gate);
      if(route.settlement){
        common.lab=route.lab;common.topics=[route.topic];common.prefill=route.lab==='boardVisits'?{postponed:code==='appraisalBoardIntro2'?1:0}:{...(code==='loan_shark_collect'?{ownership:1}:{}),...(day?{day}:{})};
      }
      if(kind==='goods'){
        common.items=Object.keys(route.lines);
        if(route.emptyBuyer)common.filledWater=[];
        if(route.lab){
          common.lab=route.lab;common.topics=[route.topic];common.prefill=common.prefill||(code==='brokenMachineIntro'?{level:1,model:data.junker.machines[0]}:route.stage?{stage:route.stage}:{});
          common.related=common.related.filter(k=>L.answers.get(k).topics.includes(route.topic));
        }
        if(route.isMinor){
          common.face=data.minorVisits[one].face;common.visitor.code=one;
          common.topics=route.discount?['minor-goods','minor-visits']:['minor-visits'];
          if(route.discount){common.lab='minorBill';common.prefill={guest:one};}
          common.related=common.related.filter(k=>data.faq.find(q=>q.id===k).items.some(id=>common.items.includes(id)));
        }
        if(code==='thief')notes.push('这张货单只适用于普通小偷。灯牌来客和证物库失窃事件另算。');
      }
      if(a.mode==='柜台汇总'){
        const g=a.groups.find(g=>g.codes.includes(code));
        if(g)common.face=data.minorVisits[one]?.face||g.example||data.portraitPools[g.pool][0];
      }
    }else if(kind==='code'){
      result=part?'来访编号为 '+code+(part.label?'，对应'+part.label:'')+'。':
        (a.codes.length===1?'来访编号为 '+a.codes[0]+'。':'合计 '+a.codes.length+' 个来访编号。点开人物详情可按阶段或柜台分支区分。');
      if(a.codes.length>1&&!part)notes.push(a.codes.join('、'));
    }else if(kind==='face'){
      result=looks(p,part);
      if(a.mode==='柜台汇总'&&part){
        const g=a.groups.find(g=>g.codes.includes(code));
        if(g)common.face=data.minorVisits[one]?.face||data.clientPools.entries.find(r=>r.code===code)?.face||g.example||a.example||data.portraitPools[g.pool][0];
      }
    }else if(kind==='money'){
      result=budget(p,day,code);
      if(result&&!saleOnly&&data.purses[p.id]&&!['junker2','lowerLevelChemistBarter'].includes(code)){
        common.face=W.routeFace(p.id);
        const prefill={client:p.id,attraction:250};
        if(day!=null)prefill.day=day;
        Object.assign(common,{lab:'budget',prefill,flow:{lab:'budget',...prefill}});
        if(data.purses[p.id].credit)notes.push('你向这位顾客买货时，每笔实际付款的 '+data.purses[p.id].credit+'% 去掉小数后补入预算。');
      }
      if(!result&&p.id==='visit-foreman')result=p.summary;
      if(!result&&p.id==='visit-wanted8')result=p.visitNotes[0];
      if(!result){result='这条记录没有核实到可单独套用的预算。柜台商品的标价和交易金额不能代替来客预算。';common.type='unknown';}
    }else if(kind==='buy'){
      if(p.eventStock==='ice')result='只能向他买优质水，冰矿工不收购你的货。记录里的预算不能打开收购方向。';
      else if(p.id==='jackson')result=saleOnly?'这个分支只卖不收。':demand(p);
      else if(code==='farmerMinor')result='一次性来访只卖 8 个营养果，不收种子。常规买卖才收种子。';
      else if(p.farmStock)result=p.name+'这条来访只卖货，不收购你的物品。';
      else if(p.eventStock==='clinic')result='诊所志愿者只带来免费赠品，不收购你的货，也不能议价。';
      else if(code==='lowerLevelChemistBarter')result='只按以物易物的要求交换，不能套用现金买卖分支的验货条件。';
      else if(code==='junker2')result='这一位废料客只带货，不收购你的货。另一条买卖分支有独立的收购表。';
      else result=demand(p);
      if(result){
        if(code!=='farmerMinor')notes.push(budget(p,day,code));
        const checkout=W.tradeById.get(p.id);
        if(checkout&&!saleOnly&&!['lowerLevelChemistBarter','junker2'].includes(code)){
          common.face=W.routeFace(p.id);
          common.lab='market';
          common.prefill={who:p.id,item:checkout.example,grade:checkout.grade??-1,...(day!=null?{day}:{})};
          if(!checkout.water&&checkout.inventory.size<=8)Object.assign(common,{items:[...checkout.inventory],stockViews:{},filledWater:[]});
        }
      }
      else if(p.id==='visit-foreman')result=p.summary;
      else{
        common.type='unknown';
        result=canteen(p)?'这张柜台清单列的是来客带到台上的物品，不能据此判断对方愿意收什么。':'没有核实到这位来客独立的收购清单。';
        notes.push(p.summary);
      }
    }else if(kind==='goods'){
      if(/武器|枪械|弹药/.test(p.name))return {...common,type:'unknown',answer:'这里只提供来访资料。'};
      if(p.id==='jackson'){
        common.items=part?.items||[];
        common.stockViews={};
        result=code==='inventorStorage'?'重查日期和件数后尝试摆出这两种扩建，可能只有一种或都没有。':
          code==='inventorIntro'?'首次介绍会把一台熔炉摆到柜台中间。成交对话后另有交付，不能都当成出售的商品。':
          code==='inventorModuleIntro'?'教学时会尝试摆出性能、效率和质量模组各一件。只卖不收。':
          code==='inventor'?'常规买卖带的是普通清单，扩建推销、模组教学和夜间特别供货不在这批里。':p.summary;
        if(!part||code==='inventor'){
          notes.push('常规来访会查机器、模组和磁带等，部分商品还看解锁、持有状态和随机抽取。亲自到店的常规清单另有背包。');
          common.lab='jacksonStock';common.prefill={model:'system_module_quality'};
          common.topics=['jackson-stock','jackson-visit','jackson-night','backpacks','tape-stock'];
        }
      }else if(p.delivery){
        const free=p.id===data.delivery[p.delivery].free;
        result=p.summary;
        common.items=p.items;
        common.lab='delivery';common.prefill={supplier:p.delivery,tier:free?2:0};
        common.topics=['delivery','phone'];
        notes.push(...a.notes);
      }else if(p.buyer&&p.brought?.length){
        common.items=p.brought;
        result='这位水客会尝试把空容器放到柜台。装水后的验货条件另算。';
        common.filledWater=[];
      }else if(p.farmStock){
        common.items=p.items;
        result=p.summary;
        notes.push(p.farmStock.kind==='fish'?'两种鳗鱼都是幼鱼，鲟鱼都是雌性亚成体。':'老鼠图示为中等体重雄性的一例，雌雄与体重都会改变外观。',...a.notes);
      }else if(p.eventStock){
        common.items=p.items;
        result=p.summary;
        notes.push(...p.visitNotes);
      }else if(canteen(p)||p.supplier){
        if(a.stock&&!part?.items)result=p.summary+'请按来访编号在详情中查看对应货物。';
        else{
          common.items=part?.items||p.items;
          result=(part?.label?part.label+'这条柜台记录':p.name+'的柜台记录')+'涉及 '+common.items.length+' 种物品。可能包含来客自带、交付或出售的商品，不保证当次全部上架。';
          if(p.id==='stock-CreateWaterSeller')result=p.summary;
        }
        if(p.id===data.weeklyStock.person){
          result=p.summary;
          common.items=p.items;
          notes.push('大号瓶装满基础水。水罐随水资源交易解锁，微型瓶和 50 毫升量筒随下层区化学家解锁。','主对话结束后，如有“库存页码”，可以翻页查货。');
        }
        if(!a.stock)notes.push(...a.notes);
        if(window.PSL.tapeCounter(p.id))notes.push('磁带　'+window.PSL.tapeCounter(p.id));
      }else if(p.kind==='商人'||p.id==='visit-georgio'){
        result=p.summary;notes.push(...p.visitNotes||[]);
      }else{
        common.type='unknown';result='这条资料没有单独核实到货单。不能把验收清单或任务物品当作出售库存。';
      }
    }else{
      result=kind==='arrival'?arrival(p):p.summary;
      if(p.id==='jackson'&&kind==='arrival'){
        result=code==='inventorIntro'?'启用序章来客时，内部第 6 天安排熔炉介绍。':
          code==='inventorModuleIntro'?'已介绍博士、尚未介绍模组，而且持有带标准机器标记的设备时，会安排模组教学。':
          code==='inventorStorage'?L.topics.get('jackson-visit').sections[1].blocks[0]:
          '没有「狗嫌人厌」时，内部第 12 天起每隔 7 天优先常规来访。启用序章来客时，第 8、12 天另有安排。其他日子按现金、已有件数和冷却检查扩建。';
        if(!code||['inventor','inventorStorage'].includes(code)){
          common.lab='jacksonVisit';common.prefill={day:day??30};
        }
      }
      if(kind==='arrival'&&part?.label)notes.push('当前编号关联“'+part.label+'”。日期按这位人物的整条来访线说明，不能把所有阶段都当成本次来访。');
      if(kind==='arrival'&&p.market&&!a.visit&&!p.pendingVisit)notes.push('能通过验货不代表能按指定日期遇到这位买家。');
      if(kind==='arrival'&&p.kind!=='委托与剧情'&&!(p.id==='jackson'&&part))notes.push(...a.notes);
      if(kind==='about'&&a.visit)notes.push(a.visit);
      if(part?.label&&kind==='about')notes.push('来访编号 '+code+'，对应'+part.label+'。');
      if(kind==='arrival'&&p.visitNotes?.length)notes.push(...p.visitNotes);
    }
    if(!route&&!code&&!one&&p.offers&&p.referral!=='farmer_standard'&&['goods','arrival'].includes(kind)){
      const branches=Object.values(p.offers).sort((a,b)=>(a.offset||0)-(b.offset||0));
      if(p.id==='visit-georgio'){
        common.lab='storyDates';common.prefill={line:'georgio',start:data.stories.starts.georgio};
        if(kind==='goods'){
          common.items=unique(branches.flatMap(r=>Object.keys(r.lines)));
          result='按默认剧情起始日第 '+data.stories.starts.georgio+' 天列出这 '+branches.length+' 次放货。无尽模式跳过。';
        }
      }
      for(const branch of branches)notes.push((branch.line?'第 '+(data.stories.starts[branch.line]+branch.offset)+' 天 · ':'')+branch.title+'，'+(kind==='goods'?branch.offer:branch.when));
    }
    if(kind==='arrival'&&!code&&p.oneTime?.length&&!one&&p.referral!=='farmer_standard')notes.push('同名中还有一次性特殊来访。'+p.oneTime.map(k=>data.minorVisits[k].label).join('、')+'。');
    if(kind==='about'&&code&&route){
      common.question=route.title;
      result=route.when;
      notes.length=0;notes.push(route.offer,route.gate);
      const branch=a.groups.find(g=>g.codes.includes(code));
      if(branch)common.face=data.minorVisits[one]?.face||branch.example||(data.portraitPools[branch.pool].includes(a.example)?a.example:data.portraitPools[branch.pool][0]);
    }
    if(kind==='arrival'&&p.referral&&!one&&(!code||code===p.referral)){
      const key=p.referral;
      const note='卖家推荐每次抽到这位占 '+data.sellerReferrals[key].slots+'/401。跳过序章的第 1 天另抽一次。';
      if(key==='farmer_standard'){
        result=p.offers[key].when;
        if(!code)notes.unshift('一次性特殊来访另算，保留序章最早从第 11 天开始抽，跳过序章则为第 3 天。');
      }else if(p.offers?.[key]?.lab){
        result=p.offers[key].when;
        if(!code&&p.appearance.codes.length>1)notes.unshift('这里只算常规买卖分支。');
      }else notes.unshift(note);
      common.lab='sellerReferral';common.prefill={seller:key,rolls:1};
    }
    if(kind==='goods'&&p.referral==='farmer_standard'&&!one&&(!code||code===p.referral)){
      result=p.offers.farmer_standard.offer;
      if(!code)result+=' 另有一次性特殊来访，卖 8 个营养果，整批优惠 25%。';
      common.lab='farmerLot';common.prefill={lot:0};
    }
    if(p.eventKey&&p.appearance.codes.length===1&&kind==='arrival'&&!p.referral){
      result=p.summary;
      if(!common.lab){common.lab='eventTraffic';common.prefill={event:p.eventKey};}
    }
    if(code&&a.groups.filter(g=>g.codes.includes(code)).length===1){
      const g=a.groups.find(g=>g.codes.includes(code));
      const pool=data.portraitPools[g.pool];
      if(!pool.includes(common.face))common.face=g.example||(pool.includes(a.example)?a.example:pool[0]);
      common.visitCode=code;
    }
    if(p.id==='eleanor'&&!code&&kind==='goods'){
      result='第三次和第五次卖货不攒钱。第六次以及后续拾荒卖货才计入 800 ¢。另有两次剧情回礼。';
      common.lab='eleanorBill';
    }
    if(p.id==='eleanor'&&!code&&kind==='arrival')common.lab='eleanorDays';
    if(route?.introDay){common.topics=['intro-stock'];common.related=common.related.filter(k=>data.faq.find(q=>q.id===k).items.some(id=>Object.hasOwn(route.lines,id)));}
    if(p.pendingVisit&&kind!=='arrival')notes.unshift('来访入口待核实，暂不作为常规来客推荐。');
    if(p.pendingCodes&&!p.pendingVisit&&(!code||p.pendingCodes.includes(code)))notes.push('下列编号的常规来访入口仍待核实。'+p.pendingCodes.join('、')+'。');
    if(kind==='arrival'&&canteen(p)&&a.also.length)common.people.push(...a.also);
    return {...common,answer:result,notes:unique(notes.filter(n=>n&&!result.includes(n)))};
  }
  function cashChoices(rows,day,pick){
    const ids=rows.map(p=>p.id);
    const hints=Object.fromEntries(rows.map(p=>{
      const route=data.purses[p.id];
      const [a,b]=W.initialCash(p.id,day||0);
      const m=p.market,mul=route.per||m?.perDay||1,div=route.divisor||m?.divide||data.water.buyers[p.buyer]?.days||1;
      const dayInfo=day!=null||!route.daily?'':' ＋ 天数'+(div>1?'整除 '+div:mul>1?' × '+mul:'');
      return [p.id,{label:W.purseLabel(p.id),face:W.routeFace(p.id),
        subtitle:'初始 '+number(a)+(a!==b?'–'+number(b):'')+' ¢'+dayInfo}];
    }));
    return {type:'branch',question:'查哪条收购预算？',answer:'这个称呼对应 '+ids.length+' 条已核对的收购分支。'+
      (day!=null?'下方按内部第 '+day+' 天列初始金额。':'金额随内部日变化的分支先列基础值。')+
      '选一条再看加成和收支，也可以直接说分支名。',visitors:ids,cashChoices:hints,
      pick:id=>ids.includes(id)?pick(id):undefined};
  }
  function followCashChoice(q,prior){
    const list=prior?.cashChoices;
    if(!list||typeof prior.pick!=='function')return;
    const key=norm(q).replace(/^(?:那|我想查|查|换成|选|就是|我说的是)/,'').replace(/(?:的那个|那个|那位|呢|吧|的)$/,'');
    if(key.length<2)return;
    const ids=Object.keys(list).filter(id=>{
      const row=data.purses[id];
      const aliases=[row.code,...personWords.get(id),list[id].label,people.get(id).route||'',
        ...(row.code==='miner'?['随机','随机买卖']:row.code==='minerMinor'?['特殊','特殊来访','一次性']:[]),
        ...(row.code==='spacerFoodStory'?['序章第一位','第一位']:row.code==='spacerFoodStory2'?['序章第二位','第二位']:[])];
      return aliases.some(s=>norm(s)===key)||norm(list[id].label).includes(key);
    });
    if(ids.length===1)return prior.pick(ids[0]);
  }
  function tradeTarget(text,prior,more){
    const word=terms.find(t=>t.length>=2&&text.includes(t));
    if(word){
      const rows=nameIndex(word);
      const code=word.endsWith('化学家以物易物')?'lowerLevelChemistBarter':byCode.get(word)||
        (rows.length===1&&rows[0].id==='visit-iceMiner'?'iceMiner':'');
      return {word,rows,code};
    }
    if(prior?.id&&people.has(prior.id)&&(more||/^(?:那|这位|他|她|这个|这笔|这位来客|这位顾客|收|会收|能收|买|还收|可以卖)/.test(text)||/收吗|卖给他|卖给她|会收吗/.test(text)))
      return {rows:[people.get(prior.id)],word:'',code:prior.code};
  }
  function tradeChoices(rows,pick,good){
    const choices=cashChoices(rows,null,pick);
    const item=good&&items.get(good.item);
    for(const {id} of rows){
      const r=W.saleById.get(id);
      const label=item?W.shopOffers({...good,who:id})[0].status:r?'收'+r.rule.route+(r.rule.variety?' · 要求不同款':''):'按水质验货';
      choices.cashChoices[id].subtitle=label;
    }
    choices.question=item?item.name+' · 找的是哪一位？':'哪条来访分支？';
    choices.answer='同名来客的收购条件不同。按对话或来访来源选择，也可以直接说分支名。';
    return choices;
  }
  function identify(text,prior,cnInt,trade){
    let t=norm(text).replace(/^(?:请问|想问下|请教一下|查一下|查查|我想知道|帮我查下|那位|那)/,'').replace(/(?:谢谢|啊|吗|嘛|呀|呢|吧)$/,'');
    const namedDate=[...offersByName].some(([name,k])=>(offerOwners.get(k)?.offers[k].introDay||/第[一二两三四五六七八九十0-9]+天/.test(name))&&t.includes(name));
    const date=!namedDate&&t.match(/(?:内部|现在|今天)?第?(\d+|[一二两三四五六七八九十百千零]+)天/);
    if(date)t=t.replace(date[0],'');
    if(t.startsWith('发明家'))t='下层区'+t;
    t=t.replace(/^(?:博士|杰克森(?:博士)?)(?=收|买|带|卖|来|预算|什么时候|是谁|长|哪天|几天|外观|头像|编号|$)/,'杰克逊博士');
    const clean=s=>s.replace(/^(?:[他她]们?|这位来客|这个人|这位顾客)?的?/,'');
    let match,rows,intent,code,day;
    for(const word of terms){
      const pos=t.indexOf(word);
      if(pos<0)continue;
      const rest=clean(t.slice(0,pos)+t.slice(pos+word.length));
      const k=classify(rest);
      if(!k)continue;
      if(pos>0&&!/^(?:为什么|为啥|怎么|多久|请问|怎么才能遇到|怎么遇到|如何遇到|触发|怎么找到|怎么解锁|卖什么给|怎样遇到|怎么触发|怎么让|预算|如何找到|有没有|如何让|能不能遇到|谁是)$/.test(t.slice(0,pos)))continue;
      match=word;rows=nameIndex(word);intent=k;code=word.endsWith('化学家以物易物')?'lowerLevelChemistBarter':byCode.get(word);
      break;
    }
    if(!match&&prior?.id&&people.has(prior.id)){
      intent=classify(clean(t));
      if(date&&!clean(t)&&prior.kind==='money')intent='money';
      if(!intent)return;
      code=prior.code;rows=[people.get(prior.id)];
    }
    if(!rows?.length)return;
    if(match==='工程师'&&(intent==='money'||intent==='buy'))return;
    if(date){
      if(intent!=='money')return;
      day=cnInt(date[1]);
      if(!Number.isInteger(day)||day<0||day>1000000||/[-−－.] *\d/.test(text))return {type:'clarify',question:'请核对内部天数',answer:'请用非负整数填写内部天数。'};
    }
    if(intent==='buy'&&!code&&rows.length>1){
      const options=rows.filter(p=>data.purses[p.id]&&(p.buyer||W.saleById.has(p.id)));
      if(options.length>1&&options.some(p=>W.saleById.has(p.id)&&!p.market))
        return tradeChoices(options,id=>answer(people.get(id),'buy'));
    }
    if(intent==='money'&&!code&&rows.length>1){
      const options=rows.filter(p=>data.purses[p.id]);
      if(options.length>1&&options.some(p=>data.purses[p.id].limits)){
        const choices=cashChoices(options,day,id=>answer(people.get(id),'money',day));
        // Preserve the ordinary-market reference, but show all matching roles together.
        if(trade&&options.some(p=>p.market&&norm(p.market.name)===match)){
          const reference=trade();
          if(reference?.id==='market-day')Object.assign(choices,{id:reference.id,people:choices.visitors,
            topics:unique(['budget',...reference.topics]),refs:unique([...L.topics.get('budget').refs,...reference.refs])});
        }
        return choices;
      }
    }
    if(match&&!code&&!profiles.has(match)&&rows.some(p=>p.market&&norm(p.market.name)===match)&&
       (intent==='money'||intent==='buy')&&trade){
      const offer=trade();
      if(offer&&['market-day','demand'].includes(offer.id)){
        if(rows.length===1&&offer.people.length===1&&rows[0].id===offer.people[0]){
          const r=answer(rows[0],intent,day);
          return {...r,id:offer.id,answer:intent==='money'&&day!=null?offer.answer:r.answer,
            notes:unique([...r.notes,...offer.notes]),refs:unique([...r.refs,...offer.refs])};
        }
        return {...offer,visitors:rows.map(p=>p.id),pick:id=>{
          const picked=rows.find(p=>p.id===id);
          if(picked)return answer(picked,intent,day);
        },notes:['上面只列普通收购分支。另有同名记录时可按实际需求选择。',...offer.notes]};
      }
    }
    if(rows.length>1&&intent!=='about'&&intent!=='code'){
      // Only collapse a duplicate when the actual creation path is shared, never on display name.
      rows=rows.filter(p=>!rows.some(q=>p!==q&&p.appearance.also.includes(q.id)&&
        (intent==='goods'?canteen(q)&&!canteen(p):canteen(p)&&!canteen(q))));
    }
    const pick=id=>{
      const p=rows.find(x=>x.id===id);
      if(p)return answer(p,intent,day,code);
    };
    if(rows.length===1)return pick(rows[0].id);
    return {type:'branch',question:'想查哪条来访记录？',answer:'这个称呼或编号对应多条记录。可按需求、来源或柜台分支选择。头像是这一分支的示例。',pick,
      visitors:rows.map(p=>p.id)};
  }
  // Require a storyline clue and the requested operation. The word “水” alone
  // must not turn a sales date into an estimate of what a water buyer accepts.
  function readValue(text,pattern,parse){
    const found=text.match(new RegExp(pattern));
    return found?parse(found[1]):undefined;
  }
  // Read modifiers next to each name. Two servings can have the same inventory ID.
  function portions(q,ids,focus,prev,scalar,cnInt){
    const text=q.replace(/[_()“”‘’「」《》【】·]/gu,''),tokens=[];
    const names=ids.flatMap(id=>L.words.get(id).map(name=>({id,name}))).filter(t=>t.name).sort((a,b)=>b.name.length-a.name.length);
    for(const {id,name} of names){
      for(let pos=text.indexOf(name);pos>=0;pos=text.indexOf(name,pos+name.length)){
        const end=pos+name.length;
        if(!tokens.some(t=>t.pos<end&&t.end>pos))tokens.push({id,pos,end});
      }
    }
    const units='(?:个|根|份|包|碗|块|杯|片|支|颗|条|瓶|盒|罐|枚|只|张|组|盘|株)';
    const state='(?:巨大|超大|特大|普通大小|小份|大份|中份|小号|大号|小型|大型|水培|没(?:有)?中和|未中和|中和前|中和后?|未受精|没(?:有)?受精|已?受精[前后]?|未授精|授精|的)*';
    if(!tokens.length&&focus)tokens.push({id:focus.id,pos:text.length,end:text.length,implicit:true});
    return tokens.sort((a,b)=>a.pos-b.pos).map(t=>{
      const before=text.slice(0,t.pos),after=text.slice(t.end);
      const prefix=before.match(new RegExp(state+'$'))[0],suffix=after.match(new RegExp('^'+state))[0];
      const mods=t.implicit?q:prefix+suffix;
      const id=t.id==='meal_cap'&&(/中和|小份|大份|小号|大号|巨大/.test(mods)||focus?.id==='dream_cap')?'dream_cap':t.id;
      const prior=id===focus?.id?focus.variant?.key:id===prev.food?prev.foodView:'base';
      const key=L.chooseForm(id,mods+(id!==t.id?'食用帽菇':''),prior);
      const forms=data.stories.mealForms[id],row=forms?.[key];
      const view=L.viewOf(id,key),valid=!!row||!forms;
      let n=readValue(before.slice(0,before.length-prefix.length),scalar+units+'?$',cnInt)??
        readValue(after.slice(suffix.length),'^(?:×|x|放|送|有)?'+scalar+units+'?',cnInt);
      if(t.implicit)n=readValue(q,scalar+units,cnInt);
      return {id,key,n,valid,view,per:forms?row?.kcal:data.stories.foods[id]};
    });
  }
  function storyQuestion(q,prior,{base,ask,has,cnInt,mentions,focus}){
    const {starts,foods}=data.stories;
    const who=W.plotRoutes;
    const old=prior?.story||{};
    const named=Object.keys(who).filter(k=>[who[k][0],...(k==='serpico'?['实习警员']:k==='smith'?['史密斯']:[])].some(w=>norm(q).includes(norm(w))));
    const line=named.length===1?named[0]:!named.length?Object.keys(who).find(k=>who[k][1]===prior?.id):'';
    const link=focus&&(foods[focus.id]||data.stories.rejected[focus.id])?focus.id:null;
    const foodIntent=/送饭|喂食|送餐|供餐|送吃|给他吃|代送|送多少|垃圾倾倒场|垃圾场|藏匿处|几晚|延长|截止|最后一晚|加一天|第几晚|送信|文件|结局|千卡/.test(q);
    const ser=named.includes('serpico')||line==='serpico'&&!named.length||has('serpico-favor')||
      /乔治奥/.test(q)&&/送信|送餐|代送|帮忙送|替我送|去不了|声望选项/.test(q)||
      /垃圾(?:倾倒)?场/.test(q)&&/送饭|送餐|代送|留食物/.test(q);
    const geo=line==='georgio'||/好运水/.test(q)&&!/开奖|彩票|幸运|过期|喝|保质期|买家|收购|谁收|价格|多少钱/.test(q);
    if(!ser&&!geo&&!['mentor','smith','lun','eleanor'].includes(line))return;
    const scalar='([+\\-]?\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百千]+)';
    const read=re=>readValue(q,re,cnInt);
    const startValue=read('(?:初遇|首次来访|第一次来|起始日|开始日|开线|首次见面)(?:在|是|改成|改为|为|从)?第?'+scalar+'天?')??
      read('第?'+scalar+'天(?:才|是|为|遇到|见到|首次见到)?(?:乔治奥|塞尔皮科|约翰[·]?史密斯|史密斯|埃莉诺|伦警官)?(?:初遇|首次来访|第一次来|开始|开线|首次见面)');
    const oldLine=prior?.id===who[line]?.[1]?old:{};
    const extra=read('(?:多了?|加了?|顺延了?|延长了?|额外|已延长|已延)(?:过)?'+scalar+'(?:晚|天|夜)')??
      read(scalar+'(?:个)?额外(?:晚上|晚|夜|天)');
    const preset=(id,person,initial,patch={})=>{
      const meta={id:person,kind:'arrival',story:{...initial,topic:id}};
      const output=base(id,{...patch,...(initial?{initial}:{}),visitor:meta});
      if(patch.items&&patch.items.length===1&&(Object.hasOwn(foods,patch.items[0])||patch.visual)&&!(patch.stockForms?.[patch.items[0]]?.length>1))output.subject='item:'+patch.items[0];
      else output.subject='person:'+person;
      return output;
    };
    if(line&&/第(?:\d+|[一二两三四五六七八九十百零]+)天/.test(q)&&
        !/借|还钱|热量|送|食物|开线|初遇|回来|文件|延期|延长|几天后|哪天|预算|好运水|贷款|声望|达标|千卡|角[色标]|电池/.test(q)){
      const day=read('第'+scalar+'天');
      if(day!=null&&/来|到店|做什么|出现|安排|教什么|登场|有什么|会遇到|说什么|^.{0,12}天$/.test(q)){
        if(line==='smith'&&oldLine.start==null)return ask('初遇是哪天？','请补充史密斯的实际初遇日。他的周回访按初遇日每隔 7 天检查。',[],['smith-week']);
        const start=oldLine.start??starts[line]??1;
        const r=W.storyDates({line,start,extra:oldLine.extra||0});
        const hit=r.rows.find(t=>t.day===day);
        const pick=r.rows.find(t=>t.day>day);
        if(line==='smith'&&day>r.rows.at(-1).day)return base('smith-week');
        const person=people.get(r.person);
        const brief=hit?'这条线当日有“'+hit.title+'”的安排。'+(hit.condition?hit.condition+'。':''):
          '已核实的固定日程里当天没有这项安排。'+(pick?'下一项是第 '+pick.day+' 天的“'+pick.title+'”。':'');
        return {...answer(person,'arrival'),question:r.name+' · 第 '+day+' 天',answer:brief,
          lab:'storyDates',initial:{line,start,extra:oldLine.extra||0},visitor:{id:r.person,kind:'arrival',story:{start,extra:oldLine.extra||0}},
          notes:['这里只看固定日期。条件来访、提醒或其他人物的剧情可能另有安排。'],topics:['story-dates'],refs:L.topics.get('story-dates').refs};
      }
    }
    if(line==='mentor'&&has('mentor-days')&&!/导师手册|笔记/.test(q))return base('mentor-days');
    if(line==='smith'&&(has('smith-week')||startValue!=null||/几天.*(?:再|回|来)|初遇.*(?:预算|多久|哪天|第几天)/.test(q))){
      if(startValue==null&&oldLine.start==null)return base('smith-week');
      const start=startValue??oldLine.start;
      const r=W.storyDates({line:'smith',start});
      return preset('smith-week',r.person,{line:'smith',start},{question:'约翰·史密斯下次什么时候检查回访？',
        answer:r.summary+'按下一次的内部天数，'+r.rows[1].condition+'。',
        notes:['实际要有初遇记录。已经举报或通缉状态为 1 时跳过周回访。显示的是周回访分支的初始金额。']});
    }
    if(geo&&!ser&&/借1\/[0-9]+|借一半|借四分之一|借出|收回多少|借钱|借给|借款|贷款|还款|还钱|借据|还多少|还几倍|什么时候还|连本带利|什么时候归还|付不起房租/.test(q)||
       line==='georgio'&&oldLine.topic==='georgio-pay'&&/^那?(?:改为|改成|按|借|换成|更正)?(?:一半|二分之一|四分之一|三分之一|\d+\/\d+|\d+%|现金|\d+(?:¢|块|呢|$))/.test(q)&&!/电池|机器|水质/.test(q)){
      const text=q.replace(/(\d)\|(?=\d{3}(?:¢|块|信用|$))/g,'$1');
      const cash=readValue(text,'(?:我有|身上有|现金|手里(?:有)?|手上(?:有)?|手头(?:有)?|本金|带着|持有)(?:为|有|是|剩|改成)?'+scalar,cnInt)??(oldLine.topic==='georgio-pay'?readValue(text,'^(?:换成|改成|改为|更正|那)?'+scalar+'(?:¢|块)?(?:呢)?$',cnInt):undefined)??oldLine.cash;
      const borrow=read('第?'+scalar+'天(?:我)?(?:借出|借给|借钱|借款|把钱借给)')??read('(?:借出日|借款日)(?:是|改成|为)?第?'+scalar+'天?');
      const start=startValue??oldLine.start??starts.georgio;
      const day=borrow??(startValue==null?oldLine.day:null)??(start+37);
      const share=/一半|二分之一|50%|1\/2(?!\d)|半数/.test(q)?50:/四分之一|25%|1\/4(?!\d)/.test(q)?25:oldLine.share;
      if(/三分|五分|全部|全借/.test(q)||[...q.matchAll(/\d+(?:\/\d+|%)/g)].some(([v])=>!['1/4','1/2','25%','50%'].includes(v)))
        return ask('请选择原版借款比例','原版的两项是现金整除 4 或整除 2。',[],['georgio-pay']);
      if(cash!=null&&share==null){
        const a=W.georgioLoan({day,cash,share:25}),b=W.georgioLoan({day,cash,share:50});
        return preset('georgio-pay','visit-georgio',{day,cash,share:25},{question:'两种借法分别能收到多少？',
          answer:'四分之一借出 '+number(a.amount)+' ¢，可收回 '+number(a.repay)+' ¢。一半借出 '+number(b.amount)+' ¢，可收回 '+number(b.repay)+' ¢。',
          notes:['收回数包含本金。下面的试算先选四分之一，可改为一半。整除为零时没有还款记录。']});
      }
      if(cash==null){
        if(share||/(?:多少|几块|几倍|利息)/.test(q)&&!/多少天/.test(q))
          return preset('georgio-pay','visit-georgio',{day,share:share||25},{type:'clarify',question:'借出前有多少现金？',blank:['cash'],
            answer:'还款额是实际借出额的 4 倍。请输入借出前现金和所选比例，借出额按整数除法计算。'});
        if(borrow==null&&startValue==null)return base('georgio-pay');
      }
      const r=W.georgioLoan({day,cash:cash??1003,share:share||25});
      return preset('georgio-pay','visit-georgio',{day,cash:cash??1003,share:share||25},{question:'乔治奥 · 第 '+day+' 天借出',
        answer:(cash==null?'':r.summary)+(r.amount?'提前检查最早第 '+r.early+' 天，常规检查最早第 '+r.normal+' 天。':''),
        notes:['提前检查要求房产未付清、到了房租或按揭日并且现金不足。常规检查要求当天不是房租日。都要仍有借款记录。'+(cash==null?'下方仅用示例金额演算。':'')]});
    }
    if(geo&&!ser&&(has('luck-sale')||/好运水.*(?:什么时候来|什么时候卖|在哪|哪里|怎么买|哪买|买到|怎么拿|怎么获得|从哪|哪天|几天后|上架|卖几|带几|出售)|(?:什么时候|哪天|几时|几天后|在哪|哪里|怎么获得|哪买|找谁|怎么买|怎么拿|谁卖|谁带).*好运水/.test(q)||
       /(?:卖|出售|介绍|赠送|白送|免费|送|摆).*好运水/.test(q)||startValue!=null&&/什么时候卖|哪天卖|日程/.test(q)&&!mentions(norm(q)).some(k=>k!=='liquid_luck'))&&!/喝|过期|幸运|谁收|卖给谁|收不收|彩票|开奖/.test(q)){
      const start=startValue??oldLine.start??starts.georgio;
      const r=W.storyDates({line:'georgio',start});
      return preset('luck-sale',r.person,{line:'georgio',start},{question:'乔治奥哪天卖好运水？',answer:'本线从第 '+start+' 天起算，第 '+r.days.intro+' 天介绍并送 1 瓶，第 '+r.days.sale+' 天尝试摆上 3 份出售，整批优惠 20%。两次相隔 5 天。'});
    }
    if(ser){
      const prev=prior?.id==='visit-serpico'||old.topic==='serpico-favor'?old:{};
      const start=startValue??prev.start??starts.serpico;
      const delay=extra??prev.extra??0;
      const {days}=W.storyDates({line:'serpico',start,extra:delay});
      const when={line:'serpico',start,extra:delay};
      if(/已经举报|举报了|已经上报|还没收到信|没收到信|没交信|一直没信/.test(q)&&!/(?:放哪|怎么喂)/.test(q))
        return preset('serpico-last','visit-serpico',when,{question:'先核对送信条件',answer:'举报后这条供餐路线会停止。没有触发送信对话也不能开始计入。按所选起始日，第 '+days.letter+' 天才安排乔治奥送信。'});
      if(has('serpico-favor')||/代送|帮忙送|替我送|去不了|付钱|下层区声望|花多少钱|多少钱能送|没钱送|(?:声望|现金).*送/.test(q)){
        const rep=read('(?:下层区)?声望(?:到|有|是|为|只有)?'+scalar)??read(scalar+'(?:点)?下层区声望');
        const cash=read('(?:现金|手里|身上|手头)(?:有|只剩|只有|是|为)?'+scalar)??read(scalar+'(?:¢|块钱|信用点)');
        if(rep==null&&cash==null)return base('serpico-favor');
        const v={method:cash==null?'favor':'cash',rep:rep??0,cash:cash??0,start};
        const options=[];
        if(cash!=null)options.push(W.foodRun(v).reason||'现金够付 150 ¢。');
        if(rep!=null)options.push(W.foodRun({...v,method:'favor'}).reason||'下层区声望已达到 40，可选帮忙。');
        return preset('serpico-favor','visit-georgio',v,{question:'乔治奥能帮忙送食物吗？',answer:options.join('')+'两项满足其一即可，完成代送直接记够 2,000 千卡。'});
      }
      if(has('serpico-return')||/文件|结局|警官.*(?:几天|回来|回访|哪天)|(?:吃够|吃饱|送够|达标|送完).*(?:来|回|几天|何时)/.test(q)){
        const after=/黑市/.test(q)?'选黑市不触发文件次日的两条消息。':/治安部/.test(q)?'治安部选项需要至少 50 点治安部声望。':'';
        return preset('serpico-return','visit-serpico',when,{question:'供餐达标后，哪些日期还要看选择？',
          answer:'未举报、已交信且热量达标时，第 '+days.officer+' 天检查警官回访，第 '+days.document+' 天安排文件选择，符合条件时第 '+days.end+' 天检查结局。'+after});
      }
      if(has('serpico-last')||/截止|延长|加一晚|还剩几晚|最后.*晚|送信|哪天去|能送几晚|送几天|多一晚|几天时间/.test(q)){
        return preset('serpico-last','visit-serpico',when,{question:'送餐窗口到哪一晚？',
          answer:'第 '+start+' 天开始这条线。第 '+days.letter+' 天安排送信，已延长 '+delay+' 晚时，最后可送到第 '+days.last+' 天晚上，第 '+days.due+' 天起结算。'});
      }
      if(!foodIntent&&!/食物|拉面|喂|送|饭要|多少饭|能量棒|(?:给|能给|可以给).*吃|几份|多少份|几碗|再加|加.*份|能用|够不够|算不算|吃够|还差|能算|能吃|够吗|藏在|放在|放哪/.test(q)&&!has('serpico-meal'))return;
      const day=read('(?:今晚|今天|现在|第|内部)第?'+scalar+'天')??Math.max(days.letter,prev.day||0);
      const explicit=mentions(norm(q)).filter(i=>i!=='handnote');
      const matching=explicit.filter(i=>foods[i]||data.stories.rejected[i]);
      const directMeal=/送(?!货|给谁)|喂|给他吃|供餐|垃圾(?:倾倒)?场|千卡|食物|饭要/.test(q);
      if(!named.length&&!matching.length&&!directMeal&&!foodIntent&&!/还差|吃够|藏进|放哪/.test(q))return;
      if(explicit.some(k=>!matching.includes(k))&&(directMeal||named.includes('serpico')))
        return ask('请分开核对食物','提到的物品里有未核实为有效餐食的种类。请选有食物分类和热量标签的食物。',[],['serpico-meal']);
      if(!explicit.length&&!link&&/受精|授精/.test(q)&&/鱼卵|受精卵|授精卵/.test(q)&&!/鲟/.test(q))
        return base('serpico-meal',{question:'罗非鱼卵能送吗？',answer:'已核到三种罗非鱼卵。未受精时每组计 60 千卡，受精后不计入。',items:[],lab:null,examples:[]});
      const implicit=!explicit.length&&/送|喂|算|这[件个种]|够吗|几份|换成|改成/.test(q);
      const current=link?focus:implicit&&prev.food&&/换成|改成|受精|中和|小份|大份|巨大/.test(q)?L.viewOf(prev.food,prev.foodView):null;
      const parts=portions(q,matching,implicit?current:null,prev,scalar,cnInt);
      if(parts.some(t=>!t.valid))return ask('请核对收成形态','没有核到这种大小或状态，请按图鉴里实际显示的形态选择。');
      if(parts.length>2)return ask('请分开核对食物','一次可核对两项。其他物品请按有效千卡合计填入。',[],['serpico-meal']);
      const stockForms={};
      for(const t of parts)if(data.stories.mealForms[t.id])stockForms[t.id]=unique([...(stockForms[t.id]||[]),t.key]);
      const include={items:unique(parts.map(t=>t.id)),stockForms,examples:[]};
      if(parts.length===1&&parts[0].view.variant)include.visual=parts[0].view;
      const reject=parts.filter(t=>!t.per);
      if(reject.length){
        const why=reject.map(t=>L.viewName(t.view)+(t.key==='fertilized'?'已移除食物分类':'初始状态'+data.stories.rejected[t.id])).join('，');
        const allowMix=reject.length===1&&parts.length===2&&data.stories.mealForms[reject[0].id]&&parts.every(t=>t.n!=null);
        if(!allowMix)return base('serpico-meal',{...include,question:'这些能算塞尔皮科的餐食吗？',answer:why+'，不计入。'+(parts.length>reject.length?'其他食物要分别核算。':''),
          lab:null,subject:parts.length===1?'item:'+parts[0].id:'question',notes:['要同时属于食物且有热量标签。以离开垃圾倾倒场时地面食物的实际状态为准。']});
      }
      const raw=q.replace(/(\d)\|(?=\d{3}(?:千卡|大卡|卡路里|kcal|$))/g,'$1');
      const recorded=readValue(raw,'(?:此前|之前|已经|累计|原来|上次|已有|已送|已交|已给|计入过)(?:有|计入|送了|送过|交了|送|吃了|吃够|放了|给了)?'+scalar+'(?:千卡|大卡|卡路里|kcal)',cnInt);
      const carry=!named.length&&/再|加|补|还差|还要|还需|那|改成|改为|够吗|这次/.test(raw);
      const already=recorded??(carry&&prev.already>0?prev.already:undefined);
      const energy=readValue(raw,'(?:这次|现在|今晚|本次|今天)?(?:再|又)?(?:放了|送了|放|送|交了|给了|加了|再给|能给)'+scalar+'(?:千卡|大卡|卡路里|kcal)',cnInt);
      const askRemaining=readValue(raw,scalar+'(?:千卡|大卡|卡路里|kcal)',cnInt);
      if(!parts.length&&/(?:藏匿处|藏在|藏进)/.test(q))
        return base('serpico-meal',{question:'藏匿处里的食物算不算？',answer:'不计入。就算先把食物放进普通容器，再把整个容器放进藏匿处，离开垃圾倾倒场时也会排除。',examples:[],lab:null});
      const again=readValue(raw,'(?:再送|再加|又送|这次送|这次放|再放|今晚送|再补)(?:了)?'+scalar+'(?:千卡|大卡|卡路里|kcal)',cnInt);
      if(already==null&&!parts.length&&energy==null&&askRemaining==null&&/(?:已经|已送|此前|之前|上次|送了?).*(?:[根碗块份包颗条]|[0-9])/.test(raw)&&!/送多少|几份|多少份/.test(raw))
        return ask('请补充食物名称','件数和千卡是两回事。请填食物名称与件数，或者夜间记录显示的累计千卡。',[],['serpico-meal']);
      if(already!=null&&!parts.length&&again==null){
        if(!Number.isInteger(already)||already<0||already>1e7)return ask('请核对已送热量','请填非负整数千卡。');
        const left=Math.max(0,2000-already);
        return preset('serpico-meal','visit-serpico',{start,day,extra:delay,already,units:0,more:0},{items:[],
          question:'塞尔皮科 · 已累计 '+number(already)+' 千卡',
          answer:left?'还差 '+number(left)+' 千卡。仅知道累计值，不能推出已经延长了几晚。':'已达标。后续安排还要按本局起始日和实际延长晚数核对。',
          notes:['已计入的热量不再当作本次新送。下方可填写本次要送的食物和数量。']});
      }
      if(parts.length===1&&!/藏匿|藏进|藏在/.test(q)){
        const {id:k,n,per,key,view}=parts[0];
        if(n==null&&(day<days.letter||day>=days.due))return preset('serpico-last','visit-serpico',when,{answer:day<days.letter?'第 '+days.letter+' 天才安排送信，还不能送餐。':'第 '+days.due+' 天起已经截止，不能再补交。'});
        if(n==null&&/几|多少|能算|算不算|能送|能吃|够吗|能用|可以|够不够|要.*份/.test(q)){
          const left=Math.max(0,2000-(already||0)),needed=Math.ceil(left/per);
          if(!Number.isInteger(left)||left>2000||left<0||already!=null&&already<0)return ask('请核对已送热量','请填写累计的非负整数千卡。');
          const ans=preset('serpico-meal','visit-serpico',{start,day,extra:delay,already:already||0,food:k,foodView:key,units:needed,more:0},
            {...include,question:L.viewName(view)+'能给塞尔皮科送几份？',
             answer:(key==='base'?'每份初始 ':'按所选形态，每份 ')+number(per)+' 千卡。'+(needed?'还需 '+number(left)+' 千卡，单用这种至少 '+needed+' 份，共 '+number(per*needed)+' 千卡。':'按这个数值已经够了，不用再送。'),
             notes:['按默认种子的收成或物品初始值计算。离开时放在垃圾倾倒场地面，藏匿处里的不计。']});
          return ans;
        }
      }
      if(parts.length||already!=null||energy!=null||askRemaining!=null&&!/要多少|需要|目标/.test(q)){
        const food=parts[0]?.id,other=parts[1]?.id;
        const units=food?parts[0].n:0,more=other?parts[1].n:0;
        if(units==null||more==null||food&&recorded!=null&&!/千卡|大卡|卡路里|kcal/.test(raw))return ask('每种放了多少份？','请分别写食物名和数量，例如“塞尔皮科送 2 份速食拉面加 1 根猫咪巧克力棒够吗”。',[],['serpico-meal']);
        if(recorded==null&&food&&/已经|已送|此前|之前|上次/.test(raw)){
          if(/再送|又送|再放|接着|还要送/.test(raw))return ask('此前共计多少千卡？','请填前几次夜间记录已累计的千卡，再写这一次的食物和件数。',[],['serpico-meal']);
          if(![units,more].every(n=>Number.isInteger(n)&&n>=0&&n<=10000))return ask('请核对件数','请输入非负整数件数。');
          const sum=parts.reduce((s,t)=>s+t.per*t.n,0);
          return preset('serpico-meal','visit-serpico',{start,day,extra:delay,already:sum,units:0,more:0},{...include,question:'按已经送到的食物核对热量',
            answer:'上述形态共 '+number(sum)+' 千卡。'+(sum<2000?'若已经全部计入，还差 '+number(2000-sum)+' 千卡。':'若已计入就够了。'),
            notes:['按已计入来算，不会据此再延长一晚。请用游戏夜间记录核对累计量和延长晚数。']});
        }
        const v={start,day,extra:delay,already:already??0,food:food||'cup_noodle',foodView:parts[0]?.key,units,other:other||'cat_bar',otherView:parts[1]?.key,more,
          kcal:recorded==null?energy??askRemaining??0:again??0,
          stashed:/藏匿处|藏在|藏进/.test(q)&&!/没藏|不在藏匿处/.test(q)};
        const r=W.foodRun(v);
        return preset('serpico-meal','visit-serpico',v,{...include,question:'塞尔皮科 · 这次够了吗？',answer:r.summary+(reject.length?L.viewName(reject[0].view)+'未计入。':''),
          notes:['按第 '+day+' 天、此前已计 '+v.already+' 千卡、已延长 '+delay+' 晚计算。截止日为第 '+r.days.due+' 天。','默认已交信、未举报、今天还没加过晚数。可改成你的实际条件。']});
      }
      return base('serpico-meal');
    }
  }
  function supplyReply(lab,v,base){
    if(lab==='waterOdds'){
      const r=W.waterOdds(v),tag=r.mark<0?'全部标签':data.water.bands[r.mark].name;
      const key=r.mark===2?'water-random-base':r.mark===1?'water-random-hq':'water-random';
      return base(key,{question:'随机装水 · '+tag+' · '+r.qty+' 件',answer:r.summary,
        initial:v,supply:{lab,...v},subject:'question',people:L.topics.get('water-odds').people,
        notes:['限水贩的装水货单、随机瓶装水拾荒客和灯牌公民前后两批随机瓶。固定加货与教学卖家另算。']});
    }
    const r=W.supplyPlan(v);
    const key=r.channel==='seller'?'water-seller-stock':r.code==='waterHishonestSellerScav'?'water-batch-mixed':
      r.channel==='lamp'&&!r.unlocked?'water-ghost':'water-lamp-days';
    const title=r.channel==='lesson'?'解锁后的教学卖家':(r.channel==='seller'?'水贩':'水灯牌')+' · 第 '+r.day+' 天';
    const premise=r.channel==='lesson'?'只看人脉购买后的卖家预约，水商开局不会另行预约这一对来客。':
      '按水资源交易'+(r.unlocked?'已解锁':'未解锁')+'计算。'+(r.channel==='lamp'?'有日期安排也要满足名额和来访条件。':'只算这位水贩已来访时的货单。');
    return base(key,{question:title,answer:r.summary,initial:v,supply:{lab,...v},subject:'question',
      people:[r.person],items:r.goods,filledWater:r.goods.filter(k=>items.get(k).waterVessel),
      notes:[premise],topics:['water-supply',...(r.random?['water-odds']:[]),...(r.channel==='lesson'?['water-kit','lesson-water']:[])],
      related:r.random?['water-random']:r.channel==='lesson'?['water-appointment']:['water-lamp'],lab});
  }
  function supplyQuestion(q,prior,{base,ask,cnInt,has}){
    const old=prior?.supply,byPerson=prior?.id&&W.waterProfile(prior.id);
    const lamp=/水(?:霓虹)?灯牌|水牌子|灯牌.*水贩|水的灯牌|灯牌.*(?:装水|水商|水资源交易|卖水|买水|带水)|sign_water/.test(q);
    const seller=/水贩|^waterseller(?!scav)/.test(q);
    const lesson=/(?:水.*教学|教学.*水|解锁.*水.*(?:卖家|两瓶)|storywatervendor)/.test(q);
    const random=/随机(?:瓶装水|瓶|装水|水)|随机.*(?:标签|标成|虚标|带水|假水)/.test(q);
    const named=lamp||seller||lesson||random;
    const follow=old&&!named&&/^(?:那|如果|改|换|再算|更正|没名额|有名额|名额满|没解锁|未解锁|已解锁|解锁后|标签|标成|写着|第|(?:现在|今天)|[0-9一二两三四五六七八九十])/.test(q);
    const locked=/没(?:有)?(?:解锁|开通|买)|未(?:开通|解锁)|锁着|没开水|解锁前/.test(q);
    const unlocked=/买过|已(?:经)?(?:解锁|开通)|解锁了|解锁后|开通后/.test(q);
    const timing=/水资源交易|水商解锁|解锁水商/.test(q);
    const scalar='([+\\-]?\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百千]+)';
    const read=re=>readValue(q,re,cnInt);
    const day=read('(?:第|今天|现在|改成|换成|内部|^|那)第?'+scalar+'天')??read('(?:水贩|灯牌)'+scalar+'天');
    if(/旧版|现实|退休|水培|水产养殖|收益|卖给谁|谁收|谁要|管道|直供|水龙头|配装|多少钱卖|卖多少钱|估价|值多少钱|中奖/.test(q))return;
    if(timing&&locked&&!seller&&!lamp&&/假水|虚标|幽灵水|水桶/.test(q))return base('water-ghost',{
      question:'没开通水资源交易，卖家会带什么？',
      answer:'普通水贩此时只带密封配给。有水灯牌时，灯牌候选是如实标注的拾荒客，75% 带标准配给，25% 带幽灵水。两条货单都不虚标，其他来客需分别核对。',
      people:['stock-CreateWaterSeller','visit-honestBadWaterSeller'],subject:'question',lab:null,notes:['只看这两条货单。灯牌仍要有名额并通过引客判定。']});
    if(timing&&/送.*灯牌|送.*水灯|送.*试纸|送.*滤水|送.*水罐/.test(q)&&!/开局/.test(q))return base('water-unlock');
    if(/水商开局|开局选.*水商/.test(q)&&/灯牌|人脉|重复送|预约|跳过序章/.test(q))
      return base('water-unlock',{question:'水商开局和人脉购买的物资一样吗？',answer:'水商完整开局直接取得水资源交易，只有跳过序章时另给水灯牌。开局有破旧的微型净水器和水瓶打印机，购买人脉的发货和两人预约不会再自动叠加。',items:['sign_water','portable_water_purifier','bottle_printer'],notes:['人脉购买时才走购买回调，开局直接设置解锁状态。'],topics:['starts','water-kit']});
    if(timing&&!seller&&!lamp&&!locked){
      if(has('water-appointment')||/教学|预约|卖家|买家|开门|两个人|谁来|来的是谁|遇到.*(?:公民|拾荒客)/.test(q))return base('water-appointment');
      if(has('water-unlock')||/送|给什么|得到什么|拿到什么|奖励|物资|仓库|后仓|赠品/.test(q))return base('water-unlock');
      if(has('water-network-price')||/多少钱|要花|费用|够吗|够不够|买得起/.test(q)){
        const favor=read('恩惠(?:有|还剩|只有)?'+scalar)??read(scalar+'(?:点)?恩惠')??0;
        const difficulty=/挑战/.test(q)?'challenge':/困难/.test(q)?'hard':/轻松/.test(q)?'cozy':'normal';
        if(/专家|跨行|定制|自定义/.test(q))return base('water-network-price');
        const v={from:0,to:1,favor,difficulty,pillar:q.includes('下层区传奇'),wild:q.includes('红人')?1:q.includes('眼中钉')?-1:0};
        const r=W.pipeCost(v);
        const cash=read('(?:现金|我有|身上)(?:还有|只有|有|剩)?'+scalar+'(?![0-9点恩])');
        if(cash!=null&&(!Number.isInteger(cash)||cash<0))return ask('请核对现金','请写持有的非负整数现金。');
        const extra=cash==null?'':cash>=r.cash?'这些钱够了，还余 '+number(cash-r.cash)+' ¢。':'还差 '+number(r.cash-cash)+' ¢。';
        return base('water-network-price',{initial:v,answer:'按'+data.processing.plumbing.difficulty[difficulty].mode+'计算，水资源交易标价 '+number(r.total)+' ¢，先扣 '+number(r.used)+' 点恩惠，还需现金 '+number(r.cash)+' ¢。'+extra,notes:['只算水资源交易，不含后续直供。默认没有跨行加价，未写明的修正可在下方调整。']});
      }
    }
    if(lamp&&/叠加|两块|几个灯牌|没吸引|没来|不来|没效果|没用|没反应|放哪|怎么摆|放几块|怎么放|(?:吸引|引来|招来|招到).*买水|卖水给谁|招买|卖给.*顾客/.test(q))return base('water-lamp');
    if(lamp&&/哪里|怎么得|获得|怎么拿|哪买|什么用|多少格|长什么|卖多少钱|价格/.test(q))return;
    if(lamp&&locked&&/幽灵水/.test(q)&&day==null)return base('water-ghost');
    const afterLabel=q.match(/(?:标签|标成|写着|标为|标的|标示|标注|写的|标着|标)(?:为|是|写着|的|成)?(纯水|优质水|基础水|幽灵水|铁锈水|沟渠水)/);
    const grade=data.water.bands.findIndex(b=>afterLabel?afterLabel[1]===b.name:q.includes(b.name));
    const qty=read(scalar+'(?:瓶|桶|个随机|只(?:标准|大号)?瓶|件)');
    const falseGoods=/真假|虚标|假货|假水|是假|概率|几率|几成|标错|真的假的|真货/.test(q);
    const previous=(old?.lab==='supplyPlan'?old:byPerson)||{};
    const nextOdds=old?.lab==='waterOdds'&&follow&&/^(?:那|如果|改成|换成|换|更正|现在|按|是|标签|写着|标成|标的?是|全是|都|瓶|桶|件|呢|吗|纯水|优质水|基础水|幽灵水|铁锈水|沟渠水|看标签|不看|[0-9一二两三四五六七八九十])+$/.test(q);
    const label=/标签|标着|标成|写着|标为|标的|标示|标注|写的|标(?:纯|基础|优质|幽灵|沟渠|铁锈)水/.test(q);
    const chancePool=random&&(falseGoods||label||grade>=0||qty!=null)||seller&&(label||grade===1||falseGoods&&!/水桶|大号|几瓶|整批|一批/.test(q))&&!locked;
    if((chancePool||nextOdds)&&!lesson&&!lamp&&day==null&&!/卖多少|价格|多少钱|收不收|哪里能|谁卖/.test(q)){
      if(!nextOdds&&!label&&grade>=0&&/实际|抽到|出现|装的|装着|会出/.test(q)){
        const rows=W.waterOdds().rows.filter(t=>t.actual===grade);
        const hits=rows.reduce((a,t)=>a+t.hits,0),name=data.water.bands[grade].name;
        return base('water-random',{question:'随机装水时，实际是'+name+'的机会多大？',
          answer:hits?'不看标签，实际装'+name+'的占 '+hits+'/81，约 '+(100*hits/81).toFixed(2)+'%。':'这张随机表没有实际装'+name+'的结果。',lab:null});
      }
      const mark=/不看|没看|全部标签/.test(q)?-1:grade>=0?grade:nextOdds?old.mark:-1;
      return supplyReply('waterOdds',{mark,qty:qty??(nextOdds?old.qty:1)},base);
    }
    const continuing=follow&&old?.lab==='supplyPlan'||byPerson&&!named;
    const change=continuing&&(!byPerson||day!=null||locked||unlocked||falseGoods)&&/^(?:那|如果|改成|换成|换|更正|现在|今天|内部|第|水资源交易|已经|已|没|未|有|解锁|开通|之后|后|之前|了|天|呢|吗|几瓶|有名额|名额满|没名额|带什么|会来谁|谁来|虚标|几率|概率|假水|[0-9一二两三四五六七八九十百零])+$/.test(q);
    if(!lamp&&!seller&&!lesson&&!change){
      if(/真假混装.*(?:来吗|遇到|什么时候|哪天)|拾荒客.*(?:假水|虚标).*哪天/.test(q))return base('water-lamp-days');
      return;
    }
    if(seller&&/会来吗|来不来|一定来|什么时候来|哪天来|会不会来|能来吗/.test(q))return base('water-seller-stock',{
      question:'普通水贩是固定日期来访吗？',answer:'普通水贩从常规客池中抽取，没有查到按这一天必来的安排。第 20、50 天是货单加量的门槛。',notes:['灯牌候选和解锁预约各自另算。'],lab:null});
    if(day!=null&&!change&&!/谁|卖|水桶|来|货|解锁|预约|水牌|灯牌|配给|几瓶|几包|带|概率|几率|虚标/.test(q))return;
    if(!change&&day==null){
      if(has('water-batch-mixed'))return base('water-batch-mixed');
      if(has('water-lamp-days'))return base('water-lamp-days');
      if(lamp&&(!/谁|哪位|带来|带什么|带啥|什么货|有谁|找谁|来访|什么时候|怎么买|有没有|几率|概率|水商|没解锁|未解锁|供货/.test(q)||has('water-lamp')))return;
      if(lamp&&!locked)return base('water-lamp-days');
      if(seller&&has('water-seller-stock')&&!locked&&!/(?:水桶|有桶|带桶)/.test(q))return base('water-seller-stock');
      if(seller&&!/(?:水桶|有桶|带桶)|配给|带几|几瓶|卖几|锁.*卖水|虚标|假水/.test(q))return;
      if(lesson&&!/带|卖|虚标|假水|真假/.test(q))return;
    }
    const channel=lamp?'lamp':seller?'seller':lesson?'lesson':previous.channel;
    if(!channel)return;
    const v={channel,day:day??(change?previous.day:undefined)??18,
      unlocked:locked?0:unlocked?1:change?previous.unlocked??1:1,
      eligible:/没名额|没有名额|名额.*满|没放|没展示/.test(q)?0:/有名额|有空位/.test(q)?1:change?previous.eligible??1:1};
    const reply=supplyReply('supplyPlan',v,base);
    if(day==null&&!change&&channel!=='lesson'){
      reply.question=channel==='seller'?'水贩 · 按解锁状态区分货物':'水灯牌 · 候选和货单';
      if(channel==='seller'&&/水桶|有桶|带桶/.test(q)){
        reply.answer=v.unlocked?'解锁水资源交易后，水贩每次放货有 33% 的机会多带一桶随机水。不随天数改变。未解锁时只带配给。':'未解锁时水贩只带密封配给，不带水桶。解锁后才有 33% 的机会多一桶。';
      }else if(channel==='seller')reply.answer='内部第 20 天和 50 天起各多一件。'+(v.unlocked?'解锁后固定带装水大瓶，另有独立加货。':'未解锁时只带 1–3 包标准配给，另有 5 次各 33% 的小包加货机会。');
      reply.notes.push('下面按第 '+v.day+' 天举例，请换成本局内部日。');
    }
    return reply;
  }
  function budgetAnswer(v,base){
    const r=W.purse(v),p=people.get(v.client);
    const notes=['只算创建加成和这里列出的收支。未填的百分比奖励按未启用计。议价和其他事件另算。'];
    if(r.client==='jackson')notes.unshift('只算博士常规买卖。扩建和教学只卖不收。');
    if(r.pending)notes.unshift('此分支的常规来访入口待核。');
    if(r.ignored)notes.push('设置预算时属于'+(r.route?.faction||'非上层区')+'，马屁精不生效。');
    if(r.partial)notes.push('顾客已付金额排除了部分较低的初始值，无法反推本次随机数。');
    return base(r.adjusted?'wallet':'wallet-junker',{question:r.name+' · 预算与余额',answer:r.summary+r.verdict,
      initial:v,face:W.routeFace(v.client),flow:{...v,lab:'budget'},subject:p?'person:'+p.id:'question',people:p?[p.id]:[],notes,items:[],
      refs:unique([...L.topics.get('budget').refs,...(p?.refs||[])]),topics:['budget','customer-flow'],
      related:['wallet-round','wallet-gap',...(r.credits?['wallet-credit']:[])]});
  }
  // A name alone is not enough to infer a budget. Only use a registered buyer branch or a supplied base.
  function budgetQuestion(q,prior,{base,ask,cnInt,has}){
    const old=prior?.flow?.lab==='budget'?prior.flow:null;
    const context=old?.client||prior?.id;
    const cash=/预算|钱包|购买力|钱够|没钱|够不够|够付|买得起|还剩多少|还能花|能花多少|补回|回补/.test(q);
    if(/退休商人|退休的商人/.test(q)&&cash&&!/普通商人/.test(q))return ask('指哪一位退休商人？','退休商人的周表不等于普通商人的收购预算。请写明来访称呼或编号。');
    if(has('wallet-chemist')&&/125|一百二十五|上限|第二个/.test(q)&&!/我付|付给|我买|吸引力|已花|收到/.test(q))return base('wallet-chemist');
    const swap=old&&q.match(/^(?:那|改成|换成|改为|换做)(.+?)(?:呢|吧|吗)?$/);
    const next=swap&&nameIndex(norm(swap[1])).some(p=>data.purses[p.id]);
    const jack=/杰克逊|杰克森|博士|inventor|jackson/.test(q)||context==='jackson';
    const investor=jack&&/投资/.test(q)?(/没(?:有)?投资|未投资|不投资|取消投资/.test(q)?0:/两级|二级|投资(?:到)?(?:ii|2|二|两)/.test(q)?2:/一级|投资(?:到)?(?:i|1|一)/.test(q)?1:undefined):undefined;
    const changed=next||investor!=null||jack&&cash&&/第.+天/.test(q)||/吸引力|担保|代言|马屁精|好评如潮|可靠供应商|我付|付给|给.+?付|付了|又付|再付|我向他买|我买了|已付|已花|花了|我收了|收到|想收|议价值|他付|顾客付|能付|够付/.test(q);
    if(cash&&/下层区化学家.*以物易物|化学家以物易物|lowerlevelchemistbarter|以物易物.*化学家/.test(q))
      return answer(people.get('stock-CreateLowerLevelChemist'),'money',null,'lowerLevelChemistBarter');
    if(cash&&/冰矿工|iceminer/.test(q))return answer(people.get('visit-iceMiner'),'money');
    if(/贷款|还款|借款|借钱|货款|房贷|还债|首付|热量|食物进度|刷卡|商店升级|升级费|上限多少天|我有多少|我的预算|砍价|打折|涨价|降价/.test(q))return;
    if(!cash&&!changed&&!(old&&/^(?:那|改成|换成|第|现在|其实)[零一二两三四五六七八九十百千第\d]+天/.test(q)))return;
    if(has('wallet-gap')&&!/\d/.test(q))return base('wallet-gap');
    if(has('wallet-round')&&!/\d/.test(q))return base('wallet-round');
    if(has('wallet-credit')&&!/\d/.test(q)&&!/预算多少|初始预算|有多少|预算是|带多少钱|能花|什么水|收.*水吗/.test(q)){
      if(/老拾荒客/.test(q))return base('wallet-credit',{question:'老拾荒客没钱怎么办？',subject:'person:buyer-OldScav1',people:['buyer-OldScav1'],
        answer:'老拾荒客初始预算为零。向他买货时，你每笔实际付款的一半去掉小数，分别补进他的预算。付 3 和 5 ¢ 只补 3 ¢。',
        notes:['仍需核对本次验货和实际成交。'],initial:{client:'buyer-OldScav1',paid:3,paid2:5,attraction:250}});
      return base('wallet-credit');
    }
    if(!changed&&!old&&!/预算[是为有]?[+\-]?\d|junker2|废料客/.test(q))return;
    if(/工资|求职|存档|商店价格|卖价|机器价格|状态价值|初始资金/.test(q))return;
    const token=String.raw`([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)`;
    const read=(prefix,suffix='')=>readValue(q,'(?:'+prefix+')(?:是|为|改成|变成|到|有|了|=)?'+token+suffix,cnInt);
    const day=read('第|^','天'),initial=read('(?:初始|基础|原始)?预算|本金');
    const att=read('吸引力');
    const spent=read('我收到|我收了|已收到|已经收了|已收|他付了|顾客付了|顾客已付|已经花了|他已花|已花|花了');
    const due=read('这次想收|想收|议价值|希望收取|要收|够付|能付|还要付');
    const sponsor=read('担保|代言')??read('','级(?:担保|代言)')??(/担保iii/.test(q)?3:/担保ii/.test(q)?2:/担保i/.test(q)?1:undefined);
    const invalid=/[-.]\d+天/.test(q);
    const s=norm(q.replace(/可靠供应商|好评如潮|王尔德的担保/g,'').replace(/杰克[逊森](?:博士)?|博士/g,'杰克逊博士'));
    const match=terms.find(k=>k.length>=2&&s.includes(k)&&nameIndex(k).some(p=>data.purses[p.id]));
    const named=terms.find(k=>k.length>=2&&s.includes(k));
    if(named&&cash&&(!match||named.length>match.length)&&!nameIndex(named).some(p=>data.purses[p.id])){
      if(!changed&&initial==null)return;
      return ask('没有核到这个分支的收购预算','先核对人物或柜台编号。只试算加成时，请单独输入未加成前的初始预算。');
    }
    const payText=match&&jack?q.replace(/杰克[逊森](?:博士)?|博士/,'他'):match?q.replace(match,'他'):q;
    const first=payText.match(new RegExp('(?:我付给[他她]|付给[他她]|给[他她]付|我付|我买了[他她]?|我向[他她]买|又付|再付)(?:了|是|为)?'+token));
    const payments=first?[cnInt(first[1])]:[];
    let tail=first?payText.slice(first.index+first[0].length):'';
    const more=new RegExp('^(?:元|块钱?|¢)?(?:再付|另付|又付|加上|和|以及|[|])(?:了|是|为)?'+token);
    while(payments.length<=3&&more.test(tail)){
      const transaction=tail.match(more);
      payments.push(cnInt(transaction[1]));
      tail=tail.slice(transaction[0].length);
    }
    const paid=payments[0];
    if(!cash&&!old&&!context&&!match)return;
    if(!cash&&!changed&&match)return;
    if(!cash&&match&&changed&&investor==null&&!/吸引力|担保|好评如潮|可靠供应商|马屁精|我付|花了|付给|给.+付|又付|再付|补回|回补|想收|够付|能付/.test(q)&&!next)return;
    const explicit=next||investor!=null||day!=null||att!=null||paid!=null||spent!=null||due!=null||sponsor!=null||initial!=null;
    if(!old&&!context&&!explicit){
      if(has('wallet-junker')&&!/junker2/.test(q))return base('wallet-junker');
      if(has('wallet-bonuses'))return base('wallet-bonuses');
      if(has('wallet-credit'))return base('wallet-credit');
      return;
    }
    if(!cash&&!match&&!/^(?:那|改成|换成|如果|再|又付|我又付|还有|有|加上|去掉|没有|开了|现在|第|已[经付花收]|花了|顾客[已付]|其实|吸引力|不|他[付已]|我[收付买]|担保|代言|马屁精|好评如潮|可靠供应商|想收|够付|能付|还剩多少)/.test(q))return;
    if(!cash&&!explicit&&!/马屁精|好评如潮|可靠供应商|担保|代言/.test(q))return;
    if(!cash&&/来客|来几位|普通顾客|展示柜|日程|灯牌|电池|打工|送餐|出门|水贩|自动售|装修|投影|垃圾|多少人|名额/.test(q))return;
    if(invalid||day!=null&&(!Number.isInteger(day)||day<0||day>1000000))return ask('请核对内部日','按整数天数试算。');
    if(/junker2|废料客.*(?:只出售|仅出售|只卖货)/.test(q))return base('wallet-junker',{question:'废料客 · 仅出售',answer:'这个编号只出售，没有启用收购预算。请与另一个买卖分支分开。',lab:null});
    if(payments.length>3||/^(?:元|块钱?|¢)?(?:和|[|]|再付|又付)(?:了)?[+\-\d零一二两三四五六七八九十百千]/.test(tail)||
       /已花|花了|已付|收了/.test(q)&&/各付|先后|两笔|[|]/.test(q)&&!first)
      return ask('请按每笔实际金额分别填','一次可核算三笔付款。已从顾客处收到的钱另填总额。',[],['wallet-credit']);
    if(/我付|我买|我向他买|付给|给.+付/.test(q)&&paid==null)
      return ask('实际付了多少？','请写明来客和你付给对方的实际金额。两笔可写成“我付了 3 和 5”。',[],['wallet-credit']);
    if(initial!=null&&match)return ask('请选一种初始金额','已知抽到的金额时用自填预算。按人物查区间时只写来访分支和内部日。');
    const candidates=match?nameIndex(match).filter(p=>data.purses[p.id]):[];
    const input=initial!=null&&!match?'':match?candidates[0]?.id:data.purses[context]?context:'';
    if(!input&&initial==null&&old?.initial==null){
      if(!has('wallet')&&!/预算/.test(q))return;
      if(has('wallet-bonuses'))return base('wallet-bonuses');
      if(!explicit||!changed)return;
      return {...ask('还缺初始预算或具体来客','填抽到的初始金额，或选具体分支和日期。也可继续输入“初始预算 150”。'),
        lab:'budget',blank:['initial'],initial:{attraction:att??250},flow:{lab:'budget',attraction:att??250},topics:['budget']};
    }
    if(!changed&&initial==null&&day==null&&!old)return;
    if(!explicit&&!/马屁精|好评如潮|可靠供应商/.test(q))return;
    const calculate=client=>{
      const keep=old&&old.client===client;
      const v=keep?{...old}:{client,attraction:250};
      delete v.lab;
      if(next)for(const k of ['attraction','sponsor','upper','secure','sycophant','day','due'])if(old[k]!=null)v[k]=old[k];
      const route=data.purses[client];
      if(client==='jackson'&&investor!=null)v.investment=investor;
      for(const [key,value] of Object.entries({day,initial,attraction:att,sponsor,paid,spent,due}))if(value!=null)v[key]=value;
      if(paid!=null){
        const earlier=keep&&/^(?:那|我)?(?:又付|再付)/.test(q)?[old.paid,old.paid2,old.paid3].filter(Boolean):[];
        const all=[...earlier,...payments];
        if(all.length>3)return ask('已有三笔付款','这里只试算三笔。请分别核算超出的金额，不能合并后再去掉小数。',[],['wallet-credit']);
        [v.paid,v.paid2=0,v.paid3=0]=all;
      }
      if(!client&&att==null&&!keep&&old&&!old.client)v.attraction=old.attraction??250;
      for(const [key,label] of Object.entries({upper:'好评如潮',secure:'可靠供应商',sycophant:'马屁精'}))
        if(q.includes(label))v[key]=!new RegExp('(?:没有|去掉|不带|没开|关掉|不算|无)'+label).test(q);
      if(/没(?:有|开)?担保|去掉担保/.test(q))v.sponsor=0;
      if(!client&&/上层区|下层区/.test(q))v.high=/上层区/.test(q);
      if(!client&&v.sycophant&&!/上层区|下层区/.test(q)&&!Object.hasOwn(v,'high'))return ask('是哪一种顾客？','马屁精只适用于设置预算时属于上层区的顾客。请同时写初始预算和上层区或下层区。',[],['wallet-bonuses']);
      if(!route&&!client&&v.initial==null)return {...ask('初始金额是多少？','请填未加成前的金额。'),lab:'budget',initial:v,blank:['initial'],flow:{...v,lab:'budget'},topics:['budget']};
      if(route?.daily&&v.day==null)return {...ask('这是内部第几天？','这位顾客的金额随内部日变化，补充天数后再算。'),
        lab:'budget',initial:v,blank:['day'],flow:{...v,lab:'budget'},people:[client],topics:['budget']};
      return budgetAnswer(v,base);
    };
    if(candidates.length>1)return cashChoices(candidates,day,id=>{
      try{return calculate(id);}
      catch(err){if(err instanceof RangeError)return ask('请核对所选分支',err.message);throw err;}
    });
    return calculate(input);
  }
  function bargainAnswer(v,base){
    const r=W.bargain(v),p=people.get(v.client);
    const notes=['假定本次议价入口已开启、该方向未尝试。没有填写的声望按 0、设备按未使用处理。'];
    if(r.pending)notes.unshift('常规来访入口仍待核。');
    if(r.scene===4&&r.risk)notes.unshift('此时走直接拒绝分支，实际不按按钮的概率提示抽签。');
    if(r.event)notes.push('此处按本次有事件来源标记计算。');
    if(r.leave&&!r.noStanding)notes.push('离店时基础声望扣 3，实际扣减另看阵营、特质和难度。');
    if(r.noStanding)notes.push('游客没有独立的店铺声望记录，不用上层区声望修正议价。');
    if(r.basis!==1)notes.push('原交易声望倍率 '+r.basis+'。'+(r.accepted?'接受后该方向改为 '+number(+r.multiplier.toFixed(2))+'。':''));
    return base('bargain-odds',{question:r.stage+' · '+r.title,answer:r.chance+r.note+r.quoteLine,
      initial:v,face:W.routeFace(v.client),flow:{...v,lab:'bargain'},lab:'bargain',subject:p?'person:'+p.id:'question',people:p?[p.id]:[],notes,
      items:v.device&&r.risk?['deal_maker']:[],refs:unique([...L.topics.get('bargain').refs,...(p?.refs||[])]),
      topics:['bargain',...(r.selling?['budget']:[])],related:r.selling?['bargain-turn','wallet-gap']:['bargain-turn']});
  }
  function bargainQuestion(q,prior,{base,ask,cnInt,has}){
    const old=prior?.flow?.lab==='bargain'?prior.flow:null;
    const gear=/议价设备|议价机|砍价机|dealmaker/.test(q);
    const speech=/讲价|砍价|议价(?!值)|压价|降价|抬价|涨价|打折|加价|抬高售价|提供折扣|要求折扣|要折扣|讨价还价/.test(q);
    const follow=old&&/^(?:那|如果|还有|换成|改成|换做|再|现在|其实|刚才|不带|去掉|开启|声望|余额|剩余预算|预算|质量|设备|买入|出售|卖出|购买|原价|\d+%)/.test(q)
      &&/声望|余额|剩余预算|预算\d|质量|设备|买入|出售|卖出|购买|原价|折扣|%|邮轮|事件客|普通来客|普通游客|随机来访|房东|埃莉诺|企业代表|改造体/.test(q);
    if(!speech&&!follow)return;
    if(/谁收|谁买|能卖给|议价(?:值|金额|总额|是|为)?[+\-]?\d+(?![\d%])|成交价|收不收|谁会收/.test(q))return;
    if(/导师.*(?:哪天|几天|教|介绍)|什么时候教|展示柜.*议价/.test(q))return;
    if(/先.+(?:再|还能)|同一个方向|重谈/.test(q)&&/涨价|砍价|打折|抬价|议价/.test(q))return base('bargain-turn');
    if(/升级|配装|怎么装|怎么得|哪里|获取|占几|电池|翻新|编程|房租|自动售|收购条件|导师第|模块|水质|鉴定|行情|水费|打印|欠款|贷款|电费|租金|香水|黑市折扣|解锁费用|手续费|进货成本/.test(q))return;
    if(gear&&!/概率|成功|接受|留下|离店|效果|加成|影响|质量|怎么用|砍价|压价|涨价|抬价|几次/.test(q))return;
    if(/老拾荒客|oldscav1/.test(q))return base('bargain-old');
    if(!gear&&has('bargain-turn'))return base('bargain-turn');
    const s=norm(q.replace(/可靠供应商/g,''));
    if(/退休商人|退休的商人/.test(q)&&!/普通商人/.test(q))return ask('请指明来访分支','退休来客不能共用普通商人的议价计算。请补充具体称呼和买卖方向。');
    const name=terms.find(t=>t.length>=2&&s.includes(t)&&nameIndex(t).some(p=>data.bargains[p.id]||p.noBargain));
    const literal=terms.find(t=>t.length>=2&&s.includes(t));
    if(literal&&name&&literal.length>name.length&&!nameIndex(literal).some(p=>data.bargains[p.id]||p.noBargain))
      return ask('请核对来访编号','还没有核到这条来访的议价条件，不能用名字相近的另一位来客计算。');
    if(/lowerlevelchemistbarter|化学家.*以物易物|以物易物.*化学家/.test(s)||prior?.code==='lowerLevelChemistBarter'&&!name)
      return {...answer(people.get('stock-CreateLowerLevelChemist'),'money',null,'lowerLevelChemistBarter'),
        question:'下层区化学家 · 以物易物',answer:'以物易物不走普通买卖的四档议价。按本次交换要求交货。'};
    if(!name&&!prior?.id&&!follow&&!/议价|砍价|讲价|压价|抬价|要求折扣|提供折扣|抬高售价|讨价还价/.test(q)&&
       !/来客|顾客|声望|预算|剩余|余额|我卖|我买|购买|出售|进货|成功率|拒绝|离店|钱包|房东|埃莉诺/.test(q))return;
    const rows=name?nameIndex(name).filter(p=>data.bargains[p.id]||p.noBargain):[];
    const context=prior?.id&&people.get(prior.id);
    const continued=!old||follow||/跟[他她]|向[他她]|给[他她]|这位|这人|对方|这名顾客/.test(q);
    const parent=continued&&!name&&!/普通来客|普通顾客|事件客|改造体/.test(q)&&context&&(data.bargains[context.id]||context.noBargain)?context:null;
    const named=rows[0]||parent;
    if(!rows.length&&named?.id==='buyer-OldScav1')return base('bargain-old');
    if(named?.noBargain?.length&&(named.noBargain.length===named.appearance.codes.length||
       named.id==='eleanor'&&/(?:阶段|第)[三四五345]|eleanor[345]/.test(q)||named.noBargain.some(k=>s.includes(norm(k))))){
      return base('bargain-start',{question:named.name+' · 为什么没有议价',subject:'person:'+named.id,people:[named.id],
        answer:named.name+'的这个来访分支关闭了议价。即使已开启教学也不能通过普通议价改价。',
        notes:['关闭议价的编号有 '+named.noBargain.join('、')+'。'],refs:named.refs,related:['bargain-start']});
    }
    if(!gear&&has('bargain-start')&&!named&&!follow)return base('bargain-start');
    const number=String.raw`([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)`;
    const read=prefix=>readValue(q,'(?:'+prefix+')(?:是|为|改成|变成|到|有|了|剩|=)?'+number,cnInt);
    const standing=read('声望|好感度'),quality=read('质量(?:加成)?');
    const cash=read('当前余额|剩余预算|钱包|预算|余额|顾客还有|还剩'),price=read('单件原价|议价前售价|原价|原本价格|单价');
    const stepText=q.replace(/(?:总?质量(?:加成)?|声望)[+\-]?\d+(?:\.\d+)?%?/g,'');
    const percentages=Array.from(stepText.matchAll(/([+\-]?\d+(?:\.\d+)?)%/g),m=>+m[1]);
    if(percentages.length>1)return ask('先选一个幅度','一次试算一个方向和一个幅度。可接着问“那 50% 呢”。',[],['bargain-odds']);
    const pct=percentages[0]??read('抬价|涨价|压价|要求折扣|提供折扣|打折|抬高售价|加价|砍价|幅度');
    if(/打[一二三四五六七八九十\d.]+折/.test(q)&&pct==null)return ask('请写折掉的百分比','例如打七五折是减 25%。原版有 10%、25%、50%、75% 四档。');
    const noNumbers=[pct,standing,cash,price,quality].every(x=>x==null);
    if(gear&&quality!=null&&pct==null&&standing==null&&!follow){
      const value=W.machine('deal_maker',0,quality,0).output;
      return base('bargain-device',{question:'议价设备 · 质量 '+quality+'%',answer:'成功激活后，接受门槛增加 '+value+' 个百分点。留店门槛不变。',
        notes:['已核到机器定义，常规获取入口待核。下方用抬价 25% 举例。'],initial:{action:0,pct:25,device:true,quality}});
    }
    if(noNumbers&&!follow){
      if(named?.id==='visit-landlord'||has('bargain-landlord'))return base('bargain-landlord');
      if(named?.id==='eleanor'||has('bargain-eleanor'))return base('bargain-eleanor');
      if(gear)return base('bargain-device');
      if(has('bargain-balance'))return base('bargain-balance');
      if(has('bargain-start'))return base('bargain-start');
      if(!named&&(has('bargain-odds')||/议价(?:规则|技巧|怎么算|怎么用|要注意什么|是什么|$)/.test(q)))return base('bargain-odds');
    }
    const buy=/我买|我进货|买入|购买|进货|向他买|向她买|要求折扣|压价|提出加价/.test(q);
    const sell=/我卖|我出售|出售|卖出|卖给|抬价|涨价|抬高售价|提供折扣/.test(q);
    if(buy&&sell)return ask('要算哪一边？','卖给来客和向来客进货要分别议价。一次请选择一个方向。',[],['bargain-turn']);
    if(!buy&&!sell&&!old&&!named&&/加价|打折/.test(q)&&!/(?:预算|余额|钱包)/.test(q))
      return ask('你在进货还是卖货？','可以说“我卖货打折 25%”或“我买货要求折扣 25%”。',[],['bargain-turn']);
    const calc=p=>{
      const client=p?.id||'',r=data.bargains[client];
      if(p&&!r)return;
      const v=old&&follow?{...old}:{standing:0};
      delete v.lab;
      if(v.client&&v.client!==client){delete v.cash;delete v.withCash;v.standing=0;}
      v.client=client;
      if(r?.cruise){
        if(/邮轮|带事件/.test(q))v.cruise=true;
        if(/非事件|普通游客|普通来客|普通随机|随机来访|不带事件/.test(q))v.cruise=false;
      }else delete v.cruise;
      if(!client){
        if(/改造体/.test(q))v.scene=4;
        else if(/普通来客|普通顾客|没(?:有)?事件|非事件/.test(q))v.scene=0;
        else if(/事件(?:来源|标记|顾客|客|来客)/.test(q))v.scene=1;
      }
      const taking=buy||!sell&&(r?.direction===1||r?.direction!==0&&(v.action>=2||/砍价/.test(q)));
      const high=/加价|涨价|抬价|抬高售价/.test(q),low=/折扣|打折|压价|降价|砍价/.test(q);
      v.action=high?(taking?3:0):low?(taking?2:1):(taking?2:0)+(v.action%2||0);
      if(pct!=null)v.pct=pct;
      if(standing!=null)v.standing=standing;
      if(gear||/用设备|开启设备|开设备/.test(q))v.device=true;
      if(quality!=null){v.device=true;v.quality=quality;}
      if(/不用|没开|不带|关掉|去掉|没用/.test(q)&&/设备|议价机/.test(q))v.device=false;
      if(cash!=null){v.withCash=true;v.cash=cash;}
      if(price!=null){v.withPrice=true;v.price=price;}
      if(taking){delete v.withCash;delete v.cash;}
      if(v.action%2){delete v.device;delete v.quality;}
      if(v.pct==null)return {...ask('这次议价的幅度是多少？','原版有 10%、25%、50%、75% 四档。可接着填“25%”。'),
        lab:'bargain',flow:{...v,lab:'bargain'},initial:v,blank:['pct'],people:client?[client]:[],topics:['bargain']};
      return bargainAnswer(v,base);
    };
    const bidders=rows.filter(p=>data.bargains[p.id]);
    if(bidders.length>1)return {type:'branch',question:'想问哪位来客的议价？',answer:'请先按本次的收购分支选择。',visitors:bidders.map(p=>p.id),
      pick:id=>bidders.some(p=>p.id===id)?calc(people.get(id)):null};
    return calc(bidders[0]||named);
  }
  function poolReply(v,base){
    const r=W.randomClients(v),t=r.target,k=t?.person;
    const notes=['只算普通随机补位。未说明时使用 1 个剩余名额、吸引力 250、声望 0，假定可检查种类全开，没有其他冷却或拒接。'];
    if(t)notes.unshift(W.poolNames[t.pool]+'组，组内第一抽份数 '+t.tickets+'/'+t.total+'，表内权重 '+t.weight+'，冷却 '+t.cooldown+'。');
    if(r.slots>1)notes.push('前面的名额选过后，本轮避开同一编号。');
    const sign=Object.keys(v).some(key=>/^(?:ban|off|lock)/.test(key)&&v[key]);
    const blocked=r.rows.filter(x=>x.reason).map(x=>x.label);
    const message=!t&&sign&&blocked.length?'本次条件拦下的分支有'+blocked.join('、')+'。':'';
    return base('random-pools',{question:t?t.label+' · 普通随机补位':'普通随机补位 · 分组选人',answer:message+r.summary,
      initial:v,flow:{...v,lab:'randomClients'},lab:'randomClients',subject:t?'person:'+k:'question',face:t?.face,
      people:k?[k]:[],visitor:k?{id:k,code:t.code,kind:'arrival'}:undefined,notes,items:sign?['sign_out_of_stock']:[],
      refs:unique([...L.topics.get('random-clients').refs,...(k?people.get(k).refs:[])]),topics:['random-clients','customer-flow'],
      related:['random-redraw','random-negative',...(sign?['retired-sign']:[])]});
  }
  const poolRows=data.clientPools.entries;
  const poolAliases={
    scavBlood:['面色惨白','苍白拾荒客'],scavStamp:['食品券卖家','卖食品券的拾荒客','邮票客','卖邮票的拾荒客'],scavCrate:['批量食品','批量出售食物的拾荒客'],scavGeneral:['普通拾荒客'],
    scavInspectable:['可检查物品卖家','检查货拾荒客'],merchant:['普通商人'],waterSeller:['卖水的顾客'],
    upperLowerVisitor:['上层区访客'],upperLowerVisitorLuxury:['上层区访客'],shadyMerchant:['黑市商人','可疑商人']
  };
  const poolNames=poolRows.map(row=>[row,[row.code,row.label,people.get(row.person).name,...(poolAliases[row.code]||[])].map(norm)]);
  const banWords=[[/材料|矿工|废料客/,'banMaterial'],[/医疗|药商|化学家/,'banMedical'],[/(?:食物|食品)买家|粮站/,'banFood'],
    [/日用品买家/,'banGoods'],[/水贩|卖水/,'banWater'],[/普通拾荒客/,'banGeneral'],[/批量出?售|批量食品/,'banBulk'],
    [/食品券|邮票/,'offStamp'],[/可检查物品卖家/,'offSeller'],[/以物易物/,'banBarter']];
  function poolQuestion(q,prior,{base,ask,cnInt,has}){
    const old=prior?.flow?.lab==='randomClients'?prior.flow:null;
    if(/退休.*(?:恢复|取消拒接|重新开)/.test(q)&&/缺货|拒接/.test(q))return base('retired-sign');
    if(/退休|预约|货物排名|展示柜引来|预算|验货|谁收|多少钱|砍价|议价|哪里买|怎么得|如何获得|配装|怎么解锁|什么水|声望倍率|物品图鉴/.test(q))return;
    const sign=/缺货|拒接|关掉|关闭|关了/.test(q);
    if(sign&&/两块|多块|叠加|合并|摘了|摘掉/.test(q))return;
    if(!sign&&/水灯牌|材料灯牌|食品灯牌|日用品灯牌|暗灯|暗黑霓虹|黑灯|信物|宣传|哪天有|抽奖|箱子/.test(q))return;
    const s=norm(q),short=s.replace(/^(?:那|改成|换成|我说的是|就是|选)/,'').replace(/(?:的|那位|呢|吧|那个|那条)$/,'');
    const waiting=old?.picking;
    const direct=old&&poolNames.some(([,words])=>words.some(w=>w===s||w===short));
    const oldText=old&&(direct||/^(?:那|改成|换成|还是|如果|关掉|关了|取消|打开|恢复|他|她|再|吸引力|黑市|上层|革命军|只有|现在|冷却|还在冷却|已经冷却|[零一二两三四五六\d])/.test(q)||
      waiting&&/^(?:面色惨白|普通|批量食品|可检查|不同|日用品|食物|食品|邮票|奢侈品|物质|不重复)/.test(short));
    if(sign&&!oldText&&!/名额|概率|几率|冷却|权重|\d/.test(q)){
      if(/^(?:缺货牌|缺货灯牌|缺货霓虹灯牌)(?:到底)?(?:能)?(?:挡谁|拦谁|怎么用|有什么用|影响谁)?$/.test(q))return base('sign-basics');
      if(/买水的?(?:客人|顾客|买家)|收水的|水买家/.test(q))return base('sign-water-random');
      if(has('sign-inspection')&&/食品券|邮票/.test(q)&&!/材料|医疗|卖水/.test(q))return base('sign-inspection');
      if(has('sign-material')&&!/医疗|药|化学|卖水|日用品|食物|食品|邮票/.test(q))return base('sign-material');
      if(has('sign-water-random')&&!/医疗|材料|日用品|食物|食品|邮票/.test(q))return base('sign-water-random');
    }
    const random=/随机来客|随机来访|随机客|随机顾客|随机池|随机补位|随机选|随机权重|随机几率|随机概率|普通补位|进池|来客池|抽取阵营/.test(q);
    const cues=/权重|抽到|机会|选中|概率|几率|来访率|常来|冷却|重抽|进池|刷新|隔天|不来|复访|重复|先抽|阵营|顺序/.test(q);
    const num=String.raw`([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)`;
    const read=key=>readValue(q,'(?:'+key+')(?:声望)?(?:为|是|到|有|改成|=)?'+num,cnInt);
    const black=read('黑市'),upperRep=read('上层区?'),rev=read('革命军?'),attraction=read('吸引力')??readValue(q,num+'点?吸引力',cnInt);
    const slots=readValue(q,num+'(?:(?:个|次|位)?(?:剩余|随机)?(?:名额|空位)|(?:个|次|位)(?:随机补位|随机客))',cnInt)??read('剩余名额|名额|空位');
    const numeric=[black,upperRep,rev,attraction,slots].some(n=>n!=null);
    if(has('random-negative')&&!numeric)return base('random-negative');
    if(has('random-redraw')&&!numeric&&!oldText&&!/几天|多久|冷却时间/.test(q))return base('random-redraw');
    if(has('random-blood')&&!numeric&&!oldText)return base('random-blood');
    if(has('random-cool')&&!numeric&&!oldText)return base('random-cool');
    if(has('random-pools')&&!numeric&&!oldText&&!/哪位|哪个人|谁来/.test(q)&&
       !poolNames.some(([,words])=>words.some(t=>t.length>=2&&norm(q).includes(t))))return base('random-pools');
    if(/第\d+天|序章|翻新|垃圾|几个名额|普通名额|多少人|来几位|来几个人|灯牌占|外出|没开店/.test(q)&&!sign)return;
    if(!cues&&!sign&&!oldText&&!random)return;
    const matches=poolNames.flatMap(([row,words])=>words.filter(t=>t.length>=2&&s.includes(t)).map(t=>[row,t]));
    let found=poolRows.filter(r=>matches.some(([x,t])=>x===r&&!matches.some(([,other])=>other!==t&&other.includes(t))));
    if(!sign&&found.length){
      const exact=terms.find(t=>t.length>=2&&s.includes(t));
      if(exact&&!nameIndex(exact).some(p=>found.some(r=>r.person===p.id))&&matches.some(([,t])=>t!==exact&&exact.includes(t))){
        const other=nameIndex(exact);
        if(other.length===1&&(random||/冷却|抽到|权重/.test(q))){
          const p=other[0],reply=answer(p,'arrival');
          reply.answer='普通随机补位的 27 个编号里没有这条记录，不能套用同名来客的权重。'+reply.answer;
          return reply;
        }
        return;
      }
    }
    if(!found.length&&!cues&&!sign&&!oldText&&!numeric)return;
    if(!found.length&&waiting&&oldText)found=poolRows.filter(r=>waiting.includes(r.code));
    if(!found.length&&prior?.id&&!old&&cues)found=poolRows.filter(r=>people.get(prior.id)?.draws?.includes(r.code));
    const again=oldText&&old.draw&&/冷却|今天抽过|已选过|权重|几率|概率/.test(q);
    const resetting=oldText&&/打开|恢复|取消拒接|只看阵营|全部分支/.test(q);
    if(!(random||sign||found.length||oldText&&numeric||again||resetting||/旅游陷阱|革命军黑名单/.test(q)))return;
    if(!random&&!sign&&!oldText&&!numeric&&found.length&&!/权重|冷却|常来|来访概率|出现概率|选中率|抽到/.test(q))return;
    if(found.length>1){
      const narrowed=found.filter(r=>q.includes(r.code.toLowerCase())||
        /日用品/.test(q)&&r.code==='spacerAmenityVariety'||
        /不同|多样|不重复/.test(q)&&/Variety/.test(r.code)&&!/日用品/.test(q)&&r.code==='spacerFoodVariety'||
        /普通(?:食物|食品)/.test(q)&&r.code==='spacerFood'||
        /奢侈品/.test(q)&&r.code==='upperLowerVisitorLuxury'||/物质/.test(q)&&r.code==='upperLowerVisitor'||
        /批量食品|批量出售食物/.test(q)&&r.code==='scavCrate'||/可检查/.test(q)&&r.code==='scavInspectable'||
        /食品券|邮票/.test(q)&&r.code==='scavStamp'||/普通带货/.test(q)&&r.code==='scavGeneral');
      if(narrowed.length===1)found=narrowed;
      else if(/食品|食物/.test(q)&&found.every(r=>r.code.startsWith('spacer')))found=found.filter(r=>r.code.startsWith('spacerFood'));
    }
    const v=oldText?{...old}:{};
    delete v.lab;delete v.picking;
    for(const [key,value] of Object.entries({black,upperRep,rev,attraction,slots}))if(value!=null)v[key]=value;
    if(sign||resetting){
      const close=!/重新开|打开|恢复|取消拒接/.test(q);
      const groups=banWords.filter(([re])=>re.test(q));
      if(!groups.length&&!random&&!found.length&&!resetting)return;
      for(const [,key] of groups)v[key]=close;
    }
    const pick=t=>{
      if(t)v.draw=t.code;
      if(/所有分支|全部分支|只看阵营/.test(q))v.draw='';
      if(v.draw&&/还在冷却|正在冷却|今天抽过|已选过/.test(q))v[W.waitField(v.draw)]=true;
      if(v.draw&&/冷却结束|冷却好了|已经冷却完/.test(q))delete v[W.waitField(v.draw)];
      const answer=poolReply(v,base);
      if(v.draw&&/冷却|权重/.test(q))answer.answer=answer.notes.shift()+answer.answer;
      return answer;
    };
    if(found.length>1){
      delete v.draw;
      const ids=unique(found.map(x=>x.person)),picking=found.map(x=>x.code),flow={...v,picking,lab:'randomClients'};
      const {rows}=W.randomClients(v);
      const rates=rows.filter(r=>picking.includes(r.code)).map(r=>r.label+' '+W.poolPercent(r.chance));
      const hint='按当前条件，'+rates.join('、')+'。可点选分支或接着说具体名称。';
      if(ids.length===found.length)return {type:'branch',question:'想查哪条随机来访？',answer:hint,visitors:ids,flow,
        pick:id=>ids.includes(id)?pick(found.find(x=>x.person===id)):null};
      return {...ask('请选择实际的来访分支',hint),initial:v,blank:['draw'],lab:'randomClients',flow,topics:['random-clients']};
    }
    return pick(found[0]);
  }
  const flowLabs=['customerFlow','invitationPlan','darkChance','supplierOdds','budget','bargain','randomClients'];
  function flowReply(lab,v,base,key){
    if(lab==='budget')return budgetAnswer(v,base);
    if(lab==='bargain')return bargainAnswer(v,base);
    if(lab==='randomClients')return poolReply(v,base);
    const result=(id,question,answer,extra={})=>base(key||id,{question,answer,initial:v,flow:{...v,lab},lab,subject:'question',...extra});
    if(lab==='darkChance'){
      const r=W.darkChance(v);
      return result('lamp-target','暗灯 · '+r.name,v.lamps+' 盏同目标暗灯，黑市声望 '+v.black+'，轮到时的响应率为 '+r.chance+'%。'+(r.chance?'同目标只抽一次。':'这次不进入邀请名单。'),
        {subject:'item:black_lamp',subjectView:r.view,people:[r.person],notes:['直接陈列在展示柜，仍需空余普通名额。上限 95%。']});
    }
    if(lab==='supplierOdds'){
      const r=W.supplierOdds(v);
      return result('sign-pool','四类灯牌 · 供货人选','下层区 '+v.lower+'、黑市 '+v.black+'。'+r.summary+'轮到且有名额还要再过 75% 判定。',
        {people:L.topics.get('supplier-odds').people,notes:['适用于食品、材料、医疗和日用品。没给出的声望暂按 0 计算。']});
    }
    if(lab==='invitationPlan'){
      const r=W.invitationPlan(v),ids=r.rows.map(x=>x.id);
      if(r.lamp&&!r.lamp.chance)ids.push('black_lamp');
      return result('invite-order','剩余 '+(r.slots-r.used)+' 个普通名额 · 按顺序判定',r.summary+
          (r.lamp&&!r.lamp.chance?'暗灯响应率为 0%，不进入预测。':''),
        {items:ids,examples:[],notes:['只计填入的邀请。估算通过率假定抽中就能创建，来客过滤和实际到店另计。'],
         topics:['invites','customer-flow',...(v.signWater?['water-supply']:[]),...(v.lamps?['dark-lamp']:[])],
         related:['normal-count',...(v.signRuinedMachine?['invite-junk']:[]),...(v.token?['invite-token']:[]),...(v.certificate?['cert-client']:[])]});
    }
    const r=W.customerFlow(v),a=r.rating;
    const bill=a?'基础 '+a.baseValue+'，垃圾扣 '+a.loss+'，投影加 '+a.boost+'。':'';
    return result(a?'store-waste':'normal-count','内部第 '+(v.day??14)+' 天 · '+(v.skip?'跳过序章':'正常序章'),bill+r.summary+
      (r.blocked||'展示柜货物可参与类别排名。'),{items:a?.boost?['mirage_projector']:[],notes:['未写明的条件按未启用计，未给日期时以第 14 天举例。预约、剧情和展示柜按货物选客另算。']});
  }
  function flowQuestion(q,prior,{base,ask,cnInt,has}){
    const old=prior?.flow,prev=old?.lab;
    if(prior?.supply&&/^(?:那|要是|如果)?(?:没|有|没有|还有)(?:普通)?名额(?:呢|吗)?$/.test(q))return;
    if(has('display-slots')&&!/吸引力|灯牌|普通|随机客/.test(q))return;
    if(/自动售|售货机|售水机|饮水机|喷泉|预算|钱包|成交|价格|底价|占几格|容量|耗电|卖给谁|多少钱|需要多少电|哪里能获得|有什么用|哪里获得|水桶|配装|能装/.test(q))return;
    const n=String.raw`([+-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)`;
    const read=(left,right='')=>{
      const m=q.match(new RegExp('(?:'+left+')'+n+'(?:'+right+')'));
      if(m)return cnInt(m[1]);
    };
    const value=key=>read('(?:'+key+')(?:等级|级别|值)?(?:是|有|为|到|等于|改成|=|加)?');
    const black=value('黑市(?:声望)?'),lower=value('下层区?(?:声望)?');
    const dark=/暗灯|黑灯/.test(q),sign=/灯牌|霓虹牌/.test(q),unrelated=/鉴定价|真值|质量模组|药水|水质|武器|档案|攻略|商人价格|日期表/.test(q);
    if(unrelated)return;
    const follow=!!old&&/^(?:那|再|改成?|换成?|如果|假如|加上|还有|其实|更正|我说的是|现在|只有|只剩|有|没有|第|垃圾|翻新|吸引力|店铺吸引力|黑市|下层|昨[晚夜]|不外出|跳过|正常序章|短眠|黄金地段|好评|差评|有口皆碑|食物窃贼|小偷|扒手|[零一二两三四五六七八九十\d])/.test(q);
    const raw=follow?q.replace(/^(?:那|再|如果|假如|改成?|换成?|只有|只剩|现在|更正|其实|加上)+/,''):q;
    const just=/^(?:黑市|下层|声望|区|的|有|是|到|改成?|增加|等于|为|[零一二两三四五六七八九十\d+\-.]|呢|吗|呀|啊|时|点|概率|多少|几率|扒手|小偷|食物窃贼|盏|个|只|目标|灯|换成?)+$/.test(raw);
    if(/水(?:霓虹)?灯牌/.test(q)&&/轮换顺序|出货顺序|轮流|轮换表/.test(q))return base('water-lamp-days');
    if(has('lamp-source')||dark&&/哪里买|在哪买|怎么拿|怎么获得|博士.*卖/.test(q))return base('lamp-source');
    if(dark&&/价格|卖多少|怎么来|获得|哪买/.test(q))return;
    if(dark&&/响应|吸引|声望|窃贼|扒手|小偷|目标|概率|几率|叠加|上限|切换|亮灯|怎么用/.test(q)&&!sign||
        prev==='darkChance'&&follow&&just&&lower==null&&!sign){
      const targets=[/食物窃贼|偷食物|食物小偷/,/扒手/,/(?<!食物)小偷/].map(re=>re.test(q));
      if(targets.filter(Boolean).length>1)return base('lamp-target');
      const target=targets.indexOf(true),lamps=read('','盏')??read('','(?:个|只)(?:暗灯|黑灯|灯|呢|$)')??value('暗灯|黑灯');
      if(target>=0&&/带什么|卖什么|卖哪些|卖几种|带哪些|带几种|货单/.test(q))
        return base(['thief-fruit','petty-stock','thief-wares'][target]);
      if(target<0&&(!follow||prev!=='darkChance')){
        if(black==null&&lamps==null)return base('lamp-target');
        const input={lamps:lamps??1,black:black??0};
        if(input.lamps<1)return ask('请核对暗灯数量','至少需要一盏直接放入展示柜的暗灯。');
        const choices=[0,1,2].map(target=>W.darkChance({...input,target}));
        return base('lamp-target',{question:'同一目标 '+input.lamps+' 盏暗灯 · 黑市声望 '+input.black,
          answer:choices.map(r=>r.name+' '+r.chance+'%').join('，')+'。这是轮到目标时的响应率。',
          subject:'question',initial:{...input,target:0},notes:['三种目标分列比较，下方默认第一种。未写声望时按 0 举例。']});
      }
      const same=follow&&prev==='darkChance';
      const v={lamps:lamps??(same?old.lamps:1)??1,target:target>=0?target:old.target??0,black:black??(same?old.black:0)??0};
      if(v.lamps<1||!Number.isInteger(v.lamps))return ask('请核对暗灯数量','请填同一目标的暗灯件数，至少为 1。');
      return flowReply('darkChance',v,base);
    }
    const categories=[/水(?:霓虹)?灯牌|水和(?:食品|食物|材料|医疗|日用品)/,/食品|食物/,/材料/,/废料客?|报废机器/,/医疗/,/日用品/];
    const signs=sign?W.signKeys.filter((k,i)=>categories[i].test(q)):[];
    const pool=prev==='supplierOdds'&&follow&&just;
    if(sign&&/小偷|拾荒客/.test(q)){
      const specific=identify(q,null,cnInt,()=>undefined);
      if(specific?.visitor?.code&&offerOwners.has(specific.visitor.code))return specific;
    }
    if(has('sign-pool')||pool||signs.length===1&&!/水|废料/.test(q)&&/黑市|下层|小偷|拾荒客/.test(q)){
      if(black!=null||lower!=null)return flowReply('supplierOdds',{lower:lower??(pool?old.lower:0)??0,black:black??(pool?old.black:0)??0},base);
      if(!/一起|顺序|占位|名额/.test(q))return base('sign-pool');
    }
    const slots=read('','(?:个)?(?:普通)?(?:名额|空位)')??value('(?:普通)?名额|空位');
    const nextInvite=prev==='invitationPlan'&&follow&&slots!=null;
    if(nextInvite||slots!=null&&signs.length||signs.length>=2&&/一起|都放|先后|顺序|名额|概率|几率|同时|谁先/.test(q)){
      if(slots==null&&!nextInvite)return base('invite-order');
      const v=nextInvite?{...old}:{signWater:false,signFood:false};
      delete v.lab;
      v.slots=slots;
      for(const id of signs)v[W.signField(id)]=true;
      if(signs.length===0&&!Object.hasOwn(v,'signWater'))Object.assign(v,{signWater:true,signFood:true});
      if(/信物/.test(q))v.token=read('','(?:件|个)(?:拾荒者)?信物')??1;
      if(v.signRuinedMachine)v.missed=read('落空','次')??v.missed??0;
      if(/暗灯|黑灯|证书/.test(q)&&!nextInvite)return ask('还需填写邀请条件','请在顺序试算中设置暗灯目标或鉴定职级，不能只靠名称推算。',[],['invite-order']);
      return flowReply('invitationPlan',v,base);
    }
    if(has('invite-order'))return base('invite-order');
    if(has('invite-junk'))return base('invite-junk');
    if(has('invite-token')||/信物.*(?:招谁|叫谁|请谁|引来谁|谁来|邀请谁)/.test(q))return base('invite-token');
    if(/投影仪/.test(q)&&/吸引力|加多少/.test(q)&&/性能|质量/.test(q)){
      const performance=value('性能'),quality=value('质量');
      if(performance!=null||quality!=null){
        const r=W.machine('mirage_projector',performance??0,quality??0);
        return base('projector-shop',{question:'幻影投影仪 · 性能 '+(performance??0)+'%、质量 '+(quality??0)+'%',
          answer:'当晚成功扣电后，下一天增加 '+r.output+' 点店铺吸引力。未给出的属性按 0% 计算。',
          notes:['只算一台，藏匿处内不生效。下方可再填翻新与垃圾。'],initial:{mode:1,boost:r.output}});
      }
    }
    if(has('projector-shop'))return base('projector-shop');
    if(sign||dark||/信物|证书|引来谁|来卖水|来买水|鉴定客|固体|电池|水客/.test(q))return;
    const att=value('(?:店铺)?吸引力')??read('','点?(?:店铺)?吸引力');
    const waste=value('垃圾(?:等级)?')??read('','级垃圾'),level=value('(?:店铺)?翻新')??read('','次翻新');
    const day=read('第','天'),boost=value('投影(?:仪)?(?:加成)?');
    const shelf=/展示柜|展柜/.test(q)&&/吸引力|买家|来人|没人/.test(q)&&!/卖给|囤水|水类|价值|配给/.test(q);
    const context=prev==='customerFlow'&&follow&&/^(?:(?:跳过|正常)?序章|第|天|垃圾|等级|级|翻新|店铺|吸引力|投影|加成|昨晚|昨夜|外出|短眠者|夜间活动|黄金地段|偏街陋巷|差评|有口皆碑|没|没有|不开|不|加|改成?|换成?|[零一二两三四五六七八九十百千\d+\-.]|呢|吗|呀|啊|点|到|了|有|开启|启用|是|为|成|次|能来几个|几个名额|遭到破坏)+$/.test(raw);
    const explicit=/普通客|普通顾客|普通来客|普通名额|随机顾客|随机客|几个客|多少客|几位客|客流|来客数量|名额|客人数量|顾客数量|来几个人|少来/.test(q)||att!=null&&/(?:有|来|能来)(?:几|多少)(?:个|位)?人/.test(q);
    if(!context&&!shelf&&!explicit&&!has('store-waste')&&!has('normal-count')&&!has('late-night'))return;
    const estimate=waste!=null||level!=null||boost!=null||/偏街陋巷/.test(q);
    if(att!=null&&/吸引力/.test(q)){
      const second=read('(?:和|与|跟|比|到|升到|增加到|变成|相比|对比)(?:店铺)?(?:吸引力)?');
      if(second!=null&&!estimate){
        if(/差|对比|比|哪个|提升|几个|多|多少/.test(q)){
          const lo=W.customerFlow({attraction:att}),hi=W.customerFlow({attraction:second});
          return base('normal-count',{question:'只比较店铺吸引力带来的普通名额',answer:att+' 点有 '+lo.counts+' 个，'+second+' 点有 '+hi.counts+' 个，差 '+Math.abs(lo.counts-hi.counts)+' 个。',
            notes:['不含破坏、口碑、特质和外出修正，其他来访另排。'],lab:null});
        }
      }
    }
    if(!estimate&&att==null&&!context&&day==null){
      if(has('normal-tutorial'))return base('normal-tutorial');
      if(has('late-night'))return base('late-night');
      if(shelf||has('showcase-gate'))return base('showcase-gate');
      if(has('store-waste'))return base('store-waste');
      if(has('normal-count')||explicit&&/吸引力|口碑|普通|随机顾客|随机客|短眠者/.test(q))return base('normal-count');
      return;
    }
    if(day!=null&&(!Number.isInteger(day)||day<1||day>10000000))return ask('请核对日期','请填从 1 开始的整数内部日。');
    if(att!=null&&estimate)return ask('请区分店铺吸引力和扣分前的基础值','已知当前总值就直接填当前吸引力。若要从头算，只列翻新次数、垃圾等级和投影加成。',[],['store-waste']);
    const v=context?{...old}:{};
    delete v.lab;
    if(att!=null)Object.assign(v,{mode:0,attraction:att});
    if(estimate)Object.assign(v,{mode:1,level:level??v.level??0,waste:waste??v.waste??0,boost:boost??v.boost??0});
    v.day=day??v.day??14;
    for(const [k,label]of Object.entries({prime:'黄金地段',side:'偏街陋巷',poor:'差评',good:'有口皆碑',short:'短眠者',damaged:'遭到破坏|被破坏',night:'外出|夜间活动',skip:'跳过序章',wanted:'排了通缉|排入通缉'})){
      if(new RegExp(label).test(q))v[k]=!new RegExp('(?:没有|没|不|无|不开|不带|没开|去掉)(?:'+label+')').test(q);
    }
    if(/正常序章/.test(q))v.skip=false;
    if(v.mode!==1&&v.attraction==null&&!shelf&&att==null){
      if(day!=null)return base('normal-tutorial',{initial:{day,skip:!!v.skip}});
      return base('normal-count');
    }
    if(shelf&&att==null&&!context)return base('showcase-gate');
    return flowReply('customerFlow',v,base,shelf?'showcase-gate':undefined);
  }
  // Only questions about the visit and its wares belong here. A crate's contents,
  // buyer, price or subsequent use have their own handlers.
  function junkerQuestion(raw,ids,{base,ask,cnInt}){
    const s=norm(raw),j=data.junker;
    if(byName.has(s)||/是谁|什么人|头像|编号|长相|实机|真实世界|现实|版本|旧版|模组服|mod|旧解锁|隐藏升级|损坏设备|怎么拆|拆出|拆掉|卖给|电量|耗电|处理量|一晚|机器怎么用|议价|假货|原图|同名/.test(s))return;
    if(/退休废料客/.test(s)){
      if(/两位|两次|两人|两个|重复|同一天|同日|撞(上|在)|预约.*(?:缺货|拒接)|(?:拒接|缺货).*预约/.test(s))return base('junk-double');
      if(/提前来|为什么来|怎么来|来吗|来不来|哪天|什么时候|第[一二三四五六七八九十0-9]+天/.test(s))return;
      if(ids.some(k=>!j.stock.includes(k)))return;
      if(/为什么没带|没带|不带|补货|不卖|已有|没有工具箱|没有灯牌/.test(s))return base('junk-restock');
      if(!/卖|带|货单|价格|多少钱|总价|加价|买齐|哪几件|买到/.test(s))return;
      const target=ids[0]||j.stock.find(k=>L.words.get(k).some(w=>s.includes(w)));
      const rate=raw.match(/加价\s*(\d+)\s*[%％]/);
      if(!rate&&/加价\s*[-+.0-9]/.test(raw))return ask('请核对退休商人加价','填写百分比，例如加价 15%。');
      const difficulty=['轻松','普通','困难','挑战'].findIndex(k=>s.includes(k+'模式'));
      const markup=rate?+rate[1]:difficulty<0?null:15*difficulty;
      if(!!rate&&(!Number.isInteger(markup)||markup>60||markup%5))return ask('请核对退休商人加价','用 0% 到 60% 间的 5% 倍数填写。');
      if(!target&&!/卖什么|带什么|卖哪些|带哪些|货单|哪几件|买齐|总价/.test(s))return;
      const res=answer(people.get(j.retired),'goods',null,'retired_junker');
      res.initial={model:target||'toolbox',...(markup==null?{}:{markup})};
      if(target&&ids.length<=1){
        const t=W.junkTools(res.initial).target;
        res.question='退休废料客 · '+items.get(target).name;res.items=[target];
        res.answer=people.get(j.retired).offers.retired_junker.lines[target];
        res.answer+=(markup==null?'按普通模式加价 15% 举例':'加价 '+markup+'%')+'，未议价 '+number(t.price)+' ¢。';
      }
      return res;
    }
    if(/废料拆解工|报废机器介绍/.test(s)&&/第[二2]天|小型|哪天|卖什么|带什么|送什么/.test(s)||
        /第[二2]天/.test(s)&&/报废机/.test(s)&&!/中型|大型|灯牌|升级/.test(s)&&/卖|送|价格|多少钱|几台/.test(s))return base('junk-day');
    if(/(?:报废机器|废料客).*拆解.*(?:送什么|礼包|赠品|给什么|发什么|领什么)|废料客入门工具/.test(s)){
      if(/二级|三级|[23]级|拆解[i]{2,3}/.test(s)){
        const r=base('junk-kit');r.question='拆解 II、III 会再发一份工具吗？';
        r.answer='不会。只有拆解 I 的购买回调会发破旧工具和灯牌，另约一次退休废料客。';return r;
      }
      return base('junk-kit');
    }
    if(/(?:废料客|报废机器).*灯牌.*(?:什么时候送|哪天送|怎么拿|怎么获得|哪里买)/.test(s)){
      const r=base('junk-kit');r.question='废料客霓虹灯牌怎么拿？';r.items=['sign_ruined_machine'];
      r.answer=items.get('sign_ruined_machine').detail.obtain;r.refs=unique([...r.refs,...items.get('sign_ruined_machine').detail.refs]);return r;
    }
    if(!/报废机|废料客(?:霓虹)?灯牌|灯牌拾荒客|废料客.*(?:升到|升至)/.test(s)||/名额|没来|不来|落空|来访概率|来访几率|第.+天来|失败|垃圾场|搜寻|掉率|拆解机|开局|启动|灯牌.*(?:几率|机会|概率)/.test(s))return;
    if(!/卖|几台|哪种|带|谁来|来谁|买到|能买|多少钱|费用|价格|升级|几级|货单|花多少/.test(s))return;
    if(!/灯牌|拾荒客|拆解|升级|升到|升至|级/.test(s)&&ids.some(k=>j.machines.includes(k)))return;
    if(ids.some(k=>!j.machines.includes(k)&&k!=='sign_ruined_machine'))return;
    const rank=s.match(/(?:拆解|升到|升至|等级|达到|报废机器)(iii|ii|i|[一二三123])|([一二三123])级/);
    if(/(?:拆解|升到|升至|等级|达到|报废机器)(?:iv|四|[4-9]|[1-9]\d+)|[四4-9]级/.test(s))return ask('请核对拆解等级','报废机器拆解只有 I、II、III 级。');
    const tier=x=>({i:1,ii:2,iii:3,一:1,二:2,三:3}[x]||+x);
    const selected=j.machines.find(k=>ids.includes(k))||(/大型/.test(s)?j.machines[2]:/中型/.test(s)?j.machines[1]:/小型/.test(s)?j.machines[0]:null);
    const level=rank?tier(rank[1]||rank[2]):selected?j.machines.indexOf(selected)+1:3;
    const model=selected||j.machines[level-1];
    const upgrade=/多少钱|升级费|花多少|要多少|费用/.test(s)&&/升级|升到|升至|拆解/.test(s)&&!selected;
    if(upgrade){
      const start=s.match(/(?:从|已开|已经|当前)(?:拆解)?(iii|ii|i|[一二三123])级?/),to=s.match(/(?:升到|升至)(?:拆解)?(iii|ii|i|[一二三123])/);
      const end=to?tier(to[1]):level,from=start?tier(start[1]):0;
      if(!rank&&!to)return ask('想升到哪一级？','报废机器拆解有三级，可以填当前等级和目标等级。');
      if(from>end)return ask('请核对目标','已达到更高等级，无需从头再买。');
      const initial={level:end,from,model:j.machines[end-1],difficulty:/挑战/.test(s)?'challenge':/困难/.test(s)?'hard':/轻松/.test(s)?'cozy':'normal',
        wild:/眼中钉/.test(s)?-1:/红人/.test(s)?1:0,pillar:/下层区传奇/.test(s)};
      const favor=raw.match(/恩惠(?:有|剩|为)?\s*(\d+)/);
      if(favor)initial.favor=+favor[1];
      if(/专家|自定义/.test(s)||initial.favor>1000000||/[-+.]\d+/.test(raw))return ask('先确认升级条件','专家需要先确认外行组数，自定义价格和不完整金额不能直接套用预设。',['报废机器拆解升到三级多少钱']);
      const r=W.junkMachines(initial).costs;
      return base('junk-sign',{initial,items:[],people:[],subject:'question',question:'报废机器拆解 · 升到 '+['I','II','III'][end-1],
        answer:(from?'从 '+['I','II','III'][from-1]+' 起':'从零起')+'共 '+number(r.total)+' ¢，其中目标级本身 '+number(r.rows.at(-1)?.cost||0)+' ¢。抵扣后付 '+number(r.cash)+' ¢。',
        notes:[r.rows.map(t=>t.name+' '+number(t.cost)+' ¢').join('，'),'按所选预设，不含专家首次跨行加价。'].filter(Boolean)});
    }
    const res=base('junk-sign',{initial:{model,level}}),r=W.junkMachines(res.initial);
    if(selected||rank){
      res.question='灯牌拾荒客 · 拆解 '+['I','II','III'][level-1];
      res.answer='这一批尝试卖'+r.rows.filter(t=>t.n).map(t=>items.get(t.id).name+' × '+t.n).join('、')+'。全买基础合计 '+r.total+' ¢。';
      if(selected)res.answer+=r.target.n?'所问机型每台 '+r.target.price+' ¢。':'这一级还没有所问机型。';
      res.notes=['按已排到来客且全部摆下计算。退休废料客的工具货单另算。'];
    }
    return res;
  }
  function marketQuestion(raw,ids,{base,cnInt,ask}){
    const t=norm(raw).replace(/工程建设/g,'建设项目').replace(/医疗物资短缺/g,'医疗用品短缺');
    if(byName.has(t)||/是谁|头像|长什么样|人物编号|外观|现实|版本|旧版|mod|模组|特性|解锁|攻略|收据|如何种|多久成熟|收获|变种|委托|议价|订购/.test(t))return;
    if(/种子(?:被抢|失窃|遭劫|农场主)|收种子的农场主/.test(t)){
      const rest=t.replace(/(?:营养果)?种子(?:被抢|失窃|遭劫|农场主)|收种子的农场主/g,'');
      if(/种子/.test(rest)&&/多少钱|涨幅|贵|单价|价格|涨价/.test(rest)){
        if(/营养果种子/.test(rest)&&!/大丰收|歉收|叠加|多少个|几颗|几粒|几枚|[一二三四五六七八九十0-9]+[颗粒枚]/.test(t)){
          const price=W.stagedQuote({raw:items.get('nutrifruit_seed').price,market:50});
          return base('seed-guest',{subject:'item:nutrifruit_seed',question:'种子遭劫 · 营养果种子单价',items:['nutrifruit_seed'],people:[],lab:null,prefill:null,
            answer:'种子行情 +50%，营养果种子从 40 ¢ 到 '+price+' ¢。农场主收种子，带来的是营养果。',notes:['只计算这条事件和普通品相。']});
        }
        return ask('问种子还是果实？','种子行情加 50%，营养果按食物行情加 33%。',['种子遭劫营养果种子多少钱','种子遭劫时6个营养果多少钱']);
      }
      if(/种子/.test(rest)&&/哪里|获取|捡|掉落|买到|怎么拿|怎么获得/.test(rest))return;
      if(ids.some(k=>!['nutrifruit','nutrifruit_seed'].includes(k)))return;
      if(/小份|大份|破旧|损坏|好感|特价|翻倍|小型|大型/.test(t))return;
      if(/多少钱|价格|单价|整批|折扣|优惠|全买|总价|实付|一共|合计|几折|省多少|打包价|回补|补回/.test(rest)){
        const match=rest.match(/([零一二两三四五六七八九十百\d]+)[个份颗枚]/);
        if(/[-+.]\d/.test(raw)||/大丰收/.test(t)&&/歉收/.test(t))return ask('请核对条件','一次只填一种额外食物行情和整数件数。');
        const crop=/大丰收/.test(t)?1:/歉收/.test(t)?2:0;
        const units=match?cnInt(match[1]):6;
        if(!(Number.isInteger(units)&&units>=0&&units<=7))return ask('还剩几个营养果？','种子遭劫的农场主最多尝试放 7 个。可按未购数量填 0–7。');
        const initial={units,crop},r=W.seedLot(initial);
        const price='单价 '+r.unit+' ¢。';
        const bill=match?units?units+' 个合计 '+r.total+' ¢，整批付 '+r.due+' ¢，省 '+r.saved+' ¢。':'没有未购的营养果。':
          '5、6、7 个整批分别付 '+[5,6,7].map(units=>W.seedLot({units,crop}).due).join('、')+' ¢。';
        return base('seed-bill',{question:'种子遭劫 · 营养果整批价',initial,answer:price+bill+(/回补|补回/.test(rest)&&match?'预算加回 '+r.restored+' ¢。':''),
          notes:['只算未购的普通营养果。食物行情合计 +'+r.market+'%，整批优惠 20%。'+(match?'农场主的预算回补 '+r.restored+' ¢。':'')]});
      }
      if(/来几天|来多久|何时|哪天|触发|什么时候|持续|第几天/.test(rest))return base('seed-guest',{question:'营养果种子遭劫 · 农场主来访',answer:'事件生效期间会安排农场主。原定持续 2 天，无法仅凭内部天数预测何时发生。'});
      if(/来|带|做什么|卖|收|货单|预算|谁|几天/.test(rest))return base('seed-guest');
      return;
    }
    if(ids.length&&ids.some(k=>!['nutrifruit','common_ore','common_medical'].includes(k)))return;
    if(/工头|建设项目|流星雨/.test(t)&&/来|买|收|重叠|叠加|同时|几个|几位|双份|预算|几天|出现/.test(t)){
      if(/哪天|怎么触发|介绍|约了|几天后|提前/.test(t))return;
      if(/建设项目/.test(t)&&/流星雨/.test(t)||/工头.*(两个|两位|重复|双份|重叠)/.test(t))return base('foreman-overlap');
      if(!/建设项目|流星雨/.test(t))return;
      const name=t.includes('流星雨')?'流星雨':'建设项目',pct=name==='流星雨'?50:30;
      return base('foreman-overlap',{question:name+' · 专属来客',answer:'持续 3 天，材料行情 +'+pct+'%。工头收材料，初始预算 400 ¢。',notes:['与另一条工头事件重叠时，去重后只留一位。']});
    }
    const label=t.match(/^(食物短缺|材料短缺|医疗短缺|食物过剩|材料过剩|医疗过剩)(?:的)?(买家|商人|卖家)?(?:怎么来|什么时候来|来不来|怎么触发|谁来|会来谁|几时来|几天来|为什么没来|会来吗|怎么遇到)/);
    if(label&&!(label[1]==='材料过剩'&&!label[2])){
      const [extra,people]=({
        食物短缺:['营养果歉收时会另排食物买家，初始预算 75–100 ¢。',['visit-foodBuyer']],
        材料短缺:['建设项目和流星雨的工头来收材料。',['visit-foreman']],
        医疗短缺:['医疗用品短缺另有来收货的药剂师。',['visit-pharmacist']],
        材料过剩:['这条事件实际安排的是矿工，他会带金属矿石。',['stock-CreateMiner']]
      })[label[1]]||['不能凭市场跌幅判断这位商人会到店。',[]];
      return base('market-gate',{question:label[1]+' · 来访条件',answer:'通用来访入口待核实。'+extra,people});
    }
    if(/短缺买家|过剩商人|过剩卖家|通用行情|市场|行情/.test(t)&&/涨|跌|派客|触发|额外|30|三十|怎么来|什么时候来|会来|没来/.test(t)&&!/价钱|单价|怎么卖|卖给谁|库存|水价|买价|报价|加价|利息|多少钱|百分之几|投资|贷款/.test(t)){
      if(/短缺买家|过剩商人|过剩卖家|客人|派客|顾客|商人|额外来|来客|买家|卖家|会来/.test(t))return base('market-gate');
    }
    if(/医疗用品短缺|食物短缺|营养果歉收/.test(t)&&/买家|预算|几个客人|几个人|几位|几名|几波|来谁|几个来客|谁来收/.test(t)&&!/大丰收|同时|叠加/.test(t)){
      if(/食物短缺/.test(t))return base('market-gate',{answer:'“食物短缺”通用买家来访入口待核。营养果歉收会专门安排一位食物买家，初始预算 75–100 ¢。',people:['visit-foodBuyer']});
      return base(t.includes('医疗用品短缺')?'shortage-buyer':'bad-harvest-buyer');
    }
  }
  function eventQuestion(raw,ids,{base,cnInt,ask}){
    const t=norm(raw).replace('水处理故障','供水危机').replace('医疗物资短缺','医疗用品短缺')
      .replace(/(?<!营养果)大丰收/g,'营养果大丰收').replace(/(?<!营养果)歉收/g,'营养果歉收');
    if(byName.has(t)||/头像|外观|是谁|什么人|来访编号|人物编号|长什么样/.test(t))return;
    if(/情报|纸条|预约|促销|电话|下单|订货|投资|股东|解锁|升级|改装|旧版|旧规则|版本|现实|测试服|mod|修改游戏|上柜总价|机器|材料过剩.*冰矿工/.test(t))return;
    const events=data.rumours.filter(x=>t.includes(x.name)).sort((a,b)=>t.indexOf(a.name)-t.indexOf(b.name));
    const home=/日用品过剩|日用品拾荒客/.test(t)||/拾荒客/.test(t)&&/厕纸|牙膏|洗涤剂|卫生纸/.test(t);
    if(!events.length&&!home)return;
    if(home&&/什么时候来|怎么来|哪天来|何时|怎么遇到|出现条件/.test(t))
      return answer(offerOwners.get('scavengerHousehold'),'arrival',null,'scavengerHousehold');
    if(events.length>2)return ask('要比较哪两种事件？','请只写两项已生效的行情。');
    const initial={event:events[0]?.code||'storeroom_excavated'};
    if(events[1])initial.other=events[1].code;
    const r=W.eventTraffic(initial),terms=t.replace(/营养果(?:大丰收|歉收)/g,'');
    const price=/多少钱|多少[分钱¢]|价格|行情|涨价|降价|值多少/.test(t)&&!/整批|一共|合计价|几折|优惠|买几|多件|\d+[个件支卷瓶包]|成本/.test(t);
    const matches=r.prices.filter(x=>L.words.get(x.id).some(w=>terms.includes(w))||x.id==='nutrifruit'&&/营养果/.test(t));
    if(price&&matches.length===1&&!/磨损|破旧|二手|损坏|耐久|满装|剩余|回收|零件|卖给谁|收什么|高级|进阶|净化片|大份|小份/.test(t)){
      const x=matches[0];
      if(ids.some(k=>k!==x.id&&!(k==='nutrifruit'&&events.some(e=>e.name.startsWith('营养果')))))return;
      const result=base(x.id==='water_filter'?'event-filter':'event-stack',{initial,items:[x.id],subject:'item:'+x.id});
      result.question=r.active.map(e=>e.name).join(' ＋ ')+' · '+items.get(x.id).name;
      result.answer='单件行情 '+x.price+' ¢。基础 '+x.raw+' ¢，所选行情合计 '+(x.market>0?'+':'')+x.market+'%。';
      result.notes=['只计所选事件，未计其他改价、议价和整批优惠。'];return result;
    }
    if(events.length===2&&/叠加|重叠|同时|一起|冲突|行情/.test(t)){
      const changes=r.changes.map(([tag,n])=>tag+' '+(n>0?'+':'')+n+'%').join('，');
      return base('event-stack',{initial,question:events.map(x=>x.name).join('和')+'能同时生效吗？',answer:'可以。合计行情为'+changes+'。',
        notes:['这两项在原版中可以同时激活，仍要以当日已经生效的事件为准。'],people:unique(events.flatMap(x=>x.clients))});
    }
    if(price&&events.length===1&&ids.length===0&&/行情|涨价|降价|变动/.test(t)){
      const changes=r.changes.map(([k,n])=>k+' '+(n>0?'+':'')+n+'%').join('，');
      return base('event-stack',{initial,question:events[0].name+'时的行情',answer:changes+'。',notes:['单件行情不含议价或整批优惠。']});
    }
    if(events.length>1||/委托|怎么加工|制作|配方|怎么用|卖给|收不收|送货|怎么交|签收|药剂师.*稀有/.test(t))return;
    if(home&&ids.every(k=>W.householdModels.includes(k))&&/几|哪|多少|带|货单|卖|出现|什么|怎么|优惠|必定|概率|一定|几率|固定|洗涤剂|厕纸|牙膏|卫生纸/.test(t)){
      const bill=/优惠|整批|折扣|打折|全买|一共|总价/.test(t);
      const target=W.householdModels.find(k=>ids.includes(k)||L.words.get(k).some(w=>t.includes(w)));
      const res=base(bill?'household-cut':'household-roll');
      if(bill)return res;
      res.question='日用品过剩 · 拾荒客带什么？';
      if(target&&ids.length<=1){
        const route=offerOwners.get('scavengerHousehold').offers.scavengerHousehold;
        res.question='日用品过剩 · '+items.get(target).name;
        res.answer=route.lines[target];res.items=[target];res.initial={model:target};
      }else{
        res.answer='第二段对话后，牙膏和四合一洗涤剂各抽 3 次，厕纸抽 2 次，都是独立 50%。最后再尝试放 1 卷厕纸。';
        res.notes=['每批尝试 1–9 件，整批优惠 15%–20%。柜台放不下时会更少。'];
      }
      return res;
    }
    if(!events.length||!/卖|来|带|会有|安排|出现|收什么|谁收|预算|做什么|几份|是谁|选谁|采购|拿到|遇到/.test(t))return;
    if(/材料过剩/.test(t)&&ids.every(x=>x==='common_ore')){
      const date=raw.match(/第([零一二两三四五六七八九十百千\d]+)天/);
      if(date&&/带|几份|多少|卖几/.test(t)){
        const day=cnInt(date[1]);
        if(/第.+天.*第.+天|[-+.]\d+天/.test(raw)||!(day>=1&&day<=1000000))return ask('请核对日期','请一次填一个完整的内部日。');
        const q=base('miner-count',{initial:{day,surplus:true}}),calc=W.oreLot(q.initial);
        q.question='材料过剩 · 第 '+day+' 天矿工带多少？';
        q.answer='尝试 3–'+(calc.rows.length+2)+' 份，平均 '+calc.average+' 份。单件行情 11 ¢，整批再优惠 15%–25%。';
        q.notes=['同一轮普通矿工与事件矿工重合只留先排入的一位。'];return q;
      }
      return base('ore-event');
    }
    if(/供水危机/.test(t)&&ids.every(k=>['bottled_water','large_bottled_water','water_jug'].includes(k)))return base('crisis-choice');
    if(/医疗用品短缺/.test(t)&&ids.every(k=>k==='common_medical'))return base('shortage-buyer');
    if(/营养果(?:大丰收|歉收)/.test(t)&&ids.every(k=>k==='nutrifruit'))return base('harvest-visitor',{initial});
  }
  function informationQuestion(raw,ids,{base,cnInt,ask,has}){
    const t=norm(raw);
    if(/乞丐|暗号|退款|回购|立绘|长相|头像|原图|外观|上次成交|卖给|收不收|配方|价差|水商|博士/.test(t))return;
    if(/情报纸条|情报单|情报凭单|(?:可疑的?顾客|情报商).*纸条/.test(t)&&ids.every(k=>k==='slip')&&!data.rumours.some(r=>t.includes(r.name))){
      if(/消失|没了|倒计时|不见|哪里去|去哪|几天/.test(t))return base('info-slip');
      if(/怎么|哪|获得|来源|有什么用|用处|几张|是啥|是什么|干嘛|拿到|谁给|谁卖/.test(t)){
        const result=base('info-slip');
        result.question='情报纸条怎么拿，有什么用？';
        result.answer='听完可疑的顾客介绍，花 50 ¢ 买一条情报。成交后发一张情报纸条，写着事件还有几天开始、计划持续几天。';
        result.notes=['提前送走已成交的顾客也会补发。纸条上写「今天开始」后再结算一轮就会消失。'];
        return result;
      }
    }
    if(!/情报|可疑的?顾客|消息贩子|消息|纸条/.test(t))return;
    const matches=data.rumours.filter(r=>t.includes(r.name));
    if(matches.length&&!/情报|纸条|消息|预约/.test(t))return;
    if(matches.length>1)return ask('要查哪一条消息？','请一次选一个事件。每条消息的预约日和持续时间分别计算。');
    const event=matches[0],ice=event?.code==='miner_return_ice_asteroid';
    if(event&&ids.every(k=>['slip','nutrifruit'].includes(k))&&/几天|哪天|多久|持续|什么时候|开始|来吗|几率|概率|占多少|多少天|第[零一二两三四五六七八九十百千\d]+天/.test(t)){
      const date=raw.match(/第([零一二两三四五六七八九十百千\d]+)天/),day=date?cnInt(date[1]):null;
      if((day!=null&&(!Number.isSafeInteger(day)||day<0||day>1000000))||/第.+天.*第.+天|第[-+.]/.test(raw))
        return ask('请核对购买日','请只写一次买到情报的内部日。');
      const initial={event:event.code,...(day!=null?{day}:{})};
      const result=base(ice?'info-ice':'info-bill',{initial});
      const r=W.information(initial),span=([a,b])=>a===b?String(a):a+'–'+b;
      result.question=event.name+' · '+(day==null?'何时开始？':'第 '+number(day)+' 天买到情报');
      const when=day==null?'买到后 '+span(event.delay)+' 天':'第 '+span(r.start)+' 天';
      result.answer='预约在'+when+'开始，计划持续 '+span(event.duration)+' 天。'+(ice?'事件生效时，每次生成来客都会尝试安排冰矿工。':'');
      result.notes=['七条消息都可选时，这条占 '+r.pick.n+'/'+r.total+'。冷却会改变可选范围。','预约不保证届时能激活，同类事件还可能延长。'];
      if(/概率|几率|占多少/.test(t)){
        result.question=event.name+' · 抽到这条消息的机会有多大？';
        [result.answer,result.notes[0]]=[result.notes[0],result.answer];
      }
      return result;
    }
    if(ids.some(k=>!['slip','sign_out_of_stock'].includes(k)))return;
    if(!/情报商|买情报|卖情报|可疑的?顾客|消息贩子|情报多少/.test(t))return;
    if(/两[个位次]|几个人|几位|只有一[个位]|重复|为什么只|重叠/.test(t)&&/第14天|第十四天|情报商|可疑的?顾客/.test(t))return base('info-duplicate');
    if(/情报商(?:是谁|是什么人|叫什么)$/.test(t))return answer(people.get('visit-shadyCustomerInformation'),'about');
    if(/多少钱|价格|花费|几种|卖什么|卖啥|现金|付钱|多少¢/.test(t)){
      const cash=raw.match(/(?:现金|身上|手头)(?:是|有|剩|为|只有)?\s*(\d+)/);
      if(!cash)return base('info-bill');
      if(/[-+.]\d+/.test(raw)||+cash[1]>100000000)return ask('请核对手头现金','请按整数填写现金。');
      const initial={cash:+cash[1]},r=W.information(initial);
      const result=base('info-bill',{initial});
      result.answer='一条情报 50 ¢。'+(r.short?'还差 '+r.short+' ¢。':'现金够付，先听完介绍才能成交。');
      return result;
    }
    if(has('info-day')||/冷却|缺货牌|计数|什么时候来|第14天|第十四天/.test(t))return base('info-day');
  }
  function saleQuestion(raw,ids,{base,cnInt,ask,has}){
    const q=norm(raw);
    if(/steam|现实|商店页面|平台|购买游戏|退款政策|退游戏|退款流程|开发商|申请退款|游戏退款|过期|游戏时长|补丁|旧版|版本|测试服|囤水者|以物易物|上次成交的.*(?:原名|真名)|头像|身份|长相|立绘|原图/.test(q))return;
    if(has('feedback-note')&&ids.every(id=>id==='handnote'||id==='postit')&&/退款|回头客|反馈|顾客.*留/.test(q)){
      const r=base('feedback-note');
      if(ids.includes('postit'))r.notes=['这次发的是手写便签（handnote）。普通便签是另一件物品。',...r.notes];
      return r;
    }
    if(ids.length||!/回头客|回购买家|回购顾客|反馈来客|顾客.{0,24}(?:要退款|要求退款|退款多少|要补偿|来退款|要求补偿)|卖出.{0,12}(?:退款|补偿)/.test(q))return;
    const branch=/退款|退钱|补偿|索赔|赔多少|反馈来客/.test(q)?'claim':'buyer';
    const id=['refund-price','refund-cash','repeat-budget','repeat-buys','repeat-day'].find(has);
    const day=raw.match(/第([零一二两三四五六七八九十百千\d]+)天/);
    const price=raw.match(/(?:单件|原价|成交价|卖出|卖了|售价|上次卖)(?:是|为|卖了|卖|了|是每件)?\s*(\d+)\s*(?:¢|块|钱|分|币)?/);
    const cash=raw.match(/现金(?:是|有|剩|为|只有)?\s*(\d+)/);
    if(!price&&!day&&!cash)return id?base(id):undefined;
    if(!/预算|能花|多少钱|赔多少|要付|退款|补偿|能不能退|现金够/.test(q))return;
    if(/多件|总价|一共|整批|两件|\d+件|[-+.]\d+|第.+天.*第.+天/.test(raw))return ask('请核对主记录的单件成交价','同一顾客编号下的多件货不能按总价直接算。请先查单件，或用多件试算。');
    const v={branch};
    if(day)v.day=cnInt(day[1]);
    if(price)v.price=+price[1];
    if(cash)v.cash=+cash[1];
    const result=base(id||(branch==='buyer'?'repeat-budget':'refund-price'),{initial:v});
    if(!price||!day)return result;
    try{
      const r=W.saleFollowup(v);
      result.question=branch==='buyer'?'上次卖了 '+v.price+' ¢，第 '+v.day+' 天回购预算多少？':'第 '+v.day+' 天，单件 '+v.price+' ¢ 怎么退？';
      result.answer=branch==='buyer'?'初始预算 '+number(r.base)+' ¢。未计担保、吸引力和其他预算加成。':
        r.bills.map((b,i)=>(i?'含补偿 ':'只退款 ')+number(b.amount)+' ¢'+(!cash?'':b.short?'，还差 '+number(b.short)+' ¢':'，现金够付')).join('。')+'。';
      result.notes=['只计算这条主记录，未并入其他售出记录。不保证一定返回或收到退款要求。'];
      return result;
    }catch(e){return ask('请核对数值',e.message);}
  }
  function mentorQuestion(raw,ids,{base,cnInt,ask,has}){
    const t=norm(raw);
    if(/博士|价格|值多少|买回|怎么用|怎么卖|卖给|鉴定委员会|鉴定笔记|鉴定说明|入会|蓝色|出售|制造|配方|补货|引来|吸引|效果|额外费用|在哪买|多少[钱¢]|能用几次/.test(t))return;
    if(/暗号清单|革命军暗号/.test(t)&&has('rev-list')&&ids.every(id=>['slip','rev_codeword'].includes(id)))return base('rev-list');
    if(ids.some(k=>!W.mentorModels.includes(k)))return;
    const when=t.match(/第([零一二两三四五六七八九十百千\d]+)天/);
    const role=Object.keys(W.mentorStarts).find(k=>t.includes(W.mentorStarts[k]));
    const skip=/跳过序章|跳序章|跳过开头|没玩序章/.test(t)&&!/没跳|不跳|未跳/.test(t);
    const service=/辨别假货/.test(t)&&!when&&!/之前|还没|没买|没解锁|第几天/.test(t);
    const bulk=/导师|序章/.test(t)&&/发什么|送什么|给什么|发了什么|送了什么|给了什么|送哪些|给哪些|教学物资|给啥|送啥|发啥/.test(t);
    const byModel={tutorial_book:'mentor-book',labeler:'mentor-labeler',magnifier:'mentor-gear',cigarette_guide:'mentor-gear',
      cigarette_color:'mentor-gear',injector_guide:'mentor-injector',logo_checker:'mentor-stamps',stamp_guide:'mentor-stamps',
      fanny_pack:'mentor-pocket',topical_bandage_item:'mentor-pocket'};
    const model=ids[0]||(/腰包/.test(t)?'fanny_pack':/校验卡/.test(t)?'logo_checker':/放大镜/.test(t)?'magnifier':/标签打印机|标签机/.test(t)?'labeler':'');
    const key=['mentor-sign','mentor-book','mentor-pocket','mentor-gear','mentor-stamps','mentor-injector','mentor-labeler','mentor-service','mentor-filings'].find(id=>has(id))||
      (bulk?'mentor-filings':/导师|序章|低保户|辨别假货/.test(t)&&/发|送|有吗|哪里|给|哪天|几天|怎么拿|还有|有没有/.test(t)?byModel[model]:null);
    if(!key||ids.length>1&&!ids.every(id=>L.answers.get(key).items.includes(id)))return;
    if(!has(key)&&!bulk&&!/导师|跳过序章|辨别假货|正常序章|低保户/.test(t))return;
    if(when&&(/[-+.]\d+天|第.*天.*第.*天/.test(raw)||!(cnInt(when[1])>=1&&cnInt(when[1])<=1000000)))return ask('请核对日期','一次填写一个正整数内部天数。');
    const r=base(key);
    const v={...r.prefill};
    if(model&&ids.length<2)v.model=model;
    if(key==='mentor-sign'&&!model)v.model='';
    if(role)v.role=role;
    else if(service)v.role='WATER_MERCHANT';
    if(skip)v.path='skip';
    if(service)v.path='service';
    if(when)v.day=cnInt(when[1]);
    if(/低保户/.test(t))v.welfare=true;
    if(/被配给站拒|配给站拒绝/.test(t))v.ban=true;
    if(/已买|已经买|购买过|买过/.test(t)&&/辨别假货/.test(t)&&!service)v.bought=true;
    if(!role&&v.bought)v.role='WATER_MERCHANT';
    if(skip||role||when||service||model||bulk||v.ban)r.initial=v;
    if((when||skip||role||v.ban)&&!service){
      const plan=W.mentorGoods(v);
      if(!role&&!skip&&!model&&when&&v.day===5){
        r.answer='第 5 天导师讲展示柜，第 3 段结束给展示柜笔记和灯牌。学徒拿食品和日用品各一块，水商拿水灯牌，废料客拿破旧的废料客灯牌。';
        r.items=['tutorial_page',...Object.values(data.mentor.signs).flat()];
        r.notes=['以下按学徒示例，可切换开局身份。'];
        return r;
      }
      const parts=plan.rows.map(row=>{
        const prefix=(row.day?'第 '+row.day+' 天':'')+row.who;
        if(row.where.startsWith('手册内'))return prefix+'里有导师手册，'+row.where+'。';
        const gifts=(v.model?row.gifts.filter(g=>g.id===v.model):row.gifts).map(g=>g.label).join('、');
        return prefix+'，'+row.where+'有'+gifts+'。';
      });
      if(v.model||parts.length<4){
        const context=role||v.model?.startsWith('sign_')||(!role&&skip)?W.mentorStarts[plan.role]+'开局，':'';
        r.answer=context+(parts.length?parts.join(''):'这组条件下未核到对应发放。');
        r.items=unique(plan.rows.flatMap(row=>row.gifts.map(g=>g.id)));
        r.notes=[...plan.notes,'这里只查教学和相关开局物资，实际放下还需要空间。'];
        if(!role&&skip)r.notes.unshift('这里先按'+W.mentorStarts[plan.role]+'举例。跳过序章时，废料客和一贫如洗的开局物资不同。');
      }
    }
    return r;
  }
  function lotQuestion(raw,ids,{base,cnInt,has,ask}){
    const t=norm(raw);
    if(/冰矿工|职业矿工|采矿合作社|退休|阿希什|电话|送货|来送|订购|下单|大单|小单|样品|赠品|空柜|股东|以物易物|换货|收购|收不收|卖给|合作社|医[疗药].*短缺|预算|黑市声望|真实身份|怎么用|服用|合成|制作|事件|抽到谁|推荐|种子|好感|同名|人物头像/.test(t))return;
    const date=t.match(/第([零一二两三四五六七八九十百千\d]+)天/);
    const rep=raw.match(/(?:下层区?)?声望(?:为|是|到|只有|=)?(负|[+\-])?(\d+(?:\.\d+)?)/);
    if(!date&&!rep){
      for(const id of ['rare-day','chemist-dust','upper-genuine','miner-count'])if(has(id)&&ids.every(k=>L.answers.get(id).items.includes(k)))return base(id);
    }
    const rare=/稀有(?:货物)?的?药剂师|药剂师.*(?:稀有货物|赛纳普斯|芬太片)/.test(t);
    if(!rare&&/药剂师/.test(t)&&/卖几支|带几支|带什么货|卖哪些|卖什么|卖多少/.test(t))
      return ask('是哪次药剂师来访？','「稀有货物」来客随机卖一种货。电话订货、短缺事件来收货走另外的规则。',['稀有药剂师卖什么','药剂师电话大单几支','医疗物资短缺药剂师收什么']);
    const lab=rare?'rareLot':/上层区?药商/.test(t)?'upperLot':
      /下层区?化学家|常规化学家|化学家.*卖.*(?:梦尘|咖啡因|软膏)/.test(t)?'chemistLot':
      /矿工/.test(t)&&/矿石|矿工卖|矿工带|普通矿工/.test(t)?'oreLot':null;
    if(!lab)return;
    if(!/几份|几瓶|几支|几件|多少|卖什么|带什么|带哪些|卖哪些|卖不卖|带不带|赃物|赃货|几率|概率|真品|真假|有几|带几|卖几|货单|哪天|会来吗|什么时候|出什么|有货吗|会不会来|没货|几种|有吗|有.*吗|有没有|不带|不卖/.test(t))return;
    const [code,models]=W.referralLines[lab],owner=offerOwners.get(code),rule=owner.offers[code];
    if(ids.some(id=>!models.includes(id)))return;
    if(/(?:什么时候|哪天|几天|会来吗|会不会来)/.test(t)&&!date&&!rep&&!ids.length)return answer(owner,'arrival',null,code);
    const mentions=[[/赛纳普斯/,'black_injector'],[/芬太片/,'fanta_pill'],[/奥克西莫/,'pink_injector'],[/免疫宁/,'large_purple_injector'],
      [/绷带/,'topical_bandage_item'],[/梦尘/,'dream_dust'],[/咖啡因/,'caffeine_pill'],[/软膏/,'salve'],[/矿石/,'common_ore']];
    const model=ids[0]||mentions.find(([pattern,k])=>models.includes(k)&&pattern.test(t))?.[1];
    let rest=t.replace(date?.[0]||'','').replace(rep?norm(rep[0]):'','')
      .replace(/稀有(?:货物)?的?药剂师|药剂师|上层区?药商|(?:常规)?(?:下层区?)?化学家|(?:普通)?矿工/,'');
    for(const k of models){
      const word=L.words.get(k).filter(w=>rest.includes(w)).sort((a,b)=>b.length-a.length)[0];
      if(word)rest=rest.replace(word,'');
    }
    for(const [pattern,k] of mentions)if(models.includes(k))rest=rest.replace(pattern,'');
    if(rest.replace(/实际|来店|到店|多少|哪天|有货|最[多少大]|几率|概率|上柜|什么|哪些|今天|货单|来访|赃物|赃货|真品率?|真假|有没有|平均|先后|内部|介绍过|拒接|目检|为什么|[会买卖下出带来多有没不已是的掉几份件瓶个包支种吗呢啊货能未]/g,''))return;
    if(/[-+.]\d+天|第.*天.*第.*天/.test(raw))return ask('请核对日期','一次填写一个完整的内部天数。');
    const day=date?cnInt(date[1]):null;
    const standing=rep?Number(rep[2])*(rep[1]&&rep[1]!=='+'?-1:1):null;
    const r=answer(owner,'goods',null,code);
    r.initial={};
    if(day!=null)r.initial.day=day;
    if(model&&lab!=='oreLot')r.initial.model=model;
    if(standing!=null&&(lab==='chemistLot'||lab==='rareLot'))r.initial.standing=standing;
    if(model)r.items=[model];
    if(!date&&!rep&&!/赃物|赃货|拒接|目检/.test(t)){
      if(model){
        r.notes.unshift(r.answer);
        r.answer=items.get(model).name+'，'+rule.lines[model];
      }
      return r;
    }
    const init=r.initial;
    if(lab==='upperLot'){
      if(/没介绍|未介绍/.test(t))init.introduced=false;
      if(/不能目检/.test(t))init.canInspect=false;
      if(/拒接/.test(t)&&!/没拒接|未拒接/.test(t))init.off=true;
      if(/赃物|赃货/.test(t))init.known=!/没介绍|未介绍/.test(t);
    }
    const z=W[lab](init);
    if(lab==='rareLot'){
      const odds=z.gate?z.slot?'有 9.375% 机会选到这位。':'不在检查日，下次在第 '+z.next+' 天。':'未达到下层区声望 40 的条件。';
      const pre=standing==null?'若已解锁「稀有货物」，':'';
      const goods=model?rule.lines[model]+(day!=null&&z.arrival?'当天选到这位并抽中此货约 '+number(z.both*100)+'%。':''):rule.offer;
      r.answer=day==null?(z.gate?rule.when:odds)+goods:pre+'第 '+day+' 天'+odds+goods;
    }else if(lab==='oreLot'&&day!=null){
      r.answer='第 '+day+' 天尝试摆出 3–'+(z.rows.length+2)+' 份金属矿石，平均 '+number(z.average)+' 份。';
    }else if(lab==='upperLot'&&/赃物|赃货/.test(t)){
      r.answer=rule.gate;
    }else if(day!=null||lab==='upperLot'){
      let lines=z.rows.map(row=>number(row.chance*100)+'% 为'+Object.entries(row.counts).map(([k,n])=>items.get(k).name+' × '+n).join('、'));
      const prefix=lab==='chemistLot'&&standing==null?'按下层区声望高于 −40 算，':lab==='upperLot'&&z.dose?'按已介绍、能目检且未拒接算，':'';
      r.answer=day==null?rule.offer:prefix+'第 '+day+' 天，'+lines.join('，')+'。';
      if(lab==='upperLot'&&z.dose&&model==='large_purple_injector'&&day!=null)r.answer+='本次至少带 1 支真品的机会为 '+number(z.atLeastOne*100)+'%。';
      if(lab==='chemistLot'&&z.withheld&&model==='dream_dust')r.answer='这次梦尘被挡下，不能上柜。'+r.answer;
      if(lab==='upperLot'&&!z.dose)r.answer='免疫宁条件未满足，会改带奥克西莫。'+r.answer;
    }else if(lab==='chemistLot'&&z.withheld)r.answer=rule.gate;
    r.notes=unique([rule.when,rule.offer,rule.gate]).filter(n=>!r.answer.includes(n));
    return r;
  }
  function earlySupply(raw,ids,{base,cnInt,has,ask}){
    const q=norm(raw);
    if(/借款|还款|赎回|收购|收不收|卖给|结局|死亡|货单外|制作|打印|是否需要|水培配方|好感|掉落|自定义|发售|升级材料|长什么样/.test(q))return;
    const referral=/卖家推荐|推荐卖家/.test(q);
    if(referral&&!ids.length){
      const keys=Object.entries(data.sellerReferrals).filter(([k,r])=>q.includes(people.get(r.person).name)||q.includes(norm(k)));
      if(keys.length===1&&/抽到|遇到|出现|概率|几率|机会|几成/.test(q)&&!/连续|恰好|同时|至少两|抽中两|没抽|未抽|次都|不到|没来|不来|几次能|必出|多久|保证/.test(q)){
        const [seller,t]=keys[0],name=people.get(t.person).name;
        const match=q.match(/([零一二两三四五六七八九十百千\d]+)次/);
        if(/[负.+-]\d|天|周|晚/.test(q)||q.split('次').length>2)return ask('按实际抽选次数计算','请写抽选了几次，例如“卖家推荐抽4次矿工概率多少”。');
        const rolls=match?cnInt(match[1]):1,initial={seller,rolls},r=W.sellerReferral(initial);
        return base('seller-draw',{question:name+' · 推荐 '+rolls+' 次',initial,people:[t.person],
          answer:'每次抽到'+name+'占 '+r.slots+'/401，'+rolls+' 次至少抽到一次'+(r.chance>.999999?'超过 99.9999%':'约 '+number(r.chance*100)+'%')+'。',
          notes:['假设每次独立抽选。这里只算入选，实际到店和摆货还要看相应条件。','普通随机补位另算。']});
      }
      if(!keys.length&&has('referral-fee')&&!/\d/.test(q))return base('referral-fee');
      if(!keys.length&&has('seller-draw'))return base('seller-draw');
    }
    if(/农场主/.test(q)&&!/(特殊|一次性|收种子)/.test(q)&&!ids.some(k=>!['nutrifruit','wine_berry'].includes(k))){
      if(/^水培农场主(?:这次)?来卖什么$/.test(q))return answer(people.get('stock-CreateFarmerClientStandard'),'goods');
      if(has('berry-farmer'))return base('berry-farmer');
      if(has('farmer-count'))return base('farmer-count');
    }
    if(!/拾荒客|序章|教学|剧情|第.?天废金属/.test(q)||/几率|概率|几天后|哪种灯|哪次交易|飞行员|回购|卖我|预算|验货|患病|预约|货券/.test(q))return;
    const day=q.match(/第([一二三四五六七八九十两\d]+)天/);
    if(!day&&has('intro-peat'))return base('intro-peat');
    if(!day||!/(卖|带|多少钱|几份|几件|几根|几瓶|价格|折扣|优惠|几折|批发|多少|货单|上柜|有食品吗|什么货)/.test(q))return;
    const n=cnInt(day[1]),p=people.get('stock-AddScavGeneralStock');
    const hit=Object.entries(p.offers).find(([,r])=>r.introDay===n);
    if(!hit||ids.some(k=>!Object.hasOwn(hit[1].lines,k)))return;
    if(n===5&&/食品|食物/.test(q)){
      if(!/有食品吗|有食物吗|卖食品吗|卖食物吗/.test(q))return;
      const r=answer(p,'arrival',null,hit[0]);
      return {...r,answer:'序章第 5 天会安排一位卖食品的拾荒客。卖 5 份废金属的拾荒客是另一位。',items:[],notes:[hit[1].when]};
    }
    let rest=q.replace(day[0],'');
    for(const id of Object.keys(hit[1].lines)){
      const token=L.words.get(id).filter(w=>rest.includes(w)).sort((a,b)=>b.length-a.length)[0];
      if(token)rest=rest.replace(token,'');
    }
    rest=rest.replace(/^(?:请问|我想知道|帮我查下|想问下)/,'')
      .replace(/拾荒客|剧情|跳过|序章|教学|内部|食品|食物|合成肉|泥炭|柜台|优惠|折扣|上柜|整批|批发|货单|价格|什么|哪些|多少|[时的要出卖售来带给我有几种根件份瓶支是多少钱折吗呢呀啊会能后]/g,'');
    if(rest)return;
    const r=answer(p,'goods',null,hit[0]);
    if(/跳过序章|跳序章/.test(q)&&!/不跳|没跳|未跳/.test(q)){
      r.answer='跳过序章会关掉这次固定来访。普通随机拾荒客另算。';
      r.notes=[hit[1].when];r.items=[];
    }
    return r;
  }
  function minorSaleQuestion(raw,ids,{base,has}){
    const t=norm(raw);
    if(/剧情|来历|道具说明|好感|怎么用|怎么做|合成配方|还款|效果|事件|抽奖|断货|换货|收购价|赌|外观|药剂师|手续费|电话|预算|掉落|真假|下层区护士|装备|议价|种子|抽取|几率|概率|委托|采购/.test(t))return;
    const q=t.replace(/^(?:请问|想问下|我想知道|帮我查下)/,'');
    if(/打捞船飞行员|打捞飞行员|飞行员/.test(q)&&/拾荒客/.test(q)&&
        /差几件|差多少|区别|不同|一样|谁多|谁便宜/.test(q)&&!/泥炭|患病|综合|批量|普通拾荒客/.test(q)&&!ids.length)return base('pilot-difference');
    const found=[...offersByName].filter(([name,code])=>data.minorVisits[code]?.sale&&q.includes(name)).sort(([a],[b])=>b.length-a.length)[0];
    let code=found?.[1],rest=found?q.replace(found[0],''):q;
    const farmer=!code&&/^水培农场主(?:这次|特殊|一次性|这批)/.test(q);
    const nurse=!code&&/^护士(?:这次|有几种货|带几|卖几|整批)/.test(q);
    if(farmer){code='farmerMinor';rest=q.replace('水培农场主','');}
    if(nurse){code='nurseMinor';rest=q.replace('护士','');}
    if(!code)return;
    const rule=W.minorOffer(code);
    if(code==='scavWaterMinor'){
      if(/^(?:会|要|能|可以)?(?:收|买)(?:什么水|哪种水|什么|哪种|哪些水|水吗|不收水|优质水吗)$/.test(rest))
        return answer(people.get('buyer-scavWaterMinor'),'buy',null,code);
      if(has('sick-bottle')&&!ids.some(k=>k!=='large_bottled_water'))return base('sick-bottle');
    }
    if(ids.some(k=>!Object.hasOwn(rule.units,k)))return;
    if(/哪里买|怎么获得|什么水质|有用吗|收购|卖给谁|想买|收什么|能收|收不收|卖给他|需要|谁卖|什么时候|何时|哪天|第几天|怎么触发|几天|哪一天/.test(rest))return;
    if(has('nurse-mark')&&code==='nurseMinor')return base('nurse-mark');
    if(has('peat-cut')&&code==='peatMinorClient'&&!/\d/.test(q))return base('peat-cut');
    if(!/几|多少|折扣|优惠|打折|加价|带什么|卖什么|哪几|哪些|什么货|货单|整批|上柜|赃物|赃货|价格|贵吗|怎么卖/.test(rest))return;
    const amount=rest.match(/(?:合计|合共|总额|总价|一共|剩下|还剩)(?:是|为)?(\d{1,8})(?:¢|分|块)?/);
    let bare=rest.replace(amount?.[0]||'','');
    for(const id of ids){
      const word=L.words.get(id).filter(w=>bare.includes(w)).sort((a,b)=>b.length-a.length)[0];
      if(word)bare=bare.replace(word,'');
    }
    if(bare.replace(/上柜|这次|一次性|特殊|这批|来访|整批|整单|批发|对话|普通|协商|合计|总共|一共|实际|出[售现]|加价|折扣|优惠|打折|价格|带来|什么|多少|哪几|哪些|货单|赃物|赃货|电子元件|[钱款的来卖买给带能会有是都要付花要算多几种件份根瓶个支张折贵吗呢啊呀货怎样么]/g,''))return;
    const result=answer(offerOwners.get(code),'goods',null,code);
    if(amount&&rule.discount){
      const initial={guest:code,mode:2,total:+amount[1]},r=W.minorBill(initial);
      result.notes.unshift(result.answer);result.initial=initial;
      result.answer='未买合计 '+number(r.total)+' ¢，优惠 '+rule.discount+'%，减 '+number(r.saved)+' ¢，整批付 '+number(r.due)+' ¢。';
    }else if(ids.length===1){
      result.notes.unshift(result.answer);
      result.answer=items.get(ids[0]).name+'，'+rule.lines[ids[0]];
      result.items=ids;
    }else if(/几种|多少种/.test(rest))result.answer=Object.keys(rule.units).length+' 种。'+result.answer;
    if(nurse||farmer){
      result.answer=(nurse?'如果你指的是一次性卖货的中层区护士，':'如果是一次性特殊来访，')+result.answer;
      result.notes.push(nurse?'同名还有只收货的中层区护士。':'普通买卖分支的件数另算。');
    }
    return result;
  }
  function minorQuestion(raw,{base,ask,cnInt,has}){
    const t=norm(raw);
    if(/库存|身世|结局|攻略|好感|剧情对话|旧版|补货|谁收|卖给谁|多少钱|收不收|贷款/.test(t))return;
    for(const id of ['nellis-visit','church-visit','cheng-visit','order-invite'])if(has(id))return base(id);
    if(!/一次性特殊|一次性来访|特殊名单|特殊来访|特殊来客|未见来客/.test(t))return;
    if(has('minor-repeat'))return base('minor-repeat');
    if(!/哪天|几天|最早|什么时候|多少人|无尽|哪几位|概率|几率|多少|几成|能来|出现|会来/.test(t))return;
    if(/谁一定|是谁|哪一个|下一[个人位]是|一定是/.test(t))return;
    const date=t.match(/第(\d+|[零一二两三四五六七八九十百千]+)天/);
    const skipped=/跳过序章|跳序章|跳过教程/.test(t)&&!/没跳|不跳|未跳|没有跳/.test(t);
    const endless=/无尽/.test(t)&&!/非无尽|不是无尽|没开无尽|关闭无尽/.test(t);
    const left=t.match(/(?:只剩|还剩|剩下|剩余|剩)(\d+|[零一二两三四五六七八九十百千]+)(?:个|人|位|条)/);
    if(!date&&!left&&!skipped&&!endless)return base('minor-days');
    if(!date&&left)return ask('还要知道今天的日期','请写内部第几天、是否跳过序章，以及这次抽取前还剩几位。');
    const day=date?cnInt(date[1]):skipped?3:11;
    const initial={day,skip:skipped,endless,known:!!left};
    if(left)initial.left=cnInt(left[1]);
    const r=W.minorVisits(initial);
    if(endless)return base('minor-days',{question:'无尽模式会抽这张特殊名单吗？',answer:'无尽模式跳过一次性特殊名单。其他来访分开检查。',notes:[],initial});
    const remain=left?initial.left:null;
    const title=(skipped?'已跳过序章':'保留序章')+' · 第 '+day+' 天的特殊名单';
    const note=left&&remain?'若在这 '+remain+' 位里指定一位，今天抽中他的机会约 '+number(r.today)+'%。':'同名来客可能来自其他分支。抽走的位置不再回到这张名单。';
    return base('minor-days',{question:title,initial,answer:remain===0?'这张名单已抽空，不再从这里安排来客。':
      day<r.first?'还没开抽，最早从第 '+r.first+' 天开始。':'只要名单没空，今天有 '+r.rate+'% 的机会从中抽一位。',notes:[note]});
  }
  function storyOffer(raw,ids,prior,cnInt){
    const s=norm(raw);
    if(/委托|借|还钱|还款|谁收|卖给谁|收不收|回收|验货|收购|买我的|开出|开锁|入箱|几格|合成|打印|形状|救|外观|来历|过期|掉落|结局|好感|概率|几率|故事背景|真实身份|出事|好运水|送信|代送|举报|没收/.test(s))return;
    const uncle=/埃莉诺的?叔叔/.test(s),geo=s.includes('乔治奥');
    if(!geo&&!uncle||geo&&uncle)return;
    const person=people.get(uncle?'visit-eleanorUncle':'visit-georgio');
    const line=uncle?'eleanor':'georgio';
    if(!/哪天|多久|什么时候|几天|时间|带什么|卖的是什么|卖什么|来卖|什么货|哪些|送了什么|哪次|几件|几瓶|几个|多少|几包|卖|带|上柜|几折|折扣|优惠|真假|有水|空瓶/.test(s))return;
    if(geo&&ids.length===1&&ids[0]==='kids_backpack'&&s.includes('儿童背包')&&!/小号|小型|小包|普通|小儿童/.test(s)){
      const r=answer(person,'goods',null,'georgio_backpack');
      r.answer='乔治奥卖的是大号儿童背包。'+r.answer;
      return r;
    }
    const dates=[...raw.matchAll(/第?([+\-]?\d+(?:\.\d+)?|[零一二两三四五六七八九十百千]+)天/g)].map(m=>cnInt(m[1]));
    if(dates.length>2||dates.some(n=>!Number.isInteger(n)||n<0||n>1000000))return;
    const relative=/起始日后|初遇后|初次见面后/.test(s);
    const shifted=!relative&&dates.length&&/初遇|起始日|开始日|开线|首次来访|初次见面|第一次来/.test(s);
    const start=shifted?dates.shift():prior?.story?.line===line?prior.story.start:data.stories.starts[line];
    const offset=dates.length===1?(relative?dates[0]:dates[0]-start):/第一次带|初遇时|初次卖/.test(s)?0:/第二次带|第二次来/.test(s)?3:null;
    if(offset==null&&/日用品|卖的烟|两包烟|带的烟|真假|有水|空瓶/.test(s)&&!shifted)return;
    const match=Object.entries(person.offers).filter(([,r])=>r.line===line&&(offset==null||offset===r.offset)&&ids.every(id=>r.lines[id]));
    if(match.length!==1)return;
    const [code,r]=match[0];
    const picked=ids.length===1?ids[0]:null;
    if(picked&&!L.words.get(picked).some(word=>s.includes(word)))return;
    if(!ids.length&&!/带什么|卖的是什么|卖什么|什么货|哪些|送了什么|几件|几包|有啥|货单/.test(s))return;
    const result=answer(person,'goods',null,code);
    result.answer='按'+(start===data.stories.starts[line]?'默认':'本线')+'第 '+start+' 天起算，第 '+(start+r.offset)+' 天。'+r.offer;
    result.notes=[r.gate,uncle?'无尽模式或埃莉诺已经离开剧情时跳过。':'无尽模式跳过。实际摆上几件还要看前柜空间。'];
    result.lab='storyDates';result.initial={line,start};
    result.visitor.story={line,start};
    if(picked)result.items=[picked];
    return result;
  }
  function counterVisitQuestion(q,{base,cnInt,unknown}){
    if(byName.has(norm(q))||byCode.has(norm(q)))return;
    if(/头像|长相|编号|外观|冷却|吸引力|候选|缺货|灯牌|退休|怎么来|出现|假水|幽灵水|水质|虚标|标签|攻略|议价/.test(q))return;
    const when=q.match(/第([零一二两三四五六七八九十百千\d]+)天/);
    const day=when?cnInt(when[1]):null;
    if(when&&!(day>=1&&day<=1000000))return unknown();
    if(/面色惨白|苍白拾荒客|scavblood/.test(q)&&/血袋|袋血|卖血|买血|几袋|多少袋|带.*袋|有.*袋/.test(q)){
      if(/收血袋|买我的|会买血袋|卖给.*血|卖血袋给|换血袋|献血|血袋.*卖给/.test(q))return;
      const bags=q.match(/(?:我买|买|买下|购入|拿)(?:了|走|到|下)?([零一二两三四五六七八九十\d]+)袋/);
      const mention=q.match(/(?:实付|付了)(\d+)/);
      const due=q.match(/(?:付得起|再卖给他|够不够付|够付|还要卖)(\d+)/);
      const spent=q.match(/(?:已收回|收回了|收回)(\d+)/);
      const initial={day:day||1,bought:bags?cnInt(bags[1]):0,spent:spent?+spent[1]:0,due:due?+due[1]:0};
      if(mention)Object.assign(initial,{actual:1,paid:+mention[1]});
      if(!day&&!bags&&!mention)return base('blood-count');
      if(!day&&bags&&!mention){
        if(initial.bought>5||initial.bought<0)return base('blood-count');
        initial.day=[1,1,1,25,50,75][initial.bought];
      }
      const r=W.bloodVisit(initial),payment=bags||mention;
      const lead=day?'内部第 '+day+' 天，尝试摆 '+r.count+' 袋。':bags&&initial.bought>2?'按已有足量血袋计算，内部第 '+initial.day+' 天起才可能摆够。':'';
      return base(payment?'blood-spend':'blood-count',{initial,question:'面色惨白的拾荒客 · '+(payment?'买完血袋':'内部第 '+day+' 天'),
        answer:lead+(payment?'剩余预算 '+r.left+' ¢。'+r.detail:'每袋原价 33 ¢，没有整批折扣。')});
    }
    if(!/水贩|^waterseller(?!scav)/.test(q)||/炒作|水商|纯水|假货/.test(q))return;
    if(/卖给水贩|卖水给水贩|水贩.*(?:买我的|能卖水给他|收水|收购)|能卖给水贩/.test(q))return base('water-direction');
    if(/引来|怎么遇到|从哪来/.test(q))return answer(people.get('stock-CreateWaterSeller'),'arrival',null,'waterSeller');
    const deal=/整批|批发|折扣|优惠/.test(q),locked=/没解锁|未解锁|解锁前|没开通/.test(q);
    const small=/小包|小份配给|小配给|配给包.小/.test(q);
    const want=small?'water_ration_small':/标准包|标准配给|配给包.标准/.test(q)?'water_ration':
      /水桶|一桶|几桶/.test(q)?'water_jug':/大瓶|大号|几瓶|[零一二两三四五六七八九十\d]瓶/.test(q)?'large_bottled_water':null;
    const qty=q.match(/(?:至少|带|有|买)([零一二两三四五六七八九十\d]+)(?:个|只|份|瓶|桶|包|件|小包|大瓶|桶水)/);
    if(want&&!locked&&/已解锁|解锁后|开通后/.test(q)&&want.startsWith('water_ration'))return base('water-seller-stock',{
      question:'水贩解锁后还带配给吗？',answer:'解锁水资源交易后，普通水贩改卖装水大瓶，另有 33% 的机会带一桶，不再带密封配给。',initial:{channel:'seller',day:day||20,unlocked:true},items:['large_bottled_water','water_jug'],filledWater:['large_bottled_water','water_jug']});
    if(want&&locked&&!want.startsWith('water_ration'))return;
    if(!deal&&(!want||!small&&!qty&&!/机会|概率|几率/.test(q)))return;
    const total=q.match(/(?:剩余|未购|合计|总价|原价)(?:是|为|还有)?(\d{1,8})(?![.\d])/);
    const pct=q.match(/(?:优惠|折扣|便宜)?(\d+)%/);
    if(deal&&!want&&(!total||!pct))return base('water-bill');
    if(!deal&&small&&!day&&!qty)return base('water-count');
    const model=want||(locked?'water_ration_small':'large_bottled_water');
    const initial={day:day||20,model,goal:qty?cnInt(qty[1]):1,exact:Number(!!qty&&!/至少|以上|起码|不低于/.test(q)),bill:Number(!!(total&&pct))};
    if(initial.bill)Object.assign(initial,{sum:+total[1],discount:+pct[1]});
    const r=W.waterBill(initial);
    return base(deal?'water-bill':small?'water-count':'water-seller-stock',{lab:'waterBill',initial,question:'普通水贩 · '+(want?items.get(model).name:'整批结算'),
      items:want?[model]:[],filledWater:r.unlocked?[model]:[],topics:['water-bill','water-supply'],subject:'person:stock-CreateWaterSeller',
      answer:(r.price?'整批付 '+r.price.due+' ¢，省 '+r.price.saved+' ¢。':'')+(want?(day?'第 '+day+' 天，':'按示例第 20 天，')+r.title+'。'+r.detail:'按还没买走的货品合计报价结算。')});
  }
  function liVisitQuestion(q,ids,{base,cnInt,unknown}){
    if(byName.has(norm(q))||/头像|长相|长什么样|形象|编号|外观|真人/.test(q))return;
    if(ids.some(k=>!['pink_alt_injector','common_chemical','restricted_chemical','handnote'].includes(k)))return;
    if(/配方.*(?:配比|怎么配|内容|材料|怎么做)|制作|合成|生产|怎么用|拆出|做法/.test(q))return;
    if(/拆开.*(?:给吗|交|捐|能用)|能不能拆|可以拆/.test(q))return base('li-visit');
    const when=q.match(/第([零一二两三四五六七八九十百千\d]+)天/);
    const day=when?cnInt(when[1]):0;
    if(when&&!(day>=1&&day<=1000000))return unknown();
    const calculate=(k,initial)=>{
      if(day)initial.day=day;
      const r=W.liVisit(initial),headline=initial.stage===1?'初见整批买入':initial.stage===2?'捐赠用品':'初次来访';
      const text=!day&&r.delay?initial.stage===1?r.title+'。初见离店后约 3 天再来。':
        '交付后等 '+r.delay+' 天'+(r.credit?'送配方。':'再来收用品。'):r.title+'。'+r.detail;
      return base(k,{initial,question:'李北文 · '+headline+(day?' · 第 '+day+' 天':''),answer:text});
    };
    if(/没交|没给|没捐|不捐|空手|一件也没|什么都没|没带|0件|没东西|下周|一周后/.test(q))
      return calculate('li-visit',{stage:2,common:0,restricted:0});
    if(/捐|交|给|普通|管制|化学用品/.test(q)&&!/初见|第一次|初次/.test(q)){
      const counts=[0,0],found=new Set();
      const re=/(?:([零一二两三四五六七八九十百\d]+)(?:件|个|份|包|箱)?(?:化学用品[（(]?)?(普通|管制)|(普通|管制)(?:化学用品|用品|[）)])?([零一二两三四五六七八九十百\d]+)(?:件|个|份|包|箱)?)/g;
      if(/[-.]\d|半件/.test(q))return unknown([],[],'请分别填普通和管制用品的整件数。');
      for(const m of q.matchAll(re)){
        const key=(m[2]||m[3])==='管制'?1:0;
        if(found.has(key))return base('li-due');
        found.add(key);counts[key]=cnInt(m[1]||m[4]);
      }
      if(found.size){
        if(counts.some(n=>!Number.isInteger(n)||n<0||n>999))return unknown();
        if(/普通/.test(q)&&!found.has(0)||/管制/.test(q)&&!found.has(1))return base('li-due');
        return calculate('li-due',{stage:2,common:counts[0],restricted:counts[1]});
      }
    }
    if(/什么时候.*配方|配方.*(?:什么时候|哪天|多久)|没(?:有|拿到|收到)?配方|为什么.*(?:没|不).*配方/.test(q))
      return base('li-due',{answer:'先确认回访时已实际交过至少一件用品。没交就会在 7 天后再来收，不会直接送配方。'+L.answers.get('li-visit').conditions[1]});
    if(/收尾|最后|赠品|纯度|配方.*(?:哪|怎么|如何|领取)|送什么|得到什么|手写便签|最后送|奥克莫吸配方$|wanted6_finale/.test(q)&&!/快|几天|多少|多久|初见/.test(q))return base('li-gift');
    if(/最快|几件|几份|捐多少|多少.*用品|多久.*配方|几天.*配方|化学用品.*(?:少|天|快)|普通|管制/.test(q))return base('li-due');
    if(/初见.*(?:离店|走|再来|回访)|第一次.*(?:离店|走|再来|回访)|不买/.test(q)){
      if(day)return base('li-stock',{initial:{stage:1,day},answer:'剧情继续时，初见离店后约内部第 '+(day+3)+' 天回来收用品。买不买这批货都可以。'});
      return base('li-stock',{answer:L.answers.get('li-stock').conditions.at(-1)});
    }
    if(/货单|带什么|卖什么|卖的|卖多少|批发|整批|半价|注射器|多少钱|几支|初见卖|初次卖/.test(q)){
      const left=q.match(/剩(?:下|了)?([零一二两三四五六七八九十\d]+)支/);
      if(left||day)return calculate('li-stock',{stage:1,left:left?cnInt(left[1]):8});
      return base('li-stock');
    }
    if(/交什么|给什么|再来|回访|捐|回来|材料|化学用品|用品|委托|wanted6_supply/.test(q))return base('li-visit');
    if(/初见|什么时候|怎么来|怎么遇到|出现|不来|概率|几率|哪天|会来|第几天|跳过序章/.test(q)){
      if(day){
        const initial={day,stage:0,skip:/跳过序章/.test(q)?1:0};
        const r=W.liVisit(initial);
        return base('li-first',{initial,question:'李北文 · 内部第 '+day+' 天',
          answer:!r.p?r.detail:'已到可抽取的日期。实际概率取决于这组的计数、剩余人选和今天是否已有同组来客。',notes:[L.answers.get('li-first').answer]});
      }
      return base('li-first');
    }
  }
  function farmerVisitQuestion(q,ids,{base,cnInt,unknown}){
    const pid='stock-CreateShadyFarmer',rule=people.get(pid).offers.shadyFarmer;
    if(byName.has(norm(q))||/头像|长相|长什么样|形象|编号|缺货牌|冷却|外观/.test(q))return;
    if(/收购|卖给|收不收|收什么|买我的|会买|买不买|回收/.test(q))return unknown([],[],'可疑的农场主这次只卖货。要找顾客，请查具体物品卖给谁。');
    if(ids.some(k=>!data.farmerVisits.goods.includes(k)&&k!=='meal_cap'))return unknown([],[],'这次货单只核到梦帽菇、咖啡豆、韧棉织物、营养果和梦魇帽菇。');
    const date=q.match(/第([零一二两三四五六七八九十百千\d]+)天/),rep=q.match(/(?:下层区)?(?:声望|信誉)(?:是|为|到|有)?(-?\d{1,4})/);
    const initial={};
    if(date)initial.day=cnInt(date[1]);
    if(rep)initial.standing=+rep[1];
    if(date&&!(initial.day>=1&&initial.day<=1000000)||rep&&Math.abs(initial.standing)>200)return unknown();
    if(/已解锁退休化学家|解锁了退休化学家/.test(q))initial.role=1;
    else if(/化学家开局|开局选了?化学家/.test(q))initial.role=0;
    else if(/没解锁|未解锁|没开退休|农场主开局|药剂师开局/.test(q))initial.role=2;
    if(!ids.length&&/开局|来访|来吗|会来|星期几|哪天|几天|什么时候来|怎么来|条件来|为什么不来|解锁|出现|多久/.test(q)){
      if(!date&&initial.role==null)return base('shady-day');
      const r=W.shadyFarmer(initial);
      return base('shady-day',{initial,question:'可疑的农场主 · '+(date?'内部第 '+initial.day+' 天':'开局与人脉'),
        answer:(!date&&r.ready?'已满足开局或人脉条件。':(initial.role==null?'按已满足开局或人脉条件算，':'')+r.title+'。')+rule.when});
    }
    if(!ids.length&&/卖什么|带什么|卖哪些|带哪些|货单/.test(q))return answer(people.get(pid),'goods',null,'shadyFarmer');
    if(!ids.length&&/声望|信誉|帽菇|不卖/.test(q))return base('shady-cap',{initial});
    if(ids.length!==1||/热量|加工|配方|满级|耗电/.test(q))return;
    const item=ids[0],model=item==='meal_cap'?'dream_cap':item;
    const size=item==='meal_cap'||/中和/.test(q)?4:/大份|大型|巨大/.test(q)?3:/普通|中份/.test(q)?2:/小份|小个|小型/.test(q)?1:0;
    initial.model=model;
    if(model==='dream_cap')initial.size=size;
    if(model==='nutrifruit')initial.fruit=size===2?0:/巨大/.test(q)?3:size===3?2:size;
    const qty=q.match(/([一二两三四五六七八九十\d]+)[份颗件个]/);
    if(qty){
      const n=cnInt(qty[1]);if(n>0&&n<=99)initial.goal=n;
    }
    const r=W.shadyFarmer({...initial,size:initial.fruit??initial.size});
    const cap=['dream_cap','nightmare_cap'].includes(model);
    const key=cap?'shady-cap':model==='coffee_bean'?'shady-coffee':'shady-list';
    const amount=qty||rep||date||size;
    const result=!r.ready?r.title+'。':r.absent||r.blocked||amount?r.detail:model==='coffee_bean'?L.answers.get(key).answer:rule.lines[model];
    const states=model==='dream_cap'&&size?[['','dream_cap_s','base','dream_cap_l','meal_cap'][size]]:
      model==='nutrifruit'&&initial.fruit?[['','nutrifruit_s','nutrifruit_l','nutrifruit_xl'][initial.fruit]]:data.farmerVisits.forms[model];
    const forms=states&&items.get(model).view?{[model]:states}:{};
    return base(key,{initial,question:'可疑的农场主 · '+(item==='meal_cap'?'食用帽菇':items.get(model).name),
      answer:(date&&r.ready?'第 '+initial.day+' 天，'+r.title+'。':'')+result,people:[pid],items:[model],stockForms:forms,
      notes:unique([rule.lines[model],rule.when,rule.gate]).filter(s=>s!==result)});
  }
  function regularThiefQuestion(q,ids,{base,cnInt,unknown,ask}){
    const regular=/普通小偷|常规小偷|黑市小偷/.test(q);
    if(/事件小偷|证物|失窃|食物小偷|窃贼|扒手|缺货|灯牌|暗灯|黑灯|吸引|权重|补位|外观|头像|形象|买我的|卖给谁|遇见|抽到小偷|小偷出现|来访概率|诈骗|换箱|开锁|词条|箱内|里面|抽出|开出|中奖|兑奖|怎么做|怎么用|怎么开|基础价|回收|几格/.test(q))return;
    if(!regular&&/食品|日用品|医疗小偷|材料小偷/.test(q))return;
    const person=people.get('stock-CreateThief'),rule=person.offers.thief;
    const rep=q.replace(/−/g,'-').match(/(?:黑市)?声望(?:达到|是|为|到|有)?(-?\d+(?:\.\d+)?)/);
    if(rep&&Math.abs(+rep[1])>200)return unknown();
    const date=q.match(/第([零一二两三四五六七八九十百千\d]+)天/),day=date?cnInt(date[1]):null;
    if(date&&!(Number.isSafeInteger(day)&&day>0&&day<=1000000))return unknown();
    const initial={standing:rep?+rep[1]:0,...(day?{day}:{}),skip:/跳过序章|不启用序章/.test(q)};
    const alias=[['scratcher_stack',/刮刮乐|刮刮卡/],['common_chemical',/普通化学用品/],['common_medical',/普通医疗用品/]];
    const named=alias.find(([,re])=>re.test(q));
    const targets=unique([...(named?[named[0]]:[]),...ids.filter(k=>rule.lines[k])]);
    if(targets.length>1)return ask('想查普通小偷带哪件商品？','每件货分开算。',targets.map(k=>'普通小偷带'+items.get(k).name+'的概率'));
    const model=targets[0];
    if(!model){
      if(/补缺|前柜|空柜|补货|三件一样/.test(q))return base('thief-fallback');
      if(/哪些卡|几种卡|什么卡|哪些钥匙卡|几种钥匙卡|什么钥匙卡|哪些芯片|几种芯片/.test(q)){
        const chips=q.includes('芯片'),keys=Object.keys(rule.lines).filter(k=>chips?k.startsWith('crypto_module_'):k.endsWith('_keycard'));
        const result=answer(person,'goods',null,'thief');
        result.items=keys;result.prefill={model:keys[0],standing:initial.standing};
        result.answer='普通小偷会分别判定指挥、治安、医疗、工程和服务五种'+(chips?'芯片':'一次性钥匙卡')+'。'+(initial.standing<=-40?'当前黑市声望不够，五种均不能摆出。':'');
        result.notes=[rep?'按黑市声望 '+initial.standing+' 算。':'按黑市声望 0 计算基础概率。',...keys.map(k=>W.regularThief({...initial,model:k}).title),rule.when];
        return result;
      }
      if(/什么时候来|哪天|额外来|每周|周几|排队|几天|冷却|销赃信誉/.test(q)){
        if(!day||!rep)return base('thief-regular');
        return base('thief-regular',{initial,lab:'thiefSupplyRegular',answer:'黑市声望 '+initial.standing+'，'+W.regularThief({...initial,story:!initial.skip}).when});
      }
      if(/哪些箱|箱子|物资箱|几种卡|哪些卡|钥匙卡/.test(q))return;
      if(regular&&/整批|打折|优惠/.test(q))return base('thief-wares',{lab:null,answer:'普通小偷只卖货，没有整批价。灯牌引来的几种同名来客另看对应货单。'});
      if(!ids.length&&/卖什么|带什么|带哪些货|有多少种|货单|哪些商品/.test(q))return base('thief-wares');
      return;
    }
    if(!rep&&(data.thiefStock.boxes[model]||model.endsWith('_keycard')))return;
    if(!/带|卖|有|概率|几率|怎么拿|声望|补缺|补货|空柜|柜台|会出/.test(q))return;
    initial.model=model;
    const rest=data.thiefStock.fallback.includes(model);
    if(rest)initial.check=/只有自己|没有未购|全是自己|只剩自己|前柜空了/.test(q)?1:/还有未购|已有未购|有未买|还没买完/.test(q)?2:0;
    if(rest&&!rep&&!initial.check)return base('thief-fallback',{initial});
    const r=W.regularThief({...initial,story:!initial.skip});
    const note=rest||rep?[]:[rule.lines[model]];
    if(!regular&&model==='evidence_box')note.push('证物库失窃事件另有同名小偷，按事件安排。');
    return base(rest?'thief-fallback':'thief-wares',{question:'普通小偷 · '+items.get(model).name,initial,
      answer:'按黑市声望 '+initial.standing+'，'+r.title+'。'+r.detail,people:[person.id],items:[model],
      visitor:{id:person.id,code:'thief',kind:'goods'},stockViews:person.stockViews,
      notes:unique([...note,...(!rep?['未填黑市声望，先按 0 算。']:[]),rule.when,'按已到店且前柜放得下计算。'])});
  }
  function pettyQuestion(q,ids,{base,cnInt,unknown,ask}){
    if(byName.has(norm(q))||byCode.has(norm(q))||/头像|外观|长相|图片|编号|缺货|灯牌|暗灯|黑灯|权重|补位|吸引力|砍价|议价|买家|小偷|窃贼/.test(q))return;
    if(/收什么|谁收|收不收|会收|卖给扒手|收购|买不买|买走|买我的/.test(q))return unknown([],[],'扒手只卖货。要找买家，请用物品名加“卖给谁”查询。');
    if(/批发|整批|优惠|折扣|全部买|全买/.test(q)){
      const sum=q.match(/(?:未购|合计|总价|还剩|共计|原价|总共|整批)(?:是|为)?(\d+)(?:¢|元|分|块|$)/);
      if(!sum)return base('petty-pay');
      if(+sum[1]>10000000)return unknown();
      const initial={bill:1,sum:+sum[1]},r=W.pettySupply(initial).price;
      return base('petty-pay',{initial,answer:'未购 '+number(r.total)+' ¢，优惠 10%，省 '+number(r.saved)+' ¢，再付 '+number(r.due)+' ¢。'});
    }
    const rep=q.replace(/−/g,'-').match(/(?:黑市)?声望(?:是|为|到|有)?(-?\d+(?:\.\d+)?)/);
    if(rep&&Math.abs(+rep[1])>200)return unknown();
    const standing=rep?+rep[1]:0;
    if(/冷却|来访|来店|怎么来|上门|哪天|几天|什么时候|怎么遇|销赃信誉|出现率|会来|排队|触发/.test(q)&&!ids.length){
      if(!rep)return base('petty-day');
      return base('petty-day',{answer:'黑市声望 '+standing+'，'+(standing>=40?'每天另有 20% 的排队机会，普通冷却不挡这次判定。':'还没有额外排队机会，达到 40 后解锁。')+'普通随机池另算。'});
    }
    if(/只卖|卖什么|卖些什|带什么|带哪些|货单/.test(q))return base('petty-stock');
    const names=[['试剂盒','water_test_container'],['试纸盒','water_test_container'],['净水药瓶','water_tablet_container'],['整瓶净水药片','water_tablet_container'],['红酵母','wine_yeast_red']];
    const alias=names.find(([term])=>q.includes(term));
    const keys=alias?unique([alias[1],...ids.filter(k=>k!==data.processing.packages[alias[1]]?.product&&k!=='wine_yeast')]):ids;
    if(!keys.length)return /带|卖|保底|食品|医疗用品|日用品|必出|黑市|声望|抽|固定/.test(q)?base('petty-stock'):undefined;
    if(keys.length>1)return ask('想查哪一件？','每种商品分别计算。',keys.map(k=>'扒手带'+items.get(k).name+'吗'));
    const model=keys[0],rule=data.pettyStock[model];
    if(!rule){
      const pack={water_tablet:'water_tablet_container',water_test_strip:'water_test_container'}[model];
      if(pack)return base('petty-stock',{initial:{model:pack},items:[pack],stockViews:{[pack]:[data.pettyStock[pack].view]},answer:'扒手带整件包装。'+data.presets[data.pettyStock[pack].view].detail+'没有单独抽散装的记录。'});
      return unknown([model],[],'扒手的 30 种货里没有这件。'+(model.includes('yeast')?'他可能带的是合成酵母。':''));
    }
    if(/怎么做|值多少|哪里用|热量|食用|配方|多少钱/.test(q))return;
    const n=q.match(/([零一二三四五六七八九十百两\d]+)[份件盒瓶个包支张卷袋]/);
    const initial={model,standing,goal:n?cnInt(n[1]):1,exact:Number(/正好|恰好|刚好/.test(q))};
    if(!Number.isSafeInteger(initial.goal)||initial.goal<1||initial.goal>99)return unknown();
    if(rule.wine)initial.wine=!/没(?:有)?(?:解锁|开)|未解锁|未开|没学|不解锁/.test(q);
    if(rule.wine&&initial.wine&&!n&&!rep&&!/已解锁|概率|几率/.test(q))return base('petty-yeast');
    const r=W.pettySupply(initial);
    return base(rule.wine?'petty-yeast':'petty-stock',{initial,question:'扒手 · '+L.viewName(r.visual),people:['stock-CreatePettyThief'],items:[model],stockViews:rule.view?{[model]:[rule.view]}:{},answer:'按黑市声望 '+standing+'，'+r.title+'。'+r.detail,
      notes:[r.visual.preset?.detail,'只算已到店且柜台放得下的情形。',!rep?'未指定声望，先按 0 演算。':''].filter(Boolean)});
  }
  function foodRouteQuestion(q,ids,{base,cnInt,unknown,ask}){
    const juan=/胡安|下层区劳工|wanted7/.test(q),thief=/食[物品]窃贼|foodthief/.test(q);
    if(juan===thief||byName.has(norm(q))||/头像|长相|形象|外观|对话内容|缺货牌|叠加|灯牌|暗灯|议价|砍价|冷却|来访概率|出现概率|补位|上门概率|权重|预算/.test(q))return;
    const person=juan?'stock-CreateWanted7':'stock-CreateFoodThief',name=juan?'胡安 · 下层区劳工':'食物窃贼';
    const pool=juan?data.foodRoutes.juan:Object.keys(data.foodRoutes.thief);
    const alias=[['processed_meat','合成肉'],['processed_milk','代乳'],['processed_juice','果汁'],['galaxy_blend','果糊'],['nutrifruit','营养果']];
    const candidates=ids.length?ids:alias.filter(([,w])=>q.includes(w)).map(([i])=>i);
    const model=candidates.length===1?candidates[0]:null;
    if(/收购|谁收|卖给|收不收|收什么|买走我|会买|买不买/.test(q))return unknown([],[],
      name+'这次来店是卖货。想找买家，请用物品名加“卖给谁”查询。');
    if(candidates.some(k=>!pool.includes(k)))return unknown([],[],name+'这份货单里只核到'+pool.map(k=>items.get(k).name).join('、')+'。');
    if(candidates.length>1)return ask('想查哪件食品的件数？','这几种分开抽取，先选一种。',candidates.map(k=>name+'带几件'+items.get(k).name));
    const date=q.match(/第([零一二三四五六七八九十百千两\d]+)天/),day=date?cnInt(date[1]):null;
    if(date&&(!Number.isSafeInteger(day)||day<1||day>1000000))return unknown();
    const initial={};
    if(juan&&day)initial.day=day;
    if(model)initial.model=model;
    if(juan&&/跳过序章|跳序章/.test(q))initial.skip=true;
    if(juan&&/没见过|初次|首次|第一次|没见到/.test(q))initial.seen=1;
    if(juan&&/已结案|人尽皆知的告密者/.test(q))initial.seen=2;
    if(!model&&/哪天|何时|什么时候|再来|回访|见过|上门|会来|结案|怎么来|几天|来店|到店|怎么遇|出现|见面|怎么触发/.test(q)){
      if(!juan)return base('thief-days');
      if(!day)return base('juan-days',{initial});
      const c=W.juanCalendar({...initial,met:initial.seen!==1,closed:initial.seen===2});
      const random=initial.seen===2?'':c.eligible?'这天也已开放随机名单，抽到这组还要从剩余人选里选。':'这天还没开放随机名单。';
      return base('juan-days',{initial,question:'胡安 · 第 '+day+' 天的日程',answer:(initial.seen?'':'按已见过且仍能来访算，')+c.note+random});
    }
    if(/批发|整批|折扣|优惠|全部买|全买/.test(q)){
      const key=juan?'juan-pay':'thief-pay';
      const sum=q.match(/(?:未购|合计|总价|还剩|共计|原价|总共)(?:是|为)?(\d{1,8})(?:¢|元|分|块|$)/);
      const cut=q.match(/(?:优惠|折扣)(\d{1,3})%/);
      if(!sum&&!cut)return base(key);
      if(sum&&+sum[1]>10000000||cut&&(juan?+cut[1]!==20:+cut[1]<15||+cut[1]>20))return unknown();
      if(!sum||!juan&&!cut)return base(key,{initial:{bill:1,...(sum?{sum:+sum[1]}:{}),...(cut?{discount:+cut[1]}:{})}});
      Object.assign(initial,{bill:1,sum:+sum[1],discount:juan?20:+cut[1]});
      const {price:r,cut:p}=W.foodSupply(juan,initial);
      return base(key,{initial,question:name+' · 整批实付',answer:'未购 '+number(r.total)+' ¢，优惠 '+p+'%，省 '+number(r.saved)+' ¢，再付 '+number(r.due)+' ¢。'});
    }
    if(!/卖|带|量|几[份件个瓶]|多少|抽|固定|保底|满货|全满|必出|黑市|声望|货单|概率|有没有|只[摆有]|至少/.test(q)&&!model)return;
    if(/原价|价格|多贵|单价|值多少|多少钱|热量|保鲜|冰箱|喂|配方|大小|耗电/.test(q))return;
    const key=juan?'juan-qty':model==='nutrifruit'||!model&&/保底|必[带出]|固定|卖什么/.test(q)?'thief-fruit':'thief-qty';
    const rep=q.match(/(?:黑市)?声望(?:是|为|到|有)?(-?\d{1,4})/)||q.match(/(-?\d{1,4})(?:点)?黑市声望/);
    if(!juan&&rep){
      if(Math.abs(+rep[1])>200)return unknown();
      initial.standing=+rep[1];
    }
    const n=q.match(/([零一二三四五六七八九十百两\d]+)[份件个瓶]/);
    if(n){
      const goal=cnInt(n[1]);
      if(!Number.isSafeInteger(goal)||goal<1||goal>99)return unknown();
      initial.goal=goal;
    }
    if(!model&&!(juan&&day))return base(key,{initial});
    const r=W.foodSupply(juan,initial);
    if(juan&&!day)return base(key,{initial,items:[model],answer:items.get(model).name+'先尝试 1 件，再独立抽 4 次。每次为 25% 加内部天数的两倍百分点，最多 100%。'});
    const qty=juan?'内部第 '+day+' 天，':'按黑市声望 '+(initial.standing??0)+'，';
    const target=model?(n?r.title:items.get(model).name+'每单有 '+W.rollPct(1-r.byCount[0])+' 的机会出现'):'三种各自达到 '+r.goal+' 件的机会都是 '+W.rollPct(r.chance);
    return base(key,{initial,question:name+' · 到店货量',people:[person],items:model?[model]:pool,
      answer:qty+target+'。'+r.detail,notes:['按已到店且空间足够计算，未乘来访概率。',L.answers.get(key).answer]});
  }
  function rankQuestion(q,ids,{base}){
    if(/卖给|出售|价格|收购|回收价|谁收|值多少|谁卖|占几格|哪里能获得|有什么用|怎么拿|怎么获得|初次|入会费|邀请|第一次|其他游戏/.test(q))return;
    const guide=/鉴定指南|晋级.*指南|指南.*晋级|肋明治指南|燃料匣指南|鉴定书|升(?:为|到)?大师.*指南/.test(q);
    const cert=/鉴定证|证书|新证|旧证|换证/.test(q),promo=/晋级|晋升|换证|升为|升到|鉴定进度/.test(q);
    if(ids.some(k=>!['cert1','cert2','cert3','cert4','ribwich_guide','fuel_guide','trashcan','dossier'].includes(k)))return;
    if(guide&&/晋级|晋升|升为|升到|大师|雇员/.test(q)&&!/丢了|弄丢|补发|机械手|仿生手/.test(q)){
      const rank=/大师/.test(q)?2:/燃料匣|高级/.test(q)?1:0;
      const book=/雇员/.test(q)?3:/别人|不归我|不是我的/.test(q)?2:/已有|已经有/.test(q)?1:0;
      return base('rank-missing',{initial:{rank,book,cash:500}});
    }
    if(guide)return;
    if(/晋级|晋升/.test(q)&&/拒绝|暂缓|延期|推迟|延后|晚点/.test(q)&&!/入会|房东|设备|高利贷者/.test(q))
      return base('app-wait',{initial:{choice:/拒绝/.test(q)&&!/暂缓|临时|延期|推迟/.test(q)?2:1}});
    if(promo&&/满了|哪天来|什么时候来|何时|最早|当日|当天|第几段|几天后/.test(q)&&!/拒绝|推迟|暂缓/.test(q))return base('rank-when');
    if(!cert||/鉴定客|吸引|招揽|不来|关掉|怎么摆|不想接|停接/.test(q))return;
    const place=/雇员/.test(q)?'hirelingInv':/垃圾桶/.test(q)?'trashInvElement':/档案箱/.test(q)?'docInvElement':
      /展示柜/.test(q)?'showcaseElement':/后柜/.test(q)?'backInvinvElement':/前柜/.test(q)?'frontInvinvElement':'';
    const zone=data.boardRanks.order.indexOf(place)+1;
    const rank=/大师/.test(q)?3:/高级/.test(q)?2:/认证证书/.test(q)?1:0;
    if((promo||/新证|旧证|两张/.test(q))&&/换几张|回收|去哪里|去哪|放到|放哪|位置|在哪里|在哪|几张|两张/.test(q))
      return base('cert-replace',{initial:{zone:zone||5,rank,other:/两张/.test(q)?6:0}});
    if(zone&&/补发|补办|领证|算不算|还会发|有影响|影响|换证|重发|再给/.test(q))
      return base('cert-hire',{initial:{zone,rank,foreign:/不归我|别人|不是我的/.test(q)}});
  }
  function boardQuestion(q,ids,{base,cnInt}){
    if(/卖给|出售|收购|回收|谁收|谁卖|卖价|多少钱|值多少|估价|真值|报价|晋级|升级|升职|工坊|导师手册|怎么计算|怎么鉴定|摆放|展示柜|排名/.test(q))return;
    if(/第[九9]天|教学委托|第一单鉴定|鉴定客/.test(q)&&/机械手/.test(q)&&
      /送|给|留|归|拿|两只|两件|收走|带走|我的吗|要还|属于/.test(q))return base('board-first-job');
    if(!/鉴定委员会|入会|加入鉴定/.test(q)||ids.some(k=>!data.boardVisits.goods.includes(k)))return;
    const skip=/跳过序章|跳序章/.test(q)&&!/没跳|不跳|未跳/.test(q);
    const count=q.match(/(?:推迟|延期|暂缓|延后|稍后再来)(?:了|过)?([零一二三四五六七八九十两百\d]+)次/);
    const n=count&&cnInt(count[1]);
    const isReturn=/第二次|回访|下次|再来一次/.test(q);
    const postponed=Number.isInteger(n)&&n>=0&&n<=10000 ? n : isReturn?1:0;
    const initial={skip,postponed};
    if(/拒绝|不加入/.test(q)&&!/没拒绝|未拒绝|暂时|付不起/.test(q))return base('board-refuse',{initial:{...initial,choice:2}});
    if((/领什么|送什么|拿什么|给什么|会给吗|给哪些|送哪些|送不送|几件/.test(q)||
      /放大镜|初级证书|机械手鉴定指南/.test(q)&&/入会|回访|还给|会给|会送|领到|发放|送我/.test(q))&&!/损坏|补发|没收到|丢了/.test(q))
      return base('board-kit',{initial});
    if(count&&Number.isInteger(n)&&n>=0&&n<=10000){
      const r=W.boardVisits(initial);
      return base('board-return',{initial,question:'推迟 '+n+' 次 · 哪天再谈入会？',
        answer:'按'+(skip?'跳过序章':'正常序章')+'、每天开店计算，第 '+r.day+' 天安排。对话第 '+r.step+' 段给选择。',
        notes:[L.answers.get('board-return').answer]});
    }
    if(/回访|第二次|再推迟|再等|继续延期/.test(q))return base('board-return',{initial:{...initial,choice:1}});
  }
  function permitQuestion(q,ids,{base,cnInt}){
    if(ids.some(k=>k!=='business_permit')||/卖给|卖掉|谁收|收购|出手|回收|卖价|许可证件|自定义|武器|工坊|模组|放几格|占几格|升级|维修|兑换码|卢比/.test(q))return;
    if(/^营业许可证(哪里能获得|怎么获得|怎么拿|有什么用|来源|谁卖|哪里买|基础价多少|占几格|是什么)?$/.test(q))return;
    const lu=/卢/.test(q),business=/营业证|营业执照|营业许可|经营执照|办证|贸易委员会官员|许可提醒/.test(q);
    if(lu){
      if(/后续|第二次|再来|取回|寄放|玩具|物证柜|送什么|谁收|特工|晨访|清晨交谈|形象|长什么/.test(q))return;
      if(/最迟|多久|几天后|最晚|等几天|第几天来/.test(q))return base('lou-day');
      if(/75|七十五|现金|余额|欠租|周供|还贷|房租|没钱/.test(q))return base('lou-cash');
      if(business||/初遇|第一次|首次|怎么触发|为什么没来|怎么还没来/.test(q))return base('lou-first');
      return;
    }
    if(!business&&!/官员.*交货/.test(q))return;
    if(/导师|24天|第二十四天/.test(q)&&!/多少|价格|费用/.test(q))return base('permit-mentor');
    const mention=q.match(/第([零一二三四五六七八九十两百\d]+)天/),day=mention&&cnInt(mention[1]);
    const known=Number.isInteger(day)&&day>0&&day<=1000000;
    const mode=/轻松/.test(q)?0:/困难/.test(q)?2:/挑战/.test(q)?3:/普通/.test(q)?1:null;
    const initial={...(known?{day}:{}),...(mode!==null?{mode}:{})};
    if(/交货|拿货|暂不|给货|拒绝|先不买|抵扣|货物|没买/.test(q)){
      if(known&&day>=45&&day%7===3&&/增加|加多少|涨多少/.test(q)){
        const add=W.businessPermit(initial).add;
        return base('permit-goods',{question:'第 '+day+' 天 · 这周要加多少货？',answer:'原版四档本周都增加 '+add+' ¢。加上前次交货后的余额，合计最低取 10 ¢。',initial});
      }
      return base('permit-goods',{initial:{day:45,...initial}});
    }
    if(/多少|价格|费用|收费|难度|买不起|没钱/.test(q)){
      if(mode===null)return base('permit-cost',{initial});
      const t=W.businessPermit(initial);
      return base('permit-cost',{initial:{...initial,cash:t.fee},question:['轻松','普通','困难','挑战'][mode]+'模式 · 营业许可证要多少钱？',
        answer:'办证费 '+L.number(t.fee)+' ¢。现金够这笔钱才能选购买。',notes:[L.answers.get('permit-date').answer]});
    }
    if(known&&/来|买|办|拿|给/.test(q)){
      const t=W.businessPermit(initial);
      return base('permit-date',{initial,question:'第 '+day+' 天 · 能办营业许可证吗？',
        answer:t.today?'还没办证的话，今天会安排贸易委员会官员。现金够本局办证费才能购买。':'如果仍未办证，第 '+t.date+' 天再检查官员来访。',notes:[L.answers.get('permit-date').answer]});
    }
    if(/几天|哪天|找谁|怎么买|在哪|怎么拿|什么时候|哪里|获得|怎么弄|怎么来/.test(q))return base('permit-date');
  }
  function propertyQuestion(q,ids,{base,cnInt}){
    if(ids.some(k=>k!=='deed')||/卖给|卖掉|谁收|收购|回收|出手|卖价|乔治奥|王尔德|开局|设备|售[水货]机|人脉|股东|升级|批发|买断价|自定义|宽限|图鉴|违约|付不起|还不起/.test(q))return;
    if(/最后一期|末期|只剩(一|1)期/.test(q)&&/还款|贷款|周供|房契|结清|按揭|房贷/.test(q))return base('loan-last');
    if(/房契/.test(q)){
      if(/^房契(哪里能获得|怎么获得|怎么拿|有什么用|来源|谁卖|哪里买|基础价多少|占几格|是什么)?$/.test(q))return;
      if(/买断|首付|按揭|房贷|给|交付|到手|拿到|还清|结清|还完|高利贷|房东/.test(q))return base('deed');
      return;
    }
    const loan=/高利贷|贷款提议|办按揭/.test(q);
    if(/高利贷|贷款|按揭|首付/.test(q)){
      if(/不能选|选不了|灰色|不能点|点不了|点不动|同意.*(灰|钱)|签不了/.test(q))return base('loan-sign');
      if(/拒绝|下周再来|一周后|推迟/.test(q))return base('loan-later');
    }
    if(loan&&/第一次|介绍|初遇|首次|初次/.test(q))return base('loan-intro');
    const dayText=q.match(/第([零一二三四五六七八九十两百\d]+)天/),day=dayText&&cnInt(dayText[1]);
    const known=Number.isInteger(day)&&day>0&&day<=1000000;
    if(/房东/.test(q)&&/买断|全款|直接买下/.test(q)&&!/多少钱|房价/.test(q))return base('buy-shop');
    if(!loan||/还贷|催款|周供|收款|利息|还款|提前|还清|房产|怎么算|首付后/.test(q))return;
    const balance=q.match(/(?:有|现金|存了|攒了|余额)(\d{1,8})(?!\d|天|周|期|倍)/);
    const mode=/轻松/.test(q)?0:/困难/.test(q)?2:/挑战/.test(q)?3:/普通/.test(q)?1:null;
    if(known&&mode!=null&&balance&&+balance[1]<=10000000&&!/没见过|没介绍|还没|扣了|花了|对话时|签约/.test(q)){
      const initial={day,mode,cash:+balance[1],wallet:+balance[1],phase:1},r=W.propertyVisits(initial);
      return base('loan-offer',{initial,question:'第 '+day+' 天 · 已听完介绍，能谈贷款吗？',answer:r.title+'。'+r.detail,
        notes:['按已完成首次介绍、在租、没有明确拒绝且现金保持不变计算。',L.answers.get('loan-offer').answer]});
    }
    if(/多少钱|多少现金|现金.*够|几倍|至少.*钱|攒多少|正式提|要有多少|需要多少|为什么不来/.test(q))return base('loan-offer');
  }
  function landlordQuestion(q,ids,{base,cnInt}){
    if(/房契|高利贷|开局有几台|收购|卖给谁|拒绝压价|要求打折|打几折|能砍|还价|压价|议价|乔治奥|房东的委托|特供|吸引力|不卖|升到|升级材料|没销量|耗电|卖不出|放电|净化|需要几格/.test(q))return;
    const device=/售货机|售水机|贩卖机|售货设备|设备提议|房东的设备/.test(q),daily=/房东/.test(q);
    const allowed=[...data.landlord.goods,'vending_machine','vending_machine_core','vending_fountain','vending_fountain_core','energy_credit'];
    if(ids.some(k=>!allowed.includes(k)))return;
    if(!daily&&device&&/售货机|贩卖机/.test(q)&&/开局|特性|自带电池|送电池/.test(q)&&!/售水机/.test(q))return base('vending-gift');
    const dayText=q.match(/第([零一二三四五六七八九十两百\d]+)天/),day=dayText&&cnInt(dayText[1]);
    const known=Number.isInteger(day)&&day>0&&day<=1000000;
    if(daily&&device){
      const choice=/明确拒绝|不再考虑|永久拒绝/.test(q)?3:/暂时拒绝|拒绝/.test(q)?2:/售水机/.test(q)?1:0;
      const debt=/按揭|还贷|周供/.test(q),settled=/已(?:经)?付清|买断后|已买断|还清后|付清后/.test(q);
      const initial={choice,ownership:settled?2:debt?1:0,day:known?day:43};
      if(/之前已经明确拒绝|已经永久拒绝|以前明确拒绝/.test(q))initial.declined=true;
      if(/已有(?:了)?自动售货机|已解锁自动售货机/.test(q))initial.machine=true;
      if(/已有(?:了)?自动售水机|已解锁自动售水机/.test(q))initial.water=true;
      const key=debt?'landlord-debt':choice>1?'landlord-later':/加租|涨租|租金|房租|钱|费用|收费|价格/.test(q)?'landlord-cost':'landlord-dates';
      if(known||settled||initial.declined||initial.machine||initial.water){
        const r=W.landlordVending(initial);
        return base(key,{question:'房东的设备提议 · 第 '+initial.day+' 天',answer:r.summary+(r.accepted?'租金基数增加 150 ¢。':'')+(r.today&&r.next?'下次检查在第 '+r.next+' 天。':r.today?'没有下一次检查机会。':''),
          initial,notes:[L.answers.get(key).answer,'按上面的店铺条件试算，其他状态可在下方改。']});
      }
      return base(key,{initial});
    }
    if(daily&&!device&&(!known||day===18)&&/批发|整批|货单|卖什么|卖哪些|卖哪几|卖啥|带什么|卖哪四|带什么货|卖香水|卖厕纸|卖巧克力|卖轻食/.test(q)){
      const initial={};
      if(/单买|已买|买走|拿走|没摆|去掉/.test(q)){
        const names=[/香水/,/巧克力/,/轻食|能量棒/,/厕纸/];
        names.forEach((re,i)=>{if(re.test(q))initial['omit'+i]=true;});
        if(!Object.keys(initial).length)return base('landlord-stock');
        const r=W.landlordLot(initial);
        return base('landlord-stock',{question:'房东第 18 天批发 · 剩余商品',answer:r.goods.length?'剩 '+r.goods.length+' 件按原价共 '+r.total+' ¢，整批再付 '+r.due+' ¢。':'没有剩余商品可买。',
          notes:['按提到的商品已不在未购清单中计算，不含前面已经付的钱。'],initial,items:r.goods});
      }
      return base('landlord-stock');
    }
    if(!/房租|交租|租金|房东.*宽限|房东.*收租/.test(q)||/开局|初始|起始|开店福利|出身|水商|水培|农场主|升级|设备|欠条|涨到几倍|首付|按揭|买断|装修|水产|养殖/.test(q))return;
    const late=/宽限|延期|欠租|欠款|缓交/.test(q);
    const initial={mode:/轻松/.test(q)?0:/困难/.test(q)?2:/挑战/.test(q)?3:1};
    if(known)initial.day=day;
    const amount=q.match(/(?:房租|租金)(?:基数)?(?:是|为|从|有|现在)?(\d{1,7})(?!\d)/);
    if(amount&&+amount[1]<=1000000)initial.base=+amount[1];
    if(late&&!/没|未|不能|不想|不用|没有/.test(q))initial.grace=initial.defer=true;
    if((known||amount)&&!/过去|几周后|几个月|自定义|还差|第.+周|第.+次|还欠|欠款\d|欠租\d/.test(q)){
      const r=W.rentCycle(initial);
      if(amount)return base(late?'rent-late':'rent-rise',{question:'房租基数 '+initial.base+' ¢ · 下次交多少',initial,
        answer:'按没有旧欠款'+(initial.defer?'且本周使用宽限':'、正常付款')+'算，本次交 '+r.paid+' ¢，下周应交 '+r.nextDue+' ¢。',
        notes:['按选择的难度和当前租金估算。旧欠款和是否使用宽限可另填。']});
      return base('rent-date',{question:'第 '+day+' 天 · 房东收租吗？',answer:r.wait?'离下个房租日还有 '+r.wait+' 天，第 '+r.date+' 天检查。':'今天是房租日。',initial,
        notes:[L.answers.get('rent-date').answer]});
    }
    if(late)return base('rent-late',{initial});
    if(/怎么涨|涨多少|419|每周涨|增长|涨到|怎么算/.test(q))return base('rent-rise',{initial});
    if(/几天|第几|哪天|何时|什么时候|多久/.test(q))return base('rent-date');
  }
  function wildQuestion(q,ids,{base,cnInt}){
    if(!/王尔德|8376|人脉提醒|周转帮助/.test(q)||/程大爷|爷爷|市场委托|水资源|水商|房租金额|股东|售货机|担保|折扣|花费|采购|多少钱买|股权|水龙头|管道|打折|眼中钉|红人/.test(q))return;
    if(ids.some(id=>!['joe_card','dossier','trashcan'].includes(id)))return;
    if(L.words.get('joe_card').some(w=>q.startsWith(w))&&/哪里能获得|怎么获得|怎么拿|来源|哪里买/.test(q))return;
    if(/^王尔德(?:什么时(?:候|间)|哪天|什么时候会|几时|第几天)(?:会|再)?(?:上门|来|到店|来访)$/.test(q))
      return identify('乔'+q,null,cnInt,()=>null);
    if(/王尔德.*(?:电话号码|电话多少|号码多少|怎么打电话|怎么联系|电话是几)/.test(q))return base('wild-phone');
    if(/周转|救济|财富|总估值|资产下降|破产|来帮忙/.test(q)){
      if(/库存|只看现金|总资产|总估值|估值怎么算|算哪些|算不算|藏匿/.test(q))return base('wild-worth');
      if(/给钱|给多少|送多少|拿多少|现金|恩惠|250/.test(q))return base('wild-amount');
      return base('wild-trend');
    }
    if(/(?:首付|付清|还清|买断|按揭).*(?:补|名片|王尔德|再来|来吗)|王尔德.*(?:首付|还清|付清|买断|按揭)/.test(q)&&!/怎么算|周供|几期|贵|花多少/.test(q))return base('wild-deed');
    if(/升级提醒|催升级|催我升级|提醒升级/.test(q))return base('wild-upgrade');
    if(/名片/.test(q)){
      if(/补|丢|找不到|没有|没给|消失|再送|重发|又送|不见|垃圾桶|藏匿/.test(q))return base('wild-lost');
      if(/怎么拿|怎么得|怎么获得|哪里|在哪里|哪天|什么时候给|如何拿|送|获取|从哪/.test(q))return base('wild-card');
    }
    if(/人脉提醒|提醒打电话|还没打电话|不打电话|哪天提醒/.test(q)){
      const m=q.match(/第([零一二两三四五六七八九十百\d]+)天(?:才|刚|已经)?(?:完成|听完|由王尔德|王尔德)?(?:人脉介绍|介绍人脉)/);
      const start=m?cnInt(m[1]):null;
      if(m&&Number.isInteger(start)&&start>=1&&start<=999995&&!/跳过|困难|挑战|一贫如洗/.test(q))
        return base('wild-slot',{question:'第 '+start+' 天介绍人脉，哪天提醒？',answer:'最早第 '+(start+5)+' 天尝试安排人脉提醒。限允许提醒、未跳序章、不是一贫如洗、没和 8376 通话且尚未排过提醒。',initial:{start,day:start+5,before:4}});
      return base('wild-slot');
    }
    if(/第[4四]天.*(?:介绍|保险)|保险.*(?:哪天|何时|什么时候|怎么开|怎么解锁)|(?:哪天|什么时候).*保险/.test(q))return answer(people.get('visit-wild'),'arrival',null,'insuranceIntroduction');
    if(/(?:介绍人脉|人脉介绍|初始|第[7七]天).*(?:恩惠|多少|解锁)|哪天介绍人脉/.test(q))return base('wild-intro');
  }
  function tutorialQuestion(q,ids,{base}){
    if(/退休|乔治奥|综合卖家|随机|灯牌|水商开局|水培|配装|行情|无尽|版本|旧版|改装|电话/.test(q))return;
    if(/香烟|海明威|真烟|假烟|序章|教学/.test(q)&&!ids.some(k=>k!=='packet_red_cigarette')){
      const day=q.match(/第([三四34])天/);
      if(day&&(/香烟|海明威|真烟|假烟/.test(q)||/序章|教学/.test(q)&&/拾荒客.*(?:卖什么|带什么|卖啥|带啥)/.test(q))){
        if(/跳过序章|跳序章/.test(q)&&!/没跳|不跳/.test(q))return base('intro-smoke',{answer:'跳过序章会关闭第 3、4 天这两次固定来访。其他拾荒客另看货单。'});
        return base('intro-smoke');
      }
      if(/序章|教学/.test(q)&&/香烟|海明威|真烟|假烟/.test(q)&&!/第.{1,4}天/.test(q))return base('intro-smoke');
    }
    if(ids.some(k=>!['bottled_water','water_test_strip','water_ration','water_ration_small'].includes(k)))return;
    if(/(?:预约|教学)(?:来的)?买水客(?:二|2)|预约(?:来的)?第[二2]位买水客/.test(q))
      return answer(people.get('buyer-story_water_buyer2'),'about',null,'story_water_buyer2');
    if(/预约(?:来的)?买水|教学买水客|剧情买水客[一1]|story_water_buyer(?!2)/.test(q)&&!/第二|二号|客二|客2/.test(q)&&/收|验货|要求|幽灵水|预算/.test(q))return base('lesson-buyer');
    const seller=/教学水商|教学卖水|教学水贩|预约水商|预约卖水|剧情水商|storywatervendor|解锁.*水.*(?:两瓶|两只|一瓶|虚标)/.test(q);
    if(!seller||/几天来|什么时候|来的是谁|需要几天|解锁费|解锁要|人脉价格|未解锁|没解锁|未开通/.test(q))return;
    if(/修正|改标签|匹配|测.*(?:还是|价格|原价|不变|改价)|不改价/.test(q))return base('lesson-match');
    if(/多少钱|整批|打折|优惠|几折|批发|一起买|便宜|实付|要付/.test(q)){
      if(/(?:只剩|还剩|剩下|买掉|已买|买走)[一1]瓶/.test(q))return base('lesson-cost',{initial:{step:0,remaining:1},answer:'只剩一瓶未买时，原标价 35 ¢，整批优惠 4 ¢，付 31 ¢。不含之前买走那瓶的付款。'});
      return base('lesson-cost');
    }
    if(/真假|假的|假水|虚标|幽灵水|基础水|纯度|两瓶|几瓶|试纸|真水/.test(q))return base('lesson-bottles');
  }
  function foodTradeQuestion(raw,ids,{base,ask}){
    const t=norm(raw);
    if(/兑奖|押注|号码怎么|中奖|概率|充值|委托|黑市|扔进|丢进|钥匙卡|开箱|回收|抢劫|退货|上锁|瘾君子|序章.*卖家|议价|预算|香水/.test(t))return;
    const target=t.match(/(?:换|报价|给|要)(?:到|取|回|来|得|成|的是|的是不是|我|他|出|多少|几|[一二两三123]|[份袋个张])*(血袋|废金属|刮刮乐(?:彩票)?|彩票)/);
    const named=/贫穷的?拾荒客|第(?:6|六)天.*换|换食物|食物.*换|以物易物.*食物|storyfoodbarter|normalfoodbarter/.test(t);
    if(!named&&!target)return;
    if(!/换|以物易物|交出|收|拿走|放几个|报价|扣几|可不可以|给吗|要什么食物|要哪.*食物/.test(t))return;
    if(named&&/两件|多件|一起拿|扣哪|扣几|拿走|放几个|全部|都扣/.test(t))return base('food-paid');
    if(named&&/来访|几天|哪天来|哪天到|错过|还会来|怎么遇|还能遇|刷出|什么时候来/.test(t))return base('food-regular');
    const reward=target?/血袋/.test(target[1])?0:/废金属/.test(target[1])?1:2:0;
    const [prize,count]=data.foodTrade.sets[reward];
    const other=ids.filter(k=>!target||k!==prize&&!(reward===2&&k==='lottery_ticket'));
    const rewardLabel=count+[' 个',' 份',' 张'][reward]+items.get(prize).name;
    const ticket=target?.[1]==='彩票';
    const clarify=ticket?'能换的是刮刮乐，换不到六号码开奖彩票。':'';
    if(other.length>1)return;
    const intro='贫穷的拾荒客';
    if(!other.length){
      if(!named||!/(?:换|报价|给|收什么|要什么食物|要哪.*食物)/.test(t))return;
      if(/第(?:6|六)天.*不是|别的|别家|第二天/.test(t))return;
      if(!target)return base('food-sets');
      return base('food-sets',{initial:{reward},question:intro+' · 第 '+(reward+1)+' 组',
        answer:clarify+'交出 1 件自己的食物，选第 '+(reward+1)+' 组，换回 '+rewardLabel+'。'});
    }
    let model=other[0],variant='base';
    if(!W.tradeGoods.has(model)||!named&&!data.foodTrade.eligible.includes(model)&&!data.foodTrade.forms[model]&&
       !items.get(model).tags.some(x=>['饮品','水','种子'].includes(x)))return;
    if(!target&&!/收|能换|可以换|换什么|换得|交出|给吗|能用|接受/.test(t))return;
    const neutral=/中和/.test(t)&&!/没中和|未中和|不中和|中和模组/.test(t);
    if(model==='meal_cap'&&neutral)model='dream_cap';
    if(model==='dream_cap'){
      variant=(neutral?'meal_cap':'dream_cap')+(/小份|小号|小型|小梦帽菇/.test(t)?'_s':/大份|大号|大型|大梦帽菇/.test(t)?'_l':'');
      if(variant==='dream_cap')variant='base';
    }else if(data.foodTrade.forms[model]?.fertilized===false&&/受精/.test(t)&&!/未受精|没受精/.test(t))variant='fertilized';
    else if(model==='nutrifruit')variant=/巨大|特大/.test(t)?'nutrifruit_xl':/小份|小号|小型/.test(t)?'nutrifruit_s':/大份|大号|大型/.test(t)?'nutrifruit_l':'base';
    else if(model==='fillerweed'&&/小份|小号|小型/.test(t))variant='fillerweed_s';
    const location=/装在|放在包里|容器内/.test(t)?3:/还没归我|不是我的|没买/.test(t)?2:/前柜/.test(t)?1:0;
    const initial={model,variant,reward,location},r=W.foodTrade(initial);
    const question=L.viewName(r.good)+' · '+intro+'收吗？';
    const value=target?'第 '+(reward+1)+' 组是 '+rewardLabel+'。':'三组中选一组，血袋、废金属或刮刮乐。';
    const response=(r.allowed?(ticket?'': '可以。')+value:'当前不能换。')+clarify+r.reason;
    return base('food-tag',{initial,question,answer:response,subject:'item:'+model,subjectView:variant,visual:r.good,
      items:[model,...(target?[prize]:[])],notes:['按后柜直接放置的一件自有物品判断。适用于换食物的序章教学和同名随机来访。'],
      refs:L.topics.get('food-trade').refs,related:target?['food-paid']:['food-sets']});
  }
  function eleanorQuestion(raw,ids,{base,ask,cnInt}){
    const t=norm(raw);
    if(!/埃莉诺|eleanor/.test(t)||/议价|讲价|砍价|压价|折扣\d|要求折扣|叠加|回满|充能|恢复|补充进度|回充|香水.*剩.*次.*晚|箱内|慰问|包裹|结局攻略|无尽/.test(t))return;
    const p=people.get('eleanor');
    if(ids.some(k=>!Object.values(p.offers).some(r=>Object.hasOwn(r.lines,k))))return;
    const third=/第(?:3|三)(?:次|阶段|回)/.test(t),fifth=/第(?:5|五)(?:次|阶段|回)/.test(t);
    if(third&&fifth)return;
    const saleDay=t.match(/第([零一二两三四五六七八九十百\d]+)天/);
    if(saleDay&&/香水|卖什么|带什么/.test(t)&&!/初遇|起始|警告|叔叔|选择|收尾|攒够|达标|第[三四五六3456]次/.test(t)){
      const offset=cnInt(saleDay[1])-data.stories.starts.eleanor;
      const note='按默认起始日第 '+data.stories.starts.eleanor+' 天推算。';
      if(offset===4)return base('eleanor-three',{notes:[note+'只卖普通款，自动补充型要等收尾来访。']});
      if(offset===8&&!ids.length)return base('eleanor-five',{notes:[note+'须未举报叔叔、帮过她且剧情正常推进。']});
    }
    if(fifth){
      const rule=p.offers.eleanor5;
      if(ids.length===1&&rule.lines[ids[0]]&&/几率|概率|抽到|出不出|有没|带不带/.test(t)){
        const id=ids[0];
        return base('eleanor-five',{subject:'item:'+id,question:items.get(id).name+' · 埃莉诺第五次抽取',items:[id],
          answer:rule.lines[id],notes:[rule.offer,rule.gate],lab:null,prefill:null});
      }
      if(!ids.length&&/卖|带|抽|材料|杂物|整批|攒钱|储蓄/.test(t))return base('eleanor-five');
    }
    if(third&&/香水|卖什么|带什么|整批|攒钱|储蓄|瓶装泉水|卫生棉/.test(t))return base('eleanor-three');
    if(!/叔叔.*卖|叔叔.*收/.test(t)&&/二选一|回礼|净水器|本源|警告.*(?:选|送|奖励|耐久|给什么|香水)/.test(t))return base('eleanor-warn');
    const rec=t.match(/第?([零一二两三四五六七八九十百\d]+)天/);
    if(/来|再见|下次|多久|等几天|什么时候|哪天|何时|几天|收尾|结局|什么时候给/.test(t)){
      const at=/做出选择|选完|选择后|选了/.test(t)?6:/(?<!没)攒够|存够|(?<!未)达标|攒满|满800|到800/.test(t)?5:
        /拾荒回访|上次拾荒|没攒够|第(?:6|六)(?:次|阶段)/.test(t)?4:/帮过|帮完|帮忙后|帮助后|给了50/.test(t)?3:
        /警告后|收到警告|听到警告|被警告/.test(t)?2:/举报了叔叔|已举报叔叔/.test(t)?1:
        /起始日|初遇|第一次见/.test(t)?0:null;
      if(at!=null&&!/第?[零一二两三四五六七八九十百\d]+天.*第?[零一二两三四五六七八九十百\d]+天/.test(t)){
        const day=rec?cnInt(rec[1]):[23,23,29,29,35,35,39][at];
        if(!Number.isInteger(day)||day<0||day>1000000||/[+.\-]\d/.test(raw))return ask('请核对日期','使用已经发生的内部日期，填 0 到 1000000 的整数。');
        const initial={at,day},r=W.eleanorDays(initial),pick=r.rows[0];
        if(!rec&&at===5)return base('eleanor-next');
        const text=rec?(pick.earliest?'最早':'')+'第 '+pick.day+' 天，'+pick.label+'。':
          (pick.earliest?'至少再过 ':'再过 ')+(pick.day-day)+' 天，'+pick.label+'。';
        const common={question:'埃莉诺 · 从'+(rec?'第 '+day+' 天':'这次记录')+'往后算',answer:text,initial,
          notes:[r.note,rec?'按本局实际日期计算，还要满足普通剧情条件。':'下方用示例日期，可改为本局记录。'],lab:'eleanorDays'};
        if(at===6)return base('eleanor',{...common,question:'自动补充型「同步」· 领取日',answer:text,notes:[r.note,common.notes[1]]});
        const code=['eleanorIntro','eleanorIntro','eleanorWarned','eleanor4','eleanorScav','eleanor6'][at];
        const face=data.portraitPools[p.appearance.groups.find(g=>g.codes.includes(code)).pool][0];
        return base('eleanor-next',{...common,visitCode:code,face});
      }
    }
    if(/第四次|第4次|求助|怎么帮/.test(t)&&/帮|要什么|给什么|50|求助/.test(t))return base('eleanor-help');
    if(/攒钱|储蓄|入账|还差|整批买|累计/.test(t)&&!/香水|求助|叔叔/.test(t)){
      const m=t.match(/(?:已有|已经攒了?|目前|攒了|已攒|存了|储蓄(?:是|有)?)(\d+)/);
      if(m&&!/[.\-+]\d/.test(raw)&&Number(m[1])<=1e7){
        const before=Number(m[1]),left=Math.max(0,800-before);
        return base('eleanor-save',{initial:{before},question:'埃莉诺 · 已攒 '+before+' ¢',
          answer:left?'还差 '+left+' ¢ 入账。只计第六次和拾荒回访的成交。':'已达到 800 ¢，后续日期看首次达标日。',
          notes:['整批购买按每件分别打折入账。请把下面示例替换成实际单价。']});
      }
      if(!ids.length)return base('eleanor-save');
    }
  }
  function offerQuestion(raw,ids){
    const s=norm(raw);
    if(/换箱|回收|兑换|开锁|抽出|开出|装进|箱内|里面|买我的|买家|卖给谁|谁收|要收|收购|验货|多少钱|基础价|折扣|加价|贷款|还款|好运水|几格|上锁|灯牌|议价|缺货|词条|用来|形状|博士|补货|分解|制作|怎么用|怎么开|能开|几张|换卡|抽到小偷|小偷出现/.test(s))return;
    const chosen=[...offersByName].find(([word])=>s.includes(word));
    const generic=!chosen&&s.includes('小偷');
    const key=chosen?.[1]||(generic?'thief':null);
    const owner=offerOwners.get(key);
    if(!owner)return;
    const rule=owner.offers[key];
    if(!Object.keys(rule.lines).some(k=>data.crateContents[k]))return;
    const target=ids.length===1&&rule.lines[ids[0]]?ids[0]:null;
    const broad=/物资箱|箱子|箱吗|钥匙卡|哪些卡|什么卡|几种卡/.test(s);
    if(!target&&(!broad||ids.length))return;
    if(!/卖|带|几率|概率|哪天|什么时候|时间|第\d+天|上柜|供货|没货|没有|给我|有吗|出什么|哪种|怎么来/.test(s))return;
    const remain=s.replace(chosen?.[0]||'小偷','');
    const token=target?L.words.get(target).filter(w=>remain.includes(w)).sort((a,b)=>b.length-a.length)[0]:null;
    if(target&&!token)return;
    const rest=remain.replace(token||'','').replace(/^(?:请问|想问下|帮我查下|我想知道)/,'')
      .replace(/(?:黑市|下层区)?声望(?:为|达到|是)?\d+(?:点)?|第?\d+天|初遇后|内部|物资箱|钥匙卡|箱子|哪一天|什么时候|何时|为什么|为啥|怎么|哪[几一天种些]|哪种|什么|几种|几率|有多大|概率|有没有|多少|固定|一定|可能|随机|出现|上柜|供货|卖给我|送给我|来访|回访|出[售现]|能不能|不开|不卖|[的卖带会来得出为是有没能要时才吗呀啊呢几天买给我柜上再到]/g,'');
    if(rest)return;
    const result=answer(owner,'goods',null,key);
    result.items=target?[target]:Object.keys(rule.lines).filter(k=>/箱/.test(s)?!!data.crateContents[k]:k.endsWith('_keycard'));
    if(!result.items.length)return;
    const label=target?items.get(target).name:/箱/.test(s)?'物资箱':'钥匙卡';
    result.question=rule.title+' · '+label;
    const lines=result.items.map(k=>items.get(k).name+'，'+rule.lines[k]);
    if(key==='thief'&&result.items.length)result.prefill={model:result.items[0]};
    const gates=result.items.some(k=>rule.blocked?.includes(k))?[rule.gate]:[];
    result.answer=target?lines[0]:rule.offer;
    result.notes=unique([rule.when,...(target?[rule.offer]:lines),...gates,'前提是本次来访已排到。实际放货还需要柜台空间。']);
    if(key==='wanted1_return'&&target){
      const day=raw.match(/(?<![\d.+-])第?(\d{1,6})天/);
      if(day){
        const pct=Math.min(100,35+Number(day[1]))/(data.crateContents[target]?2:1);
        result.answer='如果内部第 '+Number(day[1])+' 天是回访日，'+label+'的上柜尝试率为 '+pct+'%。';
      }
    }
    if(generic&&target==='evidence_box'){
      result.notes.push('还有同名的事件小偷。'+people.get('visit-evidenceSeller').summary);
      result.people.push('visit-evidenceSeller');
      result.refs=unique([...result.refs,...people.get('visit-evidenceSeller').refs]);
    }
    return result;
  }
  window.PSVisits={counterVisitQuestion,liVisitQuestion,farmerVisitQuestion,foodRouteQuestion,pettyQuestion,regularThiefQuestion,rankQuestion,boardQuestion,permitQuestion,propertyQuestion,landlordQuestion,wildQuestion,tutorialQuestion,foodTradeQuestion,eleanorQuestion,junkerQuestion,marketQuestion,eventQuestion,informationQuestion,saleQuestion,mentorQuestion,lotQuestion,earlySupply,minorSaleQuestion,minorQuestion,storyOffer,offerQuestion,tradeTarget,tradeChoices,followCashChoice,identify,answer,prompts,storyQuestion,supplyReply,supplyQuestion,flowReply,flowQuestion,flowLabs,poolQuestion,bargainQuestion,budgetQuestion};
})();
