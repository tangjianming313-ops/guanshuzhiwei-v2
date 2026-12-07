(function(){
'use strict';
// The page checks the published official-results file every five minutes.
const $=id=>document.getElementById(id);
let historyRows=[],baseRows=[],meta={draws:[]},loadedIssues=new Set(),loadedIssueNumbers=new Map(),lastIssueNumber=0;
function showPage(id){document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x.dataset.page===id));window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
document.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click',()=>{showPage(b.dataset.jump);setTimeout(()=>{const t=document.querySelector(b.dataset.scroll||'#strategy789');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})},80)}));
function renderHistory(){
 $('overviewCount').textContent=historyRows.length.toLocaleString('zh-CN');
 $('overviewLatest').textContent=(meta&&/^\d{5}$/.test(String(meta.latestNumber||''))?String(meta.latestNumber).slice(0,4):(historyRows[historyRows.length-1]||'----'));
 $('historySummary').textContent='共 '+historyRows.length.toLocaleString('zh-CN')+' 条记录；顺序：最旧 → 最新；只含前四位，保留前导零。';
 const list=$('historyList');list.innerHTML='';
 historyRows.slice(-100).reverse().forEach((n,i)=>{const d=document.createElement('div');d.className='history-item';d.innerHTML='<small>最近第'+(i+1)+'条</small><b></b>';d.querySelector('b').textContent=n;list.appendChild(d)});
 if($('overviewSync'))$('overviewSync').textContent=meta&&meta.latestIssue?'已同步 '+meta.latestIssue:'等待同步';
}
function applyAutoData(d){
 if(!d||!Array.isArray(d.draws))throw Error('自动开奖数据格式异常');
 const expected=baseRows.slice(-12);
 if(!Array.isArray(d.baseAnchor)||d.baseAnchor.length!==12||d.baseAnchor.some((v,i)=>String(v)!==expected[i]))throw Error('自动开奖数据与基础历史锚点不一致，已停止合并');
 const rows=d.draws.slice().sort((a,b)=>Number(a.issue)-Number(b.issue));
 const seen=new Map(loadedIssueNumbers),newRows=[];
 let nextIssueNumber=lastIssueNumber;
 rows.forEach(row=>{
  const issue=String(row.issue||''),number=String(row.number||'');
  if(!/^\d{5,8}$/.test(issue)||!/^[0-9]{5}$/.test(number))throw Error('自动开奖数据号码格式异常，已停止合并');
  if(seen.has(issue)){
   if(seen.get(issue)!==number)throw Error('同一期号出现冲突开奖号码：'+issue+'，已停止合并');
   return;
  }
  if(Number(issue)<=nextIssueNumber)throw Error('自动开奖期号顺序异常，已停止合并');
  seen.set(issue,number);nextIssueNumber=Number(issue);newRows.push({issue,number});
 });
 // Commit only after every row has passed validation: no partial history mutation.
 newRows.forEach(row=>{
  loadedIssues.add(row.issue);loadedIssueNumbers.set(row.issue,row.number);historyRows.push(row.number.slice(0,4));
 });
 lastIssueNumber=nextIssueNumber;
 meta=d;
 if(newRows.length){renderHistory();if(window.Strategy789)window.Strategy789.onHistoryChange(historyRows,meta);window.dispatchEvent(new CustomEvent('p5-history-update',{detail:{rows:historyRows.slice(),meta:meta}}));}
 else if($('overviewSync')&&meta.latestIssue)$('overviewSync').textContent='已同步 '+meta.latestIssue;
 if($('overviewSync')&&meta.updatedAt)$('overviewSync').title='数据源：'+(meta.source||'未知')+'；最新完整号码：'+(meta.latestNumber||'未知')+'；更新时间：'+new Date(meta.updatedAt).toLocaleString('zh-CN');
}
async function refreshAutoData(){
 try{
  const r=await fetch(new URL('./data/draws-auto.json',document.baseURI).href+'?t='+Date.now(),{cache:'no-store'});
  if(!r.ok)throw Error('自动开奖数据暂不可用');
  applyAutoData(await r.json());
 }catch(e){console.warn('自动开奖同步：',e.message);if($('overviewSync')){$('overviewSync').textContent='同步失败';$('overviewSync').title='原因：'+e.message;}}
}
fetch('./data/history-front4-export-7798.txt',{cache:'no-store'})
 .then(r=>{if(!r.ok)throw Error('历史文件加载失败');return r.text()})
 .then(t=>{
  baseRows=t.split(/\r?\n/).map(x=>x.trim()).filter(x=>/^\d{4}$/.test(x));
  if(baseRows.length!==7798)throw Error('历史条数校验失败：读取到'+baseRows.length+'条');
  historyRows=baseRows.slice();renderHistory();
  return refreshAutoData();
 })
 .then(()=>{if(window.Strategy789)window.Strategy789.onHistoryChange(historyRows,meta);window.dispatchEvent(new CustomEvent('p5-history-update',{detail:{rows:historyRows.slice(),meta:meta}}));})
 .catch(e=>{ $('overviewCount').textContent='加载失败';$('historySummary').textContent=e.message;console.error(e)});
$('exportHistory').onclick=()=>{const blob=new Blob([historyRows.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='观数知微_前四位历史_'+historyRows.length+'条.txt';a.click();URL.revokeObjectURL(url)};
$('showLatest').onclick=()=>{$('historyList').scrollIntoView({behavior:'smooth',block:'end'})};
window.setInterval(refreshAutoData,5*60*1000);
})();