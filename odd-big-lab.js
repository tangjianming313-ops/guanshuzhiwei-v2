(function(){
'use strict';
const $=id=>document.getElementById(id);
const WINDOWS=[30,50,100,200,750,1500];
let history=[];
const oddName=['双','单'],bigName=['小','大'];
const STATES=['双小','双大','单小','单大'];
const keyOdd=code=>code.split('').map(d=>Number(d)%2?'1':'0').join('');
const keyBig=code=>code.split('').map(d=>Number(d)>=5?'1':'0').join('');
const keyJoint=code=>code.split('').map(d=>(Number(d)%2?'单':'双')+(Number(d)>=5?'大':'小')).join('|');
const label=(key,kind)=>key.split('').map(v=>kind==='odd'?oddName[Number(v)]:bigName[Number(v)]).join('');
const jointLabel=key=>key.split('|').join(' · ');
function jointProbability(key){return key.split('|').reduce((p,t)=>p*(t==='双小'||t==='单大'?0.3:0.2),1)}
function patternStats(rows,kind){
 const fn=kind==='odd'?keyOdd:kind==='big'?keyBig:keyJoint,counts=new Map(),lastSeen=new Map();
 rows.forEach((code,i)=>{const k=fn(code);counts.set(k,(counts.get(k)||0)+1);lastSeen.set(k,i)});
 const keys=kind==='joint'?Array.from({length:256},(_,n)=>Array.from({length:4},(_,i)=>STATES[(n>>(6-i*2))&3]).join('|')):Array.from({length:16},(_,n)=>n.toString(2).padStart(4,'0'));
 return keys.map(k=>{const count=counts.get(k)||0,prob=kind==='joint'?jointProbability(k):1/16;return {key:k,count,rate:rows.length?count/rows.length:0,expected:rows.length*prob,omission:rows.length-1-(lastSeen.has(k)?lastSeen.get(k):-1),prob}});
}
function scorePatterns(rows,kind,windowSize){
 const sample=rows.slice(-windowSize),stats=patternStats(sample,kind);
 stats.forEach(s=>{s.smoothedRate=(s.count+s.prob*8)/(sample.length+8);s.score=s.smoothedRate/s.prob});
 return stats.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
}
function rankExclusions(rows,windowSize){
 const sample=rows.slice(-windowSize),stats=patternStats(sample,'joint');
 stats.forEach(s=>{s.smoothedRate=(s.count+s.prob*8)/(sample.length+8);s.score=s.smoothedRate/s.prob});
 return stats.sort((a,b)=>a.score-b.score||b.omission-a.omission||a.key.localeCompare(b.key)).slice(0,30);
}
function pct(v){return (v*100).toFixed(2)+'%'}
function renderTable(id,stats,kind){
 const root=$(id);if(!root)return;
 root.innerHTML='<div class="ob-table-wrap"><table class="ob-table"><thead><tr><th>组合</th><th>次数</th><th>频率</th><th>理论频率</th><th>当前遗漏</th></tr></thead><tbody>'+
 stats.slice(0,16).map(s=>'<tr><td><b>'+(kind==='joint'?jointLabel(s.key):label(s.key,kind))+'</b></td><td>'+s.count+'</td><td>'+pct(s.rate)+'</td><td>'+pct(s.prob)+'</td><td>'+s.omission+'</td></tr>').join('')+'</tbody></table></div>';
}
function topHtml(items,kind){return items.slice(0,3).map((s,i)=>'<div class="ob-pick"><span class="ob-rank">'+(i+1)+'</span><b>'+(kind==='joint'?jointLabel(s.key):label(s.key,kind))+'</b><small>样本 '+s.count+' 次 · 平滑频率 '+pct(s.smoothedRate)+'</small></div>').join('')}
function update(){
 if(!history.length){$('obStatus').textContent='等待历史开奖载入';return}
 const w=Number($('obWindow').value)||200,rows=history.slice(-w);
 const odd=scorePatterns(history,'odd',w),big=scorePatterns(history,'big',w),joint=scorePatterns(history,'joint',w);
 $('obCount').textContent=history.length.toLocaleString('zh-CN');$('obLatest').textContent=history[history.length-1];$('obWindowCount').textContent=rows.length;
 $('obOddPicks').innerHTML=topHtml(odd,'odd');$('obBigPicks').innerHTML=topHtml(big,'big');$('obJointPicks').innerHTML=topHtml(joint,'joint');
 renderTable('obOddTable',odd,'odd');renderTable('obBigTable',big,'big');renderTable('obJointTable',joint,'joint');
 $('obStatus').textContent='统计完成：最近 '+rows.length+' 期；顺序为最旧至最新。Top3为描述性排名。';
 updateExclusions();
}
function updateExclusions(){
 if(!history.length)return;
 const w=Number($('obExcludeWindow').value)||200,selected=rankExclusions(history,w),actual=keyJoint(history[history.length-1]);
 $('obExcludedCount').textContent=selected.length;$('obRemainingCount').textContent=226;$('obActualMode').textContent=jointLabel(actual);
 $('obExcludedPatterns').innerHTML=selected.map((s,i)=>'<div class="ob-excluded-pattern"><span>'+(i+1)+'</span><b>'+jointLabel(s.key)+'</b><small>样本 '+s.count+' · 相对理论频率 '+pct(s.score)+'</small></div>').join('');
 const isHit=selected.some(s=>s.key===actual);
 $('obExclusionStatus').textContent='当前按最近 '+Math.min(w,history.length)+' 期筛选；真实最新模式 '+(isHit?'在30组排除名单内':'不在30组排除名单内')+'。排序依据：平滑频率／理论频率，越低越靠前。';
}
function runExcludeBacktest(){
 const periods=Math.min(Number($('obExcludeBackWindow').value)||200,Math.max(0,history.length-1));
 const start=history.length-periods;let hits=0,misses=0,maxMiss=0,maxHit=0,runMiss=0,runHit=0,baseline=0;
 for(let i=start;i<history.length;i++){
  const prior=history.slice(0,i),selected=rankExclusions(prior,Number($('obExcludeWindow').value)||200);
  const actual=keyJoint(history[i]),hit=selected.some(s=>s.key===actual);
  if(hit){hits++;runHit++;runMiss=0;maxHit=Math.max(maxHit,runHit)}else{misses++;runMiss++;runHit=0;maxMiss=Math.max(maxMiss,runMiss)}
  baseline+=selected.reduce((sum,s)=>sum+s.prob,0);
 }
 const n=hits+misses;
 $('obExcludeHits').textContent=hits+'/'+n;$('obExcludeRate').textContent=pct(n?hits/n:0);
 $('obExcludeBaseline').textContent=pct(n?baseline/n:0);$('obExcludeMaxMiss').textContent=maxMiss;$('obExcludeMaxHit').textContent=maxHit;$('obExcludeSample').textContent=n;
 $('obExcludeBackStatus').textContent='完成：逐期重新训练、每期排除30种。命中表示真实模式落入排除名单；理论基准为每期所选30种的理论概率质量平均值。';
}
function backtest(kind,periods){
 const start=Math.max(1,history.length-periods);let hit=0,eligible=0,expectedTotal=0;
 for(let i=start;i<history.length;i++){const ranked=scorePatterns(history.slice(0,i),kind,Math.min(200,i)).slice(0,3),actual=kind==='odd'?keyOdd(history[i]):kind==='big'?keyBig(history[i]):keyJoint(history[i]);eligible++;expectedTotal+=ranked.reduce((sum,item)=>sum+item.prob,0);if(ranked.some(x=>x.key===actual))hit++}
 return {hit,eligible,rate:eligible?hit/eligible:0,expected:eligible?expectedTotal/eligible:0};
}
function runBacktest(){
 const n=Math.min(Number($('obBackWindow').value)||200,history.length-1),kinds=[['odd','单双'],['big','大小'],['joint','交叉']];
 $('obBackResults').innerHTML=kinds.map(([kind,name])=>{const r=backtest(kind,n);return '<div class="ob-result"><b>'+name+'：Top3命中 '+r.hit+'/'+r.eligible+' 期</b><span>实际 '+pct(r.rate)+' · 理论基准 '+pct(r.expected)+'</span></div>'}).join('');
}
document.addEventListener('change',e=>{if(!e.target)return;if(e.target.id==='obWindow')update();if(e.target.id==='obExcludeWindow')updateExclusions()});
document.addEventListener('click',e=>{if(!e.target)return;if(e.target.id==='obRunBacktest')runBacktest();if(e.target.id==='obRefreshExclusions')updateExclusions();if(e.target.id==='obRunExcludeBacktest')runExcludeBacktest()});
window.addEventListener('p5-history-update',e=>{const rows=e.detail&&e.detail.rows;if(Array.isArray(rows)){history=rows.map(String).filter(x=>/^\d{4}$/.test(x));update()}});
window.GSZWPatternExclusion={rank:rankExclusions,backtest:runExcludeBacktest};
})();