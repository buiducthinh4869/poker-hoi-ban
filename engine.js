/* Poker hội bạn — game engine (pure logic, no DOM).
   Texas Hold'em no-limit: crypto shuffle, side pots, min-raise rules, bot personalities. */
(function(root){
'use strict';
const RN=['2','3','4','5','6','7','8','9','10','J','Q','K','A'],SY=['♠','♥','♦','♣'],RC='23456789TJQKA',SC='shdc';

/* ---------- randomness: crypto.getRandomValues, unbiased ---------- */
const _b=new Uint32Array(1);
const u32=()=>{crypto.getRandomValues(_b);return _b[0]};
function randInt(n){const lim=Math.floor(4294967296/n)*n;let x;do{x=u32()}while(x>=lim);return x%n}
const rand=()=>u32()/4294967296;
function randHex(n){const a=new Uint8Array(n);crypto.getRandomValues(a);return Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')}
function shuffleDeck(){const d=[];for(let i=0;i<52;i++)d.push(i);for(let i=51;i>0;i--){const j=randInt(i+1);const t=d[i];d[i]=d[j];d[j]=t}return d}
function roomCode(){const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<5;i++)s+=A[randInt(A.length)];return s}
/* fast PRNG (xoshiro128**) seeded from crypto — only for bot Monte Carlo simulations */
function fastRng(){let a=u32()|1,b=u32()|2,c=u32()|4,d=u32()|8;return()=>{const t=b<<9;let r=Math.imul(a,5);r=Math.imul(r<<7|r>>>25,9);c^=a;d^=b;b^=c;a^=d;c^=t;d=d<<11|d>>>21;return (r>>>0)/4294967296}}
const cardStr=c=>RC[c>>2]+SC[c&3];
const fmt=n=>'$'+Math.round(n).toLocaleString('en-US');

/* ---------- hand evaluation (5-7 cards) ---------- */
const P5=371293; // 13^5
const LOAN={amount:10000,rate:.02,every:10,max:3};
function stHigh(m){for(let h=12;h>=4;h--)if(((m>>(h-4))&31)===31)return h;return (m&0x100F)===0x100F?3:-1}
function sc5(cat,k){let v=cat;for(let i=0;i<5;i++)v=v*13+(k[i]||0);return v}
function top(m,n,ex){const o=[];for(let r=12;r>=0&&o.length<n;r--)if((m>>r&1)&&!(ex&&ex.includes(r)))o.push(r);return o}
function eval7(cs){
 const rc=[0,0,0,0,0,0,0,0,0,0,0,0,0],sn=[0,0,0,0],sm=[0,0,0,0];let rm=0;
 for(let i=0;i<cs.length;i++){const c=cs[i],r=c>>2,s=c&3;rc[r]++;sn[s]++;sm[s]|=1<<r;rm|=1<<r}
 let fm=0;for(let s=0;s<4;s++)if(sn[s]>=5){fm=sm[s];const h=stHigh(fm);if(h>=0)return sc5(8,[h])}
 let q=-1;const t=[],p=[];for(let r=12;r>=0;r--){if(rc[r]===4)q=r;else if(rc[r]===3)t.push(r);else if(rc[r]===2)p.push(r)}
 if(q>=0)return sc5(7,[q,top(rm,1,[q])[0]]);
 if(t.length&&(t.length>1||p.length))return sc5(6,[t[0],Math.max(t.length>1?t[1]:-1,p.length?p[0]:-1)]);
 if(fm)return sc5(5,top(fm,5));
 const h=stHigh(rm);if(h>=0)return sc5(4,[h]);
 if(t.length)return sc5(3,[t[0]].concat(top(rm,2,[t[0]])));
 if(p.length>=2)return sc5(2,[p[0],p[1],top(rm,1,[p[0],p[1]])[0]]);
 if(p.length)return sc5(1,[p[0]].concat(top(rm,3,[p[0]])));
 return sc5(0,top(rm,5));
}
const catOf=s=>Math.floor(s/P5);
function handName(s){let v=s;const k=[];for(let i=4;i>=0;i--){k[i]=v%13;v=Math.floor(v/13)}const R=i=>RN[i];
 switch(v){case 0:return 'Mậu thầu '+R(k[0]);case 1:return 'Đôi '+R(k[0]);case 2:return 'Thú '+R(k[0])+' và '+R(k[1]);case 3:return 'Sám cô '+R(k[0]);
  case 4:return 'Sảnh tới '+R(k[0]);case 5:return 'Thùng, '+R(k[0])+' cao nhất';case 6:return 'Cù lũ '+R(k[0])+' đầy '+R(k[1]);case 7:return 'Tứ quý '+R(k[0]);
  default:return k[0]===12?'Thùng phá sảnh lớn':'Thùng phá sảnh tới '+R(k[0])}}
function bestFive(cs,score){const n=cs.length;for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)for(let c=b+1;c<n;c++)for(let d=c+1;d<n;d++)for(let e=d+1;e<n;e++){const h=[cs[a],cs[b],cs[c],cs[d],cs[e]];if(eval7(h)===score)return h}return cs.slice(0,5)}

/* ---------- preflop strength: Chen formula mapped to percentile over all 1326 starting hands ---------- */
const CV=[1,1.5,2,2.5,3,3.5,4,4.5,5,6,7,8,10];
function chen(a,b){let r1=a>>2,r2=b>>2;if(r1<r2){const t=r1;r1=r2;r2=t}let s;
 if(r1===r2)s=Math.max(5,CV[r1]*2);else{s=CV[r1];const g=r1-r2-1;s-=g===0?0:g===1?1:g===2?2:g===3?4:5;if(g<=1&&r1<10)s+=1;if((a&3)===(b&3))s+=2}
 return Math.ceil(s)}
const CHEN_PCT=(()=>{const cnt={};let N=0;for(let a=0;a<52;a++)for(let b=a+1;b<52;b++){const s=chen(a,b);cnt[s]=(cnt[s]||0)+1;N++}
 const m={};let below=0;Object.keys(cnt).map(Number).sort((x,y)=>x-y).forEach(k=>{m[k]=(below+cnt[k]/2)/N;below+=cnt[k]});return m})();
const chenPct=h=>CHEN_PCT[chen(h[0],h[1])];

/* ---------- Monte Carlo equity vs random opponent hands (no peeking) ---------- */
function equity(hole,board,nOpp,iters,rng){
 rng=rng||fastRng();const used=new Uint8Array(52);for(const c of hole)used[c]=1;for(const c of board)used[c]=1;
 const rest=[];for(let c=0;c<52;c++)if(!used[c])rest.push(c);
 const need=5-board.length,m=need+2*nOpp;let win=0;const fb=board.slice();const mine=new Array(2+5),opp=new Array(7);
 for(let it=0;it<iters;it++){
  for(let k=0;k<m;k++){const j=k+Math.floor(rng()*(rest.length-k));const t=rest[k];rest[k]=rest[j];rest[j]=t}
  for(let k=0;k<need;k++)fb[board.length+k]=rest[k];
  mine[0]=hole[0];mine[1]=hole[1];for(let k=0;k<5;k++){mine[2+k]=fb[k];opp[2+k]=fb[k]}
  const my=eval7(mine);let best=-1,cnt=0;
  for(let o=0;o<nOpp;o++){opp[0]=rest[need+2*o];opp[1]=rest[need+2*o+1];const s=eval7(opp);if(s>best){best=s;cnt=1}else if(s===best)cnt++}
  if(my>best)win+=1;else if(my===best)win+=1/(cnt+1);
 }
 return win/iters}

/* ---------- the table ---------- */
class Game{
 constructor(o){o=o||{};this.sb=o.sb||5;this.bb=o.bb||10;this.start=o.start||10000;this.seats=new Array(10).fill(null);this.handNo=0;this.button=-1;this.board=[];this.pot=0;
  this.street='idle';this.toAct=-1;this.pending=null;this.result=null;this.log=[];this.actSeq=0;this.currentBet=0;this.lastRaise=this.bb;this.raises=0;this.deck=[];this.src='';this.sbI=-1;this.bbI=-1}
 L(t){this.log.push(t)}
 addPlayer(o){const i=this.seats.findIndex(s=>!s);if(i<0)return -1;
  this.seats[i]={id:o.id,name:o.name,kind:o.kind||'human',bot:o.bot||null,stack:this.start,buyins:this.start,bet:0,total:0,hole:[],inHand:false,folded:false,allIn:false,needs:false,canRaise:false,last:'',leaving:false,away:false,shown:false,timeouts:0,debt:0,loans:0,dh:0};return i}
 idx(id){return this.seats.findIndex(p=>p&&p.id===id)}
 /* loans: borrow when broke, repay any amount while not holding live cards */
 busy(p){return p.inHand&&!p.folded&&this.handLive()}
 canBorrow(i){const p=this.seats[i];return !!p&&p.stack===0&&p.loans<LOAN.max&&!this.busy(p)}
 borrow(i){if(!this.canBorrow(i))return false;const p=this.seats[i];p.stack+=LOAN.amount;p.debt+=LOAN.amount;p.loans++;this.L(p.name+' vay '+fmt(LOAN.amount)+' (khoản '+p.loans+'/'+LOAN.max+'), nợ '+fmt(p.debt));return true}
 repay(i,amt){const p=this.seats[i];if(!p||this.busy(p))return 0;amt=Math.floor(Math.min(+amt||0,p.stack,p.debt));if(!(amt>0))return 0;p.stack-=amt;p.debt-=amt;if(p.debt===0){p.loans=0;p.dh=0}this.L(p.name+' trả nợ '+fmt(amt)+(p.debt?', còn '+fmt(p.debt):', hết nợ'));return amt}
 handLive(){return this.street!=='idle'&&this.pending!=='hand'&&this.handNo>0}
 removePlayer(id){const i=this.idx(id);if(i<0)return;const p=this.seats[i];
  if(p.inHand&&this.handLive()){p.leaving=true;return}this.seats[i]=null}
 active(i){const p=this.seats[i];return !!p&&p.inHand&&!p.folded}
 live(i){const p=this.seats[i];return !!p&&p.inHand&&!p.folded&&!p.allIn}
 next(from,f){for(let k=1;k<=10;k++){const i=((from+k)%10+10)%10;if(f(i))return i}return -1}
 ready(i){const p=this.seats[i];return !!p&&p.stack>0&&!p.leaving&&!p.away}
 canStart(){let n=0;for(let i=0;i<10;i++)if(this.ready(i))n++;return n>=2}
 startHand(){
  for(let i=0;i<10;i++){const p=this.seats[i];if(p&&p.leaving)this.seats[i]=null}
  this.result=null;this.pending=null;this.toAct=-1;
  if(!this.canStart()){this.street='idle';for(const p of this.seats)if(p){p.inHand=false;p.bet=0;p.total=0;p.hole=[];p.last=''}return false}
  this.handNo++;this.board=[];this.pot=0;this.raises=0;
  for(let i=0;i<10;i++){const p=this.seats[i];if(!p)continue;p.bet=0;p.total=0;p.hole=[];p.folded=false;p.allIn=false;p.needs=false;p.canRaise=false;p.last='';p.shown=false;p.inHand=this.ready(i)}
  for(const p of this.seats)if(p&&p.inHand&&p.debt>0){p.dh++;if(p.dh%LOAN.every===0){const add=Math.round(p.debt*LOAN.rate);p.debt+=add;this.L(p.name+' bị tính lãi '+fmt(add)+', nợ còn '+fmt(p.debt))}}
  const IN=i=>!!this.seats[i]&&this.seats[i].inHand;
  const ins=[];for(let i=0;i<10;i++)if(IN(i))ins.push(i);
  this.button=this.button<0?ins[randInt(ins.length)]:this.next(this.button,IN);
  const n=ins.length;
  if(n===2){this.sbI=this.button;this.bbI=this.next(this.button,IN)}else{this.sbI=this.next(this.button,IN);this.bbI=this.next(this.sbI,IN)}
  this.deck=shuffleDeck();this.src=randHex(16)+':'+this.deck.map(cardStr).join(' ');
  for(let r=0;r<2;r++){let i=this.sbI;for(let k=0;k<n;k++){this.seats[i].hole.push(this.deck.pop());i=this.next(i,IN)}}
  this.L('Ván #'+this.handNo+' · nút cái: '+this.seats[this.button].name);
  this.post(this.sbI,this.sb,'Mù nhỏ');this.post(this.bbI,this.bb,'Mù lớn');
  this.street='preflop';this.currentBet=this.bb;this.lastRaise=this.bb;this.lastFull=this.bb;
  this.beginRound(this.bbI);return true}
 post(i,a,lab){const p=this.seats[i];const x=Math.min(a,p.stack);p.stack-=x;p.bet+=x;p.total+=x;if(p.stack===0)p.allIn=true;p.last=lab;this.L(p.name+' đặt '+lab.toLowerCase()+' '+fmt(x))}
 put(p,x){x=Math.max(0,Math.min(x,p.stack));p.stack-=x;p.bet+=x;p.total+=x;if(p.stack===0)p.allIn=true}
 beginRound(after){
  let liveN=0,maxBet=0;for(let i=0;i<10;i++){if(this.live(i))liveN++;if(this.active(i))maxBet=Math.max(maxBet,this.seats[i].bet)}
  for(let i=0;i<10;i++)if(this.active(i)){const p=this.seats[i];p.canRaise=true;p.needs=this.live(i)&&(liveN>=2||p.bet<maxBet)}
  this.raises=0;
  this.toAct=this.next(after,i=>this.live(i)&&this.seats[i].needs);
  if(this.toAct<0)this.endRound()}
 legal(i){const p=this.seats[i];const toCall=Math.max(0,this.currentBet-p.bet),call=Math.min(toCall,p.stack);
  let others=0;for(let j=0;j<10;j++)if(j!==i&&this.live(j))others++;
  const maxTo=p.bet+p.stack;const raise=p.canRaise&&p.stack>toCall&&others>0;
  return{toCall,call,check:toCall===0,raise,minTo:Math.min(this.currentBet+this.lastRaise,maxTo),maxTo}}
 act(i,a){
  if(i!==this.toAct||this.pending||i<0)return false;
  const p=this.seats[i],L=this.legal(i);let t=a&&a.type;
  if(t==='fold'&&L.check)t='check';
  if(t==='call'&&L.check)t='check';
  if(t==='raise'&&!L.raise)t=L.check?'check':'call';
  if(t==='check'&&!L.check)return false;
  if(t==='fold'){p.folded=true;p.last='Úp bỏ';this.L(p.name+' úp bỏ')}
  else if(t==='check'){p.last='Xem';this.L(p.name+' xem')}
  else if(t==='call'){this.put(p,L.call);p.last=p.allIn?'All-in':'Theo';this.L(p.name+(p.allIn?' all-in theo ':' theo ')+fmt(L.call))}
  else if(t==='raise'){
   let to=Math.floor(+a.to);if(!(to>=L.minTo))to=L.minTo;if(to>L.maxTo)to=L.maxTo;
   const prev=this.currentBet;this.put(p,to-p.bet);
   /* full raise measured from the last full-raise level, so several short all-ins that add up to a full raise reopen the betting (TDA) */
   if(to-this.lastFull>=this.lastRaise){this.lastRaise=Math.max(this.lastRaise,to-prev);this.lastFull=to;for(let j=0;j<10;j++)if(j!==i&&this.active(j))this.seats[j].canRaise=true}
   if(to>prev){this.currentBet=to;for(let j=0;j<10;j++)if(j!==i&&this.live(j))this.seats[j].needs=true}
   this.raises++;p.last=p.allIn?'All-in':(prev===0?'Cược ':'Tố ')+fmt(to);
   this.L(p.name+(p.allIn?' all-in ':prev===0?' cược ':' tố lên ')+fmt(to))}
  else return false;
  p.needs=false;p.canRaise=false;this.actSeq++;
  let act=0;for(let j=0;j<10;j++)if(this.active(j))act++;
  if(act===1){this.winByFold();return true}
  this.toAct=this.next(i,j=>this.live(j)&&this.seats[j].needs);
  if(this.toAct<0)this.endRound();
  return true}
 collect(){for(const p of this.seats)if(p){this.pot+=p.bet;p.bet=0}this.currentBet=0}
 endRound(){this.collect();this.toAct=-1;if(this.street==='river')this.showdown();else this.pending='street'}
 nextStreet(){
  if(this.pending!=='street')return;this.pending=null;this.deck.pop();
  const k=this.street==='preflop'?3:1;for(let j=0;j<k;j++)this.board.push(this.deck.pop());
  this.street=this.street==='preflop'?'flop':this.street==='flop'?'turn':'river';
  this.lastRaise=this.bb;this.lastFull=0;for(const p of this.seats)if(p&&p.inHand&&!p.folded&&!p.allIn)p.last='';
  this.L({flop:'Lật 3 lá: ',turn:'Lá thứ 4: ',river:'Lá thứ 5: '}[this.street]+this.board.slice(this.street==='flop'?0:-1).map(c=>RN[c>>2]+SY[c&3]).join(' '));
  this.beginRound(this.button)}
 winByFold(){this.collect();const w=this.seats.findIndex((p,i)=>this.active(i));const amt=this.pot;this.seats[w].stack+=amt;
  this.result={byFold:true,pots:[{amt,w:[w]}],hands:{},best:{},cats:{}};this.pot=0;this.toAct=-1;this.pending='hand';this.street='done';
  this.L(this.seats[w].name+' thắng '+fmt(amt))}
 showdown(){
  this.street='showdown';const act=[];for(let i=0;i<10;i++)if(this.active(i))act.push(i);
  const sc={};for(const i of act){sc[i]=eval7(this.seats[i].hole.concat(this.board));this.seats[i].shown=true}
  const levels=[...new Set(this.seats.filter(p=>p&&p.total>0).map(p=>p.total))].sort((a,b)=>a-b);
  let prev=0;const pots=[];
  for(const lv of levels){let amt=0;for(const p of this.seats)if(p&&p.total>0)amt+=Math.max(0,Math.min(p.total,lv)-prev);
   const el=act.filter(i=>this.seats[i].total>=lv);
   if(amt>0){if(el.length)pots.push({amt,el});else if(pots.length)pots[pots.length-1].amt+=amt;else pots.push({amt,el:act.slice()})}
   prev=lv}
  const merged=[];for(const p of pots){const l=merged[merged.length-1];if(l&&l.el.join()===p.el.join())l.amt+=p.amt;else merged.push(p)}
  const ord=i=>((i-this.button+9)%10); // first seat left of button gets odd chips
  const out=[];
  for(const p of merged){let best=-1;for(const i of p.el)best=Math.max(best,sc[i]);
   const w=p.el.filter(i=>sc[i]===best).sort((a,b)=>ord(a)-ord(b));const share=Math.floor(p.amt/w.length);let rem=p.amt-share*w.length;
   for(const i of w){this.seats[i].stack+=share+(rem>0?1:0);rem--}
   out.push({amt:p.amt,w})}
  const hands={},best={},cats={};for(const i of act){hands[i]=handName(sc[i]);cats[i]=catOf(sc[i])}
  const w0=out[0].w[0];best[w0]=bestFive(this.seats[w0].hole.concat(this.board),sc[w0]);
  this.result={byFold:false,pots:out,hands,best,cats};this.pot=0;this.toAct=-1;this.pending='hand';
  for(const p of out)this.L(p.w.map(i=>this.seats[i].name).join(', ')+' thắng '+fmt(p.amt)+' ('+hands[p.w[0]]+')')}
 showCards(i){const p=this.seats[i];if(p&&this.pending==='hand'&&p.inHand){p.shown=true;this.L(p.name+' mở bài: '+p.hole.map(c=>RN[c>>2]+SY[c&3]).join(' '))}}
 botView(i){const p=this.seats[i],L=this.legal(i);
  const order=[];for(let k=1;k<=10;k++){const j=(this.button+k)%10;if(this.seats[j]&&this.seats[j].inHand)order.push(j)}
  let nAct=0,bets=0,limp=0;for(let j=0;j<10;j++){const q=this.seats[j];if(!q)continue;bets+=q.bet;if(this.active(j))nAct++;
   if(this.street==='preflop'&&this.active(j)&&j!==this.sbI&&j!==this.bbI&&j!==i&&q.bet===this.bb&&this.currentBet===this.bb)limp++}
  const k=order.indexOf(i);
  return{hole:p.hole.slice(),board:this.board.slice(),street:this.street,legal:L,toCall:L.toCall,pot:this.pot+bets,myBet:p.bet,stack:p.stack,cb:this.currentBet,bb:this.bb,
   raises:this.raises,nOpp:nAct-1,nPlayers:order.length,pos:order.length>1?k/(order.length-1):1,limpers:limp}}
}

/* ---------- bots: each personality is a parameter set fed into one decision rule ----------
   vpip/pfr: share of hands played/raised preflop (full table, scaled for position and table size)
   vt: value threshold postflop (share of the gap between fair-share equity and 1)
   aggr: chance to bet/raise when strong; bluff: bluff frequency; loose: extra equity credited when calling
   fear: aversion to large bets; slow: slow-play frequency with monsters; size: bet size range (pot fraction) */
const BOTS={
 prof:{name:'Minh',style:'Duy lý, theo xác suất',desc:'Tính xác suất thắng và tỷ lệ pot từng nước. Gần như không cảm xúc; chỉ theo khi kỳ vọng dương.',
  p:{debtSens:.05,repay:'smart',vpip:.22,pfr:.17,psize:1,vt:.26,aggr:.62,bluff:.1,loose:0,fear:0,slow:.1,size:[.55,.8],think:[1000,2300],tiltSens:0,chat:.25},
  look:{bg:'#33506e',skin:'#e9c3a0',hc:'#d8d8d8',hs:2,acc:'glasses',m:'flat',shirt:'#22303d'},
  lines:{greet:['Chào cả bàn. Mong ván nào cũng công bằng.'],win:['Kỳ vọng dương, kết quả dương.','Đúng với xác suất.'],lose:['Phương sai thôi.','Quyết định đúng, kết quả kém. Chuyện thường.'],allin:['Tỷ lệ đang ủng hộ tôi.'],rebuy:['Mẫu thử còn nhỏ.']}},
 rock:{name:'Bà Tư',style:'Rất chặt, ít tố',desc:'Chỉ vào ván với bài rất mạnh và hiếm khi bluff. Khi bà tố, nên cẩn thận.',
  p:{debtSens:.1,repay:'smart',vpip:.12,pfr:.07,psize:1,vt:.34,aggr:.32,bluff:.02,loose:-.02,fear:.35,slow:.2,size:[.4,.6],think:[1200,2600],tiltSens:.05,chat:.2},
  look:{bg:'#6e4a33',skin:'#d9a982',hc:'#8a8a8a',hs:4,acc:'none',m:'flat',shirt:'#5b3b5c'},
  lines:{greet:['Bà chơi chậm thôi, các cháu cứ tự nhiên.'],win:['Bà đã bảo rồi mà.'],lose:['Hừm.'],allin:['Lần này bà không đùa đâu.'],rebuy:['Thôi, ngồi thêm tí.']}},
 shark:{name:'Long',style:'Chặt và hung hăng',desc:'Chọn bài kỹ, nhưng đã vào là ép cược liên tục, ưu tiên vị trí cuối.',
  p:{debtSens:.1,repay:'smart',vpip:.2,pfr:.17,psize:1.05,vt:.22,aggr:.86,bluff:.17,loose:0,fear:.05,slow:.08,size:[.6,1],think:[800,1900],tiltSens:.1,chat:.3},
  look:{bg:'#1f5f6e',skin:'#e2b48c',hc:'#1d1d1d',hs:0,acc:'shades',m:'smirk',shirt:'#111'},
  lines:{greet:['Ai là cá ở bàn này nhỉ?'],win:['Cảm ơn đã đóng góp.','Áp lực là đặc quyền.'],lose:['Ván sau tính tiếp.'],raise:['Tố.'],allin:['Tất cả.'],rebuy:['Nạp đạn.']}},
 maniac:{name:'Tuấn',style:'Lỏng và cực hung hăng',desc:'Tố, tố nữa, rồi all-in. Bài nào cũng thấy đẹp; thắng to hoặc cháy túi.',
  p:{debtSens:.25,repay:'lazy',vpip:.55,pfr:.4,psize:1.5,vt:.12,aggr:.95,bluff:.42,loose:.05,fear:-.1,slow:0,size:[.8,1.8],think:[400,1100],tiltSens:.2,chat:.45},
  look:{bg:'#a8433e',skin:'#f0c9a4',hc:'#f2b134',hs:3,acc:'none',m:'grin',shirt:'#2a2a2a'},
  lines:{greet:['Vào là chiến thôi!'],win:['Thấy chưa, bài nào cũng thắng được!','Quá đã!'],lose:['Không sao, nạp tiếp!'],allin:['ALL-IN! Ai chơi không?','Sống chết một phen!'],raise:['Tố nữa cho vui!','Chưa đủ nóng!'],rebuy:['Nạp tiếp, chơi tiếp!']}},
 station:{name:'Chú Ba',style:'Hay theo, ít tố',desc:'Hiếm khi úp bỏ, hiếm khi tố. Bluff chú gần như vô ích; hãy cược khi có bài.',
  p:{debtSens:.15,repay:'lazy',vpip:.5,pfr:.06,psize:1,vt:.42,aggr:.15,bluff:.03,loose:.18,fear:-.3,slow:.3,size:[.3,.5],think:[700,1500],tiltSens:.05,chat:.3},
  look:{bg:'#5e6e33',skin:'#d9a982',hc:'#3a2a1a',hs:0,acc:'stache',m:'smile',shirt:'#7a5a2a'},
  lines:{greet:['Chú ngồi xem thôi.'],win:['Ơ, chú thắng à?','Theo hoài cũng có lúc trúng.'],lose:['Phải theo cho biết chứ.'],call:['Chú theo.','Để chú xem bài cái đã.'],rebuy:['Nạp thêm tí cho vui.']}},
 trick:{name:'Mi Mi',style:'Trêu đùa cảm xúc',desc:'Úp bài mạnh, khoe bài bluff, cược kích cỡ lạ và nói khích. Thích làm bạn cay.',
  p:{debtSens:.15,repay:'lazy',vpip:.3,pfr:.2,psize:1,vt:.24,aggr:.62,bluff:.3,loose:.03,fear:0,slow:.55,size:[.3,1.1],think:[500,2200],tiltSens:0,chat:.55,trick:true},
  look:{bg:'#3e3354',skin:'#f3e6d8',hc:'#2b2b2b',hs:0,acc:'ears',m:'smirk',shirt:'#c2475a'},
  lines:{greet:['Meo. Hôm nay ai sẽ cay đây?'],win:['Ui, đau không?','Cảm ơn đã nuôi mèo nhé.'],lose:['Mèo nhường ván này thôi.','Hừ, nhớ mặt đó.'],allin:['Dám theo không? Meo.','Chắc là bluff đó. Hoặc không.'],raise:['Tố nhẹ cho vui.','Nghĩ kỹ chưa?','Mèo thấy bạn đang run.'],call:['Theo cho biết.'],show:['Mở cho xem nè, rác đó hihi.','Úp bỏ trước cái này hả? Meo.'],showStrong:['Bài thật đó, tiếc chưa?'],rebuy:['Mèo có chín mạng.']}},
 tilt:{name:'Hùng',style:'Dễ mất bình tĩnh',desc:'Chơi chuẩn khi đang thắng. Thua một ván lớn là bắt đầu tố bừa vài ván liền.',
  p:{debtSens:.3,repay:'lazy',vpip:.22,pfr:.16,psize:1,vt:.25,aggr:.65,bluff:.12,loose:0,fear:.1,slow:.1,size:[.55,.9],think:[700,1700],tiltSens:.6,chat:.4},
  look:{bg:'#6e3348',skin:'#e7b996',hc:'#4a2c1a',hs:1,acc:'none',m:'frown',shirt:'#3a3f8a'},
  lines:{greet:['Hôm nay phải gỡ.'],win:['Đấy! Phải thế chứ!'],lose:['Không thể tin được!','Lại lá cuối! Lần nào cũng lá cuối!'],tilt:['Được, giờ tôi chơi thật.','Ván sau ai theo là chết.'],allin:['Tất tay luôn!'],rebuy:['Nạp! Gỡ cho bằng được.']}},
 rabbit:{name:'Thảo',style:'Sợ rủi ro',desc:'Úp bỏ khi bị ép cược lớn, trừ khi cầm bài cực mạnh. Dễ bị bắt nạt.',
  p:{debtSens:.2,repay:'smart',vpip:.16,pfr:.06,psize:.9,vt:.36,aggr:.25,bluff:.04,loose:-.04,fear:.9,slow:.1,size:[.33,.5],think:[1000,2800],tiltSens:.15,chat:.3},
  look:{bg:'#8aa0b8',skin:'#f5dcc6',hc:'#e9e2d6',hs:1,acc:'bow',m:'o',shirt:'#e7a3b5'},
  lines:{greet:['Xin chào… mọi người nhẹ tay với em nhé.'],win:['Ơ, em thắng thật à?'],lose:['Em biết ngay mà.'],allin:['Em… em liều một lần.'],rebuy:['Em thử lại lần nữa.']}},
 liar:{name:'Ông Sáu',style:'Bluff nhiều tầng',desc:'Kể chuyện bằng tiền cược: kích cỡ cược luôn giống nhau dù bài mạnh hay bluff, rất khó đọc.',
  p:{debtSens:.15,repay:'smart',vpip:.3,pfr:.23,psize:1,vt:.24,aggr:.72,bluff:.33,loose:0,fear:.05,slow:.15,size:[.66,.75],think:[1100,1600],tiltSens:.05,chat:.35},
  look:{bg:'#4a3a2a',skin:'#d9a982',hc:'#cfcfcf',hs:2,acc:'hat',m:'smile',shirt:'#2a2a2a'},
  lines:{greet:['Ngồi xuống đi, nghe lão kể chuyện.'],win:['Câu chuyện hay đấy chứ?'],lose:['Đôi khi người nghe không tin.'],raise:['Lão kể tiếp nhé.'],allin:['Hồi kết của câu chuyện.'],rebuy:['Chuyện còn dài.']}}
};
const BOT_KEYS=Object.keys(BOTS);

function botDecide(v,P,mem,rng){
 rng=rng||rand;const t=(mem&&mem.tilt)||0,L=v.legal;
 const aggr=Math.min(1,P.aggr+t*.35),bluff=Math.min(.8,P.bluff+t*.3),fear=P.fear*(1-t),loose=P.loose+t*.06;
 const sz=to=>{to=Math.round(to/5)*5;if(!(to>=L.minTo))to=L.minTo;if(to>L.maxTo)to=L.maxTo;if(to>=.7*L.maxTo)to=L.maxTo;return to};
 const raise=(to,say)=>{const x=sz(to);return{type:'raise',to:x,say:x===L.maxTo?'allin':say||(rng()<.35?'raise':null)}};
 const call=()=>({type:L.check?'check':'call',say:!L.check&&rng()<.3?'call':null});
 if(v.street==='preflop'){
  const pct=chenPct(v.hole),k=v.raises;
  const posF=.8+.5*v.pos,tableF=Math.min(2.4,1+(10-v.nPlayers)/6),boost=1+t*1.5;
  const vp=Math.min(.95,P.vpip*posF*tableF*boost),pf=Math.min(.9,P.pfr*posF*tableF*boost);
  const playTh=1-vp*Math.pow(.5,k),raiseTh=1-pf*Math.pow(.38,k);
  if(L.raise&&pct>=raiseTh){
   let to=k===0?v.bb*(2.4+rng())*P.psize+v.limpers*v.bb:v.cb*(2.6+rng()*.6);
   if(P.trick&&pct>.96&&rng()<.5)to=L.minTo;
   return raise(to)}
  if(L.check)return{type:'check'};
  const odds=v.toCall/(v.pot+v.toCall);
  if(pct>=playTh||(odds<.22&&pct>=playTh-.12)||(loose>.1&&pct>=playTh-loose*1.5))return call();
  return{type:'fold'}}
 const n=Math.max(1,v.nOpp),fair=1/(n+1);
 const e=equity(v.hole,v.board,n,Math.round(900/(1+n*.5)));
 const eAdj=e*Math.max(.55,1-.09*v.raises);
 const valT=fair+(1-fair)*P.vt*(1-t*.4),monT=fair+(1-fair)*.6,pot=v.pot,river=v.street==='river';
 const size=()=>{const f=P.size[0]+rng()*(P.size[1]-P.size[0]);return v.myBet+v.toCall+f*(pot+v.toCall)};
 if(L.check){
  if(eAdj>=valT){
   if(eAdj>=monT&&!river&&rng()<P.slow)return{type:'check'};
   if(L.raise&&rng()<.45+aggr*.55)return raise(P.trick&&eAdj>=monT&&rng()<.5?L.minTo:size());
   return{type:'check'}}
  const bp=bluff*(n===1?1:n===2?.45:.15)*(river?1:.75)*(.6+.6*v.pos);
  if(L.raise&&rng()<bp)return raise(P.trick?v.myBet+(1.1+rng()*1.2)*pot:size());
  return{type:'check'}}
 const odds=v.toCall/(pot+v.toCall),ratio=v.toCall/Math.max(pot,1);
 const need=odds*(1+fear*Math.min(ratio,2)*.5)-loose;
 if(eAdj>=valT+.05&&L.raise&&rng()<aggr*.75){
  if(eAdj>=monT&&!river&&rng()<P.slow)return call();
  return raise(Math.max(size(),v.cb*2.5))}
 if(eAdj>=need)return call();
 if(L.raise&&n===1&&rng()<bluff*.18)return raise(v.cb*2.6+pot*.3);
 return{type:'fold'}}

const API={LOAN,RN,SY,randInt,rand,randHex,roomCode,shuffleDeck,cardStr,fmt,eval7,catOf,handName,bestFive,chen,chenPct,equity,fastRng,Game,BOTS,BOT_KEYS,botDecide};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.PokerEngine=API;
})(typeof window!=='undefined'?window:globalThis);
