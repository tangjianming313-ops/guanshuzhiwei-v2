(function(){
'use strict';
const $=id=>document.getElementById(id);
let historyRows=[],meta=null;
function showPage(id){document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x.dataset.page===id));window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
document.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click',()=>{showPage(b.dataset.jump);setTimeout(()=>{const t=document.querySelector(b.dataset.scroll||'#strategy789');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})},80)}));
function renderHistory(){
 $('overviewCount').textContent=historyRows.length.toLocaleString('zh-CN');
 $('overviewLatest').textContent=historyRows.at(-1)||'----';
 $('historySummary').textContent='共 '+historyRows.length.toLocaleString('zh-CN')+' 条记录；顺序：最旧 → 最新；只含前四位，保留前导零。';
 const list=$('historyList');list.innerHTML='';
 historyRows.slice(-100).reverse().forEach((n,i)=>{const d=document.createElement('div');d.className='history-item';d.innerHTML='<small>最近第'+(i+1)+'条</small><b></b>';d.querySelector('b').textContent=n;list.appendChild(d)});
 if($('overviewSync'))$('overviewSync').textContent=meta&&meta.latestIssue?'已同步 '+meta.latestIssue:'等待同步';
}
fetch('./data/history-front4-export-7798.txt',{cache:'no-store'})
 .then(r=>{if(!r.ok)throw Error('历史文件加载失败');return r.text()})
 .then(t=>{
  historyRows=t.split(/\r?\n/).map(x=>x.trim()).filter(x=>/^\d{4}$/.test(x));
  if(historyRows.length!==7798)throw Error('历史条数校验失败：读取到'+historyRows.length+'条');
  return fetch('./draws-auto.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
 })
 .then(d=>{
  meta=d||{draws:[]};
  const additions=Array.isArray(meta.draws)?meta.draws:[];
  if(additions.length){
   const anchor=meta.baseAnchor;
   const expected=historyRows.slice(-12);
   if(!Array.isArray(anchor)||anchor.length!==12||anchor.some((v,i)=>String(v)!==expected[i]))throw Error('自动开奖数据与基础历史锚点不一致，已停止合并');
   const seenIssues=new Set();
   let previousIssue=0;
   additions.forEach(row=>{
    const issue=String(row.issue||''),number=String(row.number||'');
    if(!/^\d{5,8}$/.test(issue)||!/^\d{5}$/.test(number)||seenIssues.has(issue)||Number(issue)<=previousIssue)throw Error('自动开奖数据格式或期号顺序异常，已停止合并');
    seenIssues.add(issue);previousIssue=Number(issue);historyRows.push(number.slice(0,4));
   });
  }
  renderHistory();
  if(window.Strategy789)window.Strategy789.onHistoryChange(historyRows,meta);
  if($('overviewSync')&&meta.updatedAt)$('overviewSync').textContent='已核验 '+new Date(meta.updatedAt).toLocaleString('zh-CN');
 })
 .catch(e=>{ $('overviewCount').textContent='加载失败';$('historySummary').textContent=e.message;console.error(e)});
$('exportHistory').onclick=()=>{const blob=new Blob([historyRows.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='观数知微_前四位历史_'+historyRows.length+'条.txt';a.click();URL.revokeObjectURL(url)};
$('showLatest').onclick=()=>{$('historyList').scrollIntoView({behavior:'smooth',block:'end'})};
})();