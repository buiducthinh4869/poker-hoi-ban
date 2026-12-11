const E=require('../engine.js');
const {eval7,Game,botDecide,BOTS,BOT_KEYS,shuffleDeck,handName,catOf}=E;
let fails=0;const ok=(c,m)=>{if(!c){fails++;console.log('FAIL',m)}};
// reference 5-card evaluator, independent style
function ref5(cs){const r=cs.map(c=>c>>2).sort((a,b)=>b-a),s=cs.map(c=>c&3);const fl=s.every(x=>x===s[0]);
 const cnt={};r.forEach(x=>cnt[x]=(cnt[x]||0)+1);const g=Object.entries(cnt).map(([k,v])=>[v,+k]).sort((a,b)=>b[0]-a[0]||b[1]-a[1]);
 const uniq=[...new Set(r)];let st=-1;if(uniq.length===5){if(uniq[0]-uniq[4]===4)st=uniq[0];else if(uniq.join()==='12,3,2,1,0')st=3}
 let cat,k;if(st>=0&&fl){cat=8;k=[st]}else if(g[0][0]===4){cat=7;k=[g[0][1],g[1][1]]}else if(g[0][0]===3&&g[1][0]===2){cat=6;k=[g[0][1],g[1][1]]}
 else if(fl){cat=5;k=r}else if(st>=0){cat=4;k=[st]}else if(g[0][0]===3){cat=3;k=g.map(x=>x[1])}else if(g[0][0]===2&&g[1][0]===2){cat=2;k=g.map(x=>x[1])}
 else if(g[0][0]===2){cat=1;k=g.map(x=>x[1])}else{cat=0;k=r}
 let v=cat;for(let i=0;i<5;i++)v=v*13+(k[i]||0);return v}
function ref7(cs){let b=-1;for(let a=0;a<7;a++)for(let c=a+1;c<7;c++){const h=cs.filter((_,i)=>i!==a&&i!==c);b=Math.max(b,ref5(h))}return b}
let cats=new Array(9).fill(0);
for(let t=0;t<200000;t++){const d=shuffleDeck().slice(0,7);const a=eval7(d),b=ref7(d);if(a!==b){ok(false,'eval mismatch '+d+' '+a+' '+b);break}cats[catOf(a)]++}
console.log('cat freq 7-card',cats.map(x=>(x/2000).toFixed(2)+'%').join(' '));
// shuffle uniformity: position of each card
const pos=Array.from({length:52},()=>new Array(52).fill(0));const T=104000;
for(let t=0;t<T;t++){const d=shuffleDeck();for(let i=0;i<52;i++)pos[d[i]][i]++}
let chi=0;const ex=T/52;for(let c=0;c<52;c++)for(let i=0;i<52;i++)chi+=(pos[c][i]-ex)**2/ex;
console.log('chi2 card-position (df=2601, mean 2601, sd~72):',chi.toFixed(0));ok(Math.abs(chi-2601)<400,'shuffle chi');
// full sims
function sim(nPlayers,hands,humanRandom){
 const g=new Game({sb:5,bb:10,start:10000});const keys=[...BOT_KEYS];
 for(let i=0;i<nPlayers;i++){const k=keys[i%keys.length];g.addPlayer({id:'p'+i,name:'P'+i,kind:i===0&&humanRandom?'human':'bot',bot:k})}
 const mem={};let buy=nPlayers*10000;
 for(let h=0;h<hands;h++){
  for(const p of g.seats)if(p&&p.stack===0){p.stack+=10000;p.buyins+=10000;buy+=10000}
  if(!g.startHand()){ok(false,'cannot start');break}
  let steps=0;
  while(g.pending!=='hand'){
   if(++steps>500){ok(false,'loop');return}
   if(g.pending==='street'){g.nextStreet();continue}
   const i=g.toAct;ok(i>=0,'no actor');const p=g.seats[i];const L=g.legal(i);
   ok(L.minTo<=L.maxTo,'minTo>maxTo');
   let d;if(p.kind==='human'){const r=Math.random();d=r<.2?{type:'fold'}:r<.6?{type:'call'}:{type:'raise',to:L.minTo+Math.floor(Math.random()*(L.maxTo-L.minTo+1))}}
   else d=botDecide(g.botView(i),BOTS[p.bot].p,mem[p.id]||(mem[p.id]={tilt:0}));
   const before=p.stack+p.bet;const r=g.act(i,d);
   if(!r){ok(false,'act rejected '+JSON.stringify(d)+JSON.stringify(L));return}
   // conservation mid-hand
   const tot=g.seats.reduce((a,q)=>a+(q?q.stack+q.bet:0),0)+g.pot;ok(tot===buy,'mid conservation '+tot+' '+buy);
   for(const q of g.seats)if(q){ok(q.stack>=0,'neg stack')}
  }
  const tot=g.seats.reduce((a,q)=>a+(q?q.stack:0),0);ok(tot===buy,'end conservation');
  const pw=g.result.pots.reduce((a,p)=>a+p.amt,0),contrib=g.seats.reduce((a,q)=>a+(q?q.total:0),0);ok(pw===contrib,'pots != contributions');
  if(fails>5)return;
 }
 return g;
}
const stats={};
for(const n of [2,3,6,10]){const t0=Date.now();const g=sim(n,n===10?1500:2500,n!==2);console.log('sim',n,'players ok in',Date.now()-t0,'ms');if(g)g.seats.forEach(p=>{if(!p||p.kind!=='bot')return;stats[p.bot]=(stats[p.bot]||0)+(p.stack-p.buyins)})}
console.log('net by bot (all sims):',JSON.stringify(stats));
// side pot scenario
{const g=new Game();['a','b','c'].forEach(x=>g.addPlayer({id:x,name:x}));g.seats[0].stack=100;g.seats[1].stack=500;g.seats[2].stack=1000;
 g.button=2; g.startHand(); // button -> 0? next after 2 = 0
 // force hands: give seat0 best, seat1 second, seat2 worst
 const S=c=>c; g.seats[0].hole=[48,49];g.seats[1].hole=[44,45];g.seats[2].hole=[0,5];g.deck=[...Array(52).keys()].filter(c=>![48,49,44,45,0,5].includes(c));
 // board will be from pops: choose deck end to be low unconnected: set deck so pops give 8,13,22,27,38 + burns
 g.deck=g.deck.filter(c=>![9,14,23,30,39,2,6,10].includes(c)).concat([39,30,2,23,6,14,10,9]).reverse().reverse();
 while(g.pending!=='hand'){if(g.pending==='street'){g.nextStreet();continue}const i=g.toAct,L=g.legal(i);g.act(i,L.raise?{type:'raise',to:L.maxTo}:{type:'call'})}
 console.log('side pots',JSON.stringify(g.result.pots),'board',g.board,'stacks',g.seats.filter(Boolean).map(p=>p.stack));
 ok(g.seats.filter(Boolean).reduce((a,p)=>a+p.stack,0)===1600,'side conservation');}
// min-raise / incomplete all-in rule
{const g=new Game();['a','b','c'].forEach(x=>g.addPlayer({id:x,name:x}));g.button=2;g.startHand();// btn=0,sb=1,bb=2 ; UTG = 0
 const B=g.button; ok(g.toAct===B,'utg is button in 3-handed');
 g.act(g.toAct,{type:'raise',to:100}); // full raise of 90
 const sbI=g.toAct; g.seats[sbI].stack=120-5; // sb has 115 behind -> all-in to 120 (incomplete raise, +20 < 90)
 g.act(sbI,{type:'raise',to:999}); ok(g.currentBet===120,'cb 120 '+g.currentBet);
 const bbI=g.toAct; const Lbb=g.legal(bbI); ok(Lbb.raise&&Lbb.minTo===210,'bb can raise min 210 got '+JSON.stringify(Lbb));
 g.act(bbI,{type:'call'}); const L0=g.legal(g.toAct); ok(g.toAct===B&&!L0.raise,'original raiser cannot reraise after incomplete all-in '+JSON.stringify(L0));}
console.log(fails?'FAILURES '+fails:'ALL TESTS PASSED');
{const g=new Game();['a','b','c','d'].forEach(x=>g.addPlayer({id:x,name:x}));g.button=3;g.startHand();
 // street flop with stacks: get to flop by calling around
 while(g.street==='preflop'&&!g.pending){const i=g.toAct,L=g.legal(i);g.act(i,{type:L.check?'check':'call'})} g.nextStreet();
 const A=g.toAct;g.act(A,{type:'raise',to:100});const B=g.toAct;g.seats[B].stack=150;g.act(B,{type:'raise',to:999});
 const C=g.toAct;g.seats[C].stack=210;g.act(C,{type:'raise',to:999});const D=g.toAct;g.act(D,{type:'call'});
 const L=g.legal(g.toAct);console.log('reopen check: toAct is A',g.toAct===A,'can raise',L.raise);ok(g.toAct===A&&L.raise,'cumulative short all-ins reopen');}
console.log(fails?'FAILURES '+fails:'ALL TESTS PASSED (incl. reopen)');
{const g=new Game();['a','b'].forEach(x=>g.addPlayer({id:x,name:x}));const a=g.seats[0];a.stack=0;
 ok(g.borrow(0)&&a.stack===10000&&a.debt===10000&&a.loans===1,'borrow');ok(!g.borrow(0),'no borrow with money');
 for(let h=0;h<10;h++){g.startHand();while(g.pending!=='hand'){if(g.pending==='street'){g.nextStreet();continue}const i=g.toAct,L=g.legal(i);g.act(i,{type:L.check?'check':'fold'})}}
 ok(a.debt===10200,'interest 2% after 10 hands: '+a.debt);
 const s0=a.stack;ok(g.repay(0,500)===500&&a.debt===9700&&a.stack===s0-500,'partial repay');
 a.stack=0;a.loans=3;ok(!g.borrow(0),'max 3 loans');
 a.stack=50000;g.repay(0,1e9);ok(a.debt===0&&a.loans===0,'full repay resets');}
console.log(fails?'FAILURES '+fails:'ALL TESTS PASSED (incl. loans)');
