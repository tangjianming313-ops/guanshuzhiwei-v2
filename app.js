(function(){
'use strict';
// The page checks the published official-results file every five minutes.
const $=id=>document.getElementById(id);
let historyRows=[],baseRows=[],historyIndex=[],meta={draws:[]};
function showPage(id){document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x.dataset.page===id));window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
document.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click',()=>{showPage(b.dataset.jump);setTimeout(()=>{const t=document.querySelector(b.dataset.scroll||'#strategy789');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})},80)}));
function renderHistory(){
 $('overviewCount').textContent=historyRows.length.toLocaleString('zh-CN');
 $('overviewLatest').textContent=(meta&&/^\d{5}$/.test(String(meta.latestNumber||''))?String(meta.latestNumber).slice(0,4):(historyRows[historyRows.length-1]||'----'));
 const first=historyIndex[0],last=historyIndex[historyIndex.length-1];
 $('historySummary').textContent='共 '+historyRows.length.toLocaleString('zh-CN')+' 期；'+(first?first.issue+' 至 '+last.issue:'期号待核验')+'；顺序：最旧 → 最新；只含前四位，保留前导零。';
 const list=$('historyList');list.innerHTML='';
 historyRows.slice(-100).reverse().forEach((n,i)=>{const row=historyIndex[historyRows.length-i-1],d=document.createElement('div');d.className='history-item';d.innerHTML='<small></small><b></b>';d.querySelector('small').textContent=row?row.issue+' · '+row.date:'最近第'+(i+1)+'条';d.querySelector('b').textContent=n;list.appendChild(d)});
 if($('overviewSync'))$('overviewSync').textContent=meta&&meta.latestIssue?'已同步 '+meta.latestIssue:'等待同步';
}
function validateHistoryIndex(payload){
 if(!payload||!Array.isArray(payload.draws)||payload.count!==payload.draws.length||payload.draws.length<7798)throw Error('完整历史索引结构或期数异常');
 const rows=payload.draws,seen=new Set();let previous=0;
 if(payload.firstIssue!==rows[0]?.issue||payload.latestIssue!==rows[rows.length-1]?.issue)throw Error('历史索引首末期号摘要不一致');
 rows.forEach((row,i)=>{
  const issue=String(row.issue||''),date=String(row.date||''),number=String(row.number||''),front4=String(row.front4||'');
  const parsedDate=new Date(date+'T00:00:00Z');
  if(!/^\d{7}$/.test(issue)||!/^[0-9]{5}$/.test(number)||front4!==number.slice(0,4)||Number.isNaN(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==date)throw Error('历史索引第'+(i+1)+'条格式异常');
  if(seen.has(issue)||Number(issue)<=previous)throw Error('历史索引期号重复或倒序：'+issue);
  seen.add(issue);previous=Number(issue);
 });
 return rows;
}
function applyAutoData(d,indexRows){
 if(!d||!Array.isArray(d.draws))throw Error('自动开奖数据格式异常');
 const expected=baseRows.slice(-12);
 if(!Array.isArray(d.baseAnchor)||d.baseAnchor.length!==12||d.baseAnchor.some((v,i)=>String(v)!==expected[i]))throw Error('自动开奖数据与基础历史锚点不一致，已停止合并');
 const tail=indexRows.slice(baseRows.length);
 if(d.draws.length!==tail.length)throw Error('自动增量期数与完整历史索引不一致，已停止更新');
 d.draws.forEach((row,i)=>{
  const official=tail[i];
  if(!official||String(row.issue)!==official.issue||String(row.date)!==official.date||String(row.number)!==official.number)throw Error('自动开奖增量与官方索引冲突：'+String(row.issue||'未知期号'));
 });
 const latest=indexRows[indexRows.length-1];
 if(String(d.latestIssue)!==latest.issue||String(d.latestNumber)!==latest.number||String(d.latestDate)!==latest.date)throw Error('最新开奖摘要与完整历史索引不一致');
 // Commit the validated snapshot atomically; the issue index is the source of truth.
 historyIndex=indexRows.slice();
 historyRows=historyIndex.map(row=>row.front4);
 meta=d;
 window.__GS_HISTORY_INDEX=historyIndex;
 renderHistory();
 if(window.Strategy789)window.Strategy789.onHistoryChange(historyRows,meta);
 window.dispatchEvent(new CustomEvent('p5-history-update',{detail:{rows:historyRows.slice(),meta:meta}}));
 if($('overviewSync'))$('overviewSync').textContent='已核验 '+latest.issue;
 if($('overviewSync'))$('overviewSync').title='来源：'+(meta.source||'未知')+'；最新完整号码：'+latest.number+'；更新时间：'+(meta.updatedAt||'未知');
}
async function refreshAutoData(){
 try{
  const stamp='?t='+Date.now();
  const [indexResponse,autoResponse]=await Promise.all([
   fetch(new URL('./data/history-index.json',document.baseURI).href+stamp,{cache:'no-store'}),
   fetch(new URL('./data/draws-auto.json',document.baseURI).href+stamp,{cache:'no-store'})
  ]);
  if(!indexResponse.ok||!autoResponse.ok)throw Error('官方历史索引或自动开奖文件暂不可用');
  const [indexPayload,autoPayload]=await Promise.all([indexResponse.json(),autoResponse.json()]);
  const indexRows=validateHistoryIndex(indexPayload);
  applyAutoData(autoPayload,indexRows);
 }catch(e){
  console.warn('历史数据核验：',e.message);
  if($('overviewSync')){$('overviewSync').textContent='数据核验失败';$('overviewSync').title='未应用不一致的数据：'+e.message;}
  throw e;
 }
}
fetch('./data/history-front4-export-7798.txt',{cache:'no-store'})
 .then(r=>{if(!r.ok)throw Error('基础历史文件加载失败');return r.text()})
 .then(t=>{
  baseRows=t.split(/\r?\n/).map(x=>x.trim()).filter(x=>/^\d{4}$/.test(x));
  if(baseRows.length!==7798)throw Error('基础历史条数校验失败：读取到'+baseRows.length+'条，预期7798条');
  return refreshAutoData();
 })
 .catch(e=>{$('overviewCount').textContent='加载失败';$('historySummary').textContent=e.message;console.error(e)});
$('exportHistory').onclick=()=>{const blob=new Blob([historyRows.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='观数知微_前四位历史_'+historyRows.length+'条.txt';a.click();URL.revokeObjectURL(url)};
$('showLatest').onclick=()=>{$('historyList').scrollIntoView({behavior:'smooth',block:'end'})};
window.setInterval(refreshAutoData,5*60*1000);
})();