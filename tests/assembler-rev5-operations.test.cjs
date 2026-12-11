'use strict';
const assert=require('node:assert/strict');
const A=require('../dist/assets/assembler-model.js');
const O=require('../dist/assets/assembler-operations.js');

const flag={valueEnabled:true};
const number=n=>({...flag,valueInt:n});
const string=s=>({...flag,internalValueString:s});
const item=(identifier,parentNode,tags={},children=[])=>({identifier,parentNode,tags,children,displayName:identifier});
const evaluate=(quality,performance=115)=>({output:O.purityCaps[[15,25,50,75,100,200].filter(t=>quality>=t).length],performance,power:4});
const purifier=(water,organic,metal,pending,energy,trayKcal)=>{
  const bottle=item('bottle',4,{LIQUID_CONTAINER_TAG:flag,CURRENT_PART_WATER:number(water),
    CURRENT_PART_ORGANIC_WASTE:number(organic),CURRENT_PART_HEAVY_METAL:number(metal)});
  return O.readPurifier(item('water_purifier',0,{GUTTERFLOW_PRESS_INSTALLED_TAG:flag,GUTTERFLOW_PRESS_PENDING_UL_INT:number(pending)},[
    item('battery',2,{power_source_item:flag,power_source_item_energy:number(energy)}),bottle,
    item('gutterflow_pellet',6,{GUTTERFLOW_PELLET_TAG:flag,CALORIE_VALUE_TAG:number(trayKcal)})]));
};
const caps=(build)=>A.readParameters('water_purifier',{MACHINERY_DRAWN_POWER_BASE:number(4)},build).purityCaps;
assert.equal(caps(26525552)[5],99.90);
assert.equal(caps(O.rev5)[5],99.91);
for(const [water,removed] of [[999000,100],[999100,0],[999200,0]]){
  const state=purifier(water,1000000-water,0,0,4,100);
  assert.equal(O.purify(state,evaluate(100)).removed,removed);
}
for(const [energy,waste,metal,pending,bag,removed,nextPending,nextBag] of [
  [0,4999,413,0,100,0,0,100],[4,4999,413,0,100,5412,4999,100],
  [4,1,919,4999,100,920,0,200],[4,5001,1009,0,200,6010,1,300]
]){
  const result=O.purify(purifier(1000000-waste-metal,waste,metal,pending,energy,bag),evaluate(200));
  assert.deepEqual([result.removed,result.pending,result.existingBagKcal],[removed,nextPending,nextBag]);
}
const overfill=O.purify(purifier(990000,10000,0,0,4,3950),evaluate(200));
assert.deepEqual([overfill.existingBagKcal,overfill.newBagKcal],[4000,150]);

const player={baseStoreAttractiveness:100,projectorAttractivenessBonus:110,garbageLevel:3,
  startingPerks:[{id:'side_street'}],startType:'SCAV',isHardMode:true,isVandalized:false};
const attraction=A.storeAttraction(player,O.rev5);
assert.deepEqual([attraction.base,attraction.penalty,attraction.effective,attraction.current],[50,7,43,153]);
assert(attraction.rewardTotals.includes(200));
assert(!A.storeAttraction({...player,isVandalized:true},O.rev5).rewardTotals.includes(200));
assert.equal(A.storeAttraction({...player,startingPerks:undefined},O.rev5),null);
assert.deepEqual([100,110,132,142].map(n=>O.projectorTotal({rulesBuild:O.rev5,supply:8},attraction,{power:8,output:n})),[143,153,175,185]);
assert.equal(O.projectorTotal({rulesBuild:O.rev5,supply:7},attraction,{power:8,output:142}),153);
assert.equal(O.projectorTotal({rulesBuild:O.rev5,supply:null},attraction,{power:8,output:142}),null);

const chip=item('chip',5,{PRINTER_CHIP_TAG:flag,PROGRESS_ITEM_TAG:flag,PROGRESS_ITEM_TARGET_TAG:number(60),
  PROGRESS_ITEM_REQUIRED_MACHINE_TAG:string('CNC Module'),PROGRESS_ITEM_USE_ADDITIONAL_ITEMS:flag,
  REQUIRED_ITEM_ID_0:string('printer_plastic'),REQUIRED_ITEM_COUNT_0:number(3),PRINTER_FRAME_CHIP_TAG:flag});
const loose=item('printer_plastic',4,{INGOT_PURITY_TAG:string('INGOT_PURITY_VERY_LOW')});
const compact=item('filament_spool',4,{COMPACTED_MATERIAL_TAG:flag,COMPACTED_MATERIAL_COUNT_INT:number(2),
  INGOT_PURITY_TAG:string('INGOT_PURITY_PERFECT')});
const printer=item('printer',0,{MACHINE_STATE_TAG:string('STATE_READY')},[chip,loose,compact]);
assert.deepEqual(O.readPrinter(printer),{working:false,requirements:[{identifier:'printer_module_cnc',count:1,exact:false}],
  name:'chip',target:60,progress:0,kind:'frame',ready:true,bonus:56});
compact.tags.COMPACTED_MATERIAL_COUNT_INT=number(1);
assert.equal(O.readPrinter(printer).ready,false);
chip.tags.REQUIRED_ITEM_IN_USES_0=flag;
loose.tags.USE_COUNT_ITEM_TAG=flag;
loose.tags.CURRENT_USE_COUNT_INT=number(3);
assert.equal(O.readPrinter(printer).bonus,-30);
delete chip.tags.PROGRESS_ITEM_TAG;
assert.deepEqual(O.readPrinter(printer).requirements,[]);
printer.tags={MACHINE_STATE_TAG:string('STATE_WORKING'),MACHINE_PROGRESS_CURRENT_TAG:number(10),
  MACHINE_PROGRESS_TARGET_TAG:number(75),PRINTER_INGOT_QUALITY_BONUS_INT:number(30)};
const working=O.readPrinter(printer);
assert.deepEqual([working.progress,working.target,working.bonus,working.requirements[0].identifier],[10,75,30,'printer_module_cnc']);

// Optional first-party offline oracle generated from the Rev5 game assembly.
if(process.argv[2]){
  const oracle=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
  const rows=oracle.rows.filter(row=>!row.name.startsWith('runtime-nonremovable'));
  // Those two synthetic rows patch the live catalog, which an ES3 file cannot contain.
  assert.equal(rows.length,1062);
  for(const row of rows){
    const tags={LIQUID_CONTAINER_TAG:flag};
    for(const [id,amount] of Object.entries(row.before))tags['CURRENT_PART_'+id.toUpperCase()]=number(amount);
    const state=O.readPurifier(item('water_purifier',0,{},[item('battery',2,{power_source_item:flag,
      power_source_item_energy:number(100)}),item('bottle',4,tags)]));
    const result=O.purify(state,evaluate(row.q,row.p));
    assert.deepEqual([result.removed,result.organic,result.afterPurity],
      [row.actual,(row.before.organic_waste||0)-(row.after.organic_waste||0),row.purityAfter/100],row.name);
  }
  console.log('Matched '+rows.length+' vanilla purifier replay rows');
}
if(process.argv[3]){
  const oracle=JSON.parse(require('node:fs').readFileSync(process.argv[3],'utf8'));
  assert.equal(oracle.rows.length,640);
  for(const row of oracle.rows){
    const a=A.storeAttraction({baseStoreAttractiveness:row.rawBase,projectorAttractivenessBonus:row.active,
      garbageLevel:row.garbage,isHardMode:row.hard,isVandalized:row.vandalized,
      startType:row.junker?'SCAV':'NORMAL',startingPerks:row.sideStreet?[{id:'side_street'}]:[]},O.rev5);
    assert.deepEqual([a.base,a.penalty,a.effective,a.current,Math.max(0,400-a.effective)],
      [row.gameBase,row.penalty,row.baseline,row.current,row.required400]);
    assert.deepEqual(a.rewardTotals,oracle.rewardThresholds.filter(n=>!row.vandalized||!oracle.ordinary.includes(n)));
  }
  console.log('Matched '+oracle.rows.length+' native shop replay rows');
}
console.log('Rev5 machine forecasts passed');
