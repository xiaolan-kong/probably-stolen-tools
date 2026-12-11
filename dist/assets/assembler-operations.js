/* Save-backed machine forecasts for the vanilla 101-Rev5 assembly (Steam Build 27316719). */
(function(root) {
  'use strict';
  const rev5 = 27316719;
  const purityCaps = [99.01,99.16,99.36,99.65,99.8,99.91,100];
  // Liquid.Liquids order also resolves ties when distributing the last microlitres.
  const liquids = (
    'water heavy_metal organic_waste microplastic microbe chemical_contaminant physical_contaminant mineral ' +
    'dream_cap_mush dream_cap_extract plant_matter alcohol caffeine protein fat starch sugar coffee_mush ' +
    'contraceptive zyanide nightmare_extract nightmare_cap_mush chlorine synaprest fanta methylol reducing_agent ' +
    'acid base stabilizing_agent debris lipobond_agent livestock_steroid livestock_immunity wine_extract nomore ' +
    'char saltpeter catalytic_culture sulfur black_powder'
  ).split(' ');
  const tagNames = new Set(liquids.map(id=>'CURRENT_PART_'+id.toUpperCase()));
  const purifierOnly = new Set(['heavy_metal','chemical_contaminant']);
  const dirtCurve = [[9800,1],[9400,2],[8850,5],[8000,10],[6250,15],[3750,20]];
  const has = (item,key)=>item?.tags?.[key]?.valueEnabled===true;
  const string = (item,key)=>item?.tags?.[key]?.internalValueString;
  function integer(value,min=0,max=2147483647) {
    if(!Number.isSafeInteger(value)||value<min||value>max)throw Error('存档数值缺失或超出范围');
    return value;
  }
  const intTag = (item,key,fallback)=>integer(item?.tags?.[key]?.valueInt??fallback,-2147483648);
  const slot = (item,node)=>item.children.find(child=>child.parentNode===node);

  function powerSource(item) {
    const source=slot(item,2);
    if(!source)return 0;
    if(has(source,'CURRENT_CONVERTER_TAG')){
      if(source.tags.CURRENT_CONVERTER_ON_BOOL?.valueBool===false||item.root==='hiddenInvJSON')return 0;
      return null; // The live service and outage checks depend on the night scheduler.
    }
    if(has(source,'HYPERTECH_BATTERY_TAG'))return integer(intTag(source,'HYPERTECH_BATTERY_OUTPUT_INT',0));
    if(has(source,'power_source_item'))return integer(intTag(source,'power_source_item_energy',0));
    return 0;
  }
  function readPurifier(item) {
    const bottle=slot(item,4),state={supply:powerSource(item),press:has(item,'GUTTERFLOW_PRESS_INSTALLED_TAG')};
    if(!bottle)return {...state,notice:'未放入净水容器'};
    if(!has(bottle,'LIQUID_CONTAINER_TAG'))return {...state,notice:'当前输入不是可识别的液体容器'};
    if(Object.entries(bottle.tags).some(([key,tag])=>key.startsWith('CURRENT_PART_')&&!tagNames.has(key)&&tag.valueInt))
      return {...state,notice:'含新版原版目录以外的液体，无法预计去除量'};
    state.parts={};
    for(const id of liquids){
      const amount=integer(intTag(bottle,'CURRENT_PART_'+id.toUpperCase(),0));
      if(amount)state.parts[id]=amount;
    }
    state.total=integer(Object.values(state.parts).reduce((sum,n)=>sum+n,0));
    state.water=state.parts.water||0;
    if(state.press){
      state.pending=integer(intTag(item,'GUTTERFLOW_PRESS_PENDING_UL_INT',0),0,4999);
      const tray=item.children.filter(c=>c.parentNode===6&&has(c,'GUTTERFLOW_PELLET_TAG'));
      state.trayKcal=tray.reduce((sum,bag)=>sum+integer(intTag(bag,'CALORIE_VALUE_TAG',0),0,4000),0);
      state.trayRoom=4000*tray.length-state.trayKcal;
    }
    return state;
  }
  function dirtBonus(purity){
    if(purity>=dirtCurve[0][0])return dirtCurve[0][1];
    for(let i=1;i<dirtCurve.length;i++){
      const [high,a]=dirtCurve[i-1],[low,b]=dirtCurve[i];
      if(purity>=low)return a+(high-purity)/(high-low)*(b-a);
    }
    return dirtCurve.at(-1)[1];
  }
  function proportional(group,budget){
    const total=group.reduce((sum,[,n])=>sum+n,0);
    const take=Math.min(total,budget);
    if(!take)return {};
    const amounts=group.map(([,n])=>Number(BigInt(n)*BigInt(take)/BigInt(total)));
    let left=take-amounts.reduce((sum,n)=>sum+n,0);
    while(left-->0){
      let largest=0;
      for(let i=1;i<group.length;i++)if(group[i][1]-amounts[i]>group[largest][1]-amounts[largest])largest=i;
      amounts[largest]++;
    }
    return Object.fromEntries(group.map(([id],i)=>[id,amounts[i]]));
  }
  function purify(state,e) {
    if(state.notice)return {notice:state.notice};
    const {total,water,parts}=state;
    const purity=total?Math.trunc(water*10000/total):0;
    const cap=Math.round(e.output*100);
    const floor=Math.trunc(total*(10000-cap)/10000);
    const multiplier=Math.max(0,dirtBonus(purity)+e.performance/100)*1.25;
    const capacity=Math.trunc((25000+Math.trunc(Math.min(total,10000000)*3/1000))*multiplier);
    const powered=state.supply==null?null:state.supply>=e.power;
    const removed=water&&powered!==false?Math.max(0,Math.min(capacity,total-water-floor)):0;
    const ordinary=Object.entries(parts).filter(([id])=>id!=='water'&&!purifierOnly.has(id));
    const organic=proportional(ordinary,removed).organic_waste||0;
    const result={removed,organic,powered,purity:purity/100,afterPurity:total?Math.trunc((water+removed)*10000/total)/100:0};
    if(state.press){
      result.kcal=Math.trunc((state.pending+organic)/5000)*100;
      result.pending=(state.pending+organic)%5000;
      result.existingBagKcal=state.trayKcal+Math.min(state.trayRoom,result.kcal);
      result.newBagKcal=Math.max(0,result.kcal-state.trayRoom);
    }
    return result;
  }
  const compacted={compacted_scrap_metal:'scrap_metal',common_electronic_tray:'common_electronic',
    wire_spool:'wire',compacted_junk:'junk',screw_box:'nuts_metal',filament_spool:'printer_plastic'};
  const ingotBonus={INGOT_PURITY_VERY_LOW:-30,INGOT_PURITY_LOW:-20,INGOT_PURITY_FAIR:0,
    INGOT_PURITY_HIGH:20,INGOT_PURITY_VERY_HIGH:30,INGOT_PURITY_PERFECT:100};
  function materialUnits(item,id,uses) {
    if(uses)return item.identifier===id&&has(item,'USE_COUNT_ITEM_TAG')?Math.max(0,intTag(item,'CURRENT_USE_COUNT_INT',0)):0;
    if(item.identifier===id)return 1;
    return has(item,'COMPACTED_MATERIAL_TAG')&&compacted[item.identifier]===id?
      Math.min(20,Math.max(1,intTag(item,'COMPACTED_MATERIAL_COUNT_INT',1))):0;
  }
  function printerMaterials(chip,items) {
    const consumed=new Map();
    if(has(chip,'PROGRESS_ITEM_USE_ADDITIONAL_ITEMS')){
      const explicit=has(chip,'REQUIRED_ITEM_TYPE_COUNT_TAG');
      const count=explicit?integer(intTag(chip,'REQUIRED_ITEM_TYPE_COUNT_TAG'),0,1000):Object.keys(chip.tags).length;
      for(let i=0;i<count;i++){
        if(!has(chip,'REQUIRED_ITEM_ID_'+i)||!has(chip,'REQUIRED_ITEM_COUNT_'+i))break;
        const id=string(chip,'REQUIRED_ITEM_ID_'+i);
        let wanted=integer(intTag(chip,'REQUIRED_ITEM_COUNT_'+i));
        const uses=has(chip,'REQUIRED_ITEM_IN_USES_'+i);
        for(let j=items.length-1;j>=0&&wanted;j--){
          const used=consumed.get(items[j])||0;
          const units=Math.min(wanted,Math.max(0,materialUnits(items[j],id,uses)-used));
          if(units){consumed.set(items[j],used+units);wanted-=units;}
        }
        if(wanted)return {ready:false};
      }
    }
    let sum=0,units=0;
    for(const [item,count] of consumed){
      const bonus=has(item,'INGOT_PURITY_TAG')?ingotBonus[string(item,'INGOT_PURITY_TAG')]:undefined;
      if(bonus!==undefined){sum+=bonus*count;units+=count;}
    }
    return {ready:true,bonus:units?Math.trunc(sum/units):0};
  }
  function readPrinter(item){
    const chip=slot(item,5),working=string(item,'MACHINE_STATE_TAG')==='STATE_WORKING';
    const task={working,requirements:[],name:chip?.displayName};
    if(!has(chip,'PRINTER_CHIP_TAG')||(!working&&!has(chip,'PROGRESS_ITEM_TAG')))
      return {...task,notice:chip?'芯片没有可启动的打印配方':'未放入打印芯片'};
    const count=has(chip,'PROGRESS_ITEM_REQUIRED_MACHINE_TAG_COUNT')?
      integer(intTag(chip,'PROGRESS_ITEM_REQUIRED_MACHINE_TAG_COUNT'),0,64):0;
    const keys=['PROGRESS_ITEM_REQUIRED_MACHINE_TAG',...Array.from({length:count},(_,i)=>'PROGRESS_ITEM_REQUIRED_MACHINE_TAG_'+i)];
    for(const key of keys.filter(key=>has(chip,key))){
      const tag=string(chip,key);
      const identifier={'Metal Printing Module':'printer_module_metal','CNC Module':'printer_module_cnc'}[tag];
      if(!identifier)throw Error('尚未识别的打印芯片功能要求');
      if(!task.requirements.some(r=>r.identifier===identifier))task.requirements.push({identifier,count:1,exact:false});
    }
    try {
      task.target=integer(working?intTag(item,'MACHINE_PROGRESS_TARGET_TAG'):intTag(chip,'PROGRESS_ITEM_TARGET_TAG'),1);
      task.progress=working?integer(intTag(item,'MACHINE_PROGRESS_CURRENT_TAG'),0,task.target):0;
      if(task.target===task.progress)return {...task,notice:'当前打印任务已达到目标进度'};
      task.kind=has(chip,'PRINTER_MELEE_CHIP_TAG')?'melee':has(chip,'PRINTER_FRAME_CHIP_TAG')?'frame':'other';
      return Object.assign(task,working?{ready:true,bonus:intTag(item,'PRINTER_INGOT_QUALITY_BONUS_INT',0)}:
        printerMaterials(chip,item.children.filter(c=>c.parentNode===4)));
    }catch(e){return {...task,notice:'打印预测无法读取：'+e.message};}
  }
  function projectorTotal(machine,attraction,e){
    if(!attraction)return null;
    if(machine.rulesBuild!==rev5)return attraction.effective+e.output;
    if(!Number.isFinite(machine.supply))return null;
    return machine.supply>=e.power?attraction.effective+e.output:attraction.current;
  }
  const api={rev5,purityCaps,powerSource,readPurifier,purify,readPrinter,projectorTotal};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AssemblerOperations=api;
})(typeof self==='object'?self:globalThis);
