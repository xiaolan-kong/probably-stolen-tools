'use strict';
// Keep calculations independent of the DOM. Atlas and Q&A work with no save file.
(() => {
  const lib=window.PSL;
  if(!lib)return;
  const {data,items}=lib, {bands,buyers}=data.water;
  const A=window.Assembler, op=window.AssemblerOperations;
  const need=(ok,reason)=>{if(!ok)throw new RangeError(reason);};
  need(data.build===op.rev5,'资料与配装核心版本不一致，已暂停试算。');
  const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const band=p=>bands.findIndex(v=>p>=v.min);
  const grade=p=>bands[band(p)]?.name||'未知的水';
  const percent=p=>(p/100).toFixed(2)+'%';
  const even=n=>n%1===.5?Math.floor(n)+Math.floor(n)%2:Math.round(n);
  const plumbing=data.processing.plumbing, maxMl=plumbing.limit, maxUl=maxMl*1000;
  const rasMl=items.get('ras_water_tank').fields.capacity/1000;
  const waterMix=data.water.mix;
  function liquidLevel(pct){
    return !pct?0:pct<=15?10:pct<=35?25:pct<=65?50:pct<=90?75:100;
  }
  function liquidClass(bytes){
    const f=Math.fround,[r,g,b]=bytes.map(x=>f(x/255));
    if(bytes.every(x=>x===255))return 'blue';
    const v=Math.max(r,g,b),span=f(v-Math.min(r,g,b));
    if(v<.25||f(span/v)<.25)return 'dark';
    const [offset,p,q]=b>g&&b>r?[4,r,g]:g>r?[2,b,r]:[0,g,b];
    const h=f(f(offset+f(f(p-q)/span))/6),deg=f(f(h<0?h+1:h)*360);
    return deg>=170&&deg<=260?'blue':deg<=60||deg>=330?'red':'dark';
  }
  function waterLook(id,parts){
    need(Object.hasOwn(waterMix.examples,id),'请选择可核对的容器。');
    const item=items.get(id),capacity=item.fields.capacity,f=Math.fround;
    need(Array.isArray(parts)&&parts.length===waterMix.components.length&&
      waterMix.components.every((_,k)=>int(parts[k],0,capacity)),'七种水成分都要填整数微升，不能为负或超过容量。');
    const volume=parts.reduce((a,b)=>a+b,0);
    need(volume<=capacity,'总量超出 '+lib.number(volume-capacity)+' µL，请减少装量。');
    const pct=Math.trunc(volume*100/capacity),purity=volume?Math.trunc(parts[0]*10000/volume):-1;
    const total=[0,0,0];
    let weight=0;
    for(const [i,c] of waterMix.components.entries()){
      const n=f(f(parts[i])*c.weight);
      weight=f(weight+n);
      for(let j=0;j<3;j++){
        const channel=f(parseInt(c.color.slice(j*2,j*2+2),16)/255);
        total[j]=f(total[j]+f(channel*n));
      }
    }
    const bytes=total.map(s=>weight?even(f(255*f(s/weight))):0);
    const color=bytes.map(x=>x.toString(16).padStart(2,'0')).join(''),cat=liquidClass(bytes);
    const assigned=id!=='water_tank',single=assigned&&item.view.states.some(s=>s.key==='blue');
    const level=liquidLevel(pct);
    const view=assigned&&pct?cat+(single?'':'_'+level):'base';
    const sample=lib.viewOf(id,view);
    need((sample.variant?.key||'base')===view,'缺少对应液面，暂不显示。');
    const g=volume?band(purity):-1;
    return {capacity,volume,pct,purity,grade:volume&&g<0?6:g,cat,color,bytes,assigned,level,single,view,sample};
  }
  const pipeCost=values=>networkSteps(plumbing.upgrades,values);
  function networkSteps(steps,{from=0,to=3,difficulty='normal',pillar=false,wild=0,foreign=false,outside=0,favor=0}={}){
    const d=plumbing.difficulty[difficulty],f=Math.fround;
    need(d&&int(from,0,3)&&int(to,1,3)&&int(wild,-1,1)&&int(outside,0,20)&&int(favor,0,1000000),'请核对人脉进度、难度与优惠。');
    let ratio=f(d.upgradePriceMultiplier);
    if(pillar)ratio=f(ratio*f(.85));
    if(wild)ratio=f(ratio*f(wild>0?.9:1.1));
    const rows=steps.slice(from,to).map((u,i)=>{
      // Each chain shares one specialist group. The first purchase opens it for subsequent prices.
      const multiplier=foreign&&!from&&!i?2+outside:1;
      const cost=even(u.price*f(ratio*multiplier));
      return {name:u.name,cost,multiplier};
    });
    const total=rows.reduce((s,r)=>s+r.cost,0);
    return {rows,total,used:Math.min(total,favor),cash:Math.max(0,total-favor)};
  }
  function liquidMicrolitres(ml,min=1){
    const ul=Math.round(ml*1000);
    need(Number.isFinite(ml)&&int(ul,min,maxUl)&&Math.abs(ml*1000-ul)<1e-7,
      '请填 '+min/1000+' 至 '+maxMl+' mL，最多三位小数。');
    return ul;
  }
  function tapFill({capacity=plumbing.start,steps=2,purity=90,prior=0,impurity}={}){
    const {dose,ranges}=plumbing,pt=Math.round(purity*100);
    const total=liquidMicrolitres(capacity),start=liquidMicrolitres(prior,0);
    need(int(steps,1,100),'请核对实际接水次数。');
    need(start<=total,'已有液量不能超过容器容量。');
    need(impurity==null||int(impurity,0,start),'原有杂质不能超过已有液量。');
    need(Number.isFinite(purity)&&Math.abs(pt-purity*100)<1e-7&&Object.values(ranges).some(([a,b])=>pt>=a&&pt<=b),
      '每日沟渠水为 80.00% 至 89.99%，铁锈水为 90.00% 至 91.50%，最多两位小数。');
    const added=Math.min(dose*steps,total-start),volume=start+added,room=total-volume;
    // WaterHelper.AddWater rounds the water component up once per action, even for the very last drop.
    const waterIn=amount=>Math.trunc((amount*pt+9999)/10000);
    const fresh=Math.trunc(added/dose)*waterIn(dose)+waterIn(added%dose);
    const water=start&&impurity==null?null:fresh+start-(impurity||0);
    return {volume,room,added,water,actual:water==null?null:Math.trunc(water*10000/volume),
      full:Math.ceil((total-start)/dose),more:Math.ceil(room/dose)};
  }
  function reservoir({current=plumbing.start,material=0,count=1}={}){
    const gains=[plumbing.scrap,...plumbing.ingots];
    need(int(current,plumbing.start,maxMl)&&current%1000===0,'请填 20,000 至 50,000 mL 之间的整升储水罐容量。');
    need(int(material,0,gains.length-1)&&int(count,1,100),'请核对废金属或金属锭档位和次数。');
    const gain=gains[material],remaining=maxMl-current,needed=Math.ceil(remaining/gain),actions=Math.min(count,needed);
    const added=Math.min(remaining,gain*actions);
    return {current,gain,actions,needed,added,lost:gain*actions-added,after:current+added};
  }
  const surfaces = {basePower:'energy',performanceRatio:'performanceRatio',qualityRatio:'qualityRatio',efficiencyRatio:'efficiencyRatio',
    performanceReducesPower:'reducesPower',baseProcessingSpeed:'speed'};
  function machine(id,performance=0,quality=0,efficiency=0,blast=false) {
    const f=items.get(id)?.fields;
    need(f?.energy!==undefined && A.profiles[id],'这件物品没有可用的原版机器模型。');
    need([performance,quality,efficiency].every(n=>int(n,-1000,1000)),'请填入 −1000 至 1000 的整数属性。');
    const v=Object.fromEntries(Object.entries(surfaces).map(([key,name])=>[key,f[name]??0]));
    if(id==='water_purifier') {
      v.purityCaps=op.purityCaps;
      v.purityThresholds=data.water.caps.filter((s,k)=>k>0&&s.cap!==data.water.caps[k-1].cap).map(s=>s.q);
    }
    if(id==='mirage_projector') {
      v.projectorPerformanceRatio=Math.max(1,v.performanceRatio);
      v.projectorQualityRatio=Math.max(1,v.qualityRatio);
    }
    const stats=A.fromStats({identifier:id,formal:true,parameters:v},{performance,quality,efficiency},blast);
    // The planner reports nonnegative target tiers. An actual smelt applies a signed change
    // to the ingredient grade first. No flux is assumed here.
    if(id==='furnace')return {...stats,output:Math.trunc(quality/100)-(blast?1:0),label:'助熔前成色修正（档）'};
    return stats;
  }
  function cellPrice(id,charge) {
    const item=items.get(id);
    need(item?.cellValue&&int(charge,0,item.fields.charge),'请填 0 到储电上限之间的整数。');
    const [base,percent]=item.cellValue;
    const pct=Math.trunc(charge*100/item.fields.charge);
    const view=item.view.states[[90,70,50,30,10,1,0].findIndex(t=>pct>=t)].key;
    return {value:base+Math.trunc(charge*percent/100),pct,view};
  }
  function vesselValue(id,ml) {
    const item=items.get(id),ul=Math.round(ml*1000);
    need(item?.waterTrade&&Number.isFinite(ml)&&int(ul,0,id==='water_tank'?maxUl:item.fields.capacity)&&Math.abs(ml*1000-ul)<1e-7,
      '装入量不能超过容器上限，毫升最多保留三位小数。');
    const liquid=Math.round(data.water.quote.perLitre*ul/1000000);
    return {liquid,shell:item.fields.vesselPrice,volume:ul,fill:ul>item.fields.capacity?null:Math.trunc(ul*100/item.fields.capacity)};
  }
  // ComposeItemValue uses round-to-even. A nonempty vessel's shell receives only
  // the non-event market component. The liquid and shell have already rounded once.
  function stagedQuote({raw,innate=0,casing=0,filled=false,market=0,event=0,final=100}){
    need(int(raw,0,10000000)&&int(casing,0,10000000)&&int(innate,-1000,1000)
      &&int(market,-1000,1000)&&int(event,-1000,1000)&&Number.isFinite(final)&&final>=0&&final<=1000,
      '请核对基础值与各阶段修正。');
    const adjusted=Math.max(0,raw*(1+innate/100)),ratio=Math.max(0,1+market/100);
    const before=filled&&casing>0&&event?
      adjusted*ratio+casing*Math.max(0,1+(market-event)/100):(adjusted+casing)*ratio;
    return even(before*(final/100));
  }
  function vesselQuote(id,ml,grade,{wear=0,market=0,event=0,final=100}={}){
    const v=vesselValue(id,ml),q=data.water.quote;
    // The explicit "unknown water" display (<35%) falls back to condition 5.
    // It must stay distinct from a missing measurement and from the actual grade-5 name.
    need(!v.volume||int(grade,0,q.modifiers.length),'请按当前显示的水质选择档位。');
    need([0,...q.wear].includes(wear),'请核对外壳磨损。');
    const innate=v.volume?q.modifiers[grade===6?5:grade]:0;
    const casing=Math.round(v.shell*Math.max(0,1+wear/100));
    const value=stagedQuote({raw:v.liquid,innate,casing,filled:!!v.volume,market,event,final});
    // Only the measured full samples have a known mixture for the other grades.
    const level=liquidLevel(v.fill);
    const item=items.get(id),single=item.view?.states.some(t=>t.key==='blue');
    const view=!level||!item.view?'base':grade===0?(single?'blue':'blue_'+level):
      item.waterVessel&&grade<6&&v.volume===item.fields.capacity?'water_'+grade:null;
    return {...v,innate,casing,value,base:v.shell+v.liquid,view};
  }
  // Use one state for the icon, the breakdown and the amount on every page.
  function quoteBill(v){
    const i=items.get(v.model);
    need(i?.cellValue||i?.waterTrade,'请选择一种容器或储电电池。');
    const {number}=window.PSL;
    if(i.cellValue){
      const r=cellPrice(i.id,v.charge),[base,pct]=i.cellValue;
      return {...r,title:`${i.name} · ${v.charge} 点估值 ${number(r.value)} ¢`,
        detail:`底值 ${base} ¢，余电折合 ${r.value-base} ¢${pct===100?'':'（每点按 '+pct+'% 折算，总和向下取整）'}。电量显示 ${r.pct}%${!r.pct&&v.charge?'，仍有余电':'，图示按百分比分档'}。`};
    }
    const {ml,grade,wear=0,market=0,event=0,final=100,actual=-1}=v;
    const r=vesselQuote(i.id,ml,grade,{wear,market,event,final});
    const band=g=>g===6?'未知的水':data.water.bands[g].name;
    const volume=ml?number(ml)+' mL '+band(grade):'空容器';
    const title=`${i.name} · ${volume}估值 ${number(r.value)} ¢`;
    const detail=(r.fill===null?'仅适用于已扩容到能装下本次用量的储水罐。':'')+
      (ml?`液体体积基值 ${r.liquid} ¢，水质按 ${100+r.innate}% 计。`:'')+
      `容器底价 ${r.shell} ¢${wear?'，磨损后计 '+r.casing+' ¢':''}。`+
      (r.view?.startsWith('water_')?'水色取该档的一种满装样本，实际配比可能不同。':'')+
      (market||event||final!==100?`行情按 ${Math.max(0,100+market)}% 计${event&&ml?'，壳单算 '+Math.max(0,100+market-event)+'%':''}，最后乘 ${final}%。`:'');
    if(ml&&actual>=0&&actual!==grade){
      const next=vesselQuote(i.id,ml,actual,{wear,market,event,final});
      return {...r,view:null,title:title.replace('估值','揭示前估值')+'，揭示为'+band(actual)+'后 '+number(next.value)+' ¢',
        detail:detail+'揭示后液体按 '+(100+next.innate)+'% 计。',revealed:next.value};
    }
    return {...r,title,detail};
  }
  const effects=Object.freeze({
    moisture_farm:'质量决定新水档位，性能影响标称产量。质量累计到 50%、100%、150% 分别升至基础水、优质水、纯水。多台同时工作还要分摊空气。',
    water_purifier:'质量改变净化上限，性能影响每晚处理量。试算的单晚去除量用 6 L、初始纯度 98% 的水对照。',
    hydroponic:'质量除以 2，向零取整后修正收获基数。结果受种子、特性、健康度和专用模组影响。',
    plant_dna_manipulator:'质量除以 2 后向零取整，计入相关操作成功率。还要看有效复杂度，最终限制在 5% 至 100%。',
    wine_rack:'基础每天催陈 1 天，质量每满 125% 才多 1 天。性能与效率也会影响耗电。',
    furnace:'质量除以 100 后向零取整，负数也能降档。普通熔炼只看此修正，最终成色还要合入矿料、助熔剂和专用模组。单加性能不提高普通熔炼档位。',
    mirage_projector:'吸引力从 100 起算，分别加上性能除以 4 和质量除以 2 的整数部分，最低为 0。',
    recycler:'质量改变配方进度倍率，最低 25%。每份还有单独上限，累计到 100% 才有产物。',
    deconstructor:'产出系数从 100% 起算，加上质量的一半并向零取整，最低为 0。处理上限按零件数计算。',
    evaporator:'质量对应馏出液回收率，最低 0%，最高 100%。性能影响单轮可蒸发的体积，实际还受可蒸发液体总量限制。',
    deal_maker:'成功率加成从 10 个百分点起，质量每满 10% 再加 1 个百分点。性能和效率相加后一起折算耗电。仅核到机器定义，正常获取途径待核。',
    printer:'品质修正只对读取该项的打印结果生效。普通产量不会因为装了质量模组就增加。',
    security_alarm:'阻止率读取性能。通用槽能接收质量模组，单加质量不会提高阻止率。',
    desequencer:'处理速度读取性能。通用槽能接收质量模组，没有查到质量改变进度的分支。'
  });
  function moduleChange(id,m,prior={}) {
    need(items.get(id)?.generalSlot&&m?.programmable,'请选通用模组和支持的机器。');
    const sample=after=>{
      const [p,q,e]=['performance','quality','efficiency'].map(k=>(prior[k]??0)+(after?m.fields[k]:0));
      const r=machine(id,p,q,e);
      let reading;
      switch(id){
        case 'moisture_farm':reading=bands[5-r.tier].name+' · 标称 '+lib.number(r.output)+' mL';break;
        case 'water_purifier':{
          const first=purify({ml:6000,purity:98,performance:p,quality:q,efficiency:e});
          reading='纯度上限 '+r.output.toFixed(2)+'% · 示例每晚去除 '+lib.number(first.removed/1000)+' mL';break;
        }
        case 'furnace':reading='普通熔炼 '+(r.output>0?'+':'')+r.output+' 档';break;
        case 'wine_rack':reading='每晚催陈 '+r.output+' 天';break;
        case 'mirage_projector':reading='吸引力 '+r.output;break;
        case 'security_alarm':reading='阻止率原值 '+r.output+'%';break;
        case 'evaporator':{
          const limit=even(f32(300000*Math.max(0,f32(1+f32(p/100)))));
          reading='蒸发上限 '+lib.number(limit/1000)+' mL · 馏出液回收率 '+r.output+'%';break;
        }
        case 'deal_maker':reading='成功率加成 '+r.output+' 个百分点';break;
        case 'deconstructor':case 'recycler':{
          const v=salvage({id,performance:p,quality:q,efficiency:e});
          reading='产出系数 '+v.yieldPercent+'% · 每晚上限 '+v.perNight+(id==='deconstructor'?' 个零件':' 件');break;
        }
        default:reading='处理速度 '+r.output;
          if(id==='hydroponic')reading+=' · 收获修正 '+r.adjustedQuality+'%';
          if(id==='plant_dna_manipulator')reading+=' · 成功率修正 '+r.adjustedQuality+' 个百分点';
          if(id==='printer')reading+=' · 品质修正 '+r.adjustedQuality;
      }
      return {performance:p,quality:q,efficiency:e,reading,power:r.power};
    };
    const before=sample(false),after=sample(true);
    const cost=after.power-before.power;
    const power=cost>0?'多耗 '+cost+' 电':cost<0?'省 '+(-cost)+' 电':'耗电不变';
    const changed=before.reading!==after.reading;
    return {before,after,changed,cost,summary:(changed?'指标变化，':'所列指标不变，')+power+'。'};
  }
  const axes=['performance','quality','efficiency'];
  const axisLabels={performance:'性能',quality:'质量',efficiency:'效率'};
  const bayName={basic:'初始',one:'扩建 1 级',two:'扩建 2 级',fixed:'固定'};
  const moduleName=i=>(i.variant&&i.variant.key!=='base'?i.variant.label.split(' · ')[0]+' ':i.view?'原形':'')+i.name;
  const moduleStats=fields=>axes.filter(k=>fields[k]).map(k=>axisLabels[k]+(fields[k]>0?' +':' ')+fields[k]+'%').join('、');
  const moduleOf=code=>{
    need(Object.hasOwn(data.plans,code),'请选择有原版形状记录的通用模组。');
    return lib.viewOf(...code.split(':'));
  };
  function modulePlan({machine:id,model,stage=0,mode=0,quantity=1,performance=0,quality=0,efficiency=0}){
    const module=moduleOf(model),machine=items.get(id);
    need(machine?.boards&&module.fits.includes(id),'这台机器没有核实的通用装配区。');
    need(int(stage,0,machine.boards.length-1),machine.name+'不支持这一级扩建。');
    need(int(mode,0,2)&&(mode||int(quantity,1,100)),'请核对件数和装配方式。');
    const board=machine.boards[stage],layout=data.boards[board];
    const grid=layout.map(row=>[...row].map(c=>c==='1'?-1:0));
    const width=layout[0].length,height=grid.length,room=grid.flat().filter(n=>n===0).length;
    const single=data.plans[model][board],mixed=data.mixedPlans[module.id];
    const limit=single.length;
    const desired=mode===1?limit:mode===2?mixed.rows[board].length:quantity;
    const boardLabel=bayName[board]+' '+width+' × '+height+' · '+room+' 格可用';
    if(!mode&&quantity>limit)return {fits:false,module,board,limit,desired,boardLabel,layout,
      title:moduleName(module)+'放不下 '+quantity+' 块，空板最多 '+limit+' 块'};
    const selected=mode===2?mixed.rows[board]:single.slice(0,desired).map(p=>[model.split(':')[1],...p]);
    const delta={performance:0,quality:0,efficiency:0},parts={};
    let filled=0;
    for(const [n,[key,x,y,rotation,flip]] of selected.entries()){
      const it=lib.viewOf(module.id,key);
      for(const axis of axes)delta[axis]+=it.fields[axis];
      (parts[key]??=[]).push(n+1);
      const piece={width:it.shape[0].length,height:it.shape.length,cells:[]};
      it.shape.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='#')piece.cells.push({x,y});}));
      const shape=A.transform(piece,rotation,!!flip);
      for(const p of shape.cells){
        need(grid[p.y+y]?.[p.x+x]===0,'摆放示例与当前格板不一致。');
        grid[p.y+y][p.x+x]=n+1;filled++;
      }
    }
    const pieces=Object.entries(parts).map(([key,numbers])=>({item:lib.viewOf(module.id,key),n:numbers.length,numbers}));
    const totals=mode?{performance:0,quality:0,efficiency:0}:{performance,quality,efficiency};
    const name=mode===2?module.name+'混排':moduleName(module);
    const change=moduleChange(id,{...module,fields:delta},totals);
    const title=name+' × '+desired+'，'+moduleStats(delta);
    const totalsLabel=axes.filter(k=>delta[k]).map(k=>axisLabels[k]+' '+change.before[k]+'% → '+change.after[k]+'%').join('、');
    return {fits:true,module,pieces,name,title,totalsLabel,delta,desired,board,boardLabel,grid,limit,room,filled,
      goal:axisLabels[mixed.target],...change};
  }
  function modulePreview(v){
    const main=modulePlan(v),configs=[main];
    if(v.rival&&v.rival!==v.model&&!(v.mode===2&&v.rival.split(':')[0]===main.module.id))
      configs.push(modulePlan({...v,model:v.rival}));
    const baseline=configs.find(c=>c.fits)?.before;
    const machine=items.get(v.machine);
    const line=c=>c.fits?c.name+' × '+c.desired+'，'+c.totalsLabel+'，'+c.after.reading+'，耗电 '+c.after.power+'。':c.title+'。';
    let headline=configs.map(line).join('');
    if(main.fits&&configs.length===1){
      const reading=main.changed?main.before.reading+' → '+main.after.reading:main.after.reading+'，所列指标不变';
      const power=main.cost?'耗电 '+main.before.power+' → '+main.after.power:'耗电仍为 '+main.after.power;
      headline=main.name+' × '+main.desired+'，'+main.totalsLabel+'。'+reading+'，'+power+'。';
    }
    return {machine,configs,main,baseline,headline};
  }
  function purify({ml,purity,impurity,quality=0,performance=0,efficiency=0,supply=null}) {
    const total=liquidMicrolitres(ml);
    if(impurity==null) {
      need(Number.isFinite(purity)&&purity>=0&&purity<=100 && Math.abs(Math.round(purity*100)-purity*100)<1e-7,
        '请填 0 到 100 的纯度，最多两位小数。');
      impurity=Math.round(total*(10000-Math.round(purity*100))/10000);
    }
    need(int(impurity,0,total),'杂质微升数应在 0 与容器内总量之间。');
    need(supply===null||int(supply,0,1000000),'可用电量应为非负整数。');
    const stats=machine('water_purifier',performance,quality,efficiency);
    const water=total-impurity;
    // Only the total of non-water parts affects purity. The individual order matters for waste recovery.
    const run=op.purify({total,water,supply,parts:{physical_contaminant:impurity}},stats);
    const limit=Math.trunc(total*(10000-Math.round(stats.output*100))/10000);
    const reason=water===0?'没有水成分':run.powered===false?'电量不足':impurity<=limit?'已到本档可处理上限':
      run.removed===0?'本晚处理量为零':run.removed+limit===impurity?'本晚已达到处理上限':'本晚受去除量限制';
    return {...run,reason,limit,impurity,water,total,cap:stats.output,power:stats.power,used:run.removed>0?stats.power:0,
      before:grade(Math.trunc(water*10000/total)),after:grade(Math.trunc((water+run.removed)*10000/total))};
  }
  // Advance only while the water composition, available power and quality cap still allow it.
  // Between two changes in integer purity the nightly budget is constant. Advance a whole
  // run of such nights in one step, including the cap's potentially shorter last cycle.
  function waterNights({target=99.9,...settings}){
    const goal=Math.round(target*100);
    need(Number.isFinite(target)&&int(goal,0,10000)&&Math.abs(goal-target*100)<1e-7,'目标纯度需要 0 至 100 之间的数字，最多两位小数。');
    let r=purify(settings);
    const {total,power,cap}=r,stock=settings.supply??null;
    let left=r.impurity,nights=0,used=0,reason='达到目标';
    const at=()=>Math.trunc((total-left)*10000/total);
    const start=at(),steps=[];
    while(at()<goal){
      if(!r.removed){reason=r.reason;break;}
      const delta=Math.ceil((at()+1)*total/10000)-(total-left);
      const series=Math.min(Math.ceil(delta/r.removed),stock==null?Infinity:Math.floor((stock-used)/power));
      const removed=Math.min(left-r.limit,series*r.removed);
      need(series>=1&&removed>0,'请核对运行电量、容器和处理预算。');
      nights+=series;
      left-=removed;
      used+=series*power;
      steps.push({nights,removed,actual:at(),series});
      if(at()<goal)r=purify({...settings,impurity:left,supply:stock==null?null:stock-used});
    }
    return {start,goal,nights,left,used,power,cap,reason,steps,actual:at(),reached:at()>=goal};
  }
  // For any fixed running count k, the dilution factor is common. Sum the k largest
  // contributions *after* rounding per machine and applying the available space.
  function air(rows,maxBand=5) {
    need(Array.isArray(rows)&&rows.length>0&&rows.length<=64&&int(maxBand,0,5),'请输入 1 至 64 台机器与有效目标水质。');
    const base=rows.map(({performance=0,quality=0,efficiency=0,room=maxMl,supply=null,enabled=true},index)=>{
      need(int(room,0,maxMl),'容器余量请填 0 至 '+maxMl+' mL 的整数。');
      need(supply===null||int(supply,0,1000000),'可用电量应为非负整数。');
      const s=machine('moisture_farm',performance,quality,efficiency);
      const eligible=enabled&&room>0&&(supply===null||supply>=s.power);
      return {index:index+1,raw:s.output,power:s.power,room,eligible,band:5-s.tier,grade:bands[5-s.tier].name,
        reason:!enabled?'未参与':room<=0?'没有余量':!eligible?'电量不足':''};
    });
    const n=base.filter(r=>r.eligible).length;
    const at=k=>base.map(row=>{
      const share=row.eligible?Math.round(A.sharedOutput(row.raw,Math.max(k,1))*1000):0;
      const actual=Math.min(share,row.room*1000);
      return {...row,share,actual,target:row.band<=maxBand?actual:0};
    });
    const current=at(n);
    let best={total:0,count:0,indices:[]};
    for(let k=1;k<=n;k++){
      const candidates=at(k).filter(x=>x.eligible).sort((a,b)=>b.target-a.target||a.index-b.index).slice(0,k);
      const total=candidates.reduce((sum,r)=>sum+r.target,0);
      if(total>best.total)best={total,count:k,indices:candidates.map(r=>r.index).sort((a,b)=>a-b)};
    }
    return {n,rows:current,all:current.reduce((sum,r)=>sum+r.actual,0),target:current.reduce((sum,r)=>sum+r.target,0),best};
  }
  function visitDates({day,merchant='',gate=0,blocked=false}) {
    need(int(day,0,10000000)&&int(gate,0,2),'请填非负整数的内部天数，并核对解锁条件。');
    const rows=data.processing.weekly.filter(t=>!merchant||t.person===merchant);
    need(rows.length,'这位来客没有核实过的退休商人周表。');
    return rows.map(t=>{
      const next=day<=t.first?t.first:day+(t.day-day%7+7)%7;
      const today=next===day;
      return {...t,today,next,after:today?day+7:next,
        status:!today?'日期未到':blocked?'被缺货牌挡住':gate===2?'未满足开局或解锁条件':gate===1?'通过日程检查':'还需核对开局、解锁和缺货牌'};
    }).sort((a,b)=>a.next-b.next);
  }
  function bottleRun({bottle,upgrades,power,quantity=1,space=true}) {
    const {bottles}=data.processing,type=bottles.find(t=>t.id===bottle);
    need(type&&int(upgrades,0,9)&&int(power,0,10000000)&&int(quantity,1,1000000),'请核对瓶型、0 到 9 次升级、可用电量和正整数瓶数。');
    const width=4+bottles.filter(t=>t.level&&upgrades>=t.level).length;
    const remaining=Math.max(0,type.level-upgrades),cost=quantity*type.cost;
    const possible=Math.floor(power/type.cost),printed=remaining||!space?0:Math.min(possible,quantity);
    return {...type,width,remaining,cost,possible,printed,spent:printed*type.cost,
      left:power-printed*type.cost,short:Math.max(0,cost-power)};
  }
  // Category buyers, predicted invitations and ordinary rerolls have different gates.
  function shelfGate({day=14,skip=false,attraction=250}={}){
    need(int(day,0,10000000)&&int(attraction,0,10000000),'请填写有效的内部日和店铺吸引力。');
    return !skip&&day===1?'正常序章第 1 天不按展示柜货物类别选客。':
      attraction<100?'店铺吸引力不足 100，不按展示柜货物类别选客。':'';
  }
  function shopRating({level=0,side=false,waste=0,boost=0}={}){
    need(int(level,0,3)&&int(waste,0,10)&&int(boost,0,1000000),'请核对翻新次数、垃圾等级和生效的投影加成。');
    const baseValue=250+150*level-(side?50:0);
    const loss=waste<=2?0:Math.trunc(baseValue*(waste*5/100));
    return {baseValue,loss,boost,value:baseValue-loss+boost};
  }
  const randomDraws=(day,skip,wanted,left)=>((!skip&&day<=13)||(skip&&day===1))?0:Math.max(0,left-Number(!!wanted));
  function customerFlow(v={}){
    const {day=14,skip=false,wanted=false,poor=false,good=false,prime=false,short=false,night=false,damaged=false}=v;
    const rating=v.mode?shopRating(v):null,attraction=rating?.value??v.attraction??250;
    const blocked=shelfGate({day,skip,attraction});
    const counts=damaged?0:[200,250,500].filter(t=>attraction>=t).length;
    const reputation=Number(good)-Number(poor),location=prime?1:0,tired=night&&!short?1:0;
    const normal=Math.max(0,Math.min(6,counts+reputation+location-tired));
    const tier=attraction>=650?2:attraction>=400?1:0;
    const canFill=randomDraws(day,skip,false,1)===1;
    const remaining=randomDraws(day,skip,wanted,normal);
    const summary='店铺吸引力 '+attraction+'，普通来客 '+normal+' 个名额。'+
      (!normal?'灯牌和信物也没有可用名额。':!canFill?'这天不补普通随机客，灯牌等仍可占用名额。':(wanted?'已排通缉来客，':'')+'若没有灯牌等占位，最多尝试补 '+remaining+' 名随机客。');
    return {attraction,rating,counts,reputation,location,tired,normal,tier,canFill,remaining,blocked,summary};
  }
  const signKeys=['sign_water','sign_food','sign_material','sign_ruined_machine','sign_medical','sign_household'];
  const signField=id=>id.replace(/_([a-z])/g,(_,c)=>c.toUpperCase());
  const poolNames=['黑市','上层区','革命军','下层区'];
  const stockFields={random_material_seller:'banMaterial',random_water_seller:'banWater',random_medical_seller:'banMedical',
    random_barter:'banBarter',random_food_buyer:'banFood',random_household_buyer:'banGoods',random_weapon_buyer:'banMerc',
    scavGeneral:'banGeneral',random_bulk_food_seller:'banBulk'};
  const waitField=code=>'cool'+code;
  function poolRates({black=0,upperRep=0,rev=0,trap=upperRep<=-40,blacklisted=rev<=-40}={}){
    need([black,upperRep,rev].every(n=>int(n,-200,200)),'请按 −200 至 200 的整数填写三个阵营的声望。');
    const raw=[black<0?4:black<25?7:black<50?14:17,
      (upperRep<25?8:upperRep<50?12:15)-(trap?3:0),blacklisted?0:rev<0?2:rev<25?3:rev<50?6:9];
    let left=1;
    const rates=raw.map(n=>{const hit=left*n/100;left-=hit;return hit;});
    return {raw,rates:[...rates,left]};
  }
  function poolBlocked(row,v){
    const groups=data.clientPools.switches;
    if(row.off&&v[stockFields[row.off]])return '缺货牌拒接「'+groups[row.off]+'」';
    if(['scavStamp','scavInspectable'].includes(row.code)&&v.noInspect)return '当前不能检查外观';
    if(row.code==='scavStamp'){
      if(v.noStamp)return '被配给站拒之门外';
      if(v.offStamp)return '缺货牌关掉了食品券';
    }
    if(row.code==='scavInspectable'){
      if(v.offSeller)return '缺货牌拒接可检查物品卖家';
      const active=['Stamp','Cigarette','Injector'].filter(k=>!v['lock'+k]);
      if(active.length&&active.every(k=>v['off'+k]))return '已解锁的可检查物品全部关闭';
    }
    if(v[waitField(row.code)])return '这个编号还在冷却';
    return '';
  }
  function poolPercent(n){
    if(n>0&&n<.0000005)return '不足 0.0001%';
    if(n<1&&n>.9999995)return '超过 99.9999%';
    return Math.round(n*1e6)/1e4+'%';
  }
  // Each successful draw puts one ID on cooldown. Equal live weights within a pool are
  // exchangeable, so track how many have been drawn in each class, not their permutations.
  function randomClients(v={}){
    const {draw='',attraction=250,slots=1}=v;
    need(int(attraction,0,10000000)&&int(slots,0,6),'请填非负整数吸引力和 0 到 6 个已扣除占位的随机名额。');
    const tier=customerFlow({attraction}).tier;
    const {raw,rates}=poolRates(v);
    const totals=[0,0,0,0],groups=[];
    let stride=1;
    const rows=data.clientPools.entries.map(row=>{
      const {pool}=row,weight=row.weights[tier];
      const tickets=weight+(totals[pool]===0?1:0);
      totals[pool]+=tickets;
      const reason=poolBlocked(row,v);
      let group;
      if(!reason){
        group=groups.find(g=>g.pool===pool&&g.tickets===tickets);
        if(!group){group={pool,tickets,n:0,hits:0,first:0};groups.push(group);}
        group.n++;
      }
      return {...row,weight,tickets,group,reason};
    });
    const target=rows.find(x=>draw===x.code);
    need(!draw||target,'请从当前版本的普通来客分支中选择。');
    for(const g of groups){g.stride=stride;stride*=g.n+1;}
    let states=new Map([[0,1]]),empty=0,firstEmpty=0;
    for(let slot=0;slot<slots;slot++){
      const next=new Map(),later=slot+1<slots;
      const collect=(key,mass)=>{if(later&&mass>0)next.set(key,(next.get(key)||0)+mass);};
      for(const [key,prob] of states){
        const live=[0,0,0,0];
        for(const g of groups){
          const count=Math.floor(key/g.stride)%(g.n+1);
          g.remaining=g.tickets*(g.n-count);
          live[g.pool]+=g.remaining;
        }
        const portions=rates.slice();
        for(let i=0;i<4;i++){
          const failed=portions[i]*(1-live[i]/totals[i])**50;
          if(i<3)portions[3]+=failed;
          else{
            const mass=prob*failed;
            if(!slot)firstEmpty=mass;
            empty+=mass;
            collect(key,mass);
          }
          portions[i]=live[i]?(portions[i]-failed)/live[i]:0;
        }
        for(const g of groups){
          const mass=prob*portions[g.pool]*g.remaining;
          g.hits+=mass;
          if(!slot)g.first=mass;
          collect(key+g.stride,mass);
        }
      }
      states=next;
    }
    for(const row of rows){
      const g=row.group;
      row.first=g?g.first/g.n:0;
      row.chance=g?Math.min(1,g.hits/g.n):0;
      row.total=totals[row.pool];
      delete row.group;
    }
    const summary=!slots?'没有剩余的随机名额。这一轮不会从随机池补人。':
      target?target.label+'，'+(target.reason?target.reason+'，随机补位选中率为 0%。':
        (slots===1?'本次随机补位选中率为 ':slots+' 个随机名额内至少选中一次的概率为 ')+poolPercent(target.chance)+'。'):
      '每个名额最初进入各组的概率为'+poolNames.map((k,i)=>k+' '+poolPercent(rates[i])).join('、')+'。';
    return {tier,raw,rates,rows,totals,target,slots,summary,firstEmpty,empty};
  }
  const darkNames=['食物窃贼','扒手','小偷'];
  function darkChance({target=0,lamps=1,black=0}={}){
    need(int(target,0,2)&&int(lamps,0,100)&&int(black,-1000000,1000000),'请核对暗灯目标、同目标数量和黑市声望。');
    const base=[30,20,10][target],standing=Math.trunc(black/2);
    const chance=lamps?Math.max(0,Math.min(95,base*lamps+standing)):0;
    return {target,base,standing,chance,name:darkNames[target],person:['stock-CreateFoodThief','stock-CreatePettyThief','stock-CreateThief'][target],view:['2','3','1'][target]};
  }
  function supplierOdds({lower=0,black=0}={}){
    need([lower,black].every(v=>int(v,-1000000,1000000)),'两处声望请填写整数。');
    const scav=Math.max(0,lower+25)+1,thief=Math.max(0,black),total=scav+thief;
    return {scav,thief,total,summary:'灯牌选供货人时，拾荒客 '+scav+'/'+total+'，小偷 '+thief+'/'+total+'。'};
  }
  function invitationPlan(v={}){
    const {slots=1,used=0,token=0,lamps=0,missed=0,certificate=0,absent=0,day=14,skip=false,wanted=false}=v;
    need(int(slots,0,6)&&int(used,0,slots),'请填 0–6 个名额，已占数不能超过普通名额。');
    need(int(token,0,100)&&int(missed,0,10000)&&int(certificate,0,4)&&int(absent,0,10000)&&int(day,0,10000000),'请核对内部日、信物、证书和连续落空的次数。');
    let dist=Array(slots+1).fill(0);dist[used]=1;
    const rows=[];
    function push(id,chance,label=items.get(id).name){
      const reach=dist.slice(0,-1).reduce((a,b)=>a+b,0),p=chance/100;
      rows.push({id,label,chance,reach,passed:reach*p});
      const next=dist.slice();
      for(let i=used;i<slots;i++){const hit=dist[i]*p;next[i]-=hit;next[i+1]+=hit;}
      dist=next;
    }
    if(token)push('scav_token',Math.min(100,token*20));
    const lamp=lamps?darkChance(v):null;
    if(lamp&&lamp.chance)push('black_lamp',lamp.chance,'暗灯 · '+lamp.name);
    for(const id of signKeys)if(v[signField(id)])push(id,id==='sign_ruined_machine'?Math.min(100,Math.trunc(45*(2+missed)/2)):75);
    if(certificate)push('cert'+certificate,appraisalCareer({rank:certificate-1,missed:absent}).chance,'鉴定委托');
    const draw=dist.map((p,i)=>({p,count:randomDraws(day,skip,wanted,slots-i)}));
    const random=draw.reduce((a,b)=>a+(b.count?b.p:0),0);
    const pct=p=>p>0&&p<.00005?'不足 0.01%':p<1&&p>.99995?'超过 99.99%':Number((p*100).toFixed(2))+'%';
    const summary=slots===used?'没有可用的普通名额，排在后面的邀请不会再抽。':
      rows.length?rows.map(x=>x.label.replace('霓虹','')+' '+pct(x.passed)).join('，')+'。':'没有纳入其他有效邀请。';
    return {slots,used,rows,lamp,dist,draw,random,summary};
  }
  // Ranking uses negotiated values. The second stage reads a different value and tag.
  function displayRank({water,rations,above=0,ties=0,service=false,first=false,second=false,damaged=false}) {
    need([water,rations,above,ties].every(n=>int(n,0,10000000)),'请填非负整数的类别价值与类别数。');
    const slots=damaged?1:1+Number(service)+Number(first)+Number(second);
    const ranked=water+rations;
    const eligible=!ranked||above>=slots?'out':above+ties>=slots?'tie':'in';
    return {ranked,slots,eligible};
  }
  function showcase({day,value,lead,attraction}) {
    need([day,value,attraction].every(n=>int(n,0,10000000)),'请填非负整数的内部天数、水类价值和店铺吸引力。');
    need(int(lead,0,6),'请选占首位的水质标签。');
    if(day>=14 && (value>=350||lead===0))return ['waterStockpiler'];
    if(value>=145||lead<=1||attraction>=400)return ['waterSpace2'];
    return ['thirstySpacer','scavWaterShopper'];
  }
  function budget(code,day) {
    const b=buyers[code];need(!!b&&int(day,0,10000000),'请核对角色和天数。');
    const extra=b.days?Math.trunc(day/b.days):0;
    return [b.min+extra,b.max+extra];
  }
  function willing(g) {
    return data.people.filter(p=>p.buyer && (Number.isInteger(g)?buyers[p.buyer].grades.includes(g)
      : ['ration','spring'].includes(g)&&buyers[p.buyer][g]));
  }
  // Keep the full acceptance table available for verification, separate from practical leads.
  const waterLeads=g=>willing(g).filter(p=>!p.pendingVisit);
  // SplitProportionally: positive parts only, break ties by part size then original liquid order.
  function split(parts,take) {
    need(Array.isArray(parts)&&parts.length>0&&parts.every(v=>int(v,0,maxUl))&&int(take,0,maxUl),'请填写非负整数微升数。');
    const sum=parts.reduce((a,b)=>a+b,0);
    need(sum<=maxUl,'本页按最多 '+maxMl/1000+' L 试算。');
    if(take>=sum)return parts.slice();
    const result=parts.map(n=>Math.trunc(n*take/sum));
    const rest=take-result.reduce((a,b)=>a+b,0);
    const ranked=parts.map((v,i)=>({v,i,r:v*take%sum})).sort((a,b)=>b.r-a.r||b.v-a.v||a.i-b.i);
    for(let i=0;i<rest;i++)result[ranked[i].i]++;
    return result;
  }
  // The two thresholds compare against the same draw. Scene flags can coexist in the engine.
  function bargainOdds({pct,risk,standing=0,marked=false,always=false,stays=false,special=false,bonus=0}){
    const part=Math.trunc(standing/6),rep=part<0?part*2:part||0;
    const event=marked?15:0;
    const first=always?0:100-pct*2+rep+event+bonus;
    const second=Math.round(100-f32(f32(1.2)*pct)+rep+event);
    const limit=n=>Math.max(0,Math.min(100,n));
    const shown=risk?limit(first):100;
    const shownLeave=risk&&!stays?limit(100-Math.max(first,second)):0;
    const accepted=special&&risk?0:shown,leave=special&&risk?0:shownLeave;
    const wait=100-accepted-leave;
    return {rep,event,first,second,shown,shownLeave,accepted,wait,leave};
  }
  const bargainOptions=['出售 · 抬高售价','出售 · 提供折扣','购买 · 要求折扣','购买 · 提出加价'];
  const bargainSteps=[10,25,50,75];
  const bargainScenes=['普通来客','带有事件来源标记','房东 · 第 18 天批发','埃莉诺 · 两个卖货阶段','改造体 · 特殊拒绝'];
  function purseLabel(id){
    const route=data.purses[id],p=lib.people.get(id);
    return route?.label||(route?.code==='junker'?'废料客 · 买卖':p.name);
  }
  function routeFace(id){
    const p=lib.people.get(id);
    return p?.appearance.example||data.clientPools.entries.find(x=>x.person===id&&x.code===data.purses[id]?.code)?.face;
  }
  function bargainLabel(id){
    const route=data.bargains[id],p=lib.people.get(id);
    return (p.pendingVisit?'入口待核 · ':'')+(route.scene>=2?bargainScenes[route.scene]:
      data.purses[id]?.label||purseLabel(id)+(route.scene===1?' · '+p.route:''));
  }
  function bargain({client='',action=0,pct=25,scene=0,standing=0,device=false,quality=0,withCash=false,cash=150,
                    withPrice=false,price=100,basis=1,cruise=false}={}){
    need(!client||Object.hasOwn(data.bargains,client),'这一来访分支没有可带入的普通议价记录。');
    const route=client?data.bargains[client]:null;
    const idx=bargainSteps.indexOf(pct);
    if(route){
      scene=route.cruise&&cruise?1:route.scene;
      basis=route.basis??1;
      if(route.noStanding)standing=0;
    }
    need(idx>=0&&int(action,0,3)&&int(scene,0,4),'请从原版的四个议价档和可选方向中选择。');
    const selling=action<2,risk=action===0||action===2;
    need(!selling||route?.direction!==1&&scene!==2&&scene!==3,'这个阶段只有来客卖货。请选择购买方向。');
    need(selling||route?.direction!==0,'这个收购分支只买你的货，不能向其压价进货。');
    need(int(standing,-200,200),'请填该来客所属阵营的整数声望，范围为 −200 至 200。');
    need(Number.isFinite(basis)&&basis>=0&&basis<=10,'请核对原交易声望倍率。');
    need(!withPrice||int(price,0,10000000),'简算单件价格时请填议价前的整数。');
    need(!withCash||int(cash,0,10000000),'请填议价前的实际剩余预算。');
    const bonus=device&&risk?machine('deal_maker',0,quality,0).output:0;
    const {rep,event,first,second,shown,shownLeave,accepted,wait,leave}=bargainOdds({
      pct,risk,standing,bonus,marked:scene===1,always:scene===2,stays:scene===3,special:scene===4
    });
    const change=selling?(risk?-[10,15,20,25][idx]:pct*2):0;
    const delta=withCash?Math.sign(change)*even(cash*f32(Math.abs(change)/100)):null;
    const after=withCash?cash+delta:null;
    const signed=(action===0||action===3?1:-1)*pct;
    const quote=withPrice?even(price*(1+signed/100)):null;
    const ceiling=quote!=null&&after!=null&&selling?Math.min(quote,after):null;
    const multiplier=risk?-[.5,1.5,3,5][idx]:basis+(basis>0?f32([.65,1.2,2,2.9][idx]):0);
    const title=bargainOptions[action]+' '+pct+'%';
    const chance='接受 '+accepted+'%，拒绝留店 '+wait+'%，离店 '+leave+'%。';
    const note=accepted===0?'本次不会改价或改预算。':!selling?'接受后不会直接改动来客的预算。':
      '接受后，剩余预算'+(change<0?'减少 ':'增加 ')+Math.abs(change)+'%'+
      (after!=null?'，从 '+lib.number(cash)+' 变为 '+lib.number(after)+' ¢':'')+'。';
    const quoteLine=quote==null||!accepted?'':'单件'+(selling?'售价':'买价')+'从 '+lib.number(price)+' 变为 '+lib.number(quote)+' ¢。'+
      (ceiling!=null&&ceiling<quote?'若确认超预算出售，此件最多收 '+lib.number(ceiling)+' ¢。':'');
    return {client,basis,noStanding:!!route?.noStanding,cruise:!!(route?.cruise&&cruise),title,action,pct,scene,selling,risk,rep,event,bonus,first,second,shown,shownLeave,accepted,wait,leave,change,delta,after,signed,
      quote,ceiling,multiplier,sell:selling?multiplier:basis,buy:selling?basis:multiplier,chance,note,quoteLine,
      stage:client?bargainLabel(client):bargainScenes[scene],pending:!!lib.people.get(client)?.pendingVisit};
  }
  // A successful regular slot resets its counter even if an earlier intro guest survives deduplication.
  function information({day=14,before=13,skip=false,blocked=false,cash=50,off=0,event=data.rumours[0].code}={}){
    need(int(day,0,1000000)&&int(before,0,1000000),'请核对内部日和排客前的计数。');
    need(int(cash,0,100000000)&&int(off,0,(1<<data.rumours.length)-1),'请核对现金和冷却情况。');
    const pool=data.rumours.filter((_,i)=>!(off&(1<<i)));
    const open=pool.length>0&&!blocked,step=before+1;
    const intro=open&&!skip&&day===14;
    const regular=!open||!skip&&day<14||step<4?0:step>=7?100:25;
    const total=pool.reduce((sum,x)=>sum+x.weight,pool.length?1:0);
    const rows=data.rumours.map(x=>{
      const n=pool.includes(x)?x.weight+(pool[0]===x?1:0):0;
      return {...x,n,pct:n?100*n/total:0};
    });
    const pick=rows.find(x=>x.code===event);
    need(pick,'请选择一条已核实的情报。');
    return {day,step,regular,intro,arrival:intro?100:regular,rows,total,pick,short:Math.max(0,50-cash),
      start:pick.delay.map(d=>day+d),end:pick.delay.map((d,i)=>day+d+pick.duration[i]-1),
      cooldown:pick.delay.map((d,i)=>d+pick.duration[i]+3)};
  }
  // Prices and feedback grades are independent. Keep record order for ties.
  function saleFollowup({branch='buyer',day=20,price=40,cash=100,group=false,grade,price2,grade2,price3=0,grade3=0,
                         always=false,attraction=250,sponsor=0,upper=false,secure=false,high=false,sycophant=false}={}){
    need(branch==='buyer'||branch==='claim','请选择回购或退款。');
    need(int(day,0,1000000)&&int(cash,0,100000000),'请核对内部日和目前现金。');
    const sales=group?[[price,grade],[price2,grade2],...(price3||grade3?[[price3,grade3]]:[])]:[[price,0]];
    need(sales.every(([n])=>int(n,0,3000000)),'请按整数填写每件实际成交价。');
    need(!group||sales.every(([,g])=>int(g,1,100)),'分组试算只接受已通过筛选的正等级记录。第三件不填时价格和等级都设为 0。');
    const main=sales.reduce((best,[,g],i)=>g>sales[best][1]?i:best,0);
    const primary=sales[main][0],base=Math.max(3*primary,50+Math.floor(day/5));
    const wallet=branch==='buyer'?purse({initial:base,day,attraction,sponsor,upper,secure,high,sycophant}):null;
    let missing=1,extra=0;
    const rows=sales.map(([amount,g],i)=>{
      const rate=i===main?0:[0,10,25,50,75,100][Math.min(5,g)];
      const weight=Math.fround(rate/100);
      missing*=1-Math.min(1,.08*g);
      extra=Math.fround(extra+Math.fround(weight*amount));
      return {amount,grade:g,main:i===main,rate};
    });
    const addition=Math.trunc(extra);
    const bills=[1,2].map(n=>{
      const floor=25*n+Math.min(55,day),mainCost=Math.max(floor,primary*n),amount=mainCost+addition;
      return {floor,mainCost,addition,amount,short:Math.max(0,amount-cash)};
    });
    return {branch,day,primary,base,wallet,rows,main,group,trigger:group?(always?1:1-missing):null,bills};
  }
  function wallet(initial,attraction,extra=[]) {
    need(int(initial,0,10000000)&&int(attraction,0,10000000),'请填有效的初始预算和店铺吸引力。');
    const rate=attraction>=900?100:attraction>=750?75:attraction>=600?50:attraction>=450?25:attraction>=300?10:0;
    const changes=[...extra,rate].map(n=>even(initial*(n===10?Math.fround(.1):n/100)));
    return {rate,changes,total:changes.reduce((a,b)=>a+b,initial)};
  }
  function initialCash(client,day=0,investment=0){
    const p=lib.people.get(client),route=data.purses[client];
    need(p&&route&&int(day,0,1000000),'请核对收购分支和内部日。');
    if(p.buyer)return budget(p.buyer,day);
    if(p.market)return marketBudget(client,day);
    if(route.code==='inventor'){
      need(int(investment,0,2),'请确认杰克逊博士的投资级别。');
      const amount=50+2*day+10*data.jackson.investment[investment];
      return [amount,amount];
    }
    if(route.code==='junker')return [50+day,75+day];
    return route.limits.map(n=>n+Math.floor(day*route.per/route.divisor));
  }
  // First apply each percentage to the original draw. Later trade credits are per transaction.
  function purse({client='',investment=0,day=20,initial=150,attraction=250,upper=false,secure=false,high=false,sycophant=false,
                  sponsor=0,paid=0,paid2=0,paid3=0,spent=0,due=0}={}){
    need(!client||Object.hasOwn(data.purses,client),'请从收购分支中选择来客。');
    const route=client?data.purses[client]:null,p=client?lib.people.get(client):null;
    need(int(day,0,1000000)&&int(sponsor,0,3),'请核对游戏内部日和王尔德的担保级数。');
    need([paid,paid2,paid3,spent,due].every(v=>int(v,0,10000000)),'请按整数填写实际交付和本次议价金额。');
    const adjusted=route?.adjusted??true,eligible=route?.upper??!!high;
    const credits=route?.credit||0;
    need(credits||!(paid||paid2||paid3),'这条记录没有核到双向买卖，不能把向对方付款的金额计入预算。');
    const inputs=client?initialCash(client,day,investment):[initial,initial];
    const extra=adjusted?[upper?25:0,secure?50:0,eligible&&sycophant?10:0,sponsor*25]:[0,0,0,0];
    const ends=inputs.map(n=>wallet(n,adjusted?attraction:0,extra));
    const percentages=[...extra,ends[0].rate];
    const lines=['好评如潮','可靠供应商','马屁精','王尔德的担保','店铺吸引力'].map((label,i)=>({
      label,percent:percentages[i],amounts:ends.map(x=>x.changes[i])
    })).filter(x=>x.percent);
    const arrivals=ends.map(n=>n.total);
    const back=[paid,paid2,paid3].filter(Boolean).map(n=>Math.trunc(n*credits/100));
    const added=back.reduce((a,b)=>a+b,0),after=arrivals.map(n=>n+added);
    need(spent<=after[1],'已从顾客处收到的钱超过本次可用上限。请检查议价、交易顺序和其他事件。');
    const left=after.map(n=>Math.max(0,n-spent));
    const amount=(a,b)=>lib.number(a)+(a===b?'':'–'+lib.number(b))+' ¢';
    const name=client?purseLabel(client):'自填初始金额';
    const summary=(client==='jackson'?['未投资，','投资 I，','两级投资，'][investment]:'')+(route?.daily?'内部第 '+day+' 天，':'')+'初始预算 '+amount(...inputs)+'，'+
        (adjusted?'加成后 '+amount(...arrivals)+'。':'这条买卖分支跳过常规预算加成。')+
        (back.length?'逐笔补回 '+added+' ¢。':'')+((spent||added)?'剩余 '+amount(...left)+'。':'');
    const verdict=!due?'':due>left[1]?'即使取上限，也还差 '+lib.number(due-left[1])+' ¢。':
      due<=left[0]?'按当前条件，下限也够付 '+lib.number(due)+' ¢。':'能否付足 '+lib.number(due)+' ¢ 取决于这次抽到的金额。';
    return {client,route,name,eligible,adjusted,credits,inputs,arrivals,lines,back,added,left,summary,verdict,partial:spent>after[0],
      pending:!!p?.pendingVisit,ignored:adjusted&&!!sycophant&&!eligible};
  }
  function recovery(points,cap,yieldPercent) {
    return Math.min(cap*100,Math.max(1,points*yieldPercent));
  }
  function salvage({id='recycler',item='junk',performance=0,quality=0,efficiency=0,count=4,prior=0}) {
    const stats=machine(id,performance,quality,efficiency);
    const recycle=id==='recycler';
    need((recycle||id==='deconstructor') && int(count,0,10000),'核对机器和投入数量。');
    const perNight=Math.max(1,Math.round((recycle?4:16)*(100+performance)/100));
    const processed=Math.min(count,perNight);
    const yieldPercent=recycle?Math.max(25,100+quality):Math.max(0,100+Math.trunc(quality/2));
    const materials={};
    if(recycle) {
      const recipe=data.processing.recycling[item];
      need(recipe && int(prior,0,9999),'选一种已复核的原料，余量填 0 至 9999。');
      for(const [output,[points,cap]] of Object.entries(recipe)){
        const each=recovery(points,cap,yieldPercent);
        const total=prior+each*processed;
        materials[output]={each,qty:Math.floor(total/10000),left:total%10000};
      }
    }
    return {perNight,processed,yieldPercent,power:stats.power,materials};
  }
  const stages=['鱼卵','鱼苗','幼鱼','亚成体','成体','老年'];
  function tank({species='tilapia',age=8,count=1,volume=rasMl,waste=0,other=0,stage=null}) {
    const s=data.processing.fish[species];
    need(s&&int(age,0,10000)&&int(count,1,1000)&&int(volume,0,rasMl)&&int(other,0,1000000)&&waste>=0&&waste<=100,'请核对鱼种、鱼龄、数量、用水和废物占比。');
    const k=stage??s.stageStartDays.findLastIndex(n=>n<=age);
    need(int(k,0,5)&&s.stageWaterNeedMl[k]>0,'此鱼种没有该阶段配置。');
    const needMl=s.stageWaterNeedMl[k]*count+other;
    const ratio=Math.fround(volume/needMl);
    const resist=!!s.ignoresWaste,sensitivity=s.wasteSensitivity??1;
    const damage=3/sensitivity,death=8/sensitivity;
    const warning=ratio<.5?'水量不足一半，触发清零':!resist&&waste>=death?'有机废物达到清零阈值':
      ratio<1||(!resist&&waste>damage)?'触发水量或水质扣减':'本次水量和废物条件通过';
    return {k,stage:stages[k],needs:s.stageWaterNeedMl[k],needMl,ratio,damage,death,resist,warning};
  }
  // Converter tariffs use Unity floats, including each subtraction before the next upgrade.
  const f32=Math.fround;
  function credits(units,rate){return Math.ceil(f32(units*f32(rate)));}
  function electricity({loads=[{units:8,level:0}],tier=0,store=0,blackout=false,night=false}) {
    need(int(tier,0,3)&&int(store,0,1000000)&&loads.length>0&&loads.length<=100,'请核对折扣档位、储能和设备数量。');
    const discount=[0,15,25,50][tier];
    const lines=loads.map(({units,level=0},index)=>{
      need(int(level,0,5)&&int(units,0,10000),'耗电填非负整数，升级次数最多 5 次。');
      let rate=1.5;
      for(let k=0;k<level;k++)rate=f32(rate-f32(.1));
      rate=f32(rate*f32(1-f32(discount/100)));
      return {index:index+1,rate,units};
    });
    let cost=0,used=0;
    if(night)lines.sort((a,b)=>b.rate-a.rate);
    for(const line of lines){
      line.stored=blackout?0:Math.min(store-used,line.units);
      line.billed=blackout?0:line.units-line.stored;
      used+=line.stored;
      cost=night?f32(cost+f32(line.rate*line.billed)):cost+credits(line.billed,line.rate);
    }
    return {cost:Math.ceil(cost),used,lines,discount,blackout};
  }
  function weekly(principal,rate,weeks){
    need(int(principal,0,1000000)&&int(rate,0,1000)&&int(weeks,1,1000),'请核对贷款额、年利率和还款周数。');
    const interest=Math.floor(Math.floor(principal*rate/100)/52);
    return Math.ceil((principal+interest*weeks)/weeks);
  }
  function promotionDue({rank,day,active=true,refused=false,progress,planned}){
    const threshold=appraisalRank(rank).progressToPromote;
    return rank<3&&active&&!refused&&progress>=threshold&&planned>=0&&day>=planned;
  }
  function shadyFarmer({day=3,role=0,standing=0,model='dream_cap',size=0,goal=1}={}){
    need(int(day,1,1000000)&&int(role,0,2)&&int(standing,-200,200),'请核对日期、开局或人脉、下层区声望。');
    need(data.farmerVisits.goods.includes(model)&&int(size,0,4)&&int(goal,1,99),'请核对这位商人带来的商品和目标件数。');
    const ready=role!==2,offset=[0,1,2,3,4,5,6].find(i=>[3,6].includes((day+i)%7));
    const next=ready?day+offset:null,now=next===day;
    const title=!ready?'尚未满足来访条件':now?'今天检查可疑农场主来访':'下次检查在第 '+next+' 天';
    const cap=model==='dream_cap',fruit=model==='nutrifruit';
    const absent=cap&&size>=3||fruit&&size!==0;
    const blocked=!absent&&standing<=-40&&(cap||model==='nightmare_cap');
    const fixed=fruit?2:cap?[3,2,1,0,0][size]:0;
    const draws=fruit||cap&&size===1?0:model==='coffee_bean'||cap?2:1;
    const p=absent||blocked?[1]:[...[0,0,0].slice(0,fixed),...[[1],[.25,.75],[.0625,.375,.5625]][draws]];
    const chance=p.slice(goal).reduce((a,b)=>a+b,0);
    const name=cap?['两种梦帽菇合计','小份梦帽菇','普通梦帽菇','大份梦帽菇','中和后的食用帽菇'][size]:fruit&&!absent?'普通营养果':items.get(model).name;
    const detail=!ready?'化学家开局或解锁退休化学家后，每周检查两次。':absent?'这张货单不含所选形态。'+(fruit?'营养果只有普通大小。':'这里只卖小份和普通梦帽菇。'):
      blocked?'下层区声望在 −40 或以下，两种帽菇都不能上柜。其他三种照常。':
      '到店后，'+name+'至少 '+goal+' 件的机会为 '+rollPct(chance)+'。';
    const states=data.farmerVisits.forms[model]||['base'];
    const offered=ready&&!blocked&&!absent?states.filter(s=>!cap||size===0||s===(size===1?'dream_cap_s':'base')):[];
    return {title,detail,name,now,next,ready,absent,blocked,model,offered,p,chance};
  }
  function sharedArrival(day,age,skip,queued){
    const eligible=!queued&&day>=(skip?5:14);
    const chance=age>=16?100:4+2*Math.max(0,age-1);
    return {eligible,chance};
  }
  function liVisit({stage=2,day=17,common=1,restricted=0,left=8,skip=0,age=1,pool=7,unavailable=0}={}){
    need(int(stage,0,3)&&int(day,1,1000000),'请检查来访阶段和内部天数。');
    if(stage===0){
      need(int(age,0,1000000)&&int(pool,1,7)&&int(skip,0,1)&&int(unavailable,0,2),'请核对开局、名单人数和抽取计数。');
      const {eligible,chance}=sharedArrival(day,age,skip,false);
      const p=eligible&&!unavailable?chance/pool/100:0;
      const detail=unavailable===1?'这次共用名额已经被占用。':unavailable===2?'他已不在可来访名单中。':
        !eligible?'从内部第 '+(skip?5:14)+' 天才检查这组来客。':'先以 '+chance+'% 的机会抽到这组，再从 '+pool+' 人中等概率选 1 人。';
      return {title:'本次抽到李北文的机会 '+rollPct(p),detail,p,chance};
    }
    if(stage===1){
      need(int(left,0,8),'请填写剩余未购买的支数。');
      const paid=left*14;
      return {title:left?'整批付 '+paid+' ¢':'这批没有剩余商品',paid,next:day+3,delay:3,
        detail:(left?'剩下 '+left+' 支，每支按 28 ¢ 计，合计 '+left*28+' ¢ 再减半。':'')+'剧情继续时，离店后约内部第 '+(day+3)+' 天回来收用品。'};
    }
    if(stage===3)return {title:'收尾第 4 段开始时收礼',detail:'一张署名配方便签和两支纯度至少 99%、低于 100% 的奥克莫吸注射器。三件直接归你，记得留出柜台位置。'};
    need(int(common,0,999)&&int(restricted,0,999),'请核对两种用品的实际交付件数。');
    const credit=common*4+restricted*7,delay=credit?Math.max(2,17-credit):7;
    const next=day+delay;
    const detail=!credit?'这次没有交用品。等 7 天，他会回来再收一次。':('普通 '+common+' 件、管制 '+restricted+' 件，'+
      (credit>=15?'已到最短 2 天，再多交也不会提前。':'等 '+delay+' 天。现在送走，下次就来交配方。'));
    return {title:'约内部第 '+next+' 天'+(credit?'送配方':'再收用品'),detail,credit,delay,next};
  }
  function juanCalendar({day,met=true,blocked=false,closed=false,skip=false,age=1,queued=false}){
    need(int(day,1,1000000)&&int(age,0,1000000),'请填写有效天数。');
    const due=met&&!closed&&!blocked;
    const next=due?day+(9-day%8)%8:null;
    const {eligible,chance}=sharedArrival(day,age,skip,queued);
    const note=blocked||closed?'这条回访已关闭。':!met?'还未见过胡安，先等随机来访。':
      next===day?'今天是回访检查日。':'今天不查固定回访，下一次在第 '+next+' 天。';
    return {day,next,today:next===day,eligible,chance,note};
  }
  function countRolls(fixed,rates){
    const byCount=[...Array(fixed).fill(0),1];
    for(const rate of rates){
      const p=rate/100;
      for(let i=byCount.length;i>=0;i--)byCount[i]=(byCount[i]||0)*(1-p)+(byCount[i-1]||0)*p;
    }
    return byCount;
  }
  function displayVisit({day=14,standing=0,skip=false,ticks=0,placement=1,model='bottled_water_premium'}={}){
    const {person,other,goods}=data.displayVisit;
    need(int(day,1,1000000)&&int(ticks,0,5),'请核对开店日与还剩几次冷却。');
    need(Number.isFinite(standing)&&standing>=-200&&standing<=200,'请填 −200 到 200 之间的上层区声望。');
    need(int(placement,0,2)&&goods.includes(model),'请选展示柜位置和已核实的奢侈品。');
    const pct=1+Math.floor(Math.max(standing,0)/5),next=Math.max(day+Math.max(0,ticks-1),skip?1:14);
    const reasons=[];
    if(standing<0)reasons.push('上层区声望实际低于 0，品味不凡未解锁');
    if(!placement)reasons.push('展示柜最外层没有奢侈品');
    if(!skip&&day<14)reasons.push('普通序章从内部第 14 天才开始检查');
    if(ticks>1)reasons.push('还要跳过 '+(ticks-1)+' 次开店');
    const chance=reasons.length?0:pct,earliest=standing>=0&&placement?next:null;
    const base=initialCash(person,day),ordinary=initialCash(other,day);
    const title='第 '+day+' 天开店，品味不凡排队概率 '+chance+'%';
    const detail=chance?(ticks===1?'开店先把冷却从 1 减到 0。':'')+
      '上层区声望取整为 '+Math.trunc(standing)+'，每满 5 点多 1 个百分点。'+
      (placement===2?'多摆几件不提高这次概率。':'一件就够。')+'排队成功还要等顾客到店。':
      reasons.join('。')+'。'+(earliest?'条件不变，最早第 '+earliest+' 天恢复检查，概率 '+pct+'%。':'');
    return {title,detail,base,ordinary,chance,earliest,day,model,placement};
  }
  function bloodVisit({day=25,bought=0,actual=0,paid=0,spent=0,due=0}={}){
    need(int(day,1,1000000)&&int(actual,0,1),'请检查日期和计价方式。');
    const count=2+Number(day>=25)+Number(day>=50)+Number(day>=75);
    const unit=items.get('blood_bag').price;
    need(actual||int(bought,0,count),'这个日期最多尝试摆 '+count+' 袋，请核对购买数量。');
    const cost=actual?paid:unit*bought;
    const wallet=purse({client:'buyer-scavBlood',day,paid:cost,spent,due});
    const left=wallet.left[0],gap=Math.max(0,due-left);
    const more=actual?null:Math.ceil(gap/unit);
    const title='这次尝试摆 '+count+' 袋 · 预算还剩 '+left+' ¢';
    const action=!due?'':!gap?'当前预算足以支付 '+due+' ¢。':('还差 '+gap+' ¢。'+
      (actual?'':more>count-bought?'按原价买下剩下的血袋也不够。':'按原价还需买 '+more+' 袋。'));
    return {title,count,left,gap,more,cost,unit,action,detail:'他初始没有现金。你实付 '+cost+' ¢，已从他手里收到 '+spent+' ¢。'+action};
  }
  function waterBill({day=20,model='water_ration_small',goal=1,exact=0,bill=0,sum=0,discount=15}={}){
    const list=lib.people.get('stock-CreateWaterSeller').offers.waterSeller.lines;
    need(Object.hasOwn(list,model)&&int(goal,1,99),'请核对水贩的目标物品和数量。');
    const unlocked=lib.people.get('stock-CreateWaterSeller').filledWater.includes(model);
    const plan=supplyPlan({channel:'seller',day,unlocked});
    const rows=plan.groups[0].rows.filter(t=>t.id===model);
    const fixed=rows.filter(t=>t.roll===100).reduce((n,t)=>n+t.lo,0);
    const rates=rows.filter(t=>t.roll!==100).map(t=>t.roll);
    const byCount=countRolls(fixed,rates);
    const chance=exact?(byCount[goal]||0):goal<=fixed?1:Math.min(1,byCount.slice(goal).reduce((a,b)=>a+b,0));
    need(!bill||int(discount,15,20),'普通水贩的整批优惠是 15% 至 20%。');
    const price=bill?bulkBill(sum,discount):null;
    const title=items.get(model).name+(exact?'正好 ':'至少 ')+goal+' 件 · '+rollPct(chance);
    const detail=(unlocked?'水资源交易已解锁。':'水资源交易未解锁。')+list[model]+(fixed?'这天固定 '+fixed+' 件。':'');
    return {title,detail,model,byCount,chance,price,fixed,unlocked};
  }
  function blackMarketMult(standing){
    return standing>=100?2.5:standing>=80?1.75:standing>=60?1.5:standing>=40?1.25:1;
  }
  function regularThief({model='scratcher_stack',standing=0,day=15,story=true,check=0}={}){
    const {rates,boxes,blocked,fallback}=data.thiefStock;
    need(Number.isFinite(standing)&&standing>=-200&&standing<=200&&int(day,1,1000000)&&int(check,0,2),'请核对黑市声望、内部天数和前柜状态。');
    const rule=lib.people.get('stock-CreateThief').offers.thief;
    need(Object.hasOwn(rule.lines,model),'请选择普通小偷货单里的商品。');
    const mult=blackMarketMult(standing),weekly=standing>=40,boxRate=weekly?1:.3;
    const intro=story&&day===13,next=weekly?day+(8-day%7)%7:null;
    const when='内部第 '+day+' 天，'+(intro?'有序章安排。':'')+(weekly?(next===day?'有销赃信誉的额外排队。':'下次周排队在第 '+next+' 天。'):'声望达到 40 后才有额外周排队。')+'普通随机另算。';
    const denied=k=>standing<=-40&&blocked.includes(k);
    const single=k=>denied(k)?0:rates[k]*mult/100;
    const box=k=>denied(k)?0:boxRate*boxes[k]/101;
    const isBox=Object.hasOwn(boxes,model),rest=fallback.includes(model);
    const empty=weekly?0:(1-Object.keys(boxes).reduce((s,k)=>s+box(k),0))*
      Object.keys(rates).reduce((s,k)=>s*(1-single(k)),1);
    const pass=check===1?1:check===2?0:empty;
    const chance=rest?pass/2:isBox?box(model):single(model);
    const view=lib.people.get('stock-CreateThief').stockViews[model]?.[0]||model;
    const visual=lib.viewOf(view);
    const count=rest?3:1;
    const title=items.get(model).name+' × '+count+' · '+rollPct(chance);
    const detail=rest?(check===1?'已知前柜没有未购商品。':check===2?'前柜已有未购商品，不补缺。':
        '按前柜原本没有未购商品，合格商品都能放下算。前面没有一件摆出的机会约 '+rollPct(empty)+'。')+(check!==2?'补缺时两种普通用品各占一半，选一种连试 3 件。':''):
      denied(model)?'黑市声望在 −40 或更低时，这件货不能摆出。'+(isBox?'不重抽。':''):
      isBox?'尝试放箱的概率为 '+rollPct(boxRate)+'，抽到这种箱的份额为 '+boxes[model]+'/101。五种箱共用一次抽取。':
      '基础 '+rates[model]+'% × 声望倍率 '+mult+'，单独判一次。'+
      (model==='scratcher_stack'?'使用自己的一叠会尝试放入 5 张。':model==='portable_water_purifier'?'微型净水器当前耐久 300。':
        model==='water_filter_adv'?'高级滤水器当前耐久 400。':model==='large_purple_injector'?'按真品生成。':model.startsWith('system_module_')?'先抽中模组，再随机确定形状。':'');
    return {title,model,visual,chance,when,detail,count,empty,next,intro,rest};
  }
  function pettySupply({model='cup_noodle',standing=0,goal=1,wine=false,exact=0,bill=0,sum=0}={}){
    need(Number.isFinite(standing)&&standing>=-200&&standing<=200&&int(goal,1,99)&&int(exact,0,1),'请检查黑市声望与目标件数。');
    need(Object.hasOwn(data.pettyStock,model),'这件商品不在扒手的货单里。');
    const rule=data.pettyStock[model],extra=standing>=40?20:0;
    const gate=25*blackMarketMult(standing);
    const blocked=rule.wine&&(!wine||standing<=-40);
    const issues=[!wine?'未解锁酿酒':'',standing<=-40?'黑市声望不高于 −40':''].filter(Boolean);
    const rates=Array(rule.trials).fill(gate*rule.share);
    if(rule.extra)rates.push(100*rule.share);
    const byCount=blocked?[1]:countRolls(0,rates);
    const chance=exact?(byCount[goal]||0):Math.min(1,byCount.slice(goal).reduce((n,p)=>n+p,0));
    const visual=lib.viewOf(rule.view||model);
    const title=(visual.preset?.label||visual.name)+(exact?'正好 ':'至少 ')+goal+' 件 · '+rollPct(chance);
    const unit=rollPct(rule.share*gate/100);
    const detail=blocked?issues.join('，')+'，不能摆出合成酵母。':rule.wine?
      '已解锁酿酒，合成酵母独立抽 3 次，每次 '+gate+'%。':
      rule.group+'判 '+rule.trials+' 次，每次 '+gate+'% 能抽货。抽到这件的单次机会约 '+unit+'。'+
      (rule.extra?'最后再抽一份食品，这次约 '+rollPct(rule.share)+' 是它。':'');
    return {model,title,detail,byCount,chance,rates,gate,extra,price:bill?bulkBill(sum,10):null,visual};
  }
  function foodSupply(juan,{model=juan?'processed_meat':'nutrifruit',day=17,standing=0,goal=1,bill=0,sum=0,discount=15,...state}={}){
    const source=data.foodRoutes;
    need(juan?source.juan.includes(model):Object.hasOwn(source.thief,model),'请选择这位来客确实会带的食品。');
    need(int(standing,-200,200)&&int(goal,1,99),'请检查黑市声望和目标件数。');
    const calendar=juan?juanCalendar({day,...state}):null;
    const fixed=Number(juan||model==='nutrifruit');
    const mult=juan?1:blackMarketMult(standing);
    const rates=juan?Array(4).fill(Math.min(100,25+day*2)):source.thief[model].map(n=>n*mult);
    const byCount=countRolls(fixed,rates);
    const max=byCount.length-1,min=byCount.findIndex(n=>n>0);
    const chance=goal<=min?1:Math.min(1,byCount.slice(goal).reduce((s,p)=>s+p,0));
    const cut=juan?20:discount;
    need(int(cut,15,20),'请输入这次来访的整批优惠，15 到 20 的整数。');
    const name=items.get(model).name;
    const title=name+'至少 '+goal+' 件 · '+rollPct(chance);
    const detail=(min===max?'尝试摆 '+max+' 件。':'尝试摆 '+min+' 至 '+max+' 件。')+
      (juan?'每次加量 '+rates[0]+'%，各抽 4 次。':
        (fixed?'营养果另有 1 份固定尝试。':'')+'各次机会为 '+rates.join('%、')+'%。');
    return {model,calendar,goal,byCount,cut,price:bill?bulkBill(sum,cut):null,rates,fixed,mult,min,max,chance,title,detail};
  }
  function boardPromotion({rank=0,mode=1,day=33,delay=0,cash=150,choice=0,book=0}={}){
    need(int(rank,0,3)&&int(mode,0,3)&&int(day,1,1000000)&&int(delay,0,10000)&&int(cash,0,10000000)&&int(choice,0,2)&&int(book,0,3),'请核对职级、天数和现金。');
    if(rank===3)return {max:true,title:'已经是鉴定大师',detail:'没有更高职级。丢失证书请看开店补证。'};
    const r=appraisalCareer({rank,difficulty:['cozy','normal','hard','challenge'][mode]});
    const fee=r.promotion,date=day+1+7*delay,step=rank===2?5:6;
    const ready=promotionDue({rank,day:date,progress:r.threshold,planned:date});
    const shortage=Math.max(0,fee-cash),accept=ready&&choice===0&&!shortage;
    const guide=data.boardRanks.guides[rank],give=!!guide&&(book===0||book===3);
    const newRank=rank+Number(accept),name=appraisalRank(rank+1).name;
    const cert=accept?appraisalRank(newRank).certificateId:null;
    const scheduled=choice===1?date+7:choice===2||accept?null:date;
    const title=accept?'付 '+fee+' ¢，升为'+name:choice===1?'暂缓，下次第 '+scheduled+' 天再检查':
      choice===2?'永久拒绝，不再晋级':'还差 '+shortage+' ¢，不能接受晋级';
    const detail='进度满 '+r.threshold+' 点后，按每次都如期见面算，第 '+date+' 天来访。第 '+step+' 段给选择，晋级费 '+fee+' ¢。';
    return {fee,date,step,ready,accept,shortage,newRank,cert,scheduled,title,detail,
      guide:accept&&give?guide:null,
      note:!accept?'本次没有扣钱、换证或交付指南。':!guide?'大师没有新指南。':give?
      (book===3?'只有雇员那里有这本，仍尝试发放。':'店内没找到这本，尝试交付。'):
      book===2?'店内有同名指南，哪怕不归你，也不再给。':'店内已有对应指南，不再重复发。'};
  }
  function certPlacement({rank=0,zone=0,other=0,foreign=false,active=true}={}){
    const {order,labels}=data.boardRanks;
    need(int(rank,0,3)&&[zone,other].every(x=>int(x,0,order.length)),'请核对当前职级和证书位置。');
    const own=[foreign?0:zone,other].filter(Boolean).sort((a,b)=>a-b);
    const first=order[own[0]-1],home=!first||first==='trashInvElement'?'invElement':first;
    const current=appraisalRank(rank),next=rank<3?appraisalRank(rank+1):null;
    const morning=active&&!own.length?current.certificateId:null;
    const title=!active?'还未入会，不补证':morning?'早晨开店会尝试补发':'有 '+own.length+' 张自有证书，不补发';
    const detail=!active?'先加入鉴定委员会。':morning?'按当前职级补发一张，先试主物品栏。补证不补指南。':
      '先查到的自有证书在'+labels[first]+'。哪怕是旧职级的，也会挡住早晨补发。';
    return {first,home,owned:own.length,morning,title,detail,
      next:active&&next?next.certificateId:null,where:labels[home]};
  }
  function boardVisits({mode=1,profession=0,expert=false,skip=false,postponed=0,cash=85,choice=0}={}){
    need(int(mode,0,3)&&int(profession,0,2)&&int(postponed,0,10000)&&int(cash,0,10000000)&&int(choice,0,2),'请核对开局、推迟次数和当前现金。');
    const difficulty=['cozy','normal','hard','challenge'][mode];
    const triple=expert&&profession===2,fee=appraisalCareer({difficulty,specialist:triple}).join;
    const day=(skip?5:8)+postponed*7,step=postponed?3:8;
    const short=Math.max(0,fee-cash),join=choice===0&&!short;
    const next=choice===1?day+7:null,paid=join?fee:0;
    const goods=join?data.boardVisits.goods:[],lesson=join&&!skip&&!postponed;
    const title=join?'入会花 '+fee+' ¢，领 4 件物品':next?'再开店 7 次，第 '+next+' 天排回访':
      choice===2?'拒绝加入，没有这条回访':'还差 '+short+' ¢，可以选稍后再来';
    const detail='第 '+day+' 天'+(postponed?'回访':'首次邀请')+'，对话第 '+step+' 段给选择。'+
      (join?'加入后等委员会回复到第 2 句再看柜台。':next?'不扣钱，不发物品。下次还能再推迟。':choice===2?'没有付款或交付。':'只能等下次再决定是否交会费。');
    return {day,step,fee,paid,triple,short,join,next,goods,lesson,title,detail};
  }
  function businessPermit({mode=1,day=38,cash=1500,carry=0,issued=false}={}){
    need(int(mode,0,3)&&int(day,1,1000000)&&int(cash,0,10000000)&&int(carry,-10000000,10000000),'请核对天数、金额和难度。');
    const fee=data.businessPermit.fees[mode],reminder=!issued&&day===24;
    const date=issued?null:day<=38?38:day+(10-day%7)%7;
    const today=date===day,short=Math.max(0,fee-cash),ready=today&&!short;
    const add=today&&day>=45?25+Math.floor(day/7)*10:0;
    const amount=add?Math.max(10,carry+add):carry;
    return {fee,date,today,reminder,short,ready,add,amount,eligible:ready?day+1:null,
      title:issued?'已办证，不再安排官员':reminder?'今天导师只提醒，不卖证':!today?'第 '+date+' 天检查办证':
        ready?'今天可以买证，付 '+fee.toLocaleString('en-US')+' ¢':'办证还差 '+short.toLocaleString('en-US')+' ¢'};
  }
  function louFirst({day=39,purchased=38,cash=74,ownership=0,rent=400,debt=0,weekly=930,
    met=false,closed=false,booked=0,hasPermit=true,existing=false}={}){
    need(int(day,1,1000000)&&int(ownership,0,2)&&int(cash,0,10000000)&&int(booked,0,1000000),'请核对内部天数、现金和店铺状态。');
    need(!hasPermit||existing||int(purchased,1,day),'购证日不能晚于要检查的早晨。');
    need(int(rent,0,1000000)&&int(debt,0,1000000)&&int(weekly,0,1000000),'请核对应付金额。');
    const eligible=hasPermit?(existing?day:purchased+1):null,deadline=eligible===null?null:eligible+14;
    const due=day%7===0&&ownership!==2,amount=due?(ownership===1?weekly:rent+debt):0;
    const low=cash<75,short=due&&cash<amount;
    const early=eligible!==null&&day>=eligible&&(low||short||day>=deadline);
    const target=booked||(early?day:null);
    const visit=!!target&&target<=day&&!met&&!closed;
    const title=met?'已经见过卢，不会再排初遇':closed?'该来访已关闭':visit?'这次早晨检查可安排卢初遇':target?'已记录第 '+target+' 天，尚未到期':
      !hasPermit?'还没有营业许可':day<eligible?'第 '+eligible+' 天才开始检查':'今天还没达到初遇条件';
    const reason=met||closed?'后续剧情另排。':booked?'已记录初遇日期，之后不再重算余额条件。':!hasPermit?'导师提醒和本周交货均不会开启这条来访。':
      day<eligible?'办证当天不会因此追加卢。':low?'现有现金少于 75 ¢，不要求是收租日。':
      short?'今天要付'+(ownership===1?'周供':'租金和旧欠款')+'，现有现金不够。':day>=deadline?'从开始检查的早晨算，已过 14 天。':
      '现金至少 75 ¢，'+(due?'也够付今天的账。':'今天也没有到期的租金或周供。');
    return {eligible,deadline,due,amount,target,visit,title,reason,low,short};
  }
  function propertyVisits({mode=1,day=7,ownership=0,phase=1,cash=4000,wallet=cash,left=3,weekly=930}={}){
    need(int(mode,0,3)&&int(day,1,1000000)&&int(ownership,0,2)&&int(phase,0,2),'请核对来访日期、店铺和对话进度。');
    const due=day%7===0,next=day+7-day%7,paid=ownership===2,repaying=ownership===1;
    if(paid)return {paid,due,next,codes:[],title:'店铺已付清',detail:'不再安排收租、贷款提议和按揭收款。房东批发另算。'};
    need(int(wallet,0,10000000),'请填写对话时实际持有的现金。');
    if(repaying){
      need(int(left,1,520)&&int(weekly,1,1000000),'请按已签贷款填写剩余期数和每周还款额。');
      const payoff=left*weekly,canPay=wallet>=weekly,canSettle=wallet>=payoff;
      const title=!due?'第 '+next+' 天检查收款':canSettle?'这次能还清，等第 4 句交房契':canPay?'这次能交周供，拿不到房契':'本周周供还差 '+(weekly-wallet).toLocaleString('en-US')+' ¢';
      const detail=!due?'今天不收款。以下金额按贷款记录计算。':!canPay?'这里仅核对正常付款，未推算违约后果。':left===1?'只剩 1 期。付本周周供就结清，不会另列提前结清选项。':
        canSettle?'选一次还清才交房契。只交本周周供，仍剩 '+(left-1)+' 期。':'只交周供后剩 '+(left-1)+' 期。一次还清还差 '+(payoff-wallet).toLocaleString('en-US')+' ¢。';
      return {due,next,repaying,codes:due?['loan_shark_collect']:[],canPay,canSettle,payoff,title,detail};
    }
    need(int(cash,0,10000000),'请核对安排来访时的现金。');
    const terms=property({day,difficulty:['cozy','normal','hard','challenge'][mode]});
    const {price,down}=terms,minimum=down*2,seen=phase!==0;
    const intro=!seen&&cash>=down,offer=phase===1&&due&&cash>=minimum,canSign=offer&&wallet>=down;
    const canBuy=due&&wallet>=price;
    const codes=[...intro?['loan_shark']:[],...due?['landlord']:[],...offer?['loan_shark2']:[]];
    const title=intro?'首次介绍，今天还不能办按揭':phase===2?'已明确拒绝，不再安排贷款提议':
      !seen?'首次介绍还差 '+(down-cash).toLocaleString('en-US')+' ¢':!due?'第 '+next+' 天再检查贷款提议':
      !offer?'安排贷款提议还差 '+(minimum-cash).toLocaleString('en-US')+' ¢':
      canSign?'能收到提议，也够付首付':'已排到贷款提议，首付还差 '+(down-wallet).toLocaleString('en-US')+' ¢';
    const detail=intro?'第 10 段结束才记为见过。之后的收租日还要重新检查现金。':phase===2?'明确选择自己攒钱买下店面，就只能再等房东收租时买断。':
      !seen?'首次介绍不限定收租日，也不能当场签约。':offer?'按排客时和点击时的现金分开判断。期间买断店铺会取消后续贷款来访。':
      '排客时检查两倍首付。即使后来攒够钱，这次也不会补排。';
    return {due,next,intro,offer,canSign,canBuy,minimum,codes,terms,title,detail};
  }
  function property({difficulty='normal',day=1}){
    const d=data.processing.property[difficulty];
    need(Object.hasOwn(data.processing.property,difficulty)&&int(day,0,1000000),'请核对难度和店铺天数。');
    const increase=Math.max(0,day-d.propertyPriceIncreaseStartDay)*d.propertyPriceIncreasePerDay;
    const price=d.propertyBasePrice+Math.min(d.propertyPriceIncreaseCap,increase);
    const down=Math.max(500,even(f32(f32(price*f32(d.mortgageDownPaymentShare))/500))*500);
    const principal=price-down,weeks=d.mortgageWeeks,rate=d.mortgageInterestRate;
    const payment=weekly(principal,rate,weeks);
    return {price,down,principal,weeks,rate,payment,total:down+payment*weeks};
  }
  function fountain(attraction,available=[maxMl,maxMl,maxMl]){
    need(int(attraction,15,100)&&(attraction-15)%5===0,'吸引力从 15 开始，每次升级加 5，上限 100。');
    const keys=['mini_bottle','small_bottled_water','bottled_water','large_bottled_water'];
    const slots=[[],[],[]], a=attraction;
    function serve(i,thresholds){
      const k=thresholds.findLastIndex(v=>a>=v);
      if(k!==-1)slots[i].push(items.get(keys[k]).fields.capacity/1000);
    }
    serve(2,[0,0,0]);serve(1,[0,0,85]);serve(0,[20,50,75,100]);
    serve(2,[20,30,35,40]);serve(2,[65,70,75,80]);serve(1,[25,45,55,60]);
    const totals=slots.map(v=>v.reduce((a,b)=>a+b,0));
    need(available.length===3&&available.every(v=>int(v,0,maxMl)),'请按纯水、优质水、基础水填入槽内毫升数。');
    const drawn=totals.map((n,i)=>Math.min(n,available[i]));
    const cost=2+Math.floor((a-15)/10);
    return {slots,totals,drawn,volume:totals.reduce((a,b)=>a+b),power:cost,used:available.some(Boolean)?cost:0};
  }
  const vendorTypes=[['普通商品',null],['消耗品（食物、饮品等）',1.5],['模组、节点、化学用品',.15],['奢侈品',.165],['材料、治安物资',.33],['能量电池、工具',.5]];
  function vending({attraction=15,price=50,type=0,order=1,rows=2}){
    need(int(attraction,15,100)&&(attraction-15)%5===0&&int(price,1,1000000)&&int(order,1,96)&&int(type,0,vendorTypes.length-1)&&int(rows,2,12),'请检查吸引力、计价、同 ID 顺序与货架行数。');
    const factor=vendorTypes[type][1]??(price>200 ? .25 : price>=100 ? .5 : 1);
    const chance=f32(f32(attraction*f32(factor))*f32(200/(200+price)));
    return {chance,eligibility:100*.5**(order-1),target:attraction>=50?3:attraction>=25?2:1,canFill:type!==3&&price<=50,power:rows};
  }
  function report({amount,second=0,progress=0,rep=0,upper=0,level=0,reset=false,difficulty='normal',cooldown=0,officer='auto'}){
    const C=window.Crime;
    need(C&&int(level,0,3)&&int(second,0,10000000)&&['cozy','normal','hard','challenge'].includes(difficulty),'请核对难度、金额和服务。');
    const amounts=second?[amount,second]:[amount];
    const input={amounts,progress,rep,upper,fixerTier:level||1,difficulty,cooldown,officer};
    const result=C.tomorrow(input,!!level,reset);
    return {...result,fee:level?C.fixerFee(level):0,plain:C.tomorrow(input,false,false)};
  }
  // The two trackers are independent. This covers a counter sale and the next shutter opening only.
  function waterRecord({actual,label,volume=1000,before=0,exposed=false,tourist=false}){
    need(int(actual,0,5)&&int(label,0,5)&&int(volume,0,maxMl)&&int(before,0,1000000),'请检查水质、标注和毫升数。');
    const weights={3:{2:1,1:2,0:4},5:{4:.25},2:{1:1,0:2},1:{0:1.5}};
    const weight=exposed||tourist?0:weights[actual]?.[label]||0;
    const added=Math.trunc(volume*weight),checked=Math.max(0,before+added-5);
    const steps=checked>=2500?Math.floor(checked/500):0;
    return {label:actual===3?'危害消费者安全':'欺诈',weight,added,checked,raw:20*steps,left:checked-steps*500};
  }
  function fridge({storage=0,efficiency=0,empty=false}){
    need(int(storage,0,7)&&int(efficiency,0,7),'冰箱的两项升级分别为 0 至 7 次。');
    const height=storage+2,power=Math.max(2,2+2*storage-2*efficiency);
    return {chill:height*5,freeze:height*3,power,cycle:empty?0:power};
  }
  // Current-edition tickets only. A missing recorded luck must not raise a negative draw to zero.
  function lotteryVisit({day=18,perk=false,met=0,tickets=0,cards=0}={}){
    need(int(day,1,1000000)&&int(tickets,0,10000)&&int(cards,0,5),'请核对天数和购买数量，每次来访最多 5 张刮刮乐。');
    const start=perk?4:18;
    const next=offset=>start+offset+7*Math.max(0,Math.ceil((day-start-offset)/7));
    const visit=next(0),draw=next(1),notice=next(2);
    const remaining=5-cards;
    return {day,visit,draw,notice,today:visit===day,unlocked:perk||day>14,stage:met?2:8,guide:!met,remaining,
      refill:tickets,bill:items.get('lottery_ticket').price*tickets+items.get('scratcher').price*cards,
      title:day===visit?'今天检查彩票代表来访':'下一次来访检查在第 '+visit+' 天',
      detail:(notice<draw?'第 '+notice+' 天先检查上期公布事件。':'')+'下次开奖在第 '+draw+' 天睡觉时，第 '+(draw+1)+' 天检查公布事件。'};
  }
  function scratchCheck({s1=0,s2=0,s3=0}={}){
    const marks=[s1,s2,s3].filter(n=>n!==0);
    need(marks.every(n=>int(n,1,5)),'请按票面选择已揭开的图案。');
    const pair=marks.find((n,i)=>marks.indexOf(n)<i),triple=marks.length===3&&new Set(marks).size===1;
    const value=triple?(pair===1?350:75):pair===1?30:pair?10:0;
    const left=3-marks.length,paid=left?0:value;
    const title=left?(value?'已配对，暂记 '+value+' ¢':'还差 '+left+' 格'):(value?'这张能领 '+value+' ¢':'三种不同，没有奖金');
    const detail=left?(value?'还要刮完最后一格才能直接兑奖。再出相同图案，奖金升为 '+(pair===1?350:75)+' ¢。':
      '只填已完全刮开的格子。任意两格图案相同就有奖金，三格都刮完再领奖。'):
      (value?'使用归你的这张刮刮乐直接领奖，领完消耗这张票。':'不用等普通彩票开奖，刮刮乐单独结算。');
    return {left,value,paid,title,detail};
  }
  function lottery({matches,luck=0,stamp=null}){
    need(int(matches,0,6),'每张彩票只能匹配 0 至 6 个号码。');
    need(int(luck,-10000,10000)&&(stamp==null||int(stamp,-10000,10000)),'幸运值请填整数。');
    const effective=stamp==null?luck:Math.max(stamp,luck);
    const value=Math.abs(effective);
    return {prize:data.processing.prizes[matches],effective,extra:Math.floor(value/100),chance:value%100,
      direction:effective>0?'高':effective<0?'低':''};
  }
  // MachineFurnace.Furnace only checks one ingot before attempting the cycle.
  // Rows below describe nominal attempts with enough space and power, never guaranteed storage.
  function smelt({ore=0,scrap=0,quality=0,blast=false,flux=0,junk=0,convert=false}){
    for(const n of [ore,scrap,junk])need(int(n,0,9999),'材料请按非负的整数份填写。');
    need(int(quality,-1000,1000)&&int(flux,0,2),'请核对熔炉质量加成和助熔剂。');
    const required=blast?3:2;
    if(ore+scrap<required){
      if(convert&&junk>=6)return {mode:'scrap',required,junk:6,scrap:4};
      return {mode:'idle',required,short:required-ore-scrap};
    }
    const used=Math.min(required,ore),raw=Math.floor(2*used/required);
    const before=Math.trunc(quality/100)-(blast?1:0);
    const bonus=flux?Math.max(1,before):before,level=Math.max(5,Math.min(10,6+raw+bonus));
    return {mode:'metal',count:blast?2:1,ore:used,scrap:required-used,raw,before,bonus,level,
      cost:flux===1&&before<1?1:0,...data.processing.ingots[level-5]};
  }
  function vintage({water=0,ml=750,berries=[],yeast=0}){
    need(int(ml,0,750)&&int(water,0,5),'核对酒瓶水量和水质。');
    need(Array.isArray(berries)&&berries.every(b=>[-2,-1,1,2].includes(b)),'请选择游戏中可核对的果实状态。');
    need(int(yeast,0,3),'只支持无酵母或单种普通酵母。');
    const id=['','wine_yeast','wine_superyeast','wine_yeast_infinite'][yeast];
    if(!berries.length)return {blocked:'普通果酿至少需要一颗荧光莓。'};
    if(ml<749)return {blocked:'瓶内至少需要 749 mL，还差 '+(749-ml)+' mL。'};
    const slots=berries.length*lib.area(items.get('wine_berry'))+(id?lib.area(items.get(id)):0);
    if(slots>12)return {blocked:'酒瓶配料区只有 6 × 2 格。请减少一颗荧光莓，或不放酵母。'};
    const fruit=berries.reduce((s,v)=>s+v+(v<0?1:0),0),extra=Number(berries.length>=2)+Number(!!id);
    const points=data.processing.waterPoints[water],score=fruit+extra+points;
    const tier=score>=6?5:score===5?4:score>=3?3:Math.max(0,score);
    const days=Math.ceil(4/(id?items.get(id).fields.yeast:1));
    return {tier,days,fruit,points,extra,score,luxury:tier>=4,drinkable:tier>0,...data.processing.wine[tier]};
  }
  function ageWine({quality=0,count=1}){
    need(int(quality,-1000,1000)&&int(count,0,6),'请填实际质量，瓶数在 0 到 6 之间。');
    const extra=count?1+Math.floor(Math.max(0,quality)/125):0;
    return {extra,perBottle:3*extra,total:count*3*extra};
  }
  function berryRoll(health){
    need(int(health,0,100),'植株健康分请填 0 至 100 之间的整数。');
    return health<=25?[55,45,0,0]:health<=55?[25,45,30,0]:health<=85?[0,25,45,30]:[0,0,40,60];
  }
  function ras({width=0,height=0,efficiency=0,juvenile=0,adolescent=0,adult=0}={}){
    need(int(width,0,4)&&int(height,0,4)&&int(efficiency,0,12),'长宽各能升级 4 次，节能能升级 12 次。');
    need([juvenile,adolescent,adult].every(n=>int(n,0,96)),'电鳗数量请填非负整数。');
    const [,,small,mid,big,old]=data.processing.fish.electric_eel.power;
    need(old===big,'请重新核对老年电鳗数值。');
    const grid=(8+width)*(4+height);
    const output=small*juvenile+mid*adolescent+adult*big;
    const power=Math.max(1,items.get('ras').fields.energy+width*2+height*3-efficiency*2);
    return {width:8+width,height:4+height,grid,output,power,net:output-power};
  }
  function hatch({species='tilapia',females=1,males=1,eggs=0,fertilized=0}){
    const s=data.processing.fish[species];
    need(s?.breedChancePercent>0,'这个鱼种不走罗非鱼产卵分支。');
    need([females,males,eggs,fertilized].every(n=>int(n,0,96)),'数量请填非负整数。');
    const chance=(1-(1-s.breedChancePercent/100)**females)*100;
    return {chance:Math.round(chance*10000)/10000,hunger:s.breedHungerRatio*s.maxHunger,group:s.groupCount,
      newly:males?eggs:0,hatched:s.stageStartDays[1]===1?fertilized:0,after:s.stageStartDays[1]};
  }
  function fishGrowth({species='tilapia',fed=75,industrial=0,meat=0,progress=0}){
    const s=data.processing.fish[species];
    need(s&&[fed,industrial,meat].every(v=>Number.isFinite(v)&&v>=0&&v<=100)&&industrial+meat<=100,'请核对饱食和近期饮食占比，工业饲料与肉食合计不能超过 100%。');
    need(progress>=0&&progress<1,'剩余成长进度范围为 0 到不足 1。');
    const speed=f32(f32(1-f32(f32(industrial/100)*.25))+f32(f32(meat/100)*f32(s.meatGrowthBoost||0)));
    const paused=fed<37.5;
    const sum=f32(f32(progress)+(paused?0:speed)),days=paused?0:Math.floor(f32(sum+f32(.001)));
    return {speed,days,progress:Math.max(0,sum-days),paused};
  }
  function fishParts({species='tilapia',kcal,grams=0}){
    const fish=data.processing.fish[species];
    need(fish&&int(kcal,0,100000)&&int(grams,0,100000),'请用分配前的整数热量和当前体重。');
    const parts={},grafts=fish.skinGraftGrams?Math.floor(grams/fish.skinGraftGrams):0;
    for(const key of fish.portions){
      const n=items.get(key).fields.calories;
      const count=Math.floor(kcal/n);
      if(count)parts[key]=count;
      kcal%=n;
    }
    return {parts,grafts,rest:kcal>=25?kcal:0};
  }
  function roeJars({stage=4,grams=0,hp=150,history=0}){
    const s=data.processing.fish.sturgeon;
    need([4,5].includes(stage)&&int(grams,0,10000)&&int(history,0,10000)&&hp>=0&&hp<=s.maxHealth,'请核对鲟鱼阶段、生命值、卵重和累计罐数。');
    const target=Math.round(f32(s.stageWeightGrams[stage]*f32(s.eggLoadBodyRatio)));
    need(grams<=target,'请核对卵重，当前阶段目标为 '+target+' 克。');
    const cost=f32(s.maxHealth*f32(f32(s.surgeryHealthCostFull)+f32(f32(s.surgeryHealthCostEarly)*f32(1-f32(grams/target)))));
    const count=Math.floor(grams/100),permitted=count>0&&f32(hp)>cost;
    let caviar=0;
    for(let n=history+1;n<=history+count;n++){
      const j=n-s.surgeryCaviarJars;
      if(j<=0||j<=s.surgeryMixedJars&&j%2===1)caviar++;
    }
    return {target,count,cost,permitted,caviar,ordinary:count-caviar,left:grams%100,
      threshold:f32(s.maxHealth*f32(s.eggRegrowHealthRatio)),growth:s.eggGramsPerNight};
  }
  // PlantHarvest.SplitByHealth. This function and RNG.MultiplyAndRound both round to even.
  function cropSizes(n,h,huge,q){
    need(int(n,0,100000)&&int(h,-100000,100)&&Number.isInteger(q),'检查收获数、植株健康分和质量。');
    if(!huge)n=even(n*(h<=15?.5:h<=30?.65:h<=50?.8:h<=70?.9:1));
    const pair=(k,r)=>{const a=[0,0,0,0];a[k]=Math.trunc(n*r);a[k+1]=n-a[k];return a;};
    return h<=15?[n,0,0,0]:h<=50?pair(0,h<=30?.7:.3):h<=70?[0,n,0,0]:h<=90?pair(1,h<=80?.8:.3)
      :!huge||h<=95?[0,0,n,0]:h<=99&&q<=50?pair(2,.5):[0,0,0,n];
  }
  function cropCycle({seed='bloomberry_seed',again=false,performance=0,quality=0,efficiency=0}){
    const c=data.processing.crops[seed];
    need(c?.progress&&(!again||c.refruit),'请选一种原版种子。只有初始多年生荧光莓可计下一茬。');
    const m=machine('hydroponic',performance,quality,efficiency);
    need(m.output>0,'处理速度小于 1，无法按正常速度推进。请先调整性能。');
    const progress=again?even(f32(c.refruit/f32(c.growth))):c.progress;
    const nights=Math.ceil(progress/m.output),steps=nights*m.output;
    const n=c.yieldBase+c.yieldBase*(m.adjustedQuality/100);
    need(n>=0,'该设置会产生负的收获基数，暂不推断产物。');
    return {progress,nights,steps,speed:m.output,power:m.power,totalPower:m.power*nights,water:c.water*nights,
      draw:c.water,mineral:c.use*steps,quantity:Math.round(n),q:m.adjustedQuality};
  }
  function harvest({seed='nutrifruit_seed',health=100,modules=0,nightmare=false,fertile=false,...stats}){
    need(int(health,0,100)&&int(modules,0,50),'请检查健康分和专用模组数。');
    const r=cropCycle({...stats,seed}),q=r.q,h=health;
    const item=items.get(seed).fields.harvest,qty=r.quantity;
    let count=qty,id=item,parts=null,seedNote='',extra='',variant='base';
    switch(seed){
      case 'nutrifruit_seed':
        parts=cropSizes(qty+modules,h,true,q);
        seedNote=fertile?'解放后新建的可育种子，默认返 3 粒。':'不育 X 使三次返种尝试各只有约 0.01% 的概率。';break;
      case 'kotton_seed':
        if(modules)id='kotton_fabric';
        parts=cropSizes(qty,h,false,q);count=parts.reduce((a,b)=>a+b,0);
        if(modules)parts=null;
        seedNote=h<=50?'返 1 粒种子。':h<=80?'返 1 粒，另有 50% 概率多 1 粒。':'返 2 粒种子。';break;
      case 'dream_cap_seed':
        parts=cropSizes(qty+modules*2,h,false,q);count=parts.reduce((a,b)=>a+b,0);
        if(modules)variant='meal_cap';
        else if(nightmare){id='nightmare_cap';parts=null;}
        seedNote='返 1 份孢子，另有约 25% 概率多 1 份。';extra=(modules?'中和优先于梦魇化，收成按梦帽菇的食用形态验货。':'');break;
      case 'coffee_bean':
        count=Math.max(1,even(qty*(h<=15?.5:h<=30?.6:h<=50?.7:h<=70?.8:1)));seedNote='咖啡豆也是下一茬的种子。';break;
      case 'fillerweed_seed':
        count=Math.max(2,qty+(modules?4:0));parts=[1,count-1,0,0];
        seedNote=modules?'增产只加一次，不再返种。':'返 1 粒，另有 50% 概率多 1 粒。';break;
      case 'hydroreed_seed':
        count=modules;extra='每个滤芯模组产 1 支滤芯。';seedNote='返 1 粒种子，另有 50% 概率多 1 粒。';break;
      case 'bloomberry_seed':
        count=Math.max(1,qty);seedNote='约 50% 概率返 1 粒种子。';extra='会继续结果，每颗各自判断状态。';break;
      default:throw Error('该种子的收获规则待核对。');
    }
    if(parts)count=parts.reduce((a,b)=>a+b,0);
    // The neutralised crop is still dream_cap. The independent meal_cap record never receives this harvest.
    const stem=variant==='meal_cap'?variant:id==='kotton_fiber'?'kotton_plant':id;
    const views=[stem+'_s',variant,stem+'_l',stem+'_xl'];
    const outputs=parts?parts.map((n,j)=>({view:views[j],count:n})).filter(t=>t.count):
      count?[{view:variant,count}]:[];
    return {...r,id,count,parts,seedNote,note:seedNote+extra,outputs,name:lib.viewOf(id,variant).name};
  }
  // One cycle only. Evaluate mineral at every progress point before any proportional liquid draw.
  function cropNutrients({seed='nutrifruit_seed',performance=0,water=1000,mineral=5000,dirt=0}){
    const r=cropCycle({seed,performance}),c=data.processing.crops[seed];
    need(int(water,1,maxMl)&&int(mineral,0,maxUl)&&int(dirt,0,maxUl)&&water*1000+mineral+dirt<=maxUl,'请检查组分，试算总量不超过 '+maxMl/1000+' L，水成分必须为正。');
    need(water*1000+mineral+dirt>=r.draw*1000,'容器总量不够本轮耗水，无法开机。');
    const ratio=ul=>Math.min(1000000,Math.floor(ul*10/water));
    const low=c.target-c.range,high=c.target+c.range;
    const start=ratio(mineral),v=even(ratio(dirt)*c.sensitivity);
    const harm=Math.trunc((v<=10?0:v<=15?15:v<=20?20:v<=25?30:v<=30?40:v<=40?60:v<=60?80:v<=100?160:v<=200?320:640)*c.effect);
    let poor=0,rich=0;
    for(let j=0;j<r.speed;j++){
      const k=ratio(mineral);if(k<low)poor++;else if(k>high)rich++;
      mineral=Math.max(0,mineral-c.use);
    }
    return {low,high,start,poor,rich,speed:r.speed,harm:harm*r.speed,damage:poor*100+rich*50+harm*r.speed};
  }
  // Search the entire grid in the factory orientation before turning a solid rectangle.
  function findRect(taken,cols,rows,width,height){
    for(const [w,h] of [[width,height],[height,width]]){
      for(let y=0;y<=rows-h;y++)search:for(let x=0;x<=cols-w;x++){
        for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)if(taken.has(cols*r+c))continue search;
        return [x,y,w,h];
      }
    }
    return null;
  }
  // Ordinary 18 × 4 front only. The four telephone products are rectangles
  // without stacking. The game searches all positions before trying a turn.
  function counterSlots(id,n,blocked=[]){
    const shape=items.get(id)?.shape;
    need(shape&&Object.values(data.delivery).some(s=>s.id===id)&&int(n,0,72),'请选择电话送货商品和数量。');
    need(Array.isArray(blocked)&&blocked.length<=72&&blocked.every(i=>int(i,0,71))&&new Set(blocked).size===blocked.length,'请检查柜台上的占位。');
    const taken=new Set(blocked),slots=[],width=shape[0].length,height=shape.length;
    while(slots.length<n){
      const rect=findRect(taken,18,4,width,height);
      if(!rect)break;
      slots.push(rect);
      for(const bit of occupiedCells([rect]))taken.add(bit);
    }
    return slots;
  }
  function occupiedCells(slots){
    const list=[];
    for(const [x,y,w,h] of slots)for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)list.push(r*18+c);
    return list;
  }
  const counterExamples={
    empty:[],half:occupiedCells(counterSlots('pink_injector',9)),
    full:Array.from({length:72},(_,i)=>i)
  };
  function delivery({supplier='pharma',tier=1,share=false,spent=null,blocked=[],each=null,distrust=false}={}){
    need(Object.hasOwn(data.delivery,supplier)&&int(tier,0,2),'请选择供货商和本次订单。');
    const s=data.delivery[supplier],p=data.processing.phone[supplier],gift=tier===2,beer=supplier==='brewer';
    const count=s.count[tier],unit=s.unit,step=s.step[Number(gift)],large=tier===1;
    const denied=supplier==='chem'&&distrust,available=denied?0:count;
    const shown=counterSlots(s.id,available,blocked),first=shown.length,held=gift?0:available-first,missed=gift?available-first:0;
    const value=gift||denied?0:each??s.price;
    need(int(value,0,500000),'请填写每'+unit+'未打折的整数价，最多 500000 ¢。');
    need(spent===null||int(spent,0,1000000000),'请填这家供货商此前的累计整数金额，或留空。');
    const pct=gift?0:share?35:20,bill=bulkBill(value*first,pct),next=bulkBill(value*held,pct);
    const price=bulkBill(value,pct).due,credit=price*available,firstCredit=price*first;
    const unlock=p.unlock,left=spent===null?null:Math.max(0,unlock-spent),after=spent===null?null:Math.max(0,unlock-spent-credit);
    const title=s.name+' · '+['小单','大单','首次赠样'][tier],menu=gift?null:p.menu[tier];
    const variance=!gift&&menu!==p.stock[tier];
    const order=variance?'菜单写 '+menu+' 支。离线空柜放入 '+count+' 支，实机到手净增待核。':
      (gift?'赠送':'订货')+' '+count+' '+unit+(beer?'（共 '+count*8+' 瓶）':'')+'。';
    const cost=bill.due+next.due;
    const line=denied?'黑市声望限制 · 未放货':'前柜 '+first+' '+unit+(held?'，暂存 '+held+' '+unit:missed?'，未放入 '+missed+' '+unit:'');
    const detail=denied?'黑市声望 −40 或更低时，梦尘在放上前柜之前就会被挡下。赠品也受限，库存页没有暂存，也不记账。':gift?(missed?'赠品不翻页。先清出足够的连续空格。':'直接归你，不扣款，不增加电话累计。'):
      (first?'本批付 '+bill.due+' ¢，累计加 '+firstCredit+' ¢。':'先挪开自有物品，再切换库存页。')+
      (held?'腾空后再整批买余货付 '+next.due+' ¢，两批共 '+cost+' ¢，累计共加 '+credit+' ¢。':'');
    return {supplier,tier,share:!gift&&!!share,step,count,unit,menu,variance,title,order,person:gift?s.free:s.paid,
      denied,item:s.id,view:beer?'full_beer':s.id,shown,first,held,missed,pages:held?2:0,gift,large,pct,value,price,
      bill,next,cost,credit,firstCredit,unlock,left,after,line,detail};
  }
  function callGate({state='Regular',avoided=false,dialed=false}={}){
    need(['None','NotResponding','Introduction','Regular','Cooldown'].includes(state),'请核对电话的联系状态。');
    const listed=!!dialed&&(state==='Regular'||state==='Cooldown');
    const picksUp=!avoided&&!['None','NotResponding'].includes(state);
    const message=state==='None'?'当前号码没有有效联系。':state==='NotResponding'?'这位联系人不接听。常规冷却倒数不会解除该状态。':
      avoided?'下层区声望触发「狗嫌人厌」时，四家供货商都不接听。':
      state==='Introduction'?'可以接通介绍对话。介绍结束后安排赠样，进入冷却。':
      state==='Cooldown'?'可以接通冷却对话，暂时不能重新下单。':'可以进入常规电话菜单。';
    return {listed,picksUp,canOrder:state==='Regular'&&picksUp,message};
  }
  function courier({supplier='mining',spent=0,large=false,early=false,connected=false}){
    const p=data.processing.phone[supplier];
    need(p?.stock&&int(spent,0,2147483647),'请填这位供货商累计收到的整数金额。');
    const tier=large?1:0;
    const wait=connected?Math.max(early?0:1,p.delay[tier]-1):p.delay[tier];
    return {left:Math.max(0,p.unlock-spent),unlocked:spent>=p.unlock,delay:wait,opens:wait+Number(early),
      item:items.get(p.item).name,cooldown:p.cooldown,stock:p.stock[tier],menu:p.menu[tier],unlock:p.unlock};
  }
  function welfare({day=1,total=3000,cash=300}){
    need(int(cash,-10000000,100000000)&&int(total,-10000000,100000000)&&int(day,1,1000000),'请核对日期、总估值和现金。');
    const wealth=cash+Math.trunc((total-cash)/3);
    const eligible=day%7===1,amount=data.processing.stamps.find(([hi])=>wealth<=hi)?.[1]??0;
    return {wealth,eligible,amount:eligible?amount:0,next:day+7-(day-1)%7};
  }
  function cage({rows=3,health=100,live=12,dead=0,waste=0,flag=false}){
    const area=10*rows,cap=100+20*(rows-3);
    need(int(rows,3,8)&&int(health,0,cap),'请用 3 到 8 排和不超过当前上限 '+cap+' 的笼子完好度。');
    need([live,dead,waste].every(v=>int(v,0,area))&&live+dead+waste<=area,'这几项占格之和不能超过 '+area+' 格。');
    const ratio=f32((live+dead)/area),dirt=f32((waste+dead)/area);
    const crowded=[.55,.70,.90].filter(n=>ratio>f32(n)).length;
    const escape=v=>v>=20?0:25-v;
    const wear=Math.trunc(live*(flag?2:1)/4),next=Math.max(0,health-wear);
    return {area,cap,wear,next,crowded,dirty:dirt<f32(.25)?0:dirt<f32(.35)?1:2,
      attempt:escape(health),after:escape(next),repair:Math.min(cap,health+cap/2)};
  }
  function ratFeed({hunger=300,total=1000,fish=0,target=85,loose=0}){
    need(int(hunger,0,500)&&int(target,0,100)&&target%5===0,'饱食填 0 到 500，目标百分比每次调 5。');
    need(int(total,0,40000)&&int(fish,0,total)&&int(loose,0,1000000),'检查分配器热量上限，鱼用部分不能大于总量。');
    const available=total-fish,goal=f32(500*f32(target/100));
    const draw=hunger>=375?0:Math.min(available,Math.max(0,Math.ceil(f32(goal-hunger))));
    const fed=draw>0?Math.min(goal,hunger+draw):hunger;
    const consume=fed<375&&loose>0;
    return {available,draw,consume,result:consume?Math.min(500,fed+loose):fed};
  }
  function ratCuts({weight=450,ill=false}){
    need(int(weight,1,1000000),'请填写游戏中的正整数体重。');
    const base=ill?even(weight*.75):weight;
    const quantities=[Math.trunc(base/400),Math.trunc(base%400/200),Math.trunc(base%200/100),Math.ceil(base%100/50)];
    return {base,quantities};
  }
  function marketBudget(id,day){
    const m=lib.people.get(id)?.market;
    need(m&&int(day,0,10000000),'请核对收购分支和内部天数。');
    const extra=Math.trunc(day*m.perDay/m.divide);
    return [m.min+extra,m.max+extra];
  }
  function marketFor({item,day=0,ask=0,again=false}){
    const i=items.get(item);
    need(i?.shoppers?.length,'这件物品还没有普通商品收购记录。');
    need(int(ask,0,10000000),'请用整数填写本次议价值，填 0 可只查需求。');
    return i.shoppers.map(id=>{
      const p=lib.people.get(id),m=p.market,range=marketBudget(id,day);
      const status=again&&m.variety?'重复拒收':!ask?'未比价':ask>range[1]?'超出上限':ask>range[0]?'看抽取':'区间内足够';
      return {id,range,status,conditional:m.conditional.includes(item),variety:m.variety};
    });
  }
  // Ordinary trade. A positive result is an initial demand match, never a statement
  // that a visitor is in the queue or that the current item can be sold as-is.
  const tradeGoods=new Set(data.trade.goods);
  const saleRoutes=Object.entries(data.trade.routes).map(([id,r])=>{
    const p=lib.people.get(id);
    const inventory=new Set(r.items||p.items);
    const example=['cup_noodle','toilet_paper','common_chemical','bandage_item','scrap_metal','red_beer','bottled_water_premium','blank_keycard','nutrifruit_seed','energy_credit','pure_white_injector'].find(k=>inventory.has(k));
    need(example,'收购分支没有核实过的演示商品。');
    return {id,rule:r,inventory,example,name:purseLabel(id),pending:!!p.pendingVisit};
  }).sort((a,b)=>Number(a.rule.code==='merchant')-Number(b.rule.code==='merchant'));
  const saleById=new Map(saleRoutes.map(r=>[r.id,r]));
  // A water specialist can also accept ordinary supplies. Never use the list of
  // containers brought to the counter as an inventory of items they will buy.
  const waterRoutes=data.people.filter(p=>p.buyer).map(p=>{
    const b=buyers[p.buyer],inventory=new Set(b.other||[]);
    for(const i of items.values())if(i.waterKind&&b[i.waterKind])inventory.add(i.id);
    const conditional=b.conditional||[];
    const rule={code:p.buyer,route:b.route||'',variety:false,delta:0,conditional,refusal:conditional.length?'scav':''};
    return {id:p.id,name:p.name,rule,inventory,pending:!!p.pendingVisit,water:b,example:'water_jug',grade:b.grades[0]};
  });
  const tradeRoutes=[...saleRoutes,...waterRoutes];
  const tradeById=new Map(tradeRoutes.map(r=>[r.id,r]));
  const waterLabel=g=>g===-1?'空容器':g===6?'未知的水':bands[g]?.name;
  function gradeReason(id,g){
    const b=tradeById.get(id).water;
    if(b)return b.grades.includes(g)?'':'不收'+waterLabel(g);
    const {merchant,tourist,min}=data.water.ordinary;
    if(id===merchant)return '';
    if(id===tourist)return (bands[g]?.min||0)>=min?'':'危险水标签，未达到 '+min/100+'%';
    return '装水后按水类验货，这条分支不收';
  }
  function tradeNote(id){
    const {rule:r,water:b}=tradeById.get(id),k=r.code;
    if(b)return (r.route?'也收'+r.route+'。':'')+(b.max?'':'初始预算为零，先核对余额。')+
      (r.conditional.length?'本次可能拒收违禁品。':'');
    return [
      k==='inventor'?'只有常规买卖收货。扩建推销和两次教学只卖不收。':'',
      k==='junker'?'只算买卖，另一条废料客只带货。':'',
      k==='farmer_standard'?'一次性来访只卖营养果，不收种子。常规买卖中，向他买货的每笔付款按一半补回收购预算，小数舍去。':'',
      k==='farmerSeedBuyer'?'种子遭劫时的农场主按每笔付款全额补回收购预算。若缺余额，先买他的货才会补。':'',
      k==='upperLevelVisitorMinor'?'有奢侈品标签就不收。例如普通荧光莓果酿 1–4 分能通过类别检查，5 分起会被排除。':'',
      k==='lowerLevelChemist'?'只算现金买卖，以物易物另查。':'',
      k==='cluelessTouristBuyer'?'空容器不收。装水时收纯水、优质水和基础水，低于 98% 会被危险水检查挡下。未揭示看标签，揭示后看实测。':'',
      k==='merchant'?'空容器、六档水和“未知的水”均通过类别检查。清仓按难度扣 10%、15%、20% 或 25%，自定义以实际设置为准。':'',
      !r.retail?'不接受店铺零售加价。':'',
      r.variety?'本轮拒绝再收同一物品 ID，未锁容器内的同款也检查。':'',
      r.delta===30?'游客和品种各 +15%，合为 +30%。':r.delta===15?(r.variety?'品种':'游客')+'加价 +15%。':
        r.delta===-50?'柜台自有物品临时 −50%，基础交易声望倍率为 3。':''
    ].join('');
  }
  function shopOffers({item,variant='base',who='',day=0,investment=0,ask=0,again=false,fill=0,priorUnit=false,standing=0,grade=-1}={}){
    need(tradeGoods.has(item),'这件物品未列入普通商品验货表。');
    need(!who||tradeById.has(who),'请核对来客分支。');
    const forms=data.trade.forms[item];
    need(!forms||Object.hasOwn(forms,variant),'请按当前商品选择已经核实的形态。');
    const clients=forms?.[variant]?.clients;
    const vessel=items.get(item).waterTrade,filled=vessel&&grade>=0;
    need(int(grade,-1,6)&&(vessel||grade===-1),'请选择普通容器和当前显示的水质。');
    need(int(day,0,1000000)&&int(ask,0,10000000),'请用非负整数填写内部日和议价。');
    need(int(standing,-100,100),'请输入 −100 至 100 之间的下层区声望整数。');
    const pack=data.processing.packages[item];
    need(int(fill,0,pack?.count||0),'请核对原装份数，最多 '+(pack?.count||0)+' 份。');
    const unit=fill?pack.product:'';
    const result=[];
    for(const entry of who?[tradeById.get(who)]:tradeRoutes){
      const {id,rule:r,inventory,pending,name}=entry;
      const accepted=clients?clients.includes(r.code):inventory.has(item);
      const blocked=filled?gradeReason(id,grade):accepted?'':data.trade.blocked[item]||'不收这件货';
      const content=!unit||inventory.has(unit);
      if(!who&&(blocked||!content||pending))continue;
      const repeat=r.variety&&(again||!!unit&&priorUnit);
      const reason=blocked||(!content?'不收这种内容物':repeat?(again?'本轮收过同一 ID':'本轮收过同款内容物'):'');
      const conditional=(clients?!!forms[variant].conditional?.includes(r.code):r.conditional.includes(item))||r.conditional.includes(unit);
      const refusal=conditional?(r.refusal==='citizen'?35:25-Math.trunc(standing/4)):0;
      const range=initialCash(id,day,investment);
      const budget=!ask?'未比价':ask>range[1]?'超出上限':ask>range[0]?'看抽取':'区间内足够';
      const status=reason||(!conditional||!refusal?'通过基础验货':'有条件');
      result.push({id,name,code:r.code,pending,range,budget,conditional,refusal,variety:r.variety,reason,
        special:!!entry.water,accepted:!reason,status,delta:r.delta,retail:r.retail});
    }
    return result;
  }
  function counterPrice({client,raw=20,discount=15,more=0,markup=0}={}){
    const target=saleById.get(client);
    need(target,'请选择收购分支。');
    const {rule:r,name}=target;
    need(int(raw,1,10000000)&&int(discount,0,40)&&int(more,-500,500)&&int(markup,0,100),
      '请核对基础金额、清仓折扣、零售加价和其他市场修正。');
    const delta=r.code==='merchant'?-discount:r.delta,retail=r.retail?markup:0;
    const market=delta+more+retail;
    const value=stagedQuote({raw,market});
    return {client,name,value,raw,delta,retail,more,market,ignored:!!markup&&!r.retail};
  }
  const art=data.processing.appraisal;
  const appraisalRank=n=>{
    need(int(n,0,art.ranks.length-1),'请按当前证书选择鉴定等级。');
    return art.ranks[n];
  };
  function appraisalCareer({rank=0,difficulty='normal',missed=0,specialist=false}={}){
    const r=appraisalRank(rank),d=art.difficulty[difficulty],next=art.ranks[rank+1];
    need(Object.hasOwn(art.difficulty,difficulty)&&int(missed,0,10000),'请核对难度和上次出现在候选表后连续落空的次数。');
    const base=85*d.appraisalJoinCostMultiplier;
    const pool=art.choices.filter(c=>c.rank<=rank);
    const latest=Math.max(...pool.map(c=>c.rank));
    return {name:r.name,join:base*(specialist?3:1),promotion:next?even(base*next.costShare):null,
      threshold:r.progressToPromote,chance:Math.min(100,Math.trunc(r.attractionChance*(2+missed)/2)),
      pool:pool.map(c=>c.item),fixed:next?pool.filter(c=>c.rank===latest).map(c=>c.item):[]};
  }
  function appraise({truth,quote,rank=0,difficulty='normal',impatience=0,progress=0,declined=false}){
    const r=appraisalRank(rank),d=art.difficulty[difficulty];
    need(int(truth,1,10000000)&&int(quote,0,10000000),'真值需为正整数，报价需为非负整数，最高 10,000,000 ¢。');
    need(Object.hasOwn(art.difficulty,difficulty)&&int(impatience,0,100),'请核对难度与当前不耐烦值。');
    need(Number.isFinite(progress)&&progress>=0&&progress<=r.progressToPromote,'请核对当前进度，范围 0–'+r.progressToPromote+'。');
    const pct=n=>Math.trunc(truth*n/100);
    const grade=quote>=pct(95)&&quote<=pct(105)?1:quote<pct(95)?(quote<=pct(75)?5:quote<=pct(85)?4:quote<=pct(90)?3:2):
      (quote>=pct(125)?5:quote>=pct(115)?4:quote>=pct(110)?3:2);
    const rate=r.feePercent[grade-1];
    const attempted=impatience<100;
    const accepted=attempted&&quote>=pct(50)&&quote<=pct(150)&&rate>0;
    const after=accepted||!attempted?impatience:impatience+49;
    const walkout=after>=100;
    const fee=accepted?r.baseFee+Math.trunc(quote*rate/100):0;
    let value=progress;
    const gain=raw=>{
      if(declined||value>=r.progressToPromote)return;
      const delta=raw*(raw>0?d.appraisalProgressGainMultiplier:d.appraisalProgressLossMultiplier);
      value=Math.min(r.progressToPromote,Math.max(0,value+delta));
    };
    if(attempted){
      gain(accepted?r.progress[grade-1]:Math.min(0,r.progress[grade-1]));
      if(walkout)gain(r.walkoutProgress);
    }
    return {name:r.name,grade:attempted?grade:null,label:attempted?art.grades[grade-1]:'未估价',fee,
      rate:accepted?rate:0,base:r.baseFee,accepted,after,walkout,progress:value,change:value-progress,threshold:r.progressToPromote,
      reason:!attempted?'提交前耐心已耗尽':accepted?'接受':quote<pct(50)?'低于宽限下限':quote>pct(150)?'高于宽限上限':'本级不接受这个精度',
      perfect:[pct(95),pct(105)],wide:[pct(50),pct(150)]};
  }
  // These are the three valuation functions. A fresh item's catalogue price is not its appraised value.
  function mechanicalHand({material,signal,wear,bonus}){
    need(int(material,0,2)&&int(signal,0,3)&&int(wear,0,2)&&int(bonus,0,3),'请选择指南中的材料、接口、品相和附加分。');
    const extra=[0,50,80,130][bonus];
    const set=wear===0?(material===2&&signal===2?200:material===1&&(signal===1||signal===2)&&bonus===3?100:0):0;
    const raw=100+[0,50,200][material]+[0,45,120,-60][signal]-[0,35,85][wear]+extra+set;
    return {raw,set,truth:Math.max(50,raw)};
  }
  function plasma({seal,color,wear,crack=false,exposed=false,reinforced=false}){
    need(int(seal,0,4)&&int(color,0,2)&&int(wear,0,2),'请核对燃料匣的防伪标、颜色和磨损程度。');
    const intact=!wear&&!crack&&!exposed;
    const premium=seal===1&&color!==2?60:seal===2&&intact&&color===0?120:
      seal===3&&!crack&&color===0?120:seal===4&&intact&&!reinforced&&color===2?750:0;
    const raw=300-[0,45,90][wear]-(crack?150:0)-(exposed?30:0)+(reinforced?60:0)+[0,-150,150][color]+premium;
    return {raw,premium,truth:Math.max(90,raw)};
  }
  function ribwich({year,month,plant,opened=false,badBrand=false,logo,missing=false,bun=false,pickles=false,double=false}){
    need(int(year,0,9999)&&int(month,0,99)&&int(plant,0,9999)&&int(logo,-1,1),'请核对包装上的年月、工厂编号和标志。');
    const period=year>=425&&year<=429?1:year>=432&&year<=438?2:0;
    const early=period===1,firstOrLast=year===425&&month===1||year===438&&month===12;
    const errors=[];
    if(opened)errors.push('已开封');
    if(missing)errors.push('生产信息或工厂标注缺失');
    if(!period||month<1||month>12)errors.push('生产日期无效');
    if(plant<1||plant>35)errors.push('工厂编号无效');
    if(badBrand)errors.push('达夫雷标志错误或缺失');
    if(period&&logo!==(early?-1:0))errors.push(early?'第一批不应有 Ribwich 标志':'第二批需要正确的 Ribwich 标志');
    if(bun!==pickles)errors.push('芝麻面包与加量酸黄瓜不配套');
    if(errors.length)return {errors,truth:40};
    const plantBonus=art.plants.high.includes(plant)?50:art.plants.low.includes(plant)?-50:0;
    const truth=150+(double?800:0)+(bun?300:0)+(firstOrLast?50:0)+(early?80:0)+plantBonus;
    return {truth,errors,period,firstOrLast,plantBonus};
  }
  // In this box every product is a solid rectangle. The scanner checks the
  // absence of stacking/passthrough, the request order and every reachable move.
  let medPlan;
  function medicalPlan(){
    if(medPlan)return medPlan;
    let layouts=[0n];
    medPlan=data.crateContents.med_box.order.map(id=>{
      const {shape}=items.get(id),w=shape[0].length,h=shape.length,choices=[];
      for(const [width,height] of w===h?[[w,h]]:[[w,h],[h,w]]){
        for(let y=0;y<=5-height;y++)for(let x=0;x<=7-width;x++){
          let piece=0n;
          for(let j=0;j<height;j++)piece|=BigInt((1<<width)-1)<<BigInt(x+7*(y+j));
          choices.push(piece);
        }
      }
      const rule=data.crateContents.med_box.goods[id],steps=[];
      for(let roll=0;roll<(rule.fixed||rule.rates.length);roll++){
        const next=new Map(),put=m=>{
          if(!next.has(m))next.set(m,next.size);
          return next.get(m);
        };
        const moves=layouts.map(m=>{
          const piece=choices.find(bits=>!(bits&m))||0n;
          return [rule.fixed?-1:put(m),put(m|piece),piece?1:0];
        });
        layouts=[...next.keys()];
        steps.push({moves,size:layouts.length});
      }
      return {id,steps};
    });
    return medPlan;
  }
  function medicalOdds(rows){
    const byId=new Map(rows.map(r=>[r.id,r]));
    let mass=[1];
    for(const {id,steps} of medicalPlan()){
      const row=byId.get(id);
      let ways=[mass];
      steps.forEach(({moves,size},k)=>{
        const p=row.fixed?1:row.probs[k],next=Array.from({length:ways.length+1},()=>new Float64Array(size));
        for(let count=0;count<ways.length;count++){
          const states=ways[count];
          for(let j=0;j<states.length;j++){
            if(!states[j])continue;
            const [miss,hit,fit]=moves[j];
            if(miss>=0)next[count][miss]+=states[j]*(1-p);
            next[count+fit][hit]+=states[j]*p;
          }
        }
        ways=next;
      });
      mass=new Float64Array(ways[0].length);
      row.amounts=ways.map(layer=>{
        let total=0;
        for(let j=0;j<layer.length;j++){mass[j]+=layer[j];total+=layer[j];}
        return total;
      });
      row.landed=Math.min(1,row.amounts.slice(1).reduce((s,p)=>s+p,0));
      row.mean=row.amounts.reduce((s,p,n)=>s+p*n,0);
    }
  }
  function crateRolls({box,spawn=0,current=0,scanned=false,forced=false,wine=false}){
    const table=data.crateContents[box];
    need(table?.goods&&[spawn,current].every(n=>int(n,-10000,10000)),'请核对物资箱和两次幸运值。');
    const refill=!scanned&&!forced&&current>spawn,luck=refill?current:spawn;
    const multiplier=Math.fround(1+Math.fround(luck/100));
    const calcRow=(id,rule)=>{
      const {rates,food,fixed=0}=rule,locked=rule.wine&&!wine;
      const thresholds=rates.map(x=>food?x:Math.fround(x*multiplier));
      const probs=thresholds.map(x=>locked?0:Math.max(0,Math.min(1,x/100)));
      const prob=fixed?1:1-probs.reduce((mul,p)=>mul*(1-p),1),expected=fixed+probs.reduce((sum,p)=>sum+p,0);
      const drawAmounts=Array(fixed).fill(0).concat(1);
      for(const p of probs){
        drawAmounts.push(0);
        for(let j=drawAmounts.length-1;j>=0;j--)drawAmounts[j]=drawAmounts[j]*(1-p)+(drawAmounts[j-1]||0)*p;
      }
      return {id,...rule,thresholds,probs,prob,expected,locked,drawAmounts};
    };
    const rows=Object.entries(table.goods).map(([id,rule])=>calcRow(id,rule));
    if(box==='med_box')medicalOdds(rows);
    if(box==='eng_box'||box==='sec_box')for(const row of rows){
      if(!row.charges)continue;
      row.landed=row.prob;
      row.mean=row.expected;
      row.amounts=row.rates.length?[0,1-row.probs[0],row.probs[0]]:[0,1];
    }
    const tape=data.tapeSupply.crates[box];
    return {box,refill,luck,multiplier,rows,tape:tape?calcRow('anyDamagedTape',{rates:[tape]}):null};
  }
  function crateMatch(v,row){
    const id=row.id;
    let probs,label,reason,view;
    if(row.charges&&['exact','min'].includes(v.energyRule)){
      const cap=items.get(id).fields.charge,q=v.energyTarget;
      need(int(q,0,cap),'请把目标电量填在 0 至 '+cap+' 点之间。');
      const exact=v.energyRule==='exact';
      label=(exact?'恰好 ':'至少 ')+q+' 点';
      probs=row.charges.map(([a,b],i)=>{
        const p=i<(row.fixed||0)?1:row.probs[i-(row.fixed||0)];
        const count=exact?Number(a<=q&&q<=b):Math.max(0,b-Math.max(q,a)+1);
        return p*count/(b-a+1);
      });
      const example=row.charges.find(([a,b])=>q<=b&&(!exact||q>=a));
      if(example)view=cellPrice(id,Math.max(q,example[0])).view;
      reason='把每个电量区间的两端都算上，按满足条件的整数个数占比计算。';
    }else if((row.plain||row.preset?.startsWith('random_'))&&id!=='node_medium'){
      const shape=v.boxShape&&v.boxShape!=='any'?v.boxShape:'',effect=v.boxEffect||'any';
      if(!shape&&effect==='any')return null;
      const piece=chooseModule(id+':'+(shape||'base'));
      const odds=shape?(row.plain?Number(shape==='base'):piece.weight/101):1;
      label=shape?piece.label:'不限形状';
      reason=row.plain?'此箱直接生成原形，不抽其他形状或词条。':
        shape?'先判定模组，再从 101 个取值中按 '+piece.weight+'/101 选中此形状。':'';
      let factor=1;
      if(effect!=='any'){
        const day=v.boxDay??21,skip=!!v.boxSkip;
        const r=randomOrder({model:id+':'+piece.shape,day,skip});
        if(['zero','one','two'].includes(effect)){
          const n=['zero','one','two'].indexOf(effect);
          label+='，恰好 '+n+' 条词条';
          factor=row.plain?Number(!n):r.byCount[n]/r.ways;
        }else{
          const fx=r.totals.find(t=>t.key===effect);
          need(fx,'请核对想要的词条。');
          label+='，'+(v.boxOnly?'仅有':'含有')+'「'+fxNames[effect]+'」';
          factor=row.plain?0:(v.boxOnly?fx.one:fx.any)/r.ways;
        }
        if(!row.plain)reason+=(skip?'已跳过序章。':'填箱时按内部第 '+day+' 天、未跳过序章。')+
          (r.available?'符合词条要求的比例约 '+rollPct(factor)+'。':'不到第 21 天，不抽普通词条。');
      }
      probs=row.probs.map(p=>p*odds*factor);
      if(odds&&shape)view=shape;
    }else return null;
    const prob=1-probs.reduce((s,p)=>s*(1-p),1);
    const landed=row.landed==null?null:prob*row.landed;
    return {label,reason,prob,landed,view};
  }
  function matchLine(m){
    if(!m.prob)return m.label+'的命中率约 0%。';
    return m.label+'的命中率约 '+rollPct(m.prob)+(m.landed==null?'，还需有空位。':'，入箱率约 '+rollPct(m.landed)+'。');
  }
  const crateLabel=lib.crateLabel;
  const {offers:swapOffers,gains:swapGains}=data.barters;
  function janitorial({day=28,standing=0,serviceMode=2,closed=false,friend=false,damaged=false}={}){
    need(int(day,0,1000000)&&Number.isFinite(standing)&&Math.abs(standing)<=200&&int(serviceMode,0,2),'核对内部日、清洁服务和黑市声望。');
    const blocked=standing<=-40,applied=serviceMode===2;
    const fixed=friend?(damaged?30:0):(damaged?75:3);
    const step=friend&&!damaged?0:Math.floor(day/(friend?5:10));
    const fee=(fixed+step)*(blocked?2:1),cost=applied?fee:0;
    const status=serviceMode===0?'清洁未解锁':!applied?'当晚没用清洁':closed?'交易所未开放':blocked?'黑名单生效':'允许交换';
    const can=applied&&!closed&&!blocked;
    const title=serviceMode===0?'未解锁清洁服务':(applied?'清洁费 ':'若启用，清洁费 ')+lib.number(fee)+' ¢';
    const line=status+'。'+(!applied?'不交换，也不清桶。':(can?'先交换，清理后再尝试放回奖励。':'不交换，仍清理普通物品。'))+
      (day%7===0?'当夜结算完再刷新促销。':'');
    return {day,standing,serviceMode,blocked,applied,fixed,step,fee,cost,can,status,title,line};
  }
  function barterPreset(id=''){
    const init={};
    for(const {key} of swapOffers){
      if(key!=='cmd')init['deal'+key]=false;
      init['loose'+key]=0;init['held'+key]=0;
    }
    if(id==='none')return init;
    if(id==='tight')return {...init,dealmed:true,dealsec:true,loosemed:3,heldmed:1,loosesec:3,col:6,row:4};
    if(id==='cmd_keycard')return {...init,loosecmd:1};
    if(id==='hacked_blank_keycard')return {...init,dealmed:true,loosemed:3,heldcmd:1};
    const {key,price}=swapOffers.find(t=>id===t.key+'_box'||id===t.key+'_keycard')||swapOffers[0];
    init['deal'+key]=true;
    init['loose'+key]=price;
    return init;
  }
  function rewardSlots(width,kept,rewards){
    const taken=new Set();
    const occupy=([x,y,w,h])=>{
      for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)taken.add(width*r+c);
    };
    for(const rect of kept)occupy(rect);
    const result=rewards.map(id=>{
      const [w,h]=id==='gift'?[2,2]:[6,4];
      const rect=findRect(taken,width,10,w,h);
      if(rect)occupy(rect);
      return {id,rect};
    });
    const percent=Math.floor(taken.size*100/(width*10)),view=percent?String(Math.ceil(percent/25)*25):'base';
    return {result,percent,view,used:taken.size};
  }
  function barterNight(v={}){
    const service=janitorial(v),mode=v.difficulty??'normal',width=v.big?17:10;
    need(Object.hasOwn(swapGains,mode),'请选择原版的四种难度之一。');
    const rows=swapOffers.map(t=>({...t,active:t.key==='cmd'||!!v['deal'+t.key],
      loose:v['loose'+t.key]??0,held:v['held'+t.key]??0}));
    need(rows.every(t=>int(t.loose,0,9999)&&int(t.held,0,99999)),'请用非负整数分别填写卡片张数和储存次数。');
    const hasCard=rows.some(t=>t.held)||v.emptyCard;
    const col=v.col??1,row=v.row??1;
    if(!v.other){
      need(rows.reduce((n,t)=>n+t.loose,hasCard?1:0)<=Math.floor(width/2)*5,'这些卡无法全平铺在桶底。请调整数量，或选择另有容器。');
      if(hasCard)need(int(col,1,width-1)&&int(row,1,9),'已破解卡占 2 × 2 格。左上角请填第 1–'+(width-1)+' 列和第 1–9 行。');
    }
    const kept=hasCard&&!v.other?[[col-1,row-1,2,2]]:[],command=rows.find(t=>t.key==='cmd'),paid=[],rewards=[];
    for(const wildcard of [false,true])for(const t of rows){
      if(!service.can||!t.active||t.done)continue;
      const {key,price}=t;
      const loose=Math.min(t.loose,price),held=Math.min(t.held,price-loose),wild=price-loose-held;
      if(wild&&(!wildcard||key==='cmd'||command.held<wild))continue;
      t.loose-=loose;t.held-=held;command.held-=wild;t.done=true;
      const id=key==='cmd'?'gift':key+'_box';
      const paidWith=[loose?t.name+'卡 '+loose+' 张':'',held?'已存'+t.name+' '+held+' 次':'',wild?'已存指挥 '+wild+' 次':''].filter(Boolean).join(' ＋ ');
      paid.push({key,id,loose,held,wild,paidWith,name:key==='cmd'?'随机卡 2 张':t.name+'箱'});
      rewards.push(id);if(id==='gift')rewards.push(id);
    }
    const missing=rows.filter(t=>service.can&&t.active&&!t.done&&t.key!=='cmd').map(t=>({key:t.key,name:t.name,need:t.price-t.loose-t.held-command.held}));
    const loose=rows.reduce((n,t)=>n+t.loose,0);
    const placed=service.applied&&!v.other?rewardSlots(width,kept,rewards):null;
    const lost=placed?.result.filter(t=>!t.rect).map(t=>t.id)||[];
    const raw=paid.length*75/400*swapGains[mode]*(v.loud ? .5 : 1);
    const after=Math.min(200,service.standing+raw),gain=after-service.standing;
    const title=!service.can?service.status+'，本晚不换卡':paid.length?'成交 '+paid.length+' 笔 · '+paid.map(t=>t.name).join('、'):'没有凑成兑换';
    const warning=lost.length?lost.map(k=>k==='gift'?'随机卡':items.get(k).name).join('、')+'放不下，奖励会被销毁。':
      v.other&&paid.length?'还有其他占位，无法确定奖励放得下。':'';
    const line=service.can?(paid.length?paid.map(t=>t.name+'扣除'+t.paidWith).join('。')+'。':''):
      service.line;
    const risk=loose&&service.applied?(v.other?'还有 '+loose+' 张余卡，普通余卡会清走，具体看所在容器。':'清走 '+loose+' 张一次性余卡。'):'';
    return {service,width,kept,rows,paid,missing,loose,placed,lost,raw,gain,after,title,warning,risk,line};
  }
  function exchangeModule(one,two){
    const chart=data.processing.exchanges;
    need([one,two].every(k=>items.get(k)?.tags.includes('模组')),'要交两件带有模组标签的实物，节点不能代替。');
    const weights=Object.entries(chart.pool).map(([id,w])=>[id,id===one||id===two?0:w]);
    const total=weights.reduce((sum,[,n])=>sum+n,0);
    const rows=[{id:chart.special,weight:null,percent:chart.chance},...weights.map(([id,weight])=>({id,weight,percent:(100-chart.chance)*weight/total}))];
    return {total,rows};
  }
  function perfume({uses=0,elapsed=0,nights=3}={}){
    need(int(uses,0,5)&&int(elapsed,0,2)&&int(nights,0,100000),'请填剩余 0 至 5 次、进度 0 至 2 晚和非负整晚数。');
    const fullAfter=uses===5?0:(5-uses)*3-elapsed;
    const next=Math.min(5,uses+Math.trunc((elapsed+nights)/3));
    return {uses:next,elapsed:next===5?0:(elapsed+nights)%3,fullAfter,left:Math.max(0,fullAfter-nights)};
  }
  function rewrite({item='system_module_performance',current='',kept='' }={}){
    const {modules,names,pools}=data.processing.programming;
    need(modules.includes(item),'该物品不在模组编程器的七项清单中。');
    need([current,kept].every(k=>k===''||Object.hasOwn(names,k)),'只支持原版可改写的九种特性。');
    const options=pools[kept].filter(k=>k!==current);
    const unusual=!!(current&&kept&&!pools[kept].includes(current));
    return {options,names:options.map(k=>names[k]),unusual};
  }
  function programmer({hyper=false,step=1,stored=0,supply=24,rewrites=0}={}){
    const {unit,cap}=data.processing.programming;
    need(int(stored,0,2147483647)&&int(supply,0,2147483647),'电量须为非负整数。');
    need(int(step,1,Math.trunc(2147483647/unit))&&(hyper||step===1),'只有超科技型可升级，等级从 1 开始。');
    const level=hyper?step:1,rate=level*unit;
    const energy=hyper?stored:Math.min(stored,cap),charges=Math.trunc(energy/unit);
    need(int(rewrites,0,charges),'过夜前最多能成功改写 '+charges+' 次。');
    const rest=energy-unit*rewrites,full=!hyper&&rest>=cap;
    const paid=!full&&supply>=rate?rate:0;
    const next=Math.min(hyper?2147483647:cap,rest+paid);
    return {rate,level,energy,charges,ready:charges>=1,full,rest,paid,next,gain:next-rest,after:Math.trunc(next/unit)};
  }
  function packValue(id,count){
    const pack=data.processing.packages[id],i=items.get(id);
    need(pack&&i,'请选原版包装。');
    need(int(count,0,pack.count),'请填 0 至 '+pack.count+' 的整数件数。');
    const unit=items.get(pack.product),subtotal=unit.price*count,total=i.price+subtotal;
    const state=i.view.states.find(s=>(s.content?.[1]||0)===count);
    const view=count===pack.count?lib.viewOf(pack.preset):state?lib.viewOf(id,state.key):null;
    // Keep the full acceptance set separate from the list of visitors with a route.
    const buyers=tradeRoutes.filter(r=>r.inventory.has(id)&&(!count||r.inventory.has(unit.id))).map(r=>r.id);
    const leads=shopOffers({item:id,fill:count}).map(r=>lib.people.get(r.id));
    const check=leads.length?'可查'+leads.map(p=>purseLabel(p.id)+(p.buyer&&!data.water.buyers[p.buyer].max?'（初始预算为零）':'')).join('、')+'。'+(count?'要同时收包装和里面的物品，':'按空包装验货，')+'预算另算。':
      '已查的收购记录中未找到有来访线索的匹配。其他特殊来客和任务另查。';
    const title=i.name+' · '+count+' / '+pack.count+' 件，合计 '+total+' ¢';
    const line='包装 '+i.price+' ¢，'+unit.name+'每份 '+unit.price+' ¢ × '+count+' = '+subtotal+' ¢。';
    return {id,unit,count,subtotal,total,shell:i.price,buyers,leads,check,view,title,line,pack};
  }
  function storage(id){
    const item=items.get(id),grid=item?.fields.storageGrid;
    need(grid,'没有查到这件物品的内部网格。');
    const inner=lib.storageArea(item),outer=lib.area(item);
    return {id,name:item.name,grid,inner,outer,net:inner-outer,pack:data.processing.packages[id]};
  }
  function backpacks({day=0,bonus=0,large=false,medium=false,small=false}={}){
    need(int(day,0,100000)&&int(bonus,0,100000),'天数和已计入的投资加成要用非负整数。');
    const rolls=[day-30+bonus,day-12+bonus,day*2+10+bonus];
    let reach=100;
    const options=['backpack_large','backpack_medium','backpack_small'].map((id,n)=>{
      const owned=[large,medium,small][n];
      const roll=owned?0:Math.max(0,Math.min(100,rolls[n]));
      const chance=reach*roll/100;
      reach-=chance;
      return {id,owned,roll,chance};
    });
    return {options,none:reach};
  }
  // These are candidate *internal* days. Each plot keeps its own origin.
  const minorOrder=Object.keys(data.minorVisits).sort((a,b)=>data.minorVisits[a].label.localeCompare(data.minorVisits[b].label,'zh-CN'));
  const dailyMinor=t=>t<=2?0:t<=7?100:t<=15?50:t<=25?25:10;
  function minorVisits({day=11,skip=false,endless=false,known=false,left=10,picked=false}={}){
    need(int(day,0,10000),'内部天数请填 0 到 10,000 的整数。');
    const n=minorOrder.length,offset=skip?0:8,t=day-offset;
    const first=offset+3,rate=endless?0:dailyMinor(t);
    const stages=[[3,7,100],[8,15,50],[16,25,25],[26,null,10]].map(([a,b,p])=>[a+offset,b==null?null:b+offset,p]);
    if(endless)return {first,stages,rate,today:0,cumulative:0};
    if(known){
      const runs=Math.max(0,t-3),lo=Math.max(0,n-runs),hi=n-Math.min(5,runs);
      need(int(left,lo,hi),'按新局每天正常排班，今天抽取前应剩 '+(lo===hi?lo:lo+'–'+hi)+' 个位置，请核对日期和序章设置。');
      need(!picked||left<n,'名单仍完整，这一位置不可能已经抽过。');
      return {first,stages,rate,today:left&&!picked?rate/left:0,remaining:left};
    }
    // Given k previous draws, the target survives with probability (n-k)/n.
    // It then has a 1/(n-k) share of today's draw. Stop at exhaustion.
    const mass=new Float64Array(n+1);
    mass[0]=1;
    for(let d=3;d<t;d++){
      const p=dailyMinor(d)/100;
      for(let i=n;i>0;i--)mass[i]=mass[i]*(i===n?1:1-p)+mass[i-1]*p;
      mass[0]*=1-p;
    }
    let active=0,prior=0;
    for(let k=0;k<n;k++){active+=mass[k];prior+=mass[k]*k;}
    const today=rate*active/n;
    const cumulative=Math.min(100,(prior+mass[n]*n)*100/n+today);
    return {first,stages,rate,today,cumulative};
  }
  const {starts,foods}=data.stories;
  const plotRoutes={
    georgio:['乔治奥','visit-georgio'],serpico:['塞尔皮科','visit-serpico'],
    lun:['伦警官','visit-lun'],eleanor:['埃莉诺','eleanor'],
    mentor:['导师','visit-mentor'],smith:['约翰·史密斯','visit-wanted8']
  };
  const mentorStarts={APPRENTICE:'学徒',WATER_MERCHANT:'水商',SCAV:'废料客',ROCK_BOTTOM:'一贫如洗'};
  const mentorModels=['tutorial_book','tutorial_page','labeler','topical_bandage_item','fanny_pack',
    'magnifier','cigarette_guide','cigarette_color',...Object.values(data.mentor.signs).flat(),'stamp_guide','logo_checker','injector_guide'];
  const mentorRole=model=>Object.keys(data.mentor.signs).find(job=>data.mentor.signs[job].includes(model))||'APPRENTICE';
  function mentorGoods({model='',role=mentorRole(model),path='intro',day=0,ban=false,bought=false,stamp=false,injector=false,sentinel=false,welfare=false}={}){
    need(!model||mentorModels.includes(model),'请选择一件教学物品。');
    need(Object.hasOwn(mentorStarts,role)&&['intro','skip','service'].includes(path),'请核对开局和发放方式。');
    need(int(day,0,1000000),'请填入至少为 0 的内部日。');
    const m=data.mentor,rows=[],notes=[],rock=role==='ROCK_BOTTOM';
    const intro=path==='intro'&&!rock,signs=m.signs[role]||[];
    const sign=model.startsWith('sign_'),roleName=mentorStarts[role];
    const push=(n,who,where,keys)=>{
      if(!keys.length||n&&day&&n!==day)return;
      const gifts=keys.map(k=>k[0]==='@'?{id:'tutorial_page',label:m.notes[k]+'笔记'}:
        {id:k,label:(k==='sign_ruined_machine'?'破旧的':'')+items.get(k).name});
      if(model&&!gifts.some(o=>o.id===model))return;
      rows.push({day:n,who,where,gifts});
    };
    if(path==='service'){
      if(rock||role==='APPRENTICE')notes.push('学徒和一贫如洗不显示这项服务。');
      else{
        notes.push('只有选择「专家」且人脉界面提供此服务时才能购买。以下按购买时的介绍记录判断。');
        const keys=m.inspection.filter(k=>k==='injector_guide'?!injector:!['@stamp','@commissary','stamp_guide','logo_checker'].includes(k)||!stamp&&!ban);
        push(0,'辨别假货','后仓',keys);
        if((!model||['logo_checker','stamp_guide'].includes(model))&&(stamp||ban))notes.push(ban?'被配给站拒绝，跳过食品券资料和校验卡。':'已经介绍过食品券，购买服务时不再发食品券资料和校验卡。');
        if(injector&&(!model||model==='injector_guide'))notes.push('已经介绍过免疫宁，购买时不再送检测指南。');
      }
    }else{
      if(rock&&path==='intro')notes.push('一贫如洗强制跳过序章，以下按开局物资查找。');
      if(rock||role==='APPRENTICE')bought=false;
      if(welfare&&(!day||!intro||day===1))push(0,'低保户','开局尚未介绍食品券时 · 主物品栏',m.welfare);
      if(sentinel&&(!day||!intro||day===1))push(0,'哨兵崩溃综合征','开局物资',['injector_guide','magnifier']);
      if(intro){
        for(let n=1;n<=25;n++){
          if(day&&day!==n)continue;
          if(n===11&&(bought||ban)){
            if(!model||['stamp_guide','logo_checker','tutorial_page'].includes(model))notes.push((ban?'被配给站拒绝':'已经购买辨别假货')+'，第 11 天不发食品券资料和校验卡。');
          }else if(n===25&&bought){
            if(!model||model==='injector_guide')notes.push('已买辨别假货，第 25 天只更新介绍记录，不另发免疫宁检测指南。');
          }else if(m.open[n]){
            push(n,'开店','柜台',m.open[n]);
            if(n===11)push(n,'开店','主物品栏',['logo_checker']);
          }
          const visit=m.visits[n];
          if(visit)push(n,'导师 · 第 '+visit[1]+' 段结束','柜台',n===5?[...signs,...visit[2]]:visit[2]);
        }
        if(day&&[8,14].includes(day))notes.push(day===8?'第 8 天的导师安排是议价教学。':'第 14 天的导师安排是序章收尾。');
      }else{
        const pages=[...m.book,...(ban?['@labels']:['@commissary','@labels','@stamp'])];
        push(0,'档案箱','手册内预装 '+pages.length+' 页',['tutorial_book',...pages]);
        if(!rock){
          push(0,'档案箱','另放的资料',['cigarette_guide','cigarette_color',...(!sentinel?['injector_guide']:[]),...(!ban?['stamp_guide','logo_checker']:[])]);
          push(0,'开局','主物品栏',['magnifier','labeler','topical_bandage_item',...(role==='SCAV'?[]:['fanny_pack'])]);
          push(0,'开局',role==='SCAV'?'废料客工具包':'主物品栏',signs);
        }
        if(ban&&(!model||['tutorial_book','tutorial_page','stamp_guide','logo_checker'].includes(model)))notes.push('被配给站拒绝，手册少食品券、配给站两页，档案箱也不另发鉴定手册和校验卡。');
        if(model==='fanny_pack'&&(rock||role==='SCAV'))notes.push(roleName+'跳过序章时没有这份腰包。');
      }
      if(sign&&!signs.includes(model))notes.push(roleName+'的这项发放不含所选灯牌。');
    }
    const mode=path==='service'?'购买服务':intro?day?'第 '+day+' 天':'序章':'跳过序章';
    return {model,role,day,path,rows,notes,heading:roleName+' · '+mode+(model?' · '+items.get(model).name:'')};
  }
  function storyDates({line='georgio',start=starts[line],extra=0}={}){
    need(Object.hasOwn(plotRoutes,line),'请选一条已核实的来访线。');
    if(line==='mentor')start=1;
    need(int(start,0,1000000),'请填写本条剧情的起始日，限 0 到 1,000,000 的整数。');
    need(int(extra,0,1000001),'请核对已延长的晚数。');
    const [name,person]=plotRoutes[line],rows=[];
    const event=(key,delta,title,condition='')=>rows.push({key,day:start+delta,title,condition});
    if(line==='georgio'){
      event('first',0,'远古外星遗物','4 件废金属，整批优惠 15%');event('second',3,'100%脱水纯水','4 只大号空瓶，整批优惠 75%');event('bag',6,'大号儿童背包','1 个，整批优惠 40%');
      event('assist',9,'求助','开局未选“肢体残缺”时检查');
      event('five',12,'海明威香烟','2 包均为仿冒，整批优惠 25%');event('six',16,'九件日用品','5 种共 9 件，整批优惠 25%');
      event('intro',21,'介绍好运水','在前柜中间送 1 瓶');event('sale',26,'出售好运水','尝试摆上 3 份，整批优惠 20%');
      event('visit',31,'物证柜','第 4 段对话后尝试摆出 1 个。下层区声望 −40 或更低时不供货');event('loan',37,'借款','还款另查借款记录和房租日');
    }else if(line==='serpico'){
      event('first',0,'初遇');event('second',2,'再次来访');event('third',3,'后续来访');
      event('warning',5,'另一位警官来访');event('flee',6,'塞尔皮科再次出现');
      event('letter',8,'乔治奥送信','未举报。对话开始后当晚可送食物');
      event('last',10+extra,'最后可送的一晚','已送信、未举报且还没吃够');
      event('due',11+extra,'结算供餐','当天起不能再补交');
      event('officer',12+extra,'警官回访','已送信、未举报并已吃够');
      event('document',14+extra,'文件选择','已送信、未举报并已吃够');
      event('news',15+extra,'相关消息','文件交给革命军或治安部才有对应消息');
      event('end',17+extra,'结局检查','仍满足前提且选择革命军、黑市或治安部');
    }else if(line==='lun'){
      event('first',0,'个人剧情开始');event('second',1,'次日来访');event('related',2,'另一位相关来客');
      event('back',5,'复职');event('stock',9,'后续来访','伦警官的依赖值大于 0');
      event('check',13,'检查','伦警官的依赖值大于 0 且伦警官没有被捕');
    }else if(line==='eleanor'){
      event('first',0,'初遇');event('second',2,'再次来访');event('third',4,'第三次安排');event('uncle',5,'叔叔来访','慰问包裹带免费效果，接受交易后才归你');
      event('fourth',6,'第四次安排的基准日','未举报叔叔时使用。举报后另从警告日加 3 天算');
    }else if(line==='mentor'){
      for(const [d,title] of [[1,'初遇'],[2,'营业结束后'],[3,'外观检查'],[5,'展示柜'],[7,'事件提示'],[8,'议价'],[14,'序章收尾']])
        event('day'+d,d-1,title,'正常序章');
      event('permit',23,'营业许可提醒','另一路检查，仍未取得许可时');
    }else{
      event('met',0,'记录的初遇日','按你的实际记录填写');
      for(let i=1;i<=4;i++){
        const x=start+i*7;
        event('week'+i,i*7,'第 '+i+' 次周检查','分支初始预算 '+lib.number(125+x*4)+'–'+lib.number(175+x*4)+' ¢');
      }
    }
    const days=Object.fromEntries(rows.map(r=>[r.key,r.day]));
    const summary={
      georgio:'第 '+days.intro+' 天介绍并送 1 瓶好运水，第 '+days.sale+' 天才尝试出售。第 '+days.loan+' 天安排借款。',
      serpico:'第 '+days.letter+' 天送信。可供餐到第 '+days.last+' 天晚上，截止日为第 '+days.due+' 天。',
      lun:'个人剧情第 '+start+' 天开始，第 '+days.back+' 天安排复职。序章的介绍另外算。',
      eleanor:'第 '+days.uncle+' 天安排叔叔来访。第 '+days.fourth+' 天起还要看是否举报、警告、被捕等记录。',
      mentor:'正常序章第 1、2、3、5、7、8、14 天各有导师安排。跳过序章就不按这张教学日程走。',
      smith:'初遇记录为第 '+start+' 天，下一次周检查是第 '+days.week1+' 天。之后每 7 天再查。'
    }[line];
    return {person,name,line,start,rows,days,summary};
  }
  function georgioLoan({cash,share=25,day=starts.georgio+37}){
    need(int(cash,0,100000000)&&[25,50].includes(share),'请用整数填写借出前的现金并选择四分之一或一半。');
    need(int(day,0,1000100),'请核对借出日。');
    const amount=Math.floor(cash/(share===25?4:2)),repay=amount*4;
    const early=amount?day+6:null,normal=amount?day+26:null;
    const summary=amount?'借出 '+lib.number(amount)+' ¢，完成还款对话可收回 '+lib.number(repay)+' ¢，净增加 '+lib.number(repay-amount)+' ¢。':
      '整除后为 0 ¢。还款检查要求借款记录不为零。';
    return {day,cash,share,amount,after:cash-amount,repay,profit:repay-amount,normal,early,summary};
  }
  function mealValue(id,variant){
    const variants=data.stories.mealForms[id];
    if(variants&&variant){
      need(Object.hasOwn(variants,variant),'请按食物选择已核实的形态。');
      return variants[variant].kcal;
    }
    need(Object.hasOwn(foods,id),'请选择可计入的食物。');
    return foods[id];
  }
  function foodRun({start=starts.serpico,extra=0,day=start+8,already=0,food='',foodView,units=0,other='',otherView,more=0,
    kcal=0,extended=false,method='ground',cash=0,rep=0,stashed=false,reported=false,unread=false}={}){
    need(int(day,0,2000100)&&int(already,0,10000000)&&int(kcal,0,10000000),'请核对内部日、累计和额外食物的热量。');
    need(['ground','cash','favor'].includes(method),'请选择供餐方式。');
    need(int(cash,0,100000000)&&int(rep,-100000,100000),'请核对现金和下层区声望。');
    need(method!=='ground'||!extended||extra>0,'今天已经延长过时，已延长晚数应至少为 1。');
    need(method==='ground'||!already&&!extra,'代送只按送信对话当时计算，不与过往自送进度叠加。');
    const direct=(id,n,key)=>{
      need(int(n,0,10000),'请将食物件数填为 0 至 10,000 的整数。');
      if(!n)return 0;
      return mealValue(id,key)*n;
    };
    const dates=storyDates({line:'serpico',start,extra}),{letter,due}=dates.days;
    const ground=method==='ground',today=ground?day:letter;
    let add=0,reason='';
    if(reported)reason='已举报，不再走送信后的供餐路线。';
    else if(already>=2000)reason='累计已达标，供餐窗口关闭。';
    else if(unread)reason='还没交信。先确认乔治奥送信对话已经开始。';
    else if(!ground){
      if(method==='cash'&&cash<150)reason='现金还差 '+(150-cash)+' ¢。';
      else if(method==='favor'&&rep<40)reason='下层区声望还差 '+(40-rep)+'。';
      else add=2000-already;
    }else if(day<letter)reason='还没有到送信日。';
    else if(day>=due)reason='已到截止日或更晚，当晚不能补交。';
    else if(stashed)reason='藏匿处内的食物不计入。';
    else{
      add=direct(food,units,foodView)+direct(other,more,otherView)+kcal;
      if(!add)reason='本次没有可计入的热量，不增加晚数。';
    }
    const total=already+add,left=Math.max(0,2000-total),fed=left===0;
    const gain=Number(ground&&add>0&&!fed&&!extended);
    const after=storyDates({line:'serpico',start,extra:extra+gain}).days;
    const remaining=reported||fed||unread?0:Math.max(0,after.due-Math.max(today+1,letter));
    const summary=reason||(ground?'本次计入 '+lib.number(add)+' 千卡，':'代送完成，')+
      (fed?'累计达到 2,000 千卡。':'还差 '+lib.number(left)+' 千卡。')+
      (gain?'多出 1 晚。':ground&&extended&&!fed?'同一天已延长过，不重复加晚。':'');
    return {today,ground,letter,add,reason,total,fed,left,gain,remaining,days:after,summary,
      paid:method==='cash'&&add>0?150:0,follow:!reported&&!unread&&fed};
  }
  const supply=data.water.supply;
  function waterProfile(id){
    const code=Object.keys(supply.owners).find(k=>supply.owners[k]===id);
    if(!code)return;
    const channel=code==='storyWaterVendor'?'lesson':code==='waterSeller'?'seller':'lamp';
    return {channel,day:channel==='lamp'?14+supply.week.indexOf(code):20,unlocked:1,eligible:1};
  }
  const riskLabel=p=>p===0?'0%':p===1?'100%':p>.99995?'大于 99.99%':p<.00005?'小于 0.01%':'约 '+(p*100).toFixed(2)+'%';
  function waterOdds({mark=-1,qty=1}={}){
    need(int(mark,-1,5)&&int(qty,1,100),'请核对随机瓶的标签及件数（1 到 100）。');
    const all=supply.weights.map((weight,index)=>({
      actual:supply.actual[index],mark:supply.marks[index],fake:supply.actual[index]!==supply.marks[index],
      // GetOdd(int[]) draws 0 through the sum and falls back to index 0.
      hits:weight+(index===0?1:0)
    }));
    const rows=all.filter(t=>mark===-1||t.mark===mark);
    const count=rows.reduce((sum,t)=>sum+t.hits,0);
    const fake=rows.reduce((sum,t)=>sum+(t.fake?t.hits:0),0);
    const tag=mark<0?'未看标签':'标签是'+bands[mark].name;
    if(!count)return {mark,qty,rows,count,fake,risk:null,summary:'这张随机表没有标成'+bands[mark].name+'的瓶装水。请先核对来客和具体货单。'};
    const risk=1-(1-fake/count)**qty;
    const explain=mark===1?'这类实际装的是基础水。':mark===2?'虚标的是幽灵水。':'';
    const one=tag+'时，每件虚标的机会为 '+fake+'/'+count+'（'+riskLabel(fake/count)+'）。'+explain;
    return {mark,qty,rows,count,fake,risk,summary:one+(qty>1?'独立抽取 '+qty+' 件，至少一件虚标的概率'+(risk===0||risk===1?'为 ':'')+riskLabel(risk)+'。':'')};
  }
  function supplyPlan({channel='lamp',day=18,unlocked=true,eligible=true}={}){
    need(['lamp','seller','lesson'].includes(channel),'请选择要查的供货来客。');
    need(int(day,0,1000000),'请填游戏内部第几天，使用 0 至 1,000,000 的整数。');
    const lit=channel==='lamp',regular=channel==='seller',dayCode=day%7;
    const code=lit?(unlocked?supply.week[dayCode]:'honestBadWaterSeller'):regular?'waterSeller':'storyWaterVendor';
    const person=supply.owners[code],p=lib.people.get(person);
    const label=lit?p.name+'（'+p.route.split(' · ').at(-1)+'）':regular?'水贩':'教学卖家（下层区公民）';
    const groups=[];
    // A group is one exclusive dialogue branch. Each row inside it is an ordered, independent attempt.
    const group=(share,rows)=>groups.push({share,rows});
    const standard='bottled_water',large='large_bottled_water';
    const lot=(kind,id=standard,lo=1,hi=lo,roll=100)=>({kind,id,lo,hi,roll});
    const extra=(roll,kind,id=standard)=>lot(kind,id,1,1,roll);
    if(code==='waterSeller'){
      const n=1+Number(day>=20)+Number(day>=50);
      group(100,unlocked?[lot('random',large,n),...Array.from({length:3},()=>extra(33,'random',large)),extra(33,'random','water_jug')]:
        [lot('sealed','water_ration',n),...Array.from({length:5},()=>extra(33,'sealed','water_ration_small'))]);
    }else if(code==='waterCompany'){
      group(100,[lot('random',standard,1,2),extra(15,'mask'),extra(50,'base',large),extra(10,'mask',large),lot('random',standard,1,2)]);
    }else if(code==='waterSellerScav')group(100,[lot('random',standard,3,5)]);
    else if(code==='honestBadWaterSeller'){
      group(75,unlocked?[lot('base',standard,1,2),lot('base',large)]:[lot('sealed','water_ration',3,5)]);
      group(25,[lot('ghost',standard,2,4),lot('ghost',large)]);
    }else if(code==='waterHishonestSellerScav'){
      group(100,[lot('base'),extra(75,'base'),extra(75,'mask'),extra(50,'mask'),extra(25,'pure'),extra(50,'base')]);
    }else if(code==='storyWaterVendor')group(100,[lot('base'),lot('mask')]);
    else need(false,'供货分支需要重新核对。');
    const table=waterOdds(),randomFake=table.fake/table.count;
    const goods=new Set();
    let min=Infinity,max=0,risk=0,mean=0,random=false;
    for(const g of groups){
      let lo=0,hi=0,clean=1,units=0;
      for(const t of g.rows){
        goods.add(t.id);
        const r=t.roll/100,per=t.kind==='random'?randomFake:['mask','pure'].includes(t.kind)?1:0;
        if(t.kind==='random')random=true;
        if(r===1)lo+=t.lo;
        hi+=t.hi;units+=r*(t.lo+t.hi)/2;
        let noRisk=0;
        for(let n=t.lo;n<=t.hi;n++)noRisk+=(1-per)**n/(t.hi-t.lo+1);
        clean*=1-r+r*noRisk;
      }
      min=Math.min(min,lo);max=Math.max(max,hi);
      risk+=g.share*(1-clean)/100;mean+=g.share*units/100;
    }
    const range=min===max?String(min):min+'–'+max;
    const rule=lit?(unlocked?'第 '+day+' 天除以 7 余 '+dayCode:'未解锁水资源交易')+'，水灯牌候选是'+label+'。':
      regular?'第 '+day+' 天，'+(unlocked?'若水贩来，固定带 '+groups[0].rows[0].lo+' 个装水大瓶，另有 33% 的机会多一桶。':'若水贩来，固定带 '+groups[0].rows[0].lo+' 包标准配给，另有五次小包加货判定。'):
        '教学卖家先带一只基础水，再带一只标成基础水的幽灵水。';
    const blocked=lit&&!eligible;
    const summary=rule+(blocked?'灯牌未放入展示柜或轮到时名额已满，本次不能靠它引客。':
        lit?'轮到且有名额时，灯牌通过率 75%。':'')+
      (blocked?'若能来，':'')+'货单尝试摆出 '+range+' 件。'+
      (regular&&!unlocked?'都是密封配给。':risk===0?'这条货单不虚标。':risk===1?'必有虚标水。':'整批至少一件虚标的机会'+riskLabel(risk)+'。');
    return {channel,day,dayCode,unlocked,eligible,person,code,label,groups,goods:[...goods],min,max,mean,
      risk,random,arrival:lit?(eligible ? .75 : 0):null,summary};
  }
  const tuneRows=Array.from({length:14},(_,idx)=>lib.tapes.filter(i=>i.tape.no===idx+1));
  function tapePool(rank,owned=[]){
    need(int(rank,0,2),'请选择品相。');
    const held=new Set(owned);
    need([...held].every(k=>items.get(k)?.tape),'请按实际持有的磁带勾选。');
    const groups=[[],[],[]],all=[];
    for(const row of tuneRows){
      const key=row[rank].id;
      all.push(key);
      if(held.has(key))continue;
      const best=row.findIndex(i=>held.has(i.id));
      groups[best<0?0:best>rank?1:2].push(key);
    }
    const candidates=groups.find(row=>row.length)||[];
    const reason=['整首缺失','只有较差版本','已有较好版本'][groups.indexOf(candidates)]||'这个品相已齐';
    return {groups,candidates,reason,draw:candidates.length?candidates:rank===2?all:[]};
  }
  const weekdays=['周日','周一','周二','周三','周四','周五','周六'];
  // One ordinary list serves both counters. Only the night shop can
  // draw bags. The Monday list replaces the whole ordinary list.
  function jacksonRolls(rolls=[],before=[],reason=''){
    let weights=[1];
    for(const group of rolls){
      const p=group.reduce((p,rate)=>p*rate/100,1)*before.reduce((p,rate)=>p*(100-rate)/100,1);
      const next=Array(weights.length+1).fill(0);
      weights.forEach((w,k)=>{next[k]+=w*(1-p);next[k+1]+=w*p;});
      weights=next;
    }
    const first=weights.findIndex(x=>x>0);
    return {rolls,before,reason,weights,min:first,max:weights.findLastIndex(x=>x>0),
      chance:+(100*(1-weights[0])).toFixed(8)};
  }
  function jacksonOffer(v,special=false){
    const {day=12,investment=0,model,held=false,visible=held,black=0,start=0}=v;
    const item=data.jackson.stock[model],r=item?.regular;
    need(item&&int(investment,0,2)&&int(day,0,100000)&&int(start,0,4),'选择物品、开局和投资进度，内部天数需为 0 到 10 万的整数。');
    const fixed=n=>Array.from({length:n},()=>[100]);
    const bonus=data.jackson.investment[investment];
    const no=s=>jacksonRolls([],[],s);
    if(model==='makeshift_reactor'&&(!v.reactor||held))
      return no(!v.reactor?'需要「简易反应堆」开局特性。':'已有反应堆，不再补。');
    if(special){
      if(!item.special)return no('周一特供中没有这件。');
      if(model==='programmable_printer_chip'&&!v.printer)return no('需在备货前持有 3D 打印机。');
      if(r?.day&&day<r.day)return no('从第 '+r.day+' 天起才会备货。');
      return jacksonRolls(fixed(model==='current_converter'?1+investment:item.special));
    }
    if(!r)return no('常规清单没有这件。');
    if(r.day&&day<r.day)return no('从第 '+r.day+' 天起才会备货。');
    const gate={
      water:[v.water,'水资源交易'],farmer:[v.farmer,'退休农夫'],chemist:[v.chemist,'退休化学家'],
      dna:[v.dna,'植物基因'],wine:[v.wine,'退休酿酒师'],fish:[v.fish,'水产养殖'],
      genes:[v.dna||v.rancher,'植物基因或养殖'],livestock:[v.rancher||v.fish,'养殖或水产养殖'],
      scrap:[investment||v.scrap,'杰克逊投资 I 或报废机器拆解 I'],
      printing:[investment||v.wine,'杰克逊投资 I 或退休酿酒师'],
      fence:[investment||start===1,'杰克逊投资 I，或以销赃人开局'],
      manual:[v.chemist||start===2,'退休化学家，或以化学家开局'],
      exchange:[!v.expert||start===1||v.exchange,'地下交易所准入资格。带「专家」的销赃人例外'],
      inspect:[!v.expert||start===3||start===4||v.inspect,'辨别假货。学徒和一贫如洗开局例外'],
    }[r.gate];
    if(gate&&!gate[0])return no('先解锁'+gate[1]+'。');
    if(r.gate==='manual'&&v.parked)return no('藏匿处寄放了同一本手册，不再补。');
    if(r.gate==='glass'&&!v.printer&&!investment&&!v.wine)return no('需要已有 3D 打印机，或同单备出打印机。');
    if(r.gate==='printer'&&!v.printer)return no('需在备货前持有 3D 打印机，刚摆出的那台不算。');
    if(r.gate==='toolbox'&&day<14&&!v.skip)return no('从第 14 天起有货。跳过序章可提前。');
    if(r.gate==='aug'&&(!v.aug||v.ended))return no('只在改造体剧情已介绍、尚未结束时抽取。');
    if(r.gate==='injector'&&!v.injector)return no('等待免疫宁介绍。');
    if(r.gate==='stamps'&&v.banned)return no('「被配给站拒之门外」会排除这件。');
    const owned=r.window?visible:held;
    if(r.held===0&&owned)return no('已持有这件，不重复补货。');
    const rate=owned&&r.held!=null?r.held:r.pct;
    const repeat=n=>Array.from({length:n},()=>[rate]);
    switch(r.kind){
      case 'bag':{
        const bags=backpacks({...v,day,bonus}).options,index=bags.findIndex(o=>o.id===model);
        if(bags[index].owned)return no('已有这一款，跳过它。');
        const before=bags.slice(0,index).map(x=>x.roll);
        if(before.includes(100))return no('前面的背包已必出，轮不到这一款。');
        return bags[index].roll?jacksonRolls([[bags[index].roll]],before):no('本款当前判定值不大于 0。');
      }
      case 'projection':return visible?no('店内还能找到这件，不补货。'):jacksonRolls([[Math.min(day,100)]]);
      case 'blank':return jacksonRolls(v.decoder?fixed(2):[[66]]);
      case 'chip':return jacksonRolls(v.decoder?[[rate]]:[[66,r.after]]);
      case 'converter':return jacksonRolls(fixed(1+investment));
      case 'basic':return jacksonRolls([[rate],...fixed(investment)]);
      case 'advanced':return jacksonRolls([[rate],...fixed(+(investment===2))]);
      case 'battery':return jacksonRolls([...fixed(2),[rate]]);
      case 'moduleKit':return jacksonRolls(repeat(1+Number(day>=20)+Number(day>=40)+investment));
      case 'storageKit':return jacksonRolls([[[15,45,75][investment]]]);
      case 'tank':return jacksonRolls(repeat(1+investment));
      case 'chem':return jacksonRolls([...repeat(1+investment),[25]]);
      case 'disk':return jacksonRolls([...fixed(1+investment),...repeat(2)]);
      case 'lamp':
        need(int(black,-100000,100000),'请输入整数黑市声望。');
        return jacksonRolls([...fixed(+!held),[Math.min(100,Math.max(0,15+Math.trunc(black/2)))]]);
      default:return jacksonRolls([[rate]]);
    }
  }
  const factory=data.randomOrders,fxNames={...data.processing.programming.names,[factory.node]:'辅助节点'};
  const factoryCode=id=>factory.models.includes(id)?id==='node_medium'?id:id+':base':null;
  function chooseModule(code){
    const [id,shape='base',...other]=String(code).split(':');
    const item=items.get(id),node=id==='node_medium';
    need(item&&factory.models.includes(id)&&!other.length,'只核对六种随机模组和随机中型节点。');
    const view=node?{}:item.view.states.find(s=>s.key===shape);
    need(view&&(!node||shape==='base'),'没有核到这种出厂形状。');
    const fields={...item.fields,...view.fields},label=node?'中型节点':view.label.split(' · ')[0];
    const weight=node?101:view.roll[1]-view.roll[0]+1;
    return {id,shape,node,view,label,fields,price:view.price??item.price,weight};
  }
  // Apply the callbacks in order. SetBaseStatMult truncates each C# float product separately.
  function initialEffect(piece,tags,uses=0){
    const {fields}=piece;
    let stats=[fields.performance,fields.efficiency,fields.quality],price=piece.price;
    const raw=stats.slice();
    let limits=[0,0,0];
    const steps=[];
    for(const tag of tags){
      if(factory.factors[tag]){
        const scale=Math.fround(factory.factors[tag]);
        stats=stats.map(v=>Math.trunc(Math.fround(v*scale))||0);
      }
      if(tag==='MODULE_EFFECT_LEARNING_ALGORITHM'){
        limits=stats.map(v=>Math.max(0,v*2));
        stats=stats.map(v=>Math.min(0,v));
      }
      price=Math.max(1,price+(factory.prices[tag]||0)*fields.tier);
      steps.push({tag,stats,price});
    }
    const learn=tags.includes('MODULE_EFFECT_LEARNING_ALGORITHM'),degrade=tags.includes('MODULE_EFFECT_DEGRADING');
    const risk=tags.includes('MODULE_EFFECT_OVERVOLTED');
    const after=stats.map((n,i)=>learn?Math.min(n+uses,limits[i]):degrade&&n>0?Math.max(0,n-uses):n);
    const duration=Math.max(...stats.map((n,i)=>learn?limits[i]-n:degrade?Math.max(0,n):0));
    return {raw,price,stats,limits,steps,learn,degrade,risk,after,duration};
  }
  function randomOrder({model='system_module_quality:base',first='',second='',uses=0,day=21,skip=false,investment=0}={}){
    const piece=chooseModule(model);
    const {node,id,weight}=piece;
    need(int(day,0,100000)&&int(uses,0,100000)&&int(investment,0,2)&&typeof skip==='boolean','内部日和触发次数须为 0 到 10 万的整数，请核对投资与序章。');
    need(!second||first,'先选择第一条，再选择第二条。');
    const options=node?[factory.node]:factory.order;
    need((!first||options.includes(first))&&(!second||!node&&options.includes(second)),'请选该类物品可抽的词条。');
    const tags=node?[factory.node]:[first,second].filter(Boolean),available=node||skip||day>=21;
    const repeat=!!second&&second===first,conflict=!!second&&factory.excludes[first].includes(second);
    const blocked=repeat||conflict;
    const label=tags.map(k=>fxNames[k]).join(' → ')||'无词条';
    // Three request counts × nine first choices × eight remaining choices.
    // Count 0 has 72 equivalent paths. Count 1 has 8 per first effect.
    const paths=node?1:!available?Number(!tags.length):blocked?0:second?1:first?8+factory.excludes[first].length:72;
    const ways=node||!available?1:216;
    const byCount=node?[0,1,0]:!available?[1,0,0]:[72,84,60];
    const totals=options.map(key=>{
      if(node)return {key,one:1,any:1};
      const excluded=factory.excludes[key].length;
      return {key,one:available?8+excluded:0,any:available?24-excluded:0};
    });
    const exact=paths/ways,pair=second?2*exact:exact,p=exact*weight/101;
    const reason=!available&&tags.length?'未跳序章且不到第 21 天，随机模组只有形状，没有词条。':
      repeat?'第二抽前已移除第一条，不会抽到两个相同词条。':
      conflict?'两条互斥。第二次尝试抽到它会跳过，不会再补抽。':'';
    const effective=!available?[]:blocked?[first]:tags;
    const details=initialEffect(piece,effective,uses);
    const reverse=!reason&&second?initialEffect(piece,[second,first],uses):null;
    const asymmetric=!!reverse&&reverse.stats.some((n,i)=>n!==details.stats[i]);
    const market=jacksonStock({model:id,day,skip,investment});
    const atLeast=(counts,each)=>counts.weights.reduce((s,w,n)=>s+w*(1-(1-each)**n),0);
    return {model,piece,label,available,reason,tags,effective,paths,ways,byCount,totals,exact,pair,p,
      ...details,reverse,asymmetric,uses,day,skip,investment,
      regular:atLeast(market.regular,p),special:atLeast(market.special,p)};
  }
  function rollPct(value){
    return value>0&&value<.000001?'<0.0001%':lib.number(+(100*value).toFixed(4))+'%';
  }
  function rollLine(r){
    const item=items.get(r.piece.id),label=r.piece.node?item.name:item.name+' · '+r.piece.label;
    return r.reason?r.reason:label+'，'+r.label+'。'+(r.piece.node?'随机节点固定中型，必带辅助节点。':
      '仅按所选词条为 '+rollPct(r.exact)+'，连同形状一起为 '+rollPct(r.p)+'。')+'出厂基础价 '+r.price+' ¢。';
  }
  const reserve=data.jackson.reserve;
  const reserveTypes=Object.keys(reserve.types),reserveGoods=['desequencer','blank_keycard',...reserveTypes.map(k=>'crypto_module_'+k)];
  const boxField=k=>'box'+k.split('_')[0];
  function reservePreset(id){
    if(Object.hasOwn(reserve.boxes,id))return {[boxField(id)]:1};
    if(id==='rm_card_swiper')return {parts:true};
    const key=reserveTypes.find(k=>id===k+'_keycard'||id==='crypto_module_'+k);
    if(key){
      const box=Object.keys(reserve.boxes).find(s=>reserve.boxes[s]===key);
      return {...(box?{[boxField(box)]:1}:{parts:true,slotcmd:1}),...(id.endsWith('_keycard')?{['card'+key]:true}:{})};
    }
    return {boxsec:1,boxevidence:1,...(id==='hacked_blank_keycard'?{usessec:true}:{})};
  }
  function crateStock(v={}){
    const qty=k=>{
      const n=v[k]===undefined?0:v[k];
      need(int(n,0,9999),'请输入 0 到 9999 的整数件数。');
      return n;
    };
    const has=k=>{
      need(v[k]===undefined||typeof v[k]==='boolean','请勾选实际持有的卡、芯片和解序器。');
      return !!v[k];
    };
    const totals=Object.fromEntries(reserveTypes.map(k=>[k,qty('slot'+k)]));
    const parts=Object.values(totals).reduce((n,x)=>n+x,0);
    for(const [box,key] of Object.entries(reserve.boxes))totals[key]+=qty(boxField(box));
    const device=has('device'),blanks=qty('blanks'),wild=has('usescmd');
    const extra=Object.fromEntries(reserveGoods.map(k=>[k,0]));
    let count=0,missing=0;
    const rows=reserveTypes.map(key=>{
      const n=totals[key],type=reserve.types[key],card=has('card'+key),uses=has('uses'+key),chip=has('chip'+key);
      const held=card?'同型一次性卡':uses?'已破解卡有同型次数':wild?'已破解卡有指挥次数':'';
      const need=n&&!held;
      if(need&&!chip)extra['crypto_module_'+key]=1;
      count+=n;
      if(need)missing+=n;
      return {key,n,type,held,chip,action:held?held+'，不补':chip?'缺卡，芯片已有':'缺卡，追加 1 枚芯片'};
    });
    extra.desequencer=+(missing>0&&!device);
    extra.blank_keycard=Math.max(0,missing-blanks);
    const goods=reserveGoods.map(model=>{
      const normal=jacksonOffer({model,held:device,decoder:device}),more=extra[model];
      return {model,more,normal,min:more+normal.min,max:more+normal.max,special:data.jackson.stock[model].special||0};
    });
    const additions=goods.filter(r=>r.more),chipNames=rows.filter(r=>extra['crypto_module_'+r.key]).map(r=>r.type);
    const amount=additions.reduce((sum,r)=>sum+r.more,0);
    const result=[extra.desequencer?'解序器 1 台':'',chipNames.length?chipNames.join('、')+'芯片'+(chipNames.length>1?'各':'')+' 1 枚':'',
      extra.blank_keycard?'普通空白卡 '+extra.blank_keycard+' 张':''].filter(Boolean);
    const title=!count?'没有填入上锁物品':missing?'缺卡 '+missing+' 件，'+(amount?'追加 '+amount+' 件货':'材料已够'):'这次检查已全部覆盖';
    const line=!count?'没有上锁目标，博士只按普通货单备货。':
      '按填入的 '+count+' 件检查，'+(missing?'有 '+missing+' 件没查到卡。':'每件都查到了卡。')+
      (amount?'额外备货为'+result.join('，')+'。':missing?'现有解序器、芯片和普通空白卡已足够，不追加。':'不追加解序器、芯片和普通空白卡。');
    return {count,parts,missing,amount,chipNames,extra,goods,rows,device,blanks,title,line};
  }
  function jacksonLesson(id,difficulty=1,furnace=false){
    const type=data.jackson.stock[id]?.lesson;
    if(!type)return null;
    need(int(difficulty,0,3),'请核对教学折扣对应的难度。');
    const pct=[75,75,35,10][difficulty],give=type==='gift'||type==='furnace';
    const price=give?0:stagedQuote({raw:items.get(id).price,market:-pct});
    const count=type==='furnace'&&!furnace?0:id==='flux_agent'?2:1;
    const rule=type==='module'?'见过博士、还没听过模组介绍，且持有标准机器时检查。首次介绍摆原形三款各 1 件，均需购买。':
      type==='offer'?'启用序章来客时，第 6 天初次介绍摆 1 台熔炉，需要购买。':
      type==='gift'?'熔炉教学成交后，第二句结束给一节普通电池，内有 50 点。':
      '熔炉教学成交后，第二句结束时检查是否能找到熔炉。有才给冶金手册 1 本和基础助熔剂 2 份。';
    return {type,pct,price,give,count,rule};
  }
  const stockGates={
    water:'水资源交易',farmer:'退休农夫',chemist:'退休化学家',dna:'植物基因',wine:'退休酿酒师',fish:'水产养殖',
    genes:'植物基因或养殖',livestock:'养殖或水产养殖',scrap:'杰克逊投资 I 或报废机器拆解 I',printing:'杰克逊投资 I 或退休酿酒师'
  };
  function jacksonRule(id){
    const row=data.jackson.stock[id],r=row?.regular;
    if(!row)return '';
    const lesson=row.lesson==='furnace'?'熔炉教学成交且检查时有熔炉才赠送'+(id==='flux_agent'?' 2 份':' 1 本')+'。':
      row.lesson==='gift'?'熔炉教学成交另送一节 50 点的。':
      row.lesson==='offer'?'第 6 天的序章教学有折扣。':
      row.lesson==='module'?'模组教学另卖原形款。':'';
    const special=row.special?'周一特供 '+(id==='programmable_printer_chip'?'需先持有打印机，':r?.day?'第 21 天起，':'')+row.special+' 件。':'';
    if(!r)return (data.jackson.bays.includes(id)?'白天另看扩建推销。':'')+special+lesson;
    if(id==='makeshift_reactor')return '有「简易反应堆」特性且没持有时，常规或特供补 1 台，单位价设为 150 ¢。';
    const requirement=stockGates[r.gate]?'解锁「'+stockGates[r.gate]+'」后，':({
      fence:'以销赃人开局或已投资博士，',manual:'化学家开局或解锁退休化学家，寄放也算持有。',
      glass:'自己已有 3D 打印机，或博士同单摆了打印机时，',printer:'自己须在备货前就有 3D 打印机，',
      aug:'改造体剧情已介绍但还没结束，',stamps:'没有「被配给站拒之门外」时，',injector:'免疫宁介绍后，',
      toolbox:'第 14 天起或跳过序章，',inspect:'带「专家」须解锁辨别假货，学徒和一贫如洗例外。',
      exchange:'带「专家」须解锁地下交易所准入资格，销赃人例外。'
    })[r.gate]||'';
    const actions={
      projection:'没持有才抽，概率为内部天数对应的百分比，最高 100%。',
      bag:'只在夜间常规货单按大、基础、小依次抽，跳过已有款，首个成功就停止。',
      chip:'已持有密码解序器时有 '+r.pct+'% 机会。没有时要先抽中解序器（66%），再抽 '+r.after+'%。',
      blank:'有密码解序器时固定 2 张。没有时，随解序器一同出现（66%），只给 1 张。',
      converter:'固定 1 件，每级投资另加 1 件。',
      basic:'常规每次抽 1 件，命中率 33%。每级投资另加 1 件。'+(id==='node_medium'?'随机节点实际是中型。':'每件单独抽形状。'),
      advanced:'常规有 16% 机会，投资 II 另加 1 件。每件单独抽形状。',
      battery:'常规固定满电、空电各 1 节，另有 50% 机会多 1 节满电。',
      moduleKit:'每次抽取有 20% 机会。基础 1 次，第 20、40 天起各加 1 次，每级投资再加 1 次。',
      storageKit:'每单抽一次，未投资 15%，一级 45%，两级 75%。',
      tank:'每次独立抽 50%，基础 1 次，每级投资加 1 次。',
      chem:'基础分别抽 50% 和 25%，每级投资再独立抽 50%。',
      disk:'固定 1 张，另有两次 50% 机会。每级投资固定加 1 张。',
      lamp:'缺少时先补 1 盏，再按 15 加黑市声望的一半抽一次，已持有也抽。'
    };
    const verb=n=>n===100?'固定 1 件':n===0?'不补':n+'% 机会';
    const ordinary=id==='portable_water_purifier'?'15% 机会出用过的型号，耐久 15–50。持有普通款不挡这次抽取。':
      id==='energy_credit_ext'?'固定 1 节，电量为 250 点。':
      actions[r.kind]||(r.night?'仅夜间常规货单，':'')+(r.held==null?verb(r.pct):'未持有'+verb(r.pct)+'，已持有'+verb(r.held))+'。';
    return requirement+(r.day?'第 '+r.day+' 天起，':'')+ordinary+special+lesson;
  }
  function jacksonLine(result){
    if(result.reason)return result.reason;
    return result.min===result.max?'固定 '+result.min+' 件':
      result.min?'保底 '+result.min+' 件，最多 '+result.max+' 件':
      '至少 1 件的概率 '+lib.number(result.chance)+'%，最多 '+result.max+' 件';
  }
  function jacksonStock(v){
    const {model}=v,item=data.jackson.stock[model];
    const regular=jacksonOffer(v);
    const visit=item.regular?.night?jacksonRolls([],[],'来店不带这款。'):regular;
    const special=jacksonOffer({...v,investment:2},true);
    const lesson=jacksonLesson(model,v.difficulty,v.furnace);
    const summary=jacksonRule(model);
    let detail='';
    if(item.note)detail='这件按预装方式生成，带一张便签。';
    if(model==='ras')detail='出货时已装空水箱，没有鱼。';
    if(item.regular?.kind==='chip'||['blank_keycard','desequencer'].includes(model))
      detail='这是常规抽取。上锁的物资箱和报废机器里的刷卡锁可能触发额外备货。用下方「算追加货」合并查看。';
    if(['basic','advanced'].includes(item.regular?.kind))
      detail=model==='node_medium'?'随机节点固定为中型，必带辅助节点，不受第 21 天的限制。':
        '随机款先抽形状，'+(v.skip||v.day>=21?'再尝试抽 0 到 2 条词条，第二条冲突会跳过。':'未跳序章且未到第 21 天，不抽随机词条。');
    return {model,regular,visit,special,lesson,summary,detail};
  }
  function jacksonPrice({raw,markup=15,extra=0,pillar=false,sale=false,owned=false}){
    need(int(markup,0,150)&&markup%5===0&&[0,-10,150].includes(extra),'博士加价应为 0 到 150 之间的 5 的倍数。');
    const market=owned?0:(sale?0:markup+extra)-(pillar?15:0);
    return {market,quote:stagedQuote({raw,market})};
  }
  // Ordinary appointments take precedence. Count objects twice, first at
  // generation and again in the opening action of the fourth dialogue.
  function jacksonVisit({day=30,cash=850,storage=0,machine=0,cooldown=0,avoided=false,pillar=false,story=false,
                         changed=false,nowStorage=0,nowMachine=0,nowCash=cash}={}){
    const time=tapeDate(day,avoided,story),ordinary=time.regular||time.intro;
    need([cash,nowCash].every(n=>int(n,0,10000000))&&int(cooldown,0,10),'请检查现金与当天排队前的冷却数值。');
    need([storage,machine,nowStorage,nowMachine].every(n=>int(n,0,999)),'请按同一件扩建的数量填写整数，普通区域不计。');
    need(!avoided||!pillar,'请核对下层区声望，两个档位不会同时生效。');
    const balance=changed?nowCash:cash;
    const rows=data.jackson.bays.map((id,i)=>{
      const count=[storage,machine][i],now=changed?[nowStorage,nowMachine][i]:count;
      const minimum=data.jackson.cash[i],start=data.jackson.days[i][count]??null;
      const needs=start!=null&&day>=start,trigger=needs&&cash>=minimum;
      const eligible=(data.jackson.days[i][now]??Infinity)<=day;
      const {quote}=jacksonPrice({raw:minimum,sale:true,pillar});
      const nextStart=data.jackson.days[i][now];
      let next=avoided||nextStart==null||balance<minimum?null:Math.max(nextStart,day+Math.max(1,cooldown));
      if(next!=null&&next%7===5)next++;
      const reason=start==null?'已有 3 件或更多':!needs?'还要等到第 '+start+' 天':!trigger?'排队时现金差 '+lib.number(minimum-cash)+' ¢':'达到推销门槛';
      return {id,count,now,minimum,start,trigger,eligible,quote,next,reason};
    });
    const sale=!avoided&&!ordinary&&!cooldown&&rows.some(r=>r.trigger);
    const goods=sale?rows.filter(r=>r.eligible):[];
    const total=goods.reduce((a,r)=>a+r.quote,0);
    // Recompute for a future day if this visit started the ten-update cooldown.
    if(sale)for(const row of rows)if(row.next!=null){
      row.next=Math.max(row.next,day+10);if(row.next%7===5)row.next++;
    }
    const again=rows.map(r=>r.next).filter(Boolean);
    const label=ordinary?(time.intro&&time.regular?'序章与常规重合，只留一份':'常规买卖'+(time.intro?'（序章安排）':'，优先于扩建')):
      avoided?'「狗嫌人厌」挡住常规和扩建':cooldown?'扩建冷却中，排队前剩 '+cooldown:
      !sale?'未达到扩建推销门槛':'安排扩建推销';
    const lead='第 '+day+' 天 · '+weekdays[day%7]+' · '+label;
    const detail=sale?(goods.length?'问候后尝试摆出'+goods.map(r=>items.get(r.id).name).join('、')+'，合计 '+lib.number(total)+' ¢。'+
          (balance>=total?'按当前现金够付。':'全买还差 '+lib.number(total-balance)+' ¢。'):'第四句重查件数后没有合格的扩建。'):
      ordinary?'上门的常规清单不卖这两件扩建。':'只核对博士常规与扩建排队，不包括教学。';
    return {day,lead,detail,ordinary,sale,rows,goods,total,balance,time,next:again.length?Math.min(...again):null,
      timer:Math.max(0,(sale?10:cooldown)-1)};
  }
  // Events are scheduled when a day begins. A later unlock only replaces an
  // existing closing event. A discovery after scheduling cannot create it.
  function jacksonNight({day=29,access=1,avoided=false,level=0,markup=15,pillar=false,raw=70}={}){
    need(int(day,0,1000000)&&int(access,0,3)&&int(level,0,2),'请确认内部日、博士商店入口和特供解锁时间。');
    need(!avoided||!pillar,'请核对下层区声望，两个档位不会同时生效。');
    const found=!avoided&&access!==0,scheduled=found&&access!==3;
    const monday=scheduled&&day%7===1;
    const closed=monday&&!level,special=monday&&!!level;
    const opened=found&&!closed;
    const extra=special?150:scheduled&&day%7===0?-10:0;
    const {quote,market}=jacksonPrice({raw,markup,extra,pillar});
    const status=avoided?'「狗嫌人厌」挡住入口':!found?'尚未介绍，夜间入口未开放':closed?'休店':special?'特别供货':extra?'常规库存 · 周日优惠':'常规库存';
    const lead='第 '+day+' 天 · '+weekdays[day%7]+' · '+status;
    const note=!found?'需已介绍博士或跳过序章，并且没有「狗嫌人厌」。':
      closed?'周一通常休店。此时开通「周一特供」，可把当天的休店换成特别供货。':
      special?'特供替换常规清单，两件扩建各尝试摆一件，不抽磁带和背包。':
      scheduled?'夜间走常规清单，可抽磁带和背包。':'日初没有发现博士商店，不倒补当天的定期事件。';
    return {day,found,closed,special,opened,extra,market,lead,note,quote:opened?quote:null,
      prices:special?data.jackson.cash.map(raw=>jacksonPrice({raw,markup,extra,pillar}).quote):[]};
  }
  function tapeDate(day,avoided=false,story=false){
    need(int(day,0,1000000),'内部天数请填 0 到 100 万之间的整数。');
    const supplier=day>0&&day%7===0,regular=!avoided&&day>=12&&day%7===5;
    const intro=story&&(day===8||day===12);
    return {supplier,regular,intro,first:day===7,nextSupplier:Math.max(7,Math.ceil(day/7)*7),
      nextRegular:avoided?null:Math.max(12,Math.ceil((day-5)/7)*7+5)};
  }
  // The UI debits a reduction on the sum. Per-item purchase records round separately.
  const minorSellers=minorOrder.filter(k=>data.minorVisits[k].sale&&lib.people.get(data.minorVisits[k].sale).offers[k].discount);
  const minorOffer=guest=>lib.people.get(data.minorVisits[guest]?.sale)?.offers[guest];
  function minorBill({guest='scavHaul',mode=0,total,paid={}}={}){
    need(minorSellers.includes(guest)&&int(mode,0,2),'请选择已核实整批报价的来访。');
    const sale=minorOffer(guest);
    const rows=Object.entries(sale.units).map(([k,n])=>{
      const count=mode===1?(paid[k]??0):0;
      need(int(count,0,n),'请检查'+items.get(k).name+'的已购或未上柜数量。');
      return {id:k,n,price:sale.prices[k],left:n-count};
    });
    if(mode===1)need(Object.keys(paid).every(k=>Object.hasOwn(sale.units,k)),'这里混入了其他来客的货。');
    const count=rows.reduce((a,r)=>a+r.left,0);
    const bill=bulkBill(mode===2?total:rows.reduce((a,r)=>a+r.left*r.price,0),sale.discount);
    return {guest,sale,rows,count:mode===2?null:count,...bill};
  }
  function sellerReferral({seller='farmer_standard',rolls=1}={}){
    need(Object.hasOwn(data.sellerReferrals,seller)&&int(rolls,1,10000),'选择卖家，并填 1 至 10000 次抽选。');
    const row=data.sellerReferrals[seller],p=row.slots/401;
    return {...row,seller,rolls,single:p,chance:-Math.expm1(rolls*Math.log1p(-p))};
  }
  function farmerLot({lot=0,actual=false,total}={}){
    need(int(lot,0,2),'请选择常规、解锁酿酒或一次性特殊来访。');
    const sums=lot===0?[[5,0],[6,0],[7,0],[8,0],[9,0]]:lot===1?[[4,5],[5,5],[4,6],[5,6]]:[[8,0]];
    const cut=lot===2?25:15;
    const rows=sums.map(([fruit,berry])=>({fruit,berry,...bulkBill(fruit*items.get('nutrifruit').price+berry*items.get('wine_berry').price,cut)}));
    return {lot,cut,rows,bill:actual?bulkBill(total,cut):null};
  }
  const referralLines={
    oreLot:['miner',['common_ore']],
    chemistLot:['lowerLevelChemist',['caffeine_pill','dream_dust','salve']],
    upperLot:['shadyPharma',['large_purple_injector','pink_injector','topical_bandage_item']],
    rareLot:['rareLowerLevelChemist',['dream_dust','pink_injector','black_injector','fanta_pill']]
  };
  function lotInput(key,model,day){
    need(int(day,1,1000000),'内部天数请填 1 至 1000000 的整数。');
    need(referralLines[key][1].includes(model),'请换成这次来访可能出售的货。');
  }
  function referralRows(rows,cut){
    need(int(cut,15,25),'这里的整批优惠是 15% 至 25% 的整数。');
    return rows.map(([chance,counts])=>{
      const total=Object.entries(counts).reduce((a,[k,n])=>a+n*items.get(k).price,0);
      return {chance,counts,...bulkBill(total,cut)};
    });
  }
  function landlordLot(options={}){
    const goods=data.landlord.goods.filter((_,i)=>!options['omit'+i]);
    const sum=goods.reduce((n,k)=>n+items.get(k).price,0);
    return {goods,...bulkBill(sum,10)};
  }
  function rentIncrease(base,rate){
    need(int(base,0,1000000000)&&rate>=1&&rate<=2,'请核对房租与增长倍率。');
    const n=Math.trunc(Math.fround(Math.fround(base)*Math.fround(rate)));
    return rate>1&&base>0?Math.max(base+1,n):n;
  }
  function rentCycle({base=400,extra=0,day=7,mode=1,grace=false,defer=false,ownership=0}={}){
    need(int(day,1,1000000)&&int(base,0,1000000)&&int(extra,0,1000000)&&int(mode,0,3)&&int(ownership,0,2),'请检查内部天数、房租、难度和店铺状态。');
    const wait=(7-day%7)%7,date=day+wait;
    if(ownership!==0)return {date,wait,rents:false,due:0,paid:0,summary:ownership===1?'现在按揭还款，不交房租。':'店铺已经付清，不再交房租。'};
    need(!defer||grace,'未解锁宽限，不能按延期计算。');
    const rate=data.landlord.rates[mode],due=base+extra,next=rentIncrease(base,rate),debt=defer?due:0;
    return {rents:true,wait,date,due,paid:defer?0:due,next,rate,debt,nextDue:next+debt};
  }
  function landlordVending({day=43,base=400,mode=1,ownership=0,weeks=8,choice=0,water=false,machine=false,declined=false}={}){
    const {days,rates}=data.landlord;
    need(int(day,1,1000000)&&int(base,0,1000000)&&int(weeks,1,24)&&int(mode,0,3)&&int(choice,0,3)&&int(ownership,0,2),'请核对日期、租金、周数和店铺状态。');
    const stop=ownership===2?'店铺已付清。':declined?'已经明确拒绝后续提议。':water&&machine?'两台设备都解锁了。':'';
    const date=stop?null:days.find(d=>d>=day)??null;
    const today=date===day;
    const available=[!machine,!water,true,true];
    const offered=today&&available[choice],accepted=offered&&choice<2;
    const next=offered&&(choice===3||accepted&&(choice===0?water:machine))?null:stop?null:days.find(d=>d>day)??null;
    const summary=stop||(date===null?'已过最后一个检查日。':!today?'今天不检查，下一次是第 '+date+' 天。':
      !offered?'今天会检查，但选的设备已经解锁。':choice===2?'这次暂时拒绝。':choice===3?'明确拒绝后不再提议。':
      '接受安装'+(choice===0?'自动售货机':'自动售水机')+'，当场不扣现金。');
    let original=base,changed=base+(accepted?150:0),diff=0;
    const newBase=changed,rows=[];
    if(accepted&&!ownership)for(let i=0;i<weeks;i++){
      diff+=changed-original;
      rows.push({day:day+6+i*7,original,changed,diff});
      original=rentIncrease(original,rates[mode]);changed=rentIncrease(changed,rates[mode]);
    }
    return {summary,today,choice,offered,accepted,next,newBase,rows,diff,permanent:declined||offered&&choice===3,
      devices:[machine||accepted&&choice===0,water||accepted&&choice===1]};
  }
  function wildSetting(mode,feature){
    need(int(mode,0,5),'请选择难度或自定义设置。');
    return mode<4?data.wildVisits[feature][mode]:mode===4;
  }
  function wildVisits({mode=1,day=12,start=7,before=4,stage=0,called=false,shown=false,rock=false,hasCard=false}={}){
    const enabled=wildSetting(mode,'reminders')&&!rock;
    need(int(stage,0,2)&&int(day,1,1000000)&&int(before,0,1000000),'请检查开局、当前天数和升级计数。');
    if(stage===0)need(int(start,0,day),'人脉介绍日不能晚于当前天数，尚未介绍可直接选择该状态。');
    const normal=stage===0,eligible=enabled&&stage!==2;
    const first=normal?start+5:null;
    const pending=eligible&&normal&&!called&&!shown;
    const phone=pending&&day>=first;
    const count=before+Number(eligible&&day>=5);
    const upgrade=eligible&&day>=5&&count>=6;
    const after=upgrade?0:count;
    const stop=rock?'「一贫如洗」开局不触发提醒。':!enabled?'本局的王尔德提醒已关闭。':stage===2?'尚未介绍人脉，两种提醒都不排。':'';
    const call=stop||(stage===1?'跳过序章时电话记为已拨过，不排人脉提醒。':shown?'人脉提醒已排过，不再重复。':called?'已有电话对话记录，不排人脉提醒。':
      phone?'今天尝试排入人脉提醒。':'最早第 '+first+' 天尝试安排人脉提醒，还差 '+(first-day)+' 天。');
    const browse=stop?'':upgrade?'升级计数已到 6，今天尝试排入升级提醒，计数归零。':
      '本次检查后升级计数为 '+after+'。若不再浏览，最早第 '+(Math.max(5,day+1)+Math.max(0,5-after))+' 天提醒升级。';
    return {enabled,phone,upgrade,after,first,call,browse,done:shown||phone,send:phone&&!hasCard,
      summary:phone&&upgrade?'两种提醒今天都可能排入':phone?'今天符合人脉提醒':upgrade?'今天只符合升级提醒':'今天没有新的提醒'};
  }
  function wildHelp({mode=1,rock=false,given=false,busy=false,values}={}){
    const enabled=wildSetting(mode,'help')&&!rock&&!given;
    need(Array.isArray(values)&&values.length>=1&&values.every(n=>int(n,-2147483648,2147483647)),'请按从旧到新的顺序填入整数估值。');
    const after=enabled?values.slice(-8):values.slice(0,-1);
    const drops=after.slice(1).filter((value,i)=>value<after[i]).length;
    const lower=after.at(-1)<after[0];
    const trend=after.length===8&&lower&&drops>=5;
    const trigger=enabled&&!busy&&trend;
    const summary=given?'本局已经安排过周转帮助':rock?'「一贫如洗」不安排周转帮助':!enabled?'本局关闭了周转帮助':
      busy?'电话还不在常规联系状态':after.length<8?'还差 '+(8-after.length)+' 次估值':
      !lower?'末次估值没有低于首次':drops<5?'下降次数不足 5 次':'符合条件，尝试安排周转帮助';
    return {summary,enabled,after,drops,lower,trend,trigger,done:trigger||given};
  }
  function lessonWater({step=1,remaining=2}={}){
    need(int(step,0,2)&&int(remaining,1,2),'请选择验水步骤和未买瓶数。');
    const model='bottled_water';
    const bottles=data.waterLesson.map(({parts,mark})=>{
      const look=waterLook(model,parts),marked=band(mark),actual=look.grade;
      const label=step===2?actual:marked;
      const value=vesselQuote(model,look.volume/1000,label).value;
      return {look,mark,actual,marked,label,value,accepted:label===2,visible:step>0};
    });
    const unit=vesselQuote(model,750,bottles[0].marked).value;
    return {bottles,step,remaining,unit,...bulkBill(unit*remaining,12)};
  }
  function foodTrade({model='nutrifruit',variant='base',reward=0,location=0}={}){
    const trade=data.foodTrade;
    need(tradeGoods.has(model),'请在已核对的普通商品中选一件。');
    need(int(reward,0,trade.sets.length-1)&&int(location,0,3),'请核对报价和物品位置。');
    const form=trade.forms[model];
    need(variant==='base'||!!form&&Object.hasOwn(form,variant),'这个物品状态没有对应的换货记录。');
    const eligible=form?.[variant]??trade.eligible.includes(model);
    const good=window.PSL.viewOf(model,variant),[id,count]=trade.sets[reward];
    const value=items.get(id).price*count,allowed=eligible&&location===0;
    const reason=location?['','前柜的物品不算。把自有物品放在后柜交易区。','这件还没归你。只能交出自己的物品。','检查只看后柜直接放置的物品，先从容器中拿出来。'][location]:
      variant==='fertilized'?'鱼卵受精后失去食物标签。':
      model==='dream_cap'?eligible?'中和后的食用帽菇保留梦帽菇编号，已经有食物标签。':'普通梦帽菇没有食物标签。中和后的食用帽菇可以换。':
      model==='meal_cap'?'同名注册项也有食物标签，常规入口待核。水培中和请选梦帽菇的中和状态。':
      eligible?'这件带有食物标签，只交出 1 件。':'这件的普通状态没有食物标签。';
    return {good,id,count,reward,eligible,allowed,reason,value,delta:value-good.price};
  }
  function eleanorBill({stage=6,prices,before=0,single=false}={}){
    need([3,5,6,7].includes(stage)&&int(before,0,10000000),'请核对来访阶段和已有储蓄。');
    const credit=stage>=6,cut=single?0:stage===3?50:stage===5?33:30;
    if(typeof prices==='string'){
      const list=prices.normalize('NFKC').trim().split(/[\s,、]+/);
      need(list.every(p=>/^[0-9]+$/.test(p)),'请填每件商品的整数价格，用空格或逗号隔开。');
      prices=list.map(Number);
    }
    need(Array.isArray(prices)&&prices.length&&prices.every(n=>int(n,0,10000000)),'请填每件商品的非负整数价格。');
    const bill=bulkBill(prices.reduce((a,b)=>a+b,0),cut);
    const pieces=prices.map(n=>bulkBill(n,cut).due);
    const gain=credit?pieces.reduce((a,b)=>a+b,0):0,after=before+gain,left=Math.max(0,800-after);
    return {...bill,cut,pieces,prices,gain,credit,after,left,reached:before<800&&after>=800};
  }
  // Anchor the prediction to one actual story event. Do not infer missing milestones from today's date.
  function eleanorDays({at=0,day=data.stories.starts.eleanor}={}){
    need(int(at,0,8)&&int(day,0,1000000),'请填本局记录的内部日期。');
    const rows=[];
    const add=(offset,label,earliest=false)=>rows.push({day:day+offset,label,earliest});
    if(at===0||at===1){
      add(2,'第二次来访');
      add(4,'第三次 · 普通「同步」等三件');
      add(5,'检查叔叔来访');
    }
    if(at===1)add(6,'警告 · 净水器或「本源」二选一',true);
    if(at===0||at===2)add(at===0?6:3,'第四次 · 求助');
    if([0,2,3,7].includes(at)){
      const offset=at===0?8:at===2?5:2;
      add(offset,'第五次 · 杂物和材料');
      add(offset+4,'第六次 · 开始攒钱',true);
    }
    if(at===4)add(4,'没攒够 800 ¢ 时再来卖货',true);
    if(at===5)add(4,'达标后的来访',true);
    if(at===6)add(2,'收尾 · 赠送二手自动补充型「同步」',true);
    if(at===8)add(4,'第六次 · 开始攒钱',true);
    const note=at===1?'听到警告后改选“实际警告日”，再算求助日期。':
      at===4?'填第六次开场和上次拾荒回访中较晚的一天。已达标请改选首次达标日。':
      at===5?'达标后就不再来拾荒卖货。做出选择后再用实际选择日推算收尾。':
      at===6?'两种选择都送一瓶。第五段对话开始时交付，已归你。':
      '第五、六次须有帮助记录。中途被捕时，改用对应的获释来访日计算。';
    return {rows,note};
  }
  function seedLot({units=6,crop=0}={}){
    need(int(units,0,7)&&int(crop,0,2),'种子事件最多备 7 个营养果，请按实际未购数量和其他食物行情填写。');
    const market=[33,13,83][crop],unit=stagedQuote({raw:items.get('nutrifruit').price,market});
    return {unit,market,units,restored:units*bulkBill(unit,20).due,odds:[25,50,25][units-5]||0,...bulkBill(unit*units,20)};
  }
  function junkMachines({model='ruined_machine_large',level=3,from=0,difficulty='normal',pillar=false,wild=0,foreign=false,outside=0,favor=0,missed=0}={}){
    const j=data.junker;
    need(j.machines.includes(model)&&int(level,1,3)&&int(from,0,3),'请选择报废机器和拆解等级。');
    const rows=j.machines.map((id,i)=>({id,n:j.counts[level-1][i],price:items.get(id).price,minimum:i+1}));
    const total=rows.reduce((a,t)=>a+t.price*t.n,0),target=rows.find(t=>t.id===model);
    const costs=networkSteps(j.prices.map((price,i)=>({name:'报废机器拆解 '+['I','II','III'][i],price})),{from,to:level,difficulty,pillar,wild,foreign,outside,favor});
    const chance=invitationPlan({signRuinedMachine:true,missed}).rows[0].chance;
    return {rows,level,total,target,costs,chance};
  }
  function junkTools({model='toolbox',day=8,phase='none',tick=1,off=false,box=false,sign=false,markup=15}={}){
    const j=data.junker;
    need(int(day,1,1000000)&&['none','open','morning'].includes(phase)&&int(tick,1,2),'请核对内部日和开门次数。');
    need(j.stock.includes(model)&&int(markup,0,60)&&markup%5===0,'请核对工具和退休商人加价。');
    const scheduled=day>1&&day%7===1,weekly=scheduled&&!off;
    const wait=phase==='none'?0:phase==='morning'?2:1;
    const queued=wait===tick,next=day<8?8:day+7-(day-1)%7;
    const rows=j.stock.map(id=>({id,price:stagedQuote({raw:items.get(id).price,market:markup}),
      held:!!(id==='toolbox'&&box||id==='sign_ruined_machine'&&sign)}));
    const selling=rows.filter(t=>!t.held);
    return {day,scheduled,weekly,wait,queued,next,count:Number(weekly)+Number(queued),rows,selling,
      target:rows.find(t=>t.id===model),total:selling.reduce((a,t)=>a+t.price,0)};
  }
  const householdModels=['toothpaste','shampoo','toilet_paper'];
  function householdLot({model='toilet_paper',paste=1,wash=1,paper=2,cut=15}={}){
    need(householdModels.includes(model),'请选择这位拾荒客会带的日用品。');
    const counts=[paste,wash,paper];
    need(counts.every(v=>int(v,0,3)),'请按实际上柜数量填写，每种最多 3 件。');
    need(int(cut,15,20),'这次整批优惠是 15% 至 20% 的整数。');
    const rows=householdModels.map((id,i)=>{
      const n=counts[i],price=data.eventStockPrice[id],weight=i===2?[0,2,4,2]:[1,3,3,1];
      return {id,n,price,subtotal:n*price,weight,hit:100*(8-weight[0])/8};
    });
    const outcomes=rows.reduce((m,r)=>m*r.weight[r.n],1)/2;
    return {rows,pick:rows.find(t=>t.id===model),outcomes,cut,...bulkBill(rows.reduce((s,t)=>s+t.subtotal,0),cut)};
  }
  const eventExamples={
    '食物':['nutrifruit'],'医疗':['salve'],'日用品':[...householdModels,'water_filter'],
    '材料':['common_ore'],'水配给':['water_ration'],'饮品':['red_beer'],'净水用品':['water_filter']
  };
  function eventTraffic({event='storeroom_excavated',other='',days=2,extra=3,model}={}){
    const selected=[event,...(other?[other]:[])].map(code=>data.rumours.find(x=>x.code===code));
    need(selected.every(Boolean),'请选择已核实的事件。');
    const active=[...new Set(selected)],repeat=event===other;
    if(repeat)need(int(days,1,1000)&&int(extra,1,1000),'请核对剩余天数和新事件持续天数。');
    const mods=new Map();
    for(const row of active)for(const [tag,value]of row.changes)mods.set(tag,(mods.get(tag)||0)+value);
    const focus=items.get(model)?.priceEvents;
    const models=[...new Set([...(focus?[model]:[]),...[...mods.keys()].flatMap(t=>eventExamples[t]||[])])];
    const prices=models.map(id=>{
      const item=items.get(id);
      const m=item.priceEvents,market=item.tags.reduce((s,tag)=>s+(mods.get(tag)||0),0);
      return {id,raw:m.raw,market,price:stagedQuote({raw:item.price,casing:item.fields.vesselPrice||0,innate:m.innate,market})};
    });
    return {active,changes:[...mods],prices,extend:repeat?Math.max(days,extra):null};
  }
  function oreLot({day=30,cut=15,surplus=false}={}){
    lotInput('oreLot','common_ore',day);
    let weights=[1,1];
    for(const step of [1,2,1,1].slice(0,Math.floor(day/15))){
      const next=Array(weights.length+step).fill(0);
      weights.forEach((n,i)=>{next[i]+=n;next[i+step]+=n;});
      weights=next;
    }
    const n=weights.reduce((a,b)=>a+b);
    const rows=referralRows(weights.map((w,i)=>[w/n,{common_ore:i+3}]),cut);
    const price=surplus?data.eventStockPrice.common_ore:items.get('common_ore').price;
    if(surplus)for(const t of rows)Object.assign(t,bulkBill(price*t.counts.common_ore,cut));
    return {day,rows,average:rows.reduce((a,x)=>a+x.chance*x.counts.common_ore,0),cut,price};
  }
  function chemistLot({day=20,model='caffeine_pill',cut=15,standing=0}={}){
    lotInput('chemistLot',model,day);
    need(int(standing,-200,200),'下层区声望请填 −200 到 200 的整数。');
    const withheld=standing<=-40;
    const n=2+(day>=20)+(day>=40);
    const rows=referralRows([[.5,{caffeine_pill:n,...(withheld?{}:{dream_dust:n})}],[.5,{caffeine_pill:n,salve:1+(day>=40)}]],cut);
    return {day,model,cut,rows,withheld};
  }
  function upperLot({day=20,model='large_purple_injector',introduced=true,canInspect=true,off=false,known=false}={}){
    lotInput('upperLot',model,day);
    const dose=introduced&&canInspect&&!off ? .5 : 0;
    const n=2+(day>=20)+(day>=40),shots=1+(day>=20);
    const choices=[[.75*(1-dose),{topical_bandage_item:2,pink_injector:n}],[.25*(1-dose),{topical_bandage_item:2,pink_injector:n+1}]];
    if(dose)choices.unshift([dose,{topical_bandage_item:2,large_purple_injector:shots}]);
    const rows=referralRows(choices,15);
    return {day,model,rows,dose,shots,atLeastOne:dose*(1-.58**shots),known,cut:15};
  }
  function rareLot({day=5,standing=40,model='dream_dust'}={}){
    lotInput('rareLot',model,day);
    need(int(standing,-200,200),'下层区声望请填 −200 到 200 的整数。');
    const gate=standing>=40,slot=day%7===1||day%7===5;
    const arrival=gate&&slot ? .5*.75*.25 : 0;
    const delay=[0,1,2,3,4,5,6].find(n=>[1,5].includes((day+n)%7));
    const i=referralLines.rareLot[1].indexOf(model),p=.75**i*(i===3?1:.25),base=[4,2,1,4][i];
    const rows=referralRows((i===2?[.5,.5]:[.125,.5,.375]).map((w,j)=>[w,{[model]:base+j}]),25);
    return {day,model,rows,p,arrival,slot,gate,next:day+delay,both:arrival*p,cut:25};
  }
  function bulkBill(total,pct){
    need(int(total,0,10000000)&&int(pct,0,100),'请核对未购物品的合计价和优惠百分数。');
    const saved=Math.trunc(total*pct/100);
    return {total,saved,due:total-saved};
  }
  const retired=data.retiredStock;
  function retiredPrice(id,markup=15){
    need(Object.hasOwn(retired.unit,id)&&int(markup,0,60)&&markup%5===0,'请选择已核实的商品，加价率为 0 至 60 的 5 的倍数。');
    return stagedQuote({raw:retired.unit[id],market:markup});
  }
  function stockVisits(visits,markup){
    need(int(visits,1,99),'请填 1 至 99 份独立货单。');
    return id=>retiredPrice(id,markup);
  }
  function stockOdds(groups,goal,visits,byCount){
    const total=groups.reduce((n,x)=>n+x,0);
    if(goal>=4){
      const hits=goal===4?byCount[0]:goal===5?byCount.at(-1):byCount.slice(2).reduce((a,b)=>a+b,0);
      return {hits,odds:goal===4?(hits/total)**visits:1-(1-hits/total)**visits};
    }
    const ok=mask=>goal===0?mask!==0:(mask&goal)===goal;
    let p=[1,0,0,0];
    for(let visit=0;visit<visits;visit++){
      const next=[0,0,0,0];
      p.forEach((n,i)=>groups.forEach((m,j)=>{next[i|j]+=n*(m/total);}));
      p=next;
    }
    const chances=a=>a.reduce((sum,n,bits)=>sum+(ok(bits)?n:0),0);
    const hits=chances(groups);
    return {hits,odds:Math.min(1,chances(p))};
  }
  // Each of three draws chooses the species first. Only sturgeon overrides the slot's sex.
  function fishStock({species=1,goal=0,visits=1,level=2,markup=15}={}){
    need(int(level,1,2)&&int(species,0,3)&&int(goal,0,6),'请选已解锁的级别、鱼种和目标。');
    const quote=stockVisits(visits,markup);
    const eggs=retired.eggs.map((id,j)=>({id,n:j?1:2,price:quote(id)}));
    const basket=eggs.reduce((s,x)=>s+x.n*x.price,0);
    if(species===3)return {eggs,basket,level,markup,visits:1,kind:'eggs',species};
    const id=retired.species[species],unit=quote(id);
    const groups=[0,0,0,0],byCount=[0,0,0,0];
    for(let code=0;code<27;code++){
      let mask=0,n=0;
      if(level===2)[9,3,1].forEach((d,j)=>{
        if(Math.trunc(code/d)%3===species){n++;mask|=species===2||j===1?2:1;}
      });
      groups[mask]++;byCount[n]++;
    }
    const {hits,odds}=stockOdds(groups,goal,visits,byCount);
    return {id,species,goal,level,visits,markup,eggs,basket,unit,byCount,hits,groups,odds,amount:hits?unit*[1,1,1,2,0,3,2][goal]:null};
  }
  // Four independent yes/no tests. A failed test has three times the mass of a success.
  function ranchStock({trait=0,sex=0,visits=1,markup=15}={}){
    need(int(trait,0,2)&&int(sex,0,6)&&(!trait||sex<4),'请选择额外老鼠的属性和性别。');
    const quote=stockVisits(visits,markup);
    const base=quote('rat'),extra=quote('extra'),fruit=quote('nutrifruit'),byCount=[0,0,0,0,0];
    const groups=[0,0,0,0];
    for(let mask=0;mask<16;mask++){
      let n=0,eligible=0;
      for(let j=0;j<4;j++)if(mask>>j&1){
        n++;
        if(!trait||trait===1+(j>>1))eligible|=1<<(j%2);
      }
      const w=3**(4-n);
      byCount[n]+=w;
      groups[eligible]+=w;
    }
    const {hits,odds}=stockOdds(groups,sex,visits,byCount);
    return {trait,sex,visits,markup,base,extra,fruit,byCount,hits,odds,amount:extra*[1,1,1,2,0,4,2][sex]};
  }
  const stockGoal=['至少一条','至少一条雄鱼','至少一条雌鱼','雌雄各至少一条','一条也没见到','同单三条全中','同单至少两条'];
  const ratGoal=['任意一只','至少一只雄鼠','至少一只雌鼠','雌雄各至少一只','没有追加','同单四只全中','同单至少两只'];
  const stockTrait=['任意额外老鼠','生长速度','预期产仔数'];
  const stockChance=n=>n>0&&n<.0001?'低于 0.01%':n>.9999?'超过 99.99%':lib.number(Math.round(n*10000)/100)+'%';
  function farmSummary(r){
    if(r.kind==='eggs')return {title:'四组受精卵共 '+r.basket+' ¢',detail:'一级就有。普通两组、阴沟和植皮各一组。已计 '+r.markup+'% 供货商加价，每组单独取整。'};
    const fish=!!r.id;
    const span=r.visits===1?'单次':r.visits+' 份合看';
    const name=fish?lib.items.get(r.id).name:stockTrait[r.trait],which=fish?stockGoal[r.goal]:ratGoal[r.sex];
    if(fish&&r.level===1)return {title:'还没开通 II · 这批没有'+name,detail:'退休水产养殖户一级备货有四组受精卵。开通 II 后才抽三条大鱼，解锁时另送一对普通幼鳗。'};
    if(!r.hits)return {title:'这批货没有雄鲟鱼',detail:'三个位置抽到的鲟鱼都是 10 日龄的雌性亚成体。只算 '+r.markup+'% 加价，每条 '+r.unit+' ¢。'};
    const title=(fish||r.trait?name:'额外老鼠')+' · '+which+' · '+span+' '+stockChance(r.odds);
    const goal=fish?r.goal:r.sex;
    const detail='每份命中机会 '+r.hits+'/'+(fish?'27':'256')+'。'+(r.visits===1?'':goal===4?'每份都没有。':goal>4?'至少一份满足数量。':'可跨货单累计。')+
      (fish?(r.species===2?'只出 10 日龄雌鱼。':'0 日龄，第一、三抽为雄性，第二抽为雌性。'):'保底两只另外算。')+
      (goal===4?'':('只计 '+r.markup+'% 加价，买到目标需 '+r.amount+' ¢。'));
    return {title,detail};
  }
  const batchIds=Object.keys(data.scavGoods.food);
  function foodBatch({day=20,model='zerochew',pct=20,actual=false,total=0}={}){
    need(int(day,0,1000000)&&batchIds.includes(model),'请选批量食品并填写内部天数。');
    need(int(pct,15,25),'批量食品的优惠为 15%–25%。');
    const price=items.get(model).price,extra=Number(price<=16)+Number(price<=10);
    const n=(day>=20?6:5)+extra;
    const rows=[n,n+1].map(count=>({count,...bulkBill(count*price,pct)}));
    return {rows,day,model,price,extra,odds:data.scavGoods.food[model],bill:actual?bulkBill(total,pct):null};
  }
  function inspectCargo({day=20,kind=0,coupon=true,smoke=true,dose=true,accepted=true}={}){
    need(int(day,0,1000000)&&[0,1].includes(kind),'请填写内部天数并选择来访分支。');
    if(!kind){
      const slots=1+Number(day>=20)+Number(day>=50);
      const odds=[0,1];
      for(let i=0;i<slots;i++){
        for(let n=odds.length;n>=1;n--)odds[n]=((odds[n]||0)+odds[n-1])/2;
      }
      const any=odds.reduce((sum,p,n)=>sum+p*(1-.75**n),0);
      return {kind,day,odds,any};
    }
    const choices=data.scavGoods.types.filter((id,i)=>[coupon,smoke,dose][i]);
    const count=choices.length?1+[15,40,75].filter(d=>day>=d).length:0;
    return {kind,day,count,choices,fruit:accepted?0:5};
  }
  function scalperVisit({day=13,first=6,difficulty='normal'}={}){
    need(int(day,0,1000000)&&int(first,0,day),'初遇日不能晚于查询日。');
    need(Object.hasOwn(data.scavGoods.markup,difficulty),'请核对难度。');
    const [base,rate]=data.scavGoods.markup[difficulty];
    const next=day+(6-day%7);
    const markup=base+Math.floor(rate*(next-first));
    return {first,day,base,rate,markup,next};
  }
  function iceCargo({day=15,pct=20,actual=false,total=138}={}){
    need(int(day,0,1000000),'请填内部天数。');
    need(int(pct,15,25),'冰矿工的批发优惠是 15% 至 25% 的整数。');
    const [large,small]=data.eventOffers.water.map(id=>vesselQuote(id,items.get(id).fields.capacity/1000,1,{market:-25,event:-25}).value);
    const min=Number(day>=15)+Number(day>=45);
    const rows=[min,min+1].map(n=>({n,ml:2000+n*750,...bulkBill(large+n*small,pct),
      separate:bulkBill(large,pct).due+n*bulkBill(small,pct).due}));
    return {day,pct,large,small,rows,bill:actual?bulkBill(total,pct):null};
  }
  function clinicGifts({standing=0}={}){
    need(Number.isFinite(standing)&&standing>=-200&&standing<=200,'下层区声望应在 −200 到 200 之间。');
    const level=Math.trunc(standing),marks=[33,66,99,149],next=marks.find(n=>n>level);
    return {level,count:2+marks.filter(n=>level>=n).length,next,missing:next==null?0:next-level};
  }
  function supplierPlan({day=7,water=false,wine=false,farm=false,chem=false,model=''}={}){
    const fields={water,wine,farm,chem},date=tapeDate(day);
    need(!model||lib.weeklyRows.has(model),'请选择供应商的常规商品。');
    const enabled=line=>!line.gate||!!fields[line.gate];
    const lines=data.weeklyStock.lines.filter(enabled);
    const selected=lib.weeklyRows.get(model);
    const count=goods=>goods.reduce((n,line)=>n+line.n,0);
    const planned=count(lines);
    const chosen=selected&&enabled(selected);
    return {day,date,lines,selected,chosen,planned,count:date.supplier?planned:0,kinds:lines.length,
      next:date.nextSupplier,match:date.supplier&&chosen?selected.n:0};
  }
  function admirerGift(day,miss=0,active=true){
    need(int(miss,0,1000000)&&int(day,0,1000000),'内部天数与连续未送次数需为非负整数。');
    const fixed=active&&day===2;
    const gift=!active?0:fixed||miss>=11?100:3+Math.max(0,miss-2)*6;
    return {gift,fixed,rate:fixed?0:gift*.15};
  }
  function tapeStock({model='cassette2',owned=[],source='supplier',day=28,miss=0,spawn=0,current=0,scanned=false,forced=false,
    avoided=false,story=false,special=false}={}){
    const target=items.get(model)?.tape;
    need(target,'请选择一盘磁带。');
    const held=new Set(owned),rank=target.rank;
    const pool=tapePool(rank,held),date=tapeDate(day,avoided,story);
    const songs=tuneRows.filter(row=>row.some(i=>held.has(i.id))).length;
    let common=0,bonus=0,gate='',gift,crate;
    if(source==='supplier'){
      common=[Math.max(0,Math.min(100,day-20)),Math.min(100,day),100][rank];
      bonus=[10,20,0][rank];
      gate=date.supplier?(date.first?'本日安排供应商首次介绍。':'本日安排供应商常规来访。'):
        '这天没有周表安排。下一次是内部第 '+date.nextSupplier+' 天。';
    }else if(source==='jackson'||source==='night'){
      if(source==='night'){
        gate=special?'「特别供货」采用另一套库存，查不到磁带抽取。':'按夜间到杰克逊处的常规库存计算。';
      }else{
        gate=date.intro&&date.regular?'本日序章和常规安排重合。以下只算一份货单。':
          date.intro?'本日序章另有一次普通货单安排。':date.regular?'本日有常规安排。':
          avoided?'「狗嫌人厌」阻止常规安排。':'这天没有常规安排。下一次是内部第 '+date.nextRegular+' 天。';
      }
      bonus=source==='night'&&special?0:[2,4,8][rank];
    }else if(source==='scavenge'){
      bonus=rank===2?1:0;
      gate='按垃圾场一次成功生成战利品的 1% 磁带抽取计算。额外的普通掉落不会再触发一次磁带判断。';
    }else if(source==='gift'){
      gift=admirerGift(day,miss);
      bonus=rank===2?gift.rate:0;
      gate=gift.fixed?'内部第 2 天固定尝试送繁星果糊，清零未送礼次数，当天不抽磁带。':
        '选有「神秘仰慕者」时，先以 '+gift.gift+'% 判定送礼，送礼后再有 15% 额外尝试一盘损坏磁带。';
    }else if(Object.hasOwn(data.tapeSupply.crates,source)){
      crate=crateRolls({box:source,spawn,current,scanned,forced});
      bonus=rank===2?crate.tape.prob*100:0;
      gate=(crate.refill?'按开箱重抽':'按生成时抽取')+'，使用幸运 '+crate.luck+'。只算带随机内容的预制箱，命中后仍要放得下。';
    }else throw new RangeError('请选择已核实的来源。');
    // 普通抽取先摆在卖方柜台上，不会改变玩家持有集合。
    const regular=common/14;
    const chosen=pool.draw.includes(model);
    const targeted=chosen?bonus/pool.draw.length:0;
    const both=regular*targeted/100,hit=regular+targeted-both;
    const scheduled=source==='supplier'?date.supplier:source==='jackson'?date.regular||date.intro:true;
    return {target,model,rank,pool,source,day,gate,date,gift,crate,scheduled,held:held.has(model),count:held.size,songs,
      common,bonus,chosen,regular,targeted,both,hit,expected:(regular+targeted)/100};
  }
  // The game compares clip identifiers. All 42 public items map one-to-one to the clips.
  function deckAction({list,state=0,slot=0,current=''},action,available=true){
    need(Array.isArray(list)&&list.length<=9&&list.every(key=>items.get(key)?.tape),'请在磁带区选择 0 到 9 盘磁带。');
    need(int(state,0,2)&&int(slot,0,8)&&(!current||items.get(current)?.tape),'找不到这次播放记录。');
    need(['play','previous','next','stop','changed','load'].includes(action),'无法识别的播放器操作。');
    const size=list.length;
    const start=n=>{slot=n;current=list[n];state=1;};
    if(action==='stop')state=0;
    else if(action==='play'){
      if(state)state=state===1?2:1;
      else if(size)start(0);
    }else if(state){
      if(action==='next'||action==='previous'){
        if(size)start((slot+(action==='next'?1:size-1))%size);
      }else if(!size||(action==='load'&&(state===2||!available)))state=0;
      else{
        const found=list.indexOf(current);
        if(found!==-1&&action==='changed')slot=found;
        else start(found===-1?Math.min(slot,size-1):found);
      }
    }
    return {state,slot,current,list};
  }
  window.PSWork={displayVisit,bloodVisit,waterBill,liVisit,shadyFarmer,lotteryVisit,scratchCheck,juanCalendar,foodSupply,pettySupply,regularThief,promotionDue,boardPromotion,certPlacement,boardVisits,businessPermit,louFirst,propertyVisits,landlordLot,landlordVending,rentCycle,rentIncrease,wildVisits,wildHelp,lessonWater,foodTrade,eleanorBill,eleanorDays,seedLot,junkMachines,junkTools,householdModels,householdLot,eventTraffic,information,saleFollowup,mentorModels,mentorStarts,mentorRole,mentorGoods,referralLines,oreLot,chemistLot,upperLot,rareLot,sellerReferral,farmerLot,minorSellers,minorOffer,minorBill,minorVisits,minorOrder,foodBatch,inspectCargo,scalperVisit,batchIds,barterNight,barterPreset,rewardSlots,janitorial,crateMatch,matchLine,crateLabel,randomOrder,chooseModule,fxNames,factoryCode,rollLine,rollPct,boxField,crateStock,reservePreset,callGate,delivery,counterSlots,occupiedCells,counterExamples,jacksonOffer,jacksonRule,jacksonStock,jacksonLine,jacksonLesson,jacksonPrice,jacksonVisit,jacksonNight,stockGoal,ratGoal,stockTrait,retiredPrice,fishStock,ranchStock,farmSummary,bulkBill,iceCargo,clinicGifts,supplierPlan,waterLook,tuneRows,tapePool,tapeDate,tapeStock,admirerGift,deckAction,tradeGoods,tradeById,tradeRoutes,waterRoutes,waterLabel,saleRoutes,saleById,tradeNote,shopOffers,counterPrice,initialCash,purseLabel,routeFace,poolNames,poolRates,stockFields,waitField,randomClients,poolPercent,bargain,bargainOdds,bargainLabel,bargainSteps,bargainOptions,bargainScenes,purse,customerFlow,shopRating,shelfGate,invitationPlan,signKeys,signField,darkChance,supplierOdds,waterProfile,waterOdds,supplyPlan,plotRoutes,storyDates,georgioLoan,foodRun,mealValue,packValue,moduleOf,moduleName,moduleStats,modulePlan,modulePreview,effects,quoteBill,stagedQuote,vesselQuote,visitDates,bottleRun,displayRank,cellPrice,vesselValue,moduleChange,waterNights,reservoir,pipeCost,tapFill,maxMl,maxUl,rasMl,backpacks,storage,programmer,rewrite,perfume,crateRolls,exchangeModule,appraisalCareer,appraise,mechanicalHand,plasma,ribwich,marketFor,marketBudget,cage,ratFeed,ratCuts,courier,welfare,cropSizes,cropCycle,harvest,cropNutrients,ras,hatch,fishGrowth,fishParts,roeJars,smelt,vintage,ageWine,berryRoll,lottery,fridge,fountain,vendorTypes,vending,report,waterRecord,credits,electricity,weekly,property,salvage,recovery,tank,stages,air,purify,machine,band,grade,percent,showcase,split,budget,willing,waterLeads,wallet};
})();
