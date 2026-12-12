(function(){
'use strict';
const $=id=>document.getElementById(id);
const WINDOWS=[30,50,100,200,750,1500];
let history=[];
const oddName=['双','单'],bigName=['小','大'];
const keyOdd=code=>code.split('').map(d=>Number(d)%2?'1':'0').join('');
const keyBig=code=>code.split('').map(d=>Number(d)>=5?'1':'0').join('');
const keyJoint=code=>code.split('').map(d=>(Number(d)%2?'单':'双')+(Number(d)>=5?'大':'小')).join('|');
const label=(key,kind)=>key.split('').map((v,i)=>kind==='odd'?oddName[Number(v)]:bigName[Number(v)]).join('');
const jointLabel=key=>key.split('|').join(' · ');
function probability(key,kind){
 if(kind==='odd'||kind==='big')return 1/16;
 return key.split('|').reduce((p,t)=>p*(t==='单双'||t==='双大'?0: t==='单大'||t==='双小'?0:1),1);
}
function jointProbability(key){
 return key.split('|').reduce((p,t)=>p*(t==='单大'||t==='双小'?0.2:0.3),1);
}
function patternStats(rows,kind){
 const fn=kind==='odd'?keyOdd:kind==='big'?keyBig:keyJoint;
 const counts=new Map(),lastSeen=new Map(),transitions=new Map();
 rows.forEach((code,i)=>{
  const k=fn(code);counts.set(k,(counts.get(k)||0)+1);lastSeen.set(k,i);
  if(i){const prev=fn(rows[i-1]);const pair=prev+'>'+k;transitions.set(pair,(transitions.get(pair)||0)+1)}
 });
 const keys=kind==='joint'?Array.from({length:256},(_,n)=>Array.from({length:4},(_,i)=>{const t=(n>>(6-i*2))&3;return ['单双','单小','双大','双小'][t]}).join('|')):Array.from({length:16},(_,n)=>n.toString(2).padStart(4,'0'));
 return keys.map(k=>{
  const count=counts.get(k)||0,prob=kind==='joint'?jointProbability(k):1/16;
  return {key:k,count,rate:rows.length?count/rows.length:0,expected:rows.length*prob,omission:rows.length-1-(lastSeen.has(k)?lastSeen.get(k):-1),prob,transition:0};
 });
}
function scorePatterns(rows,kind,windowSize){
 const sample=rows.slice(-windowSize),stats=patternStats(sample,kind);
 const prior=kind==='joint'?1/256:1/16;
 const latest=sample.length? (kind==='odd'?keyOdd(sample[sample.length-1]):kind==='big'?keyBig(sample[sample.length-1]):keyJoint(sample[sample.length-1])):null;
 const trans=new Map();
 for(let i=1;i<sample.length;i++){
  const a=kind==='odd'?keyOdd(sample[i-1]):kind==='big'?keyBig(sample[i-1]):keyJoint(sample[i-1]);
  const b=kind==='odd'?keyOdd(sample[i]):kind==='big'?keyBig(sample[i]):keyJoint(sample[i]);
  const k=a+'>'+b;trans.set(k,(trans.get(k)||0)+1);
 }
 stats.forEach(s=>{
  const n=trans.get(latest+'>'+s.key)||0;
  s.transitionCount=n;
  s.transitionRate=(n+0.5)/(Array.from(trans.entries()).filter(([k])=>k.startsWith(latest+'>')).reduce((a,[,v])=>a+v,0)+stats.length*0.5);
  s.smoothedRate=(s.count+prior*8)/(sample.length+8);
  s.score=s.smoothedRate/(prior||1);
 });
 return stats.sort((a,b)=>b.score-a.score||b.transitionRate-a.transitionRate||a.key.localeCompare(b.key));
}
function renderTable(id,stats,kind,total){
 const root=$(id);if(!root)return;
 const rows=stats.slice(0,kind==='joint'?16:16);
 root.innerHTML='<div class="ob-table-wrap"><table class="ob-table"><thead><tr><th>组合</th><th>次数</th><th>频率</th><th>理论频率</th><th>当前遗漏</th></tr></thead><tbody>'+
 rows.map(s=>'<tr><td><b>'+ (kind==='joint'?jointLabel(s.key):label(s.key,kind))+'</b></td><td>'+s.count+'</td><td>'+pct(s.rate)+'</td><td>'+pct(s.prob)+'</td><td>'+s.omission+'</td></tr>').join('')+
 '</tbody></table></div>';
}
function pct(v){return (v*100).toFixed(2)+'%'}
function topHtml(items,kind){
 return items.slice(0,3).map((s,i)=>'<div class="ob-pick"><span class="ob-rank">'+(i+1)+'</span><b>'+ (kind==='joint'?jointLabel(s.key):label(s.key,kind))+'</b><small>样本 '+s.count+' 次 · 平滑频率 '+pct(s.smoothedRate)+'</small></div>').join('');
}
function update(){
 if(!history.length){$('obStatus').textContent='等待历史开奖载入';return}
 const w=Number($('obWindow').value)||200,rows=history.slice(-w);
 const odd=scorePatterns(history,'odd',w),big=scorePatterns(history,'big',w),joint=scorePatterns(history,'joint',w);
 $('obCount').textContent=history.length.toLocaleString('zh-CN');
 $('obLatest').textContent=history[history.length-1];
 $('obWindowCount').textContent=rows.length;
 $('obOddPicks').innerHTML=topHtml(odd,'odd');
 $('obBigPicks').innerHTML=topHtml(big,'big');
 $('obJointPicks').innerHTML=topHtml(joint,'joint');
 renderTable('obOddTable',odd,'odd',rows.length);
 renderTable('obBigTable',big,'big',rows.length);
 renderTable('obJointTable',joint,'joint',rows.length);
 $('obStatus').textContent='统计完成：使用最近 '+rows.length+' 期；数据顺序为最旧至最新。推荐排序只表示历史样本中的描述性排名，不是中奖概率。';
}
function backtest(kind,periods){
 const start=Math.max(1,history.length-periods),hits=0;let hit=0,eligible=0;
 for(let i=start;i<history.length;i++){
  const prior=history.slice(0,i),actual=history[i],ranked=scorePatterns(prior,kind,Math.min(200,prior.length)).slice(0,3);
  const actualKey=kind==='odd'?keyOdd(actual):kind==='big'?keyBig(actual):keyJoint(actual);
  eligible++;if(ranked.some(x=>x.key===actualKey))hit++;
 }
 const expected=kind==='joint'?3/256:3/16;
 return {hit,eligible,rate:eligible?hit/eligible:0,expected};
}
function runBacktest(){
 const n=Math.min(Number($('obBackWindow').value)||200,history.length-1);
 const kinds=[['odd','单双'],['big','大小'],['joint','交叉']];
 $('obBackResults').innerHTML=kinds.map(([kind,name])=>{
  const r=backtest(kind,n);
  return '<div class="ob-result"><b>'+name+'：Top3 命中 '+r.hit+'/'+r.eligible+' 期</b><span>实际 '+pct(r.rate)+' · 随机基准 '+pct(r.expected)+'</span></div>';
 }).join('');
}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='obWindow')update()});
document.addEventListener('click',e=>{if(e.target&&e.target.id==='obRunBacktest')runBacktest()});
window.addEventListener('p5-history-update',e=>{
 const rows=e.detail&&e.detail.rows;
 if(Array.isArray(rows)){history=rows.map(String).filter(x=>/^\d{4}$/.test(x));update()}
});
})();