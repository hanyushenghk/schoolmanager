'use strict';
const $ = s => document.querySelector(s);
const escapeHTML = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const schema = {
 students:{title:'学员信息管理',label:'学员',fields:[['name','姓名'],['code','学号'],['phone','联系方式'],['course','就读课程'],['status','学员状态',['在读','停课','结业']],['campus','校区']]},
 leads:{title:'意向学员管理',label:'意向客户',fields:[['name','姓名'],['phone','联系方式'],['source','招生来源'],['owner','责任人'],['status','跟进状态',['待跟进','沟通中','已转化','无意向']]]},
 courses:{title:'课程管理',label:'课程',fields:[['name','课程名称'],['subject','科目'],['price','单价（元）','number'],['unit','计费单位',['课时','小时','期']],['status','状态',['启用','停用']]]},
 classes:{title:'班级管理',label:'班级',fields:[['name','班级名称'],['course','课程名称'],['teacher','任课老师'],['room','教室'],['status','状态',['未开班','开课中','已结业']]]}
};
const seed = {
 students:[{id:'s1',name:'示例学员 A',code:'DEMO001',phone:'测试联系信息',course:'示例英语启蒙',status:'在读'},{id:'s2',name:'示例学员 B',code:'DEMO002',phone:'测试联系信息',course:'示例数学思维',status:'在读'},{id:'s3',name:'示例学员 C',code:'DEMO003',phone:'测试联系信息',course:'示例美术',status:'停课'}],
 leads:[{id:'l1',name:'示例客户 A',phone:'测试联系信息',source:'线上咨询',owner:'示例顾问',status:'待跟进'},{id:'l2',name:'示例客户 B',phone:'测试联系信息',source:'朋友推荐',owner:'示例顾问',status:'沟通中'}],
 courses:[{id:'c1',name:'示例英语启蒙',subject:'英语',price:'150',unit:'课时',status:'启用'},{id:'c2',name:'示例数学思维',subject:'数学',price:'180',unit:'课时',status:'启用'},{id:'c3',name:'示例美术',subject:'美术',price:'2400',unit:'期',status:'启用'}],
 classes:[{id:'b1',name:'示例英语周末班',course:'示例英语启蒙',teacher:'示例老师 A',room:'101',status:'开课中'},{id:'b2',name:'示例数学提高班',course:'示例数学思维',teacher:'示例老师 B',room:'102',status:'未开班'}]
};
const storageKey='schoolmanager-preview-v1';
let data=structuredClone(seed),current='',editing=null,modules={},query='',statusFilter='';
seed.trials=[];
data.trials=[];
try {const saved=JSON.parse(localStorage.getItem(storageKey));if(saved&&Object.keys(schema).every(k=>Array.isArray(saved[k])))data={...saved,trials:Array.isArray(saved.trials)?saved.trials:[]};}catch{}
for(const key of [...FrontDesk.collections,...Academic.collections,...Teaching.collections,...Finance.collections,...Family.collections,...Reports.collections])seed[key]=[];
data=Reports.migrate(Family.migrate(Finance.migrate(Teaching.migrate(Academic.migrate(FrontDesk.migrate(data))))));
let storageSnapshot=null;try{storageSnapshot=localStorage.getItem(storageKey);}catch{}
function save(next){try{if(localStorage.getItem(storageKey)!==storageSnapshot){toast('其他标签页已修改数据，请刷新本页后重试');return false;}const serialized=JSON.stringify(next);localStorage.setItem(storageKey,serialized);storageSnapshot=serialized;data=next;return true;}catch{toast('无法保存：浏览器存储不可用或空间不足');return false;}}
let toastTimer;
function toast(text){$('#toast').textContent=text;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',3200);}
function navigate(name){fdTab='';fdSearch='';current=Object.keys(schema).find(k=>schema[k].title===name)||name;query='';statusFilter='';render();if(name==='新学员报名'){current='students';render();openEditor();}}
function renderNav(){const nav=$('#nav');nav.replaceChildren();for(const [module,names] of Object.entries(modules)){const group=document.createElement('details');group.open=module==='前台业务';const summary=document.createElement('summary');summary.textContent=module;group.append(summary);for(const name of names){const button=document.createElement('button');button.textContent=name;button.dataset.name=name;if(!Object.values(schema).some(s=>s.title===name)&&name!=='新学员报名'&&name!=='试听管理'&&!frontdeskRoutes.includes(name)&&!academicRoutes.includes(name)&&!teachingRoutes.includes(name)&&!financeRoutes.includes(name)&&!familyRoutes.includes(name)&&!reportRoutes.includes(name)){const small=document.createElement('small');small.textContent='待开发';button.append(small);}button.onclick=()=>navigate(name);group.append(button);}nav.append(group);}}
function hasImportedData(){return Array.isArray(data.sourceImports)&&data.sourceImports.length>0;}
function renderDataScope(){$('#data-scope').textContent=(hasImportedData()?'已包含原系统导入记录及本机测试记录；':'使用虚构示例数据；')+'修改仅保存在此浏览器，不会同步到原系统或其他设备。';}
function render(){renderDataScope();document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.name===(schema[current]?.title||current)));$('#home').classList.toggle('active',!current);$('#breadcrumb').textContent=current?('业务管理 / '+(schema[current]?.title||current)):'工作台 / 概览';if(!current)return dashboard();if(current==='试听管理')return renderTrials();if(frontdeskRoutes.includes(current))return renderFrontdesk();if(academicRoutes.includes(schema[current]?.title||current))return renderAcademic();if(teachingRoutes.includes(current))return renderTeaching();if(financeRoutes.includes(current))return renderFinance();if(familyRoutes.includes(current))return renderFamily();if(reportRoutes.includes(current))return renderReports();if(schema[current])return tableView();$('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">FUNCTION PREVIEW</div><h1>${escapeHTML(current)}</h1><p class="muted">原系统功能目录</p></div><span class="tag pending">尚未实现</span></div><div class="card empty"><div class="symbol">◇</div><h2>此功能正在等待开发</h2><p>此入口用于核对原系统功能范围。当前测试版尚不支持本功能的业务操作，也未迁移相关数据。</p><button id="back">返回工作台</button></div>`;$('#back').onclick=()=>navigate('');}
function dashboard(){const entries=Object.entries(schema);$('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">SCHOOL OPERATIONS</div><h1>校务工作台</h1><p class="muted">从日常管理开始，让每一步井然有序。</p></div><button class="primary" id="new-student">＋ 新增学员</button></div><div class="stats">${entries.map(([k,s],i)=>`<div class="card"><div class="stat-head"><span>${s.label}记录</span><span class="stat-icon">${['♙','◇','▤','▦'][i]}</span></div><div class="number">${data[k].length}<small style="font-size:12px;color:#9aa5b5;margin-left:8px">条</small></div><p class="hint">当前浏览器记录总数</p></div>`).join('')}</div><div class="grid"><section class="card"><div class="section-head"><h2>快捷工作区</h2><span class="hint">前台、教务、教学、财务、家校服务与报表</span></div><div class="quick-grid"><button class="quick" data-route="收费报表"><span class="symbol">▥</span><span><b>收费报表</b><small>核对收款、退款与净收款</small></span></button><button class="quick" data-route="试听管理"><span class="symbol">◷</span><span><b>试听管理</b><small>安排试听、到课与转化统计</small></span></button>${entries.map(([k,s],i)=>`<button class="quick" data-route="${k}"><span class="symbol">${['♙','◇','▤','▦'][i]}</span><span><b>${s.title}</b><small>查看、搜索与维护${s.label}</small></span></button>`).join('')}</div></section><section class="card"><div class="section-head"><h2>学员一览</h2><span class="hint">最近添加</span></div>${data.students.slice(-4).reverse().map(s=>`<div class="activity"><span>${escapeHTML(s.name)}<small class="muted" style="display:block">${escapeHTML(s.course)}</small></span><span class="tag">${escapeHTML(s.status)}</span></div>`).join('')||'<p class="muted">暂无学员</p>'}</section></div><section class="card status-panel"><div class="section-head"><h2>本次测试范围</h2><span class="tag">交互预览</span></div><p>可测试：前台、教务、教学、财务与家校服务，包括排课点名、测评批改、收支登记、家校通知、课后点评、评价反馈、商城模拟订单和经营报表。刷新后保留本机修改。</p><p>${hasImportedData()?`已导入 ${data.sourceImports.length} 批原系统记录；以上统计包含导入记录、示例记录及本机新增记录。`:'当前使用虚构示例数据。'}</p><p class="muted">尚未接入：原系统实时同步、账号与权限、云端共享、在线支付、消息发送、自动课消扣费及其他原系统功能。</p><div class="support-actions"><button id="backup">导出本机数据</button><button id="reset" class="danger">恢复示例数据</button></div></section>`;$('#new-student').onclick=()=>{current='students';render();openEditor();};document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>{current=b.dataset.route;render();});$('#backup').onclick=()=>download(data,'schoolmanager-test-backup.json');$('#reset').onclick=()=>{if(confirm('清除当前浏览器中的导入记录和所有修改，并恢复示例数据？建议先导出本机数据；此操作无法撤销。')&&save(structuredClone(seed))){render();toast('已恢复示例数据');}};}
function tableView(){const s=schema[current];const options=[...new Set([...s.fields.find(f=>f[0]==='status')[2],...data[current].map(r=>r.status).filter(Boolean)])];$('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">SCHOOL MANAGEMENT</div><h1>${s.title}</h1><p class="muted">管理当前浏览器中的${s.label}记录</p></div><button class="primary" id="add">＋ 新增${s.label}</button></div><section class="card"><div class="toolbar"><input id="search" aria-label="搜索记录" placeholder="输入姓名、名称或其他关键词搜索" value="${escapeHTML(query)}"><select id="status-filter" aria-label="筛选状态"><option value="">全部状态</option>${options.map(o=>`<option ${o===statusFilter?'selected':''}>${escapeHTML(o)}</option>`).join('')}</select><button id="export">导出当前列表</button></div><div class="table-wrap"><table><thead><tr>${s.fields.map(f=>`<th>${f[1]}</th>`).join('')}<th>操作</th></tr></thead><tbody id="rows"></tbody></table></div><div class="table-footer"><span id="count"></span><span>本机数据 · 自动保存</span></div></section>`;$('#search').oninput=e=>{query=e.target.value;renderRows();};$('#status-filter').onchange=e=>{statusFilter=e.target.value;renderRows();};$('#add').onclick=()=>openEditor();$('#export').onclick=()=>download(filtered(),current+'-test.json');renderRows();}
function filtered(){return data[current].filter(r=>(!statusFilter||r.status===statusFilter)&&schema[current].fields.some(([key])=>String(r[key]||'').toLowerCase().includes(query.trim().toLowerCase())));}
function renderRows(){const s=schema[current],rows=filtered();$('#rows').innerHTML=rows.map(r=>`<tr>${s.fields.map(([key])=>`<td>${key==='status'?`<span class="tag">${escapeHTML(r[key])}</span>`:escapeHTML(r[key])||'—'}</td>`).join('')}<td><button data-edit="${escapeHTML(r.id)}">编辑</button><button class="danger" data-delete="${escapeHTML(r.id)}">删除</button></td></tr>`).join('')||`<tr><td colspan="${s.fields.length+1}" class="empty">没有匹配记录，请调整筛选或新增记录。</td></tr>`;$('#count').textContent=`显示 ${rows.length} 条 / 共 ${data[current].length} 条`;document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor(b.dataset.edit));document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{const record=data[current].find(r=>r.id===b.dataset.delete);if(FrontDesk.linked(data,current,record.id)||Academic.linked(data,current,record.id)||Teaching.linked(data,current,record.id)||Finance.linked(data,current,record.id)||Family.linked(data,current,record.id)){toast('该记录已有业务关联，不能删除；可改为停课或停用');return;}if(confirm('删除测试记录「'+record.name+'」？')){const next=structuredClone(data);next[current]=next[current].filter(r=>r.id!==record.id);if(save(next)){renderRows();toast('已删除测试记录');}}});}
const recordDateFields = {
 students: [['registeredOn','报名日期']],
 leads: [['createdOn','录入日期'],['convertedOn','转化日期']]
};

function displayRecordDate(value) {
 if (typeof value !== 'string') return '';
 if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
 if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return '';
 if (!/([+-]\d{2}:?\d{2}|Z)$/i.test(value)) return value.slice(0,10);
 const instant = Date.parse(value);
 return Number.isFinite(instant)
  ? new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(instant)
  : '';
}

function addRecordDates(kind, record) {
 const fields = recordDateFields[kind];
 if (!fields) return;
 const fact = record && data.reportRecordFacts.findLast(f => f.kind === kind && f.recordId === record.id);
 const form = $('#record-form');
 for (const [key, label] of fields) {
  const field = document.createElement('label');
  field.className = 'field';
  field.textContent = label;
  const input = document.createElement('input');
  input.type = 'date';
  input.name = key;
  const importedDate = displayRecordDate(fact?.[key]);
  const initial = record ? displayRecordDate(record[key] || fact?.[key]) : key === 'convertedOn' ? '' : Academic.today();
  input.value = initial;
  input.defaultValue = input.value;
  field.append(input);
  if (importedDate) {
   const hint = document.createElement('small');
   hint.className = 'hint';
   hint.textContent = '清空后沿用原系统日期 ' + importedDate;
   field.append(hint);
  }
  $('#fields').append(field);
 }
 if (kind !== 'leads') return;
 const converted = status => ['已转化','转化成功'].includes(status);
 const status = form.elements.namedItem('status');
 const date = form.elements.namedItem('convertedOn');
 function updateConversion() {
  const marked = converted(status.value);
  const newConversion = marked && !converted(record?.status) && !date.defaultValue;
  date.disabled = !marked && !date.defaultValue;
  date.required = newConversion;
  if (date.disabled) date.value = '';
  else if (newConversion && !date.value) date.value = Academic.today();
 }
 status.onchange = updateConversion;
 updateConversion();
}

function openEditor(id) {
 editing=id||null;
 const s=schema[current],record=data[current].find(row=>row.id===id),r=record||{};
 $('#editor-title').textContent=(id?'编辑':'新增')+s.label;
 $('#form-error').textContent='';
 $('#fields').innerHTML=s.fields.map(([key,label,type])=>`<label class="field">${label}${key==='name'?' *':''}${Array.isArray(type)?`<select name="${key}">${(id&&!type.includes(r[key])?[r[key]??'',...type]:type).map(o=>`<option value="${escapeHTML(o)}" ${String(r[key]??'')===String(o)?'selected':''}>${escapeHTML(o)||'未提供'}</option>`).join('')}</select>`:`<input name="${key}" ${key==='name'?'required':''} maxlength="120" type="${type==='number'?'number':'text'}" ${type==='number'?'min="0" step="0.01"':''} value="${escapeHTML(r[key])}">`}</label>`).join('');
 addRecordDates(current,record);
 if(current==='students'&&id){
  const campus=$('#record-form').elements.namedItem('campus');
  campus.disabled=true;
  campus.title='请通过转校管理变更校区';
 }
 $('#editor').showModal();
}

$('#record-form').onsubmit=e=>{
 e.preventDefault();
 const record=Object.fromEntries(new FormData(e.target));
 for(const key in record) record[key]=record[key].trim();
 for (const [key] of recordDateFields[current] || []) {
  const field = e.target.elements.namedItem(key);
  if (editing && field.value === field.defaultValue || !editing && !field.value) delete record[key];
 }
 if(!record.name){$('#form-error').textContent='请输入名称。';return;}
 if(current==='students'&&record.code&&data.students.some(r=>r.code===record.code&&r.id!==editing)){
  $('#form-error').textContent='学号已存在，请使用其他学号。';
  return;
 }
 record.id=editing||crypto.randomUUID();
 const next=structuredClone(data);
 if(editing) next[current]=next[current].map(r=>r.id===editing?{...r,...record}:r);
 else next[current].push(record);
 if(save(next)){$('#editor').close();render();toast('已保存到当前浏览器');}
};
function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已导出测试数据');}
$('#close').onclick=$('#cancel').onclick=()=>$('#editor').close();$('#home').onclick=()=>navigate('');$('.brand').onclick=e=>{e.preventDefault();navigate('');};
fetch('modules.json').then(r=>{if(!r.ok)throw Error('菜单加载失败');return r.json();}).then(m=>{modules=m;renderNav();}).catch(()=>toast('功能菜单加载失败，请刷新页面'));render();
