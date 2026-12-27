'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync, spawnSync} = require('node:child_process');
const {solve, logRatio, factor, csv} = require('./window');
const demo = require('./demo.json');
const tight = require('./tight.json');
const modes = ['counter','cross'];
const near = (a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-15),a+' vs '+b);
const rows = input=>solve(input).rows.filter(r=>r.basis==='bounds' && r.mode==='counter');

test('one equilibrium contact agrees for both arrangements',()=>{
  for(const r of solve(demo).rows.filter(r=>r.stages===1 && r.basis==='bounds')){
    near(r.minKgH,2250);
    near(r.maxKgH,1000/19/.12);
    near(r.removalPct,60);
    near(r.recoveryPct,100/1.045);
  }
});

test('unit extraction factor and small perturbations',()=>{
  for(let n=1;n<=12;n++){
    near(Math.exp(-logRatio('counter',n,1)),1/(n+1));
    for(const e of [.999999999,1.000000001]){
      const sum=Array.from({length:n+1},(_,i)=>e**i).reduce((a,b)=>a+b);
      near(Math.exp(-logRatio('counter',n,e)),1/sum);
    }
  }
});

test('independent stage balances close from the final raffinate backwards',()=>{
  for(const mode of modes) for(let n=1;n<=12;n++) for(const e of [.03,.7,1,1.5,12]){
    let raffinate=Math.exp(-logRatio(mode,n,e)), incoming=0, combined=0;
    for(let i=0;i<n;i++){
      const outgoing=raffinate*(mode==='counter'?e:e/n);
      raffinate=raffinate+outgoing-incoming;
      if(mode==='counter')incoming=outgoing;
      else combined+=outgoing;
    }
    near(raffinate,1);
    near(Math.exp(-logRatio(mode,n,e))+combined+incoming,1);
  }
});

test('inverse factors hit both target extremes',()=>{
  for(const mode of modes) for(let n=1;n<=12;n++) for(const p of [.0001,.05,.5,.9,.9999]){
    const e=factor(mode,n,p);
    near(-Math.expm1(-logRatio(mode,n,e)),p);
    near(Math.exp(-logRatio(mode,n,e)),1-p);
  }
});

test('first feasible stage count differs from first passing stage count',()=>{
  const series=rows(demo);
  assert.equal(series.find(r=>r.feasible).stages,3);
  assert.equal(series.find(r=>r.passes).stages,4);
  assert.ok(series[2].maxKgH-series[2].minKgH<2);
  assert.ok(solve(demo).rows.filter(r=>r.mode==='cross'&&r.basis==='bounds').every(r=>!r.feasible));
});

test('a midpoint pass can fail across the full K range',()=>{
  const atThree=solve(demo).rows.filter(r=>r.mode==='counter'&&r.stages===3);
  assert.deepEqual(atThree.map(r=>r.passes),[false,true]);
  assert.ok(rows(tight).every(r=>!r.feasible));
});

test('extreme K bounds enclose random-access intermediate cases',()=>{
  for(const r of rows(demo)){
    for(const ki of [4,4.2,5,6]) for(const kp of [.08,.09,.12]){
      assert.ok(100*(-Math.expm1(-logRatio('counter',r.stages,.375*ki)))>=r.removalPct-1e-10);
      assert.ok(100*Math.exp(-logRatio('counter',r.stages,.375*kp))>=r.recoveryPct-1e-10);
    }
  }
});

test('both endpoints are inclusive, small excursions fail',()=>{
  const r=rows(demo)[3];
  const pass=solventKgH=>rows({...demo,solventKgH})[3].passes;
  assert.ok(pass(r.minKgH)&&pass(r.maxKgH));
  assert.ok(!pass(r.minKgH*.99999)&&!pass(r.maxKgH*1.00001));
});

test('zero solvent leaves both solutes in the raffinate',()=>{
  for(const r of solve({...demo,solventKgH:0}).rows){
    assert.ok(r.removalPct===0 && r.recoveryPct===100 && !r.passes);
  }
});

test('scale invariance in carrier and solvent',()=>{
  const a=rows(demo),b=rows({...demo,carrierKgH:3000,solventKgH:1125});
  b.forEach((r,i)=>{near(r.minKgH,3*a[i].minKgH);near(r.recoveryPct,a[i].recoveryPct)});
});

test('extreme ratios stay finite',()=>{
  for(const r of rows({...demo,solventKgH:1e12,carrierKgH:.001,impurityLow:1e4,impurityHigh:1e4}))
    assert.ok(Object.values(r).filter(v=>typeof v==='number').every(Number.isFinite));
});

test('invalid input fails closed',()=>{
  for(const change of [{other:0},{impurityLow:7},{productLow:0},{carrierKgH:'2'},
    {removePct:100},{retainPct:NaN},{solventKgH:-1},{productHigh:Infinity}]){
    assert.throws(()=>solve({...demo,...change}));
  }
  for(const input of [null,[],{},''])assert.throws(()=>solve(input));
});

test('CLI and library return the same full case and profiles',()=>{
  const cli=(...args)=>execFileSync(process.execPath,['window.js','demo.json',...args],{cwd:__dirname,encoding:'utf8'});
  const expected=solve(demo);
  assert.deepEqual(JSON.parse(cli()),expected);
  assert.equal(cli('--csv'),csv(expected));
  assert.equal(cli('--csv').trim().split('\n').length,49);
});

test('bad command and malformed case return exit 2 and no report',()=>{
  for(const args of [[],['demo.json','--tsv'],['window.js']]){
    const p=spawnSync(process.execPath,['window.js',...args],{cwd:__dirname,encoding:'utf8'});
    assert.equal(p.status,2);
    assert.equal(p.stdout,'');
  }
});

test('supply cap shifts the first feasible stage without changing chemistry',()=>{
  const result=rows({...demo,availableKgH:320,solventKgH:310});
  assert.equal(result.find(r=>r.feasible).stages,5);
  assert.equal(result.find(r=>r.passes).stages,5);
  near(result[3].shortfallKgH,18.0987554580936);
  near(result[3].retentionMaxKgH,rows(demo)[3].maxKgH);
  assert.equal(result[4].maxKgH,320);
  assert.ok(result[4].supplyLimited);
});

test('passing chemistry cannot override supply and excess capacity cannot fix retention',()=>{
  const r=rows({...demo,availableKgH:350})[3];
  assert.ok(r.feasible && !r.passes && r.removalPct>=90 && r.recoveryPct>=95);
  const cap=rows({...demo,availableKgH:375})[3];
  assert.ok(cap.passes);
  const excess=rows({...demo,availableKgH:3000})[0];
  assert.ok(!excess.supplyLimited && !excess.feasible);
  assert.equal(excess.shortfallKgH,0);
});

test('crosscurrent uses a total budget, never per-stage supply',()=>{
  const input={...demo,retainPct:80,solventKgH:800};
  const row=availableKgH=>solve({...input,availableKgH}).rows.find(r=>r.mode==='cross'&&r.stages===4);
  assert.ok(!row(400).feasible);
  assert.ok(row(800).passes);
  assert.match(csv(solve(input)),/retentionMaxKgH,availableKgH,supplyLimited,shortfallKgH/);
});

test('missing supply is distinct from invalid limits',()=>{
  assert.equal(rows(demo)[0].availableKgH,null);
  for(const availableKgH of [0,-1,null,Infinity,1e13,'5'])assert.throws(()=>solve({...demo,availableKgH}));
});
