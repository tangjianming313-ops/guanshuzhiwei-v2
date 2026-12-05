(function(){
'use strict';
const $=id=>document.getElementById(id);
let rows=[];
const pairs=[[0,1,'万千'],[0,2,'万百'],[0,3,'万十'],[1,2,'千百'],[1,3,'千十'],[2,3,'百十']];
const fmt=n=>Number(n).toLocaleString('zh-CN');
function calc(train,prior){
 const result=[];
 for(const [x,y,name] of pairs){
  const counts=Array.from({length:100},()=>new Uint32Array(100));
  for(let i=1;i<train.length;i++){
   const p=Number(train[i-1][x]+train[i-1][y]),q=Number(train[i][x]+train[i][y]);
   counts[p][q]++;
  }
  const state=Number(prior[x]+prior[y]),arr=counts[state];
  let low=0;for(let k=1;k<100;k++)if(arr[k]<arr[low])low=k;
  result.push({name,state:String(state).padStart(2,'0'),ban:String(low).padStart(2,'0'),total:Array.from(arr).reduce((s,v)=>s+v,0),freq:arr[low]});
 }
 return result;
}
function excludedCount(bans){
 let count=0;
 for(let n=0;n<10000;n++){
  const s=String(n).padStart(4,'0');
  if(pairs.some(([x,y],i)=>s[x]+s[y]===bans[i].ban))count++;
 }
 return count;
}
function analyze(data){
 const n=data.length,trainN=n-200;
 if(trainN<2)throw Error('历史数据不足：至少需要202期。');
 const train=data.slice(0,trainN);
 let miss=0,sumKeep=0,minKeep=10000,maxKeep=0,streak=0,maxStreak=0;
 const falseRows=[];
 for(let i=trainN;i<n;i++){
  const bans=calc(train,data[i-1]),actual=data[i];
  const rejected=pairs.some(([x,y],j)=>actual[x]+actual[y]===bans[j].ban);
  if(rejected){miss++;streak++;if(falseRows.length<30)falseRows.push({no:i+1,prev:data[i-1],actual,bans:bans.map(v=>v.ban).join(' / ')});}
  else streak=0;
  maxStreak=Math.max(maxStreak,streak);
  const keep=10000-excludedCount(bans);sumKeep+=keep;minKeep=Math.min(minKeep,keep);maxKeep=Math.max(maxKeep,keep);
 }
 const latest=data[n-1],next=calc(train,latest),excluded=excludedCount(next),keep=10000-excluded;
 $('t6Stats').innerHTML=[
  ['网站历史记录',fmt(n)+'期'],['建表训练数据',fmt(trainN)+'期'],['最近回测', '200期'],['真实号码被排除',miss+'期（'+(miss/200*100).toFixed(2)+'%）'],['真实号码保留', (200-miss)+'期（'+((200-miss)/2).toFixed(2)+'%）'],['平均保留组合',fmt((sumKeep/200).toFixed(1))+'组'],['平均排除组合',fmt((10000-sumKeep/200).toFixed(1))+'组'],['保留组数范围',fmt(minKeep)+'–'+fmt(maxKeep)],['最长连续误排',maxStreak+'期']
 ].map(x=>'<div class="t6-stat"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></div>').join('');
 $('t6Latest').textContent=latest;
 $('t6NextSummary').textContent='按当前建表口径，下一期预计排除 '+fmt(excluded)+' 组，保留 '+fmt(keep)+' 组（'+(keep/100).toFixed(2)+'%）。';
 $('t6Pairs').innerHTML=next.map(v=>'<tr><td>'+v.name+'</td><td>'+v.state+'</td><td><strong>'+v.ban+'</strong></td><td>'+fmt(v.total)+'</td><td>'+v.freq+'</td></tr>').join('');
 $('t6Errors').innerHTML=falseRows.length?falseRows.map(v=>'<tr><td>'+v.no+'</td><td>'+v.prev+'</td><td>'+v.actual+'</td><td>'+v.bans+'</td></tr>').join(''):'<tr><td colspan="4">最近200期没有误排记录</td></tr>';
 $('t6Status').textContent='已按当前网站历史数据计算。训练范围：第1–'+trainN+'条；回测范围：第'+(trainN+1)+'–'+n+'条。';
}
function render(){
 try{
  if(!rows.length)return;
  if(rows.some(x=>!/^\\d{4}$/.test(x)))throw Error('历史数据存在非四位号码，已停止计算。');
  analyze(rows);
 }catch(e){$('t6Status').textContent=e.message;}
}
window.addEventListener('p5-history-update',e=>{rows=(e.detail&&Array.isArray(e.detail.rows)?e.detail.rows:[]).slice();render();});
if(window.__p5HistoryRows)rows=window.__p5HistoryRows.slice();
})();