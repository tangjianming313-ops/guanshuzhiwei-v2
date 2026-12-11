(function(){
'use strict';
const Engine=window.GSZWV3Engine;
if(!Engine)return;
const $=id=>document.getElementById(id);
const CONFIG_KEY='gszw-v3-config-v1',SETS_KEY='gszw-v3-sets-v1';
let history=[],config=loadConfig(),sets=loadSets(),lastResult=null,lastBacktest=null,recordedPairsByIndex={};
const RULES=[
 ['recentExact','最近N期完全号码','排除最近窗口内出现过的完整四位号码。'],
 ['sumRange','和值范围','按四位数字之和筛选。'],
 ['oddPatterns','单双组合','按万千百十的单双模式排除，例如1111。'],
 ['bigPatterns','大小组合','大为5–9，小为0–4；按位置模式排除。'],
 ['repeatShapes','对子结构','默认排除三重、四重、双对子。'],
 ['straightRuns','三连顺／倒顺','检查相邻三位递增或递减。'],
 ['positionalClash','近期同位','与最近指定期数比较，同位置相同位数达到阈值即排除。'],
 ['manualPairs','人工对数','四位中同时出现一组对数的两个数字即排除，不限位置。'],
 ['transition6','六位置低频转移','万千、万百、万十、千百、千十、百十六组位置对分别计算低频后继。']
];
function loadConfig(){
 try{
  const saved=JSON.parse(localStorage.getItem(CONFIG_KEY)||'null');
  if(saved)return Engine.mergeConfig(saved);
  const migrated=Engine.createDefaultConfig();
  const legacy=JSON.parse(localStorage.getItem('gszw-s789-variable-filters-v2')||'null');
  if(legacy){
   if(Number.isInteger(Number(legacy.recentN)))migrated.rules.recentExact.periods=Number(legacy.recentN);
   if(Number.isInteger(Number(legacy.sumMin)))migrated.rules.sumRange.min=Number(legacy.sumMin);
   if(Number.isInteger(Number(legacy.sumMax)))migrated.rules.sumRange.max=Number(legacy.sumMax);
   if(Array.isArray(legacy.odd))migrated.rules.oddPatterns.excluded=legacy.odd.slice();
   if(Array.isArray(legacy.big))migrated.rules.bigPatterns.excluded=legacy.big.slice();
  }
  const transition=localStorage.getItem('gszw-s789-transition6-enabled-v1');
  if(transition!==null)migrated.rules.transition6.enabled=transition==='1';
  return migrated;
 }catch(_){return Engine.createDefaultConfig()}
}
function loadSets(){
 try{
  let v=JSON.parse(localStorage.getItem(SETS_KEY)||'null');
  if(!Array.isArray(v)||!v.length)v=JSON.parse(localStorage.getItem('gszw-strategy789-custom-sets-v1')||'null');
  if(Array.isArray(v)&&v.length)return v.map((set,index)=>({id:String(set.id||index+1),name:String(set.name||'第'+(index+1)+'套'),digits:Array.isArray(set.digits)&&set.digits.length===4?set.digits.map(value=>String(value||'').replace(/[^0-9]/g,'').split('').filter((c,j,a)=>a.indexOf(c)===j).join('')):['','','','']}));
 }catch(_){}
 return [{id:'1',name:'第1套',digits:['','','','']}];
}
function save(){try{localStorage.setItem(CONFIG_KEY,JSON.stringify(config));localStorage.setItem(SETS_KEY,JSON.stringify(sets))}catch(e){setStatus('本机存储失败：'+e.message,true)}}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function splitList(value){return String(value||'').split(/[，,\s]+/).map(x=>x.trim()).filter(Boolean)}
function renderRules(){
 const root=$('v3RuleList');if(!root)return;
 root.innerHTML=RULES.map(([id,title,help])=>{
  const r=config.rules[id];let fields='';
  if(id==='recentExact')fields='<label>期数<input type="number" min="0" max="10000" data-param="periods" value="'+r.periods+'"></label>';
  if(id==='sumRange')fields='<label>最小和值<input type="number" min="0" max="36" data-param="min" value="'+r.min+'"></label><label>最大和值<input type="number" min="0" max="36" data-param="max" value="'+r.max+'"></label>';
  if(id==='oddPatterns'||id==='bigPatterns')fields='<label class="wide">排除模式<input type="text" data-param="excluded" value="'+escapeHtml((r.excluded||[]).join(','))+'" placeholder="例如 1111,0000"></label>';
  if(id==='repeatShapes')fields='<label class="wide">结构代码<input type="text" data-param="excluded" value="'+escapeHtml((r.excluded||[]).join(';'))+'" placeholder="例如 3,1;4;2,2"></label>';
  if(id==='straightRuns')fields='<label class="check"><input type="checkbox" data-param="ascending" '+(r.ascending?'checked':'')+'>递增</label><label class="check"><input type="checkbox" data-param="descending" '+(r.descending?'checked':'')+'>递减</label>';
  if(id==='positionalClash')fields='<label>最近期数<input type="number" min="0" max="10000" data-param="periods" value="'+r.periods+'"></label><label>相同位数<input type="number" min="1" max="4" data-param="matches" value="'+r.matches+'"></label>';
  if(id==='manualPairs')fields='<label class="wide">对数列表<input type="text" data-param="pairs" value="'+escapeHtml((r.pairs||[]).join(','))+'" placeholder="例如 05,16,27"></label>';
  return '<article class="v3-rule" data-rule="'+id+'"><div class="v3-rule-top"><label class="v3-toggle"><input type="checkbox" data-enabled '+(r.enabled?'checked':'')+'><span>'+title+'</span></label><small>'+id+'</small></div><p>'+help+'</p><div class="v3-rule-fields">'+fields+'</div></article>';
 }).join('');
}
function renderSets(){
 const root=$('v3Sets');if(!root)return;
 root.innerHTML=sets.map((set,index)=>'<article class="v3-set" data-set-index="'+index+'"><div class="v3-set-head"><input class="v3-set-name" aria-label="方案名称" value="'+escapeHtml(set.name)+'"><button type="button" class="v3-remove" data-remove-set="'+index+'" '+(sets.length===1?'disabled':'')+'>删除</button></div><div class="v3-digits">'+['万位','千位','百位','十位'].map((label,pos)=>'<label>'+label+'<input inputmode="numeric" maxlength="10" data-position="'+pos+'" value="'+escapeHtml(set.digits[pos])+'" placeholder="0–9"></label>').join('')+'</div></article>').join('');
 root.querySelectorAll('[data-remove-set]').forEach(btn=>btn.addEventListener('click',()=>{sets.splice(Number(btn.dataset.removeSet),1);save();renderSets();run()}));
 root.querySelectorAll('.v3-set').forEach(card=>{
  const index=Number(card.dataset.setIndex);
  card.querySelector('.v3-set-name').addEventListener('change',e=>{sets[index].name=e.target.value.trim()||'方案'+(index+1);save()});
  card.querySelectorAll('[data-position]').forEach(input=>input.addEventListener('input',e=>{const clean=e.target.value.replace(/[^0-9]/g,'').split('').filter((c,j,a)=>a.indexOf(c)===j).join('');e.target.value=clean;sets[index].digits[Number(e.target.dataset.position)]=clean;save();setStatus('方案已保存；点击“保存并重新计算”更新筛选结果。',false)}));
 });
}
function readControls(){
 const next=Engine.createDefaultConfig();
 RULES.forEach(([id])=>{
  const card=document.querySelector('.v3-rule[data-rule="'+id+'"]');if(!card)return;
  const r=config.rules[id];next.rules[id].enabled=!!card.querySelector('[data-enabled]').checked;
  card.querySelectorAll('[data-param]').forEach(input=>{
   const key=input.dataset.param;
   if(input.type==='checkbox')r[key]=input.checked;
   else if(key==='excluded'||key==='pairs')r[key]=id==='repeatShapes'?String(input.value||'').split(/[;|，]+/).map(x=>x.trim()).filter(Boolean):splitList(input.value);
   else r[key]=Number(input.value);
  });
  Object.assign(next.rules[id],r);
 });
 if(next.rules.sumRange.min>next.rules.sumRange.max)throw Error('和值最小值不能大于最大值');
 if(next.rules.manualPairs.pairs.some(p=>!/^[0-9]{2}$/.test(p)||p[0]===p[1]))throw Error('对数格式必须为两个不同数字，例如05');
 for(const id of ['oddPatterns','bigPatterns'])if(next.rules[id].excluded.some(p=>!/^[01]{4}$/.test(p)))throw Error('单双／大小模式必须是4位0或1，例如1111');
 return next;
}
function fingerprintRows(rows){
 let hash=2166136261;
 for(let i=0;i<rows.length;i++){const value=String(rows[i]);for(let j=0;j<value.length;j++)hash=Math.imul(hash^value.charCodeAt(j),16777619)}
 return (hash>>>0).toString(16);
}
function readRecordedPairs(){
 const out={};
 try{
  const records=JSON.parse(localStorage.getItem('gszw-strategy789-picks-v1')||'[]');
  if(!Array.isArray(records))return out;
  records.forEach(record=>{
   const index=Number(record&&record.asOfIndex);
   if(!Number.isInteger(index)||index<1||index>=history.length)return;
   if(history[index-1]!==String(record.baseLast||''))return;
   if(record.baseFingerprint&&fingerprintRows(history.slice(0,index))!==record.baseFingerprint)return;
   const pairs=Array.isArray(record.pairs)?record.pairs:[record.pairA,record.pairB].filter(Boolean);
   if(!pairs.length||pairs.length>5||!pairs.every(pair=>typeof pair==='string'&&/^[0-9]{2}$/.test(pair)&&pair[0]!==pair[1]))return;
   out[index]=pairs.slice();
  });
 }catch(_){}
 return out;
}
function refreshRecordedPairs(){
 recordedPairsByIndex=readRecordedPairs();
 const count=Object.keys(recordedPairsByIndex).length;
 const toggle=$('v3BackUseRecordedPairs'),info=$('v3RecordedPairInfo');
 if(toggle){toggle.disabled=count===0;const savedChoice=localStorage.getItem('gszw-v3-use-recorded-pairs');toggle.checked=count>0&&(savedChoice===null||savedChoice==='1')}
 if(info)info.textContent=count?'已验证 '+count+' 期本机开奖前对数存档；回测将按期使用。':'未找到可验证的本机历史对数存档。';
}
function downloadText(filename,content){
 const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download=filename;link.click();URL.revokeObjectURL(url);
}
async function copyText(content){
 if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(content);return}
 const area=document.createElement('textarea');area.value=content;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();
 const ok=document.execCommand('copy');area.remove();if(!ok)throw Error('浏览器未允许复制，请长按文本框手动复制');
}
function renderSetResults(result){
 const root=$('v3SetResults');if(!root)return;
 root.innerHTML=sets.map((set,index)=>{
  const codes=result.kept.filter(row=>row.matchedSets.includes(index)).map(row=>row.code);
  return '<article class="v3-set-result"><div class="v3-set-head"><strong>'+escapeHtml(set.name)+'</strong><span>'+codes.length.toLocaleString('zh-CN')+'注</span></div><textarea id="v3SetNumbers'+index+'" readonly rows="5" spellcheck="false">'+codes.join(' ')+'</textarea><div class="v3-actions"><button type="button" data-copy-set="'+index+'" '+(codes.length?'':'disabled')+'>复制本套</button><button type="button" data-download-set="'+index+'" '+(codes.length?'':'disabled')+'>下载TXT</button></div></article>';
 }).join('');
 root.querySelectorAll('[data-copy-set]').forEach(button=>button.addEventListener('click',async()=>{
  const index=Number(button.dataset.copySet);try{await copyText($('v3SetNumbers'+index).value);setStatus(sets[index].name+'号码已复制。',false)}catch(e){setStatus(e.message,true)}
 }));
 root.querySelectorAll('[data-download-set]').forEach(button=>button.addEventListener('click',()=>{
  const index=Number(button.dataset.downloadSet),newline=String.fromCharCode(10);
  downloadText('观数知微_V3_'+sets[index].name+'.txt',$('v3SetNumbers'+index).value.replace(/ /g,newline)+newline);
 }));
}
function copyAllSets(){
 if(!lastResult)return;
 const newline=String.fromCharCode(10);
 const content=sets.map((set,index)=>{
  const codes=lastResult.kept.filter(row=>row.matchedSets.includes(index)).map(row=>row.code);
  return set.name+'（'+codes.length+'注）'+newline+codes.join(' ');
 }).join(newline+newline);
 copyText(content).then(()=>setStatus('所有方案号码已复制。',false)).catch(error=>setStatus(error.message,true));
}
function setStatus(message,error){const el=$('v3Status');if(el){el.textContent=message;el.dataset.error=error?'1':'0'}}
function run(){
 if(!history.length){setStatus('等待完整历史加载。',true);return}
 try{
  const result=Engine.generate(history,config,sets);lastResult=result;
  const matched=result.kept.filter(row=>row.matchedSets.length);
  $('v3HistoryInfo').textContent='已载入 '+history.length.toLocaleString('zh-CN')+' 期；当前最新 '+history[history.length-1]+'；仅以前置历史训练下一期。';
  $('v3Remaining').textContent=result.keptCount.toLocaleString('zh-CN');
  $('v3Excluded').textContent=result.excludedCount.toLocaleString('zh-CN');
  $('v3Matched').textContent=matched.length.toLocaleString('zh-CN');
  $('v3RuleStats').innerHTML=RULES.map(([id,title])=>'<tr><td>'+title+'</td><td>'+((result.excludedByRule[id]||0).toLocaleString('zh-CN'))+'</td></tr>').join('');
  $('v3SetStats').innerHTML=sets.map((set,index)=>{const count=result.kept.reduce((n,row)=>n+(row.matchedSets.includes(index)?1:0),0);return '<tr><td>'+escapeHtml(set.name)+'</td><td>'+count.toLocaleString('zh-CN')+'</td></tr>'}).join('');
  renderSetResults(result);
  setStatus('计算完成。各规则命中数允许重叠；独立排除数按号码去重统计。',false);
 }catch(e){setStatus(e.message,true)}
}
function renderBacktest(result){
 lastBacktest=result;
 $('v3BackMetrics').innerHTML=[
  ['回测期数',result.periods+'期'],
  ['规则保留真实号',(result.ruleRetentionRate*100).toFixed(2)+'%'],
  ['至少一套命中',result.setHitPeriods+'期'],
  ['未命中期数',result.noHitPeriods+'期'],
  ['最长连续未命中',result.maxNoHitStreak+'期'],
  ['单期最多命中',result.maxSetsHitPerDraw+'套'],
  ['累计命中套数',result.totalSetHits+'套'],
  ['使用存档对数',result.recordedPairPeriods+'期'],
  ['模拟净收益',(result.netProfit>=0?'+':'-')+'¥'+Math.abs(result.netProfit).toFixed(2)]
 ].map(item=>'<div class="v3-stat"><small>'+item[0]+'</small><strong>'+item[1]+'</strong></div>').join('');
 const rows=result.draws.slice(-20).reverse();
 $('v3BackTable').innerHTML='<thead><tr><th>历史序号</th><th>真实号</th><th>规则结果</th><th>命中套数</th><th>说明</th></tr></thead><tbody>'+rows.map(row=>{
  const outcome=row.hitSetIndices.map(i=>sets[i]&&sets[i].name||'方案'+(i+1)).join('、')||(row.missReasons.length?row.missReasons.map(r=>r.label).join('、'):'未覆盖方案');
  const note=(row.pairsUsed&&row.pairsUsed.length?'对数 '+row.pairsUsed.join('/')+'；':'')+outcome;
  return '<tr><td>'+(row.index+1)+'</td><td><b>'+row.actual+'</b></td><td>'+(row.hit?'命中':row.ruleRetained?'未覆盖':'规则排除')+'</td><td>'+row.setsHit+'</td><td>'+escapeHtml(note)+'</td></tr>';
 }).join('')+'</tbody>';
 $('v3BackStatus').textContent='逐期回测完成：第'+(result.startIndex+1)+'条至第'+history.length+'条。每期只使用当期之前的历史。';
 $('v3BackExport').disabled=false;
}
function runBacktest(){
 if(!history.length){setStatus('等待完整历史加载。',true);return}
 let periods,stake,prize;
 try{
  periods=Number($('v3BackPeriods').value);stake=Number($('v3BackStake').value);prize=Number($('v3BackPrize').value);
  if(!Number.isFinite(stake)||stake<0||!Number.isFinite(prize)||prize<0)throw Error('单注金额与模拟返奖必须为非负数字');
 }catch(e){$('v3BackStatus').textContent=e.message;return}
 const button=$('v3RunBacktest');
 const options={periods,stake,prize,pairsByIndex:$('v3BackUseRecordedPairs').checked?recordedPairsByIndex:{}};
 $('v3BackStatus').textContent='正在启动后台回测…';$('v3BackExport').disabled=true;button.disabled=true;
 let worker=null;
 try{if(typeof Worker==='function')worker=new Worker('./v3-backtest-worker.js')}catch(_){}
 if(!worker){
  try{renderBacktest(Engine.backtest(history,config,sets,options))}
  catch(e){$('v3BackStatus').textContent=e.message;$('v3BackExport').disabled=true}
  button.disabled=false;return;
 }
 worker.onmessage=function(event){
  const data=event.data||{};
  if(data.type==='progress'){$('v3BackStatus').textContent='后台回测中：'+data.completed+' / '+data.total+' 期';return}
  if(data.type==='done'){renderBacktest(data.result);worker.terminate();button.disabled=false;return}
  if(data.type==='error'){$('v3BackStatus').textContent=data.message;$('v3BackExport').disabled=true;worker.terminate();button.disabled=false}
 };
 worker.onerror=function(event){$('v3BackStatus').textContent='后台回测发生错误：'+(event.message||'未知错误');worker.terminate();button.disabled=false};
 worker.postMessage({history,config,sets,options});
}
function exportBacktest(){
 if(!lastBacktest)return;
 const payload=JSON.stringify({generatedAt:new Date().toISOString(),config,sets,backtest:lastBacktest},null,2);
 const url=URL.createObjectURL(new Blob([payload],{type:'application/json;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='观数知微_V3_逐期回测_'+lastBacktest.periods+'期.json';a.click();URL.revokeObjectURL(url);
}
function inspect(){
 const input=$('v3InspectCode'),out=$('v3InspectResult');if(!input||!out)return;
 try{
  const result=Engine.evaluateCode(input.value,history,config);
  out.innerHTML=result.kept?'<strong class="kept">未被当前启用规则排除</strong>':'<strong class="excluded">被排除</strong><ul>'+result.reasons.map(r=>'<li><b>'+escapeHtml(r.label)+'</b>：'+escapeHtml(r.detail)+'</li>').join('')+'</ul>';
 }catch(e){out.textContent=e.message}
}
function init(){
 renderRules();renderSets();
 document.querySelectorAll('[data-page="v3lab"]').forEach(button=>button.addEventListener('click',refreshRecordedPairs));
 $('v3AddSet').addEventListener('click',()=>{sets.push({id:String(Date.now()),name:'方案'+(sets.length+1),digits:['','','','']});save();renderSets();run()});
 $('v3Apply').addEventListener('click',()=>{try{config=readControls();save();run();setStatus('规则配置已保存到当前设备。',false)}catch(e){setStatus(e.message,true)}});
 $('v3CopyAll').addEventListener('click',copyAllSets);
 $('v3Reset').addEventListener('click',()=>{config=Engine.createDefaultConfig();save();renderRules();run()});
 $('v3Inspect').addEventListener('click',inspect);
 $('v3RunBacktest').addEventListener('click',runBacktest);
 $('v3BackExport').addEventListener('click',exportBacktest);
 $('v3BackUseRecordedPairs').addEventListener('change',event=>localStorage.setItem('gszw-v3-use-recorded-pairs',event.target.checked?'1':'0'));
 $('v3InspectCode').addEventListener('keydown',e=>{if(e.key==='Enter')inspect()});
 window.addEventListener('p5-history-update',event=>{history=(event.detail&&Array.isArray(event.detail.rows)?event.detail.rows:[]).slice();refreshRecordedPairs();run()});
 if(Array.isArray(window.__GS_HISTORY_INDEX))history=window.__GS_HISTORY_INDEX.map(row=>row.front4);
 if(history.length)run();else setStatus('等待历史索引载入。',false);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();