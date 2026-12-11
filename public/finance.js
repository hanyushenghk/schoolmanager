'use strict';
const financeRoutes=['经贝管家','收支流水','数据维护','发票管理','财务安全管理'];
let fiRoute='',fiTab='',fiQuery='',fiStatus='',fiFrom='',fiTo='';
const fiToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const fiDay=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?value:value&&!Number.isNaN(new Date(value).getTime())?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(value)):'';
const fiDirection=value=>({income:'收入',expense:'支出'})[value]||value;
const fiChoices=xs=>xs.map(x=>[x,x]);
const fiOrigin=r=>r._source?'原系统快照':r._demo?'演示数据':'本机记录';
const fiButton=(action,id,label,danger=false)=>`<button type="button" ${danger?'class="danger"':''} data-fi-action="${escapeHTML(action)}" data-id="${escapeHTML(id)}">${escapeHTML(label)}</button>`;
const fiText=(key,label,value='',required=true)=>`<label class="field">${escapeHTML(label)}${required?' *':''}<textarea name="${escapeHTML(key)}" rows="3" maxlength="1000" ${required?'required':''}>${escapeHTML(value)}</textarea></label>`;
const fiMoney=cents=>Number.isSafeInteger(cents)?fdMoney(cents):'未提供';
function fiCommit(action,message='已保存到当前浏览器'){
 try{const draft=structuredClone(data);action(draft);if(!save(draft))return false;$('#finance-dialog')?.close();renderFinance();toast(message);return true;}
 catch(error){const el=$('#finance-dialog')?.open?$('#finance-error'):null;if(el)el.textContent=error.message;else toast(error.message);return false;}
}
function fiDialog(title,html,submit,setup,buttonText='保存记录'){
 $('#finance-dialog')?.remove();const dialog=document.createElement('dialog');dialog.id='finance-dialog';dialog.className='trial-dialog finance-dialog';
 dialog.innerHTML=`<form id="finance-form"><div class="dialog-title"><h2>${escapeHTML(title)}</h2><button type="button" data-fi-close aria-label="关闭财务表单">×</button></div>${html}<p id="finance-error" class="danger" role="alert"></p><div class="dialog-actions"><button type="button" data-fi-close>关闭</button>${submit?`<button type="submit" class="primary">${escapeHTML(buttonText)}</button>`:''}</div></form>`;
 document.body.append(dialog);dialog.querySelectorAll('[data-fi-close]').forEach(b=>b.onclick=()=>dialog.close());const form=$('#finance-form');form.onsubmit=e=>{e.preventDefault();submit?.(Object.fromEntries(new FormData(form)),form);};setup?.(form);dialog.showModal();
}
function fiBind(root){root.querySelectorAll('[data-fi-action]').forEach(b=>b.onclick=()=>fiAction(b.dataset.fiAction,b.dataset.id));}
function fiClearFilters(){fiQuery='';fiStatus='';fiFrom='';fiTo='';}
function fiTable(headers,rows){
 const dates=fiFrom&&fiTo&&fiFrom>fiTo;const visible=dates?[]:rows.filter(r=>(!fiStatus||r.status===fiStatus)&&(!fiFrom||r.date&&r.date>=fiFrom)&&(!fiTo||r.date&&r.date<=fiTo)&&(!fiQuery||r.cells.join(' ').toLowerCase().includes(fiQuery.trim().toLowerCase())));
 $('#finance-table').innerHTML=`${dates?'<p class="danger" role="alert">开始日期不能晚于结束日期。</p>':''}<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${escapeHTML(h)}</th>`).join('')}<th>操作</th></tr></thead><tbody>${visible.map(r=>`<tr>${r.cells.map(c=>`<td>${escapeHTML(c??'')||'—'}</td>`).join('')}<td>${r.actions||'—'}</td></tr>`).join('')||`<tr><td colspan="${headers.length+1}" class="empty">暂无符合条件的记录</td></tr>`}</tbody></table></div><div class="table-footer"><span>显示 ${visible.length} 条 / 共 ${rows.length} 条</span><span>金额单位：元</span></div>`;
 fiBind($('#finance-table'));$('#finance-export').onclick=()=>download(visible.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r.cells[i]]))),fiRoute+'-'+fiTab+'-记录.json');
 $('#finance-status').innerHTML='<option value="">全部状态 / 类型</option>'+fdOptions(fiChoices([...new Set(rows.map(r=>r.status).filter(Boolean))]),fiStatus);
 if($('#finance-summary')&&visible.some(r=>Number.isSafeInteger(r.cents))){const income=visible.filter(r=>r.cents>0).reduce((n,r)=>n+r.cents,0),expense=-visible.filter(r=>r.cents<0).reduce((n,r)=>n+r.cents,0);$('#finance-summary').textContent=`当前筛选：收入 ${fiMoney(income)} 元 · 支出 ${fiMoney(expense)} 元 · 净额 ${fiMoney(income-expense)} 元`;}else if($('#finance-summary'))$('#finance-summary').textContent='';
}
function renderFinance(){
 if(current!==fiRoute){fiRoute=current;fiTab='';fiClearFilters();}
 const tabs={'经贝管家':['财务概览','员工名册','原系统人员'],'收支流水':['本机收支','原系统历史'],'数据维护':['账户设置','商户管理','原系统账户','完整性检查','操作记录'],'发票管理':['本机号段库存','领用记录','原系统号段','本机发票登记'],'财务安全管理':['月结管理','原系统期间']};if(!(tabs[fiRoute]||[]).includes(fiTab))fiTab=tabs[fiRoute][0];
 const info={'经贝管家':'本机财务概览与员工基础名册。原系统经贝服务未接入。','收支流水':'联动前台收费与退费，登记其他收支，保留撤销记录。','数据维护':'维护本机收支账户与商户资料，核对记录并导出备份。','发票管理':'维护发票号段库存、领用记录，并关联订单登记发票信息。','财务安全管理':'锁定已结月份，解锁时保留经办人和原因。'};
 const primary={'经贝管家':['employee','新增员工'],'收支流水':['entry','登记收支'],'发票管理':['invoice','新增发票登记'],'财务安全管理':['lock','锁定月份']};const p=fiTab.startsWith('原系统')?null:fiRoute==='发票管理'?fiTab==='本机号段库存'?['range','新增号段']:fiTab==='领用记录'?['allocate','领用号码']:fiTab==='本机发票登记'?['invoice','新增发票登记']:null:fiRoute==='数据维护'&&fiTab==='账户设置'?['account','新增账户']:fiRoute==='数据维护'&&fiTab==='商户管理'?['merchant','新增商户']:primary[fiRoute];
 $('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">FINANCE & PEOPLE</div><h1>${escapeHTML(fiRoute)}</h1><p class="muted">${info[fiRoute]}</p></div><div class="fi-header-actions">${fiRoute==='经贝管家'?'<button id="finance-demo">加载财务演示</button>':''}${p?`<button class="primary" data-fi-action="${p[0]}" data-id="">＋ ${p[1]}</button>`:''}</div></div><p class="fd-note">本机测试记账，不发起支付、退款或税务开票。原系统历史单独展示，不计入本机收支。员工名册只保存基础岗位信息，不代表账号权限或工资发放。</p><div class="trial-tabs fi-tabs">${tabs[fiRoute].map(t=>`<button data-fi-tab="${t}" class="${fiTab===t?'active':''}">${t}</button>`).join('')}</div><div id="finance-overview"></div><section class="card"><div id="finance-intro"></div><div class="toolbar finance-toolbar"><input id="finance-search" aria-label="搜索财务人事记录" placeholder="搜索单号、摘要、姓名或分类" value="${escapeHTML(fiQuery)}"><select id="finance-status" aria-label="财务状态筛选"><option value="">全部状态 / 类型</option></select><label>开始日期<input id="finance-from" type="date" aria-label="财务开始日期" value="${escapeHTML(fiFrom)}"></label><label>结束日期<input id="finance-to" type="date" aria-label="财务结束日期" value="${escapeHTML(fiTo)}"></label><button id="finance-clear">清除筛选</button><button id="finance-export">导出当前列表</button></div><div id="finance-summary" class="academic-summary"></div><div id="finance-table"></div></section>`;
 fiBind($('#main'));document.querySelectorAll('[data-fi-tab]').forEach(b=>b.onclick=()=>{fiTab=b.dataset.fiTab;fiClearFilters();renderFinance();});$('#finance-search').oninput=e=>{fiQuery=e.target.value;fiPaint();};$('#finance-status').onchange=e=>{fiStatus=e.target.value;fiPaint();};$('#finance-from').onchange=e=>{fiFrom=e.target.value;fiPaint();};$('#finance-to').onchange=e=>{fiTo=e.target.value;fiPaint();};$('#finance-clear').onclick=()=>{fiClearFilters();renderFinance();};
 if($('#finance-demo'))$('#finance-demo').onclick=()=>{try{if(save(Finance.demoData(data))){renderFinance();toast('财务演示已加载；保留已有记录，不会重复添加');}}catch(error){toast(error.message);}};
 fiPaint();
}
function fiPaint(){
 $('#finance-intro').innerHTML='';$('#finance-overview').innerHTML='';
 const hasDate=!['员工名册','原系统人员','本机号段库存','原系统期间','账户设置','商户管理','原系统账户','完整性检查'].includes(fiTab);$('#finance-from').parentElement.hidden=!hasDate;$('#finance-to').parentElement.hidden=!hasDate;
 if(fiRoute==='经贝管家'&&fiTab==='财务概览'){
  const summary=Finance.summary(data);$('#finance-overview').innerHTML=`<div class="stats fi-stats">${[['累计本机收入',fiMoney(summary.incomeCents),'元'],['累计本机支出',fiMoney(summary.expenseCents),'元'],['本机收支净额',fiMoney(summary.netCents),'元'],['本机收支笔数',summary.count,'笔']].map(([label,value,unit])=>`<div class="card"><div class="stat-head">${label}</div><div class="number">${escapeHTML(value)}<small>${unit}</small></div><p class="hint">包括明确标记的演示记录</p></div>`).join('')}</div>`;
  $('#finance-intro').innerHTML='<div class="section-head"><h2>本机收支分类汇总</h2><span class="hint">本机全量记录，前台课程结转不计入现金收支</span></div>';
  const groups=new Map();for(const r of Finance.cashFlows(data)){const key=r.category+'|'+r.direction;const g=groups.get(key)||{category:r.category,direction:r.direction,cents:0,count:0};g.cents+=r.cents;g.count++;groups.set(key,g);}$('#finance-from').parentElement.hidden=true;$('#finance-to').parentElement.hidden=true;
  return fiTable(['分类','方向','笔数','合计金额'],[...groups.values()].map(g=>({status:g.direction,cents:g.cents,cells:[g.category,g.direction,g.count,fiMoney(Math.abs(g.cents))]})));
 }
 if(fiRoute==='经贝管家'&&['员工名册','原系统人员'].includes(fiTab)){
  const source=fiTab==='原系统人员',list=source?data.sourceStaff:data.employees;$('#finance-intro').innerHTML=`<p class="fi-intro">${source?'原系统可读取的人员快照，仅用于核对。':'本机员工名册与原系统人员分开维护；在职状态不授予或撤销访问权限。'}</p>`;
  return fiTable(['姓名','工号','部门 / 岗位',source?'校区':'入职日期','状态','来源'],list.map(e=>({status:e.status,cells:[e.name,e.code,[e.department,e.role].filter(Boolean).join(' / '),source?e.campus:e.joinedOn,e.status,fiOrigin(e)],actions:source?fiButton('source-staff',e.id,'查看'):fiButton('employee',e.id,'编辑')})));
 }
 if(fiRoute==='收支流水'){
  if(fiTab==='原系统历史'){ $('#finance-intro').innerHTML='<p class="fi-intro">原系统流水快照为只读记录，保留原单号和金额；不并入本机账，不从此处撤销原系统交易。</p>';return fiTable(['日期','原单号','学员','类型','项目 / 摘要','收入','支出','方式 / 账户','经办人','来源'],data.sourceFinanceRecords.map(r=>({date:fiDay(r.date),status:fiDirection(r.direction)||r.type,cents:Number.isSafeInteger(r.incomeCents)&&Number.isSafeInteger(r.expenseCents)?r.incomeCents-r.expenseCents:undefined,cells:[r.date,r.number||r.receiptNumber,r.studentName,fiDirection(r.direction)||r.type,[r.project,r.category,r.summary||r.note].filter(Boolean).join(' / '),Number.isSafeInteger(r.incomeCents)?fiMoney(r.incomeCents):fiDirection(r.direction)==='收入'?fiMoney(r.amountCents):'—',Number.isSafeInteger(r.expenseCents)?fiMoney(r.expenseCents):fiDirection(r.direction)==='支出'?fiMoney(r.amountCents):'—',r.account||r.method,r.operator,fiOrigin(r)],actions:fiButton('source-flow',r.id,'详情')})));}
  const reversed=new Set(data.financeEntries.filter(r=>r.reversalOf).map(r=>r.reversalOf));
  return fiTable(['日期','单号 / 关联订单','方向','金额','分类','账户 / 方式','经办人','摘要','来源'],Finance.cashFlows(data).map(r=>({date:r.date,status:r.direction,cents:r.cents,cells:[r.date,r.number||r.orderNumber||data.orders.find(o=>o.id===r.orderId)?.number||'FI-'+r.id.slice(0,8),r.direction,fiMoney(r.amountCents),r.category,r.account,r.operator,r.summary+(r.reversalOf?'（撤销分录）':reversed.has(r.id)?'（已撤销，保留原始记录）':''),r._demo?'演示数据':r.origin],actions:fiButton('flow-view',r.id,'详情')+(r.origin==='手工'&&!r.reversalOf&&!reversed.has(r.id)?fiButton('entry-reverse',r.id,'撤销',true):'')})));
 }
 if(fiRoute==='发票管理')return fiInvoices();
 if(fiRoute==='财务安全管理')return fiLocks();
 if(fiRoute==='数据维护')return fiMaintenance();
}
function fiDetails(row){
 const fields={date:'日期',number:'单号',receiptNumber:'收据号',invoiceNumber:'发票号',direction:'方向',amountCents:'金额',incomeCents:'收入',expenseCents:'支出',cents:'变动',balanceCents:'余额',category:'分类',account:'账户',method:'方式',operator:'经办人',summary:'摘要',status:'状态',type:'类型',title:'抬头',name:'姓名',role:'岗位',department:'部门',campus:'校区',code:'编号',studentName:'学员',createdAt:'创建时间',updatedAt:'更新时间',note:'备注',reason:'原因',nature:'账户性质',scope:'适用范围',joinedOn:'入职日期',startNumber:'起始号码',endNumber:'结束号码',quantity:'号码数量',startDate:'开始日期',endDate:'结束日期',month:'月份',used:'已用数量',usage:'适用范围',studentCode:'学号',project:'项目',party:'客户',staff:'人员',internalNote:'内部备注',feeLocked:'收费锁定',paymentLocked:'收费锁定',consumptionLocked:'课消锁定',operatedAt:'操作时间',voidDate:'作废日期',voidReason:'作废原因',voidOperator:'作废经办人'};
 return `<dl class="fi-details">${Object.entries(fields).filter(([key])=>row[key]!==undefined&&row[key]!==null).map(([key,label])=>`<dt>${label}</dt><dd>${escapeHTML(key.endsWith('Cents')||key==='cents'?fiMoney(row[key])+' 元':key.endsWith('At')?fdDate(row[key]):key==='direction'?fiDirection(row[key]):typeof row[key]==='boolean'?(row[key]?'是':'否'):row[key])}</dd>`).join('')}</dl>${row._source?`<p class="hint">来源：${escapeHTML(row._source.system||'原系统')} · 采集日期 ${escapeHTML(row._source.capturedOn||'')}</p>`:''}`;
}
function fiAction(action,id){
 if(action==='entry')return fiEntryForm();
 if(action==='employee')return fiEmployeeForm(id);
 if(action==='invoice')return fiInvoiceForm(id);
 if(action==='lock')return fiLockForm();
 if(action==='account')return fiAccountForm(id);
 if(action==='merchant')return fiMerchantForm(id);
 if(action==='range')return fiRangeForm(id);
 if(action==='allocate')return fiAllocateForm(id);
 if(action==='allocation-void')return fiDialog('作废已领用号码',`${fdInput('date','作废日期','date',fiToday())}${fdInput('operator','经办人')}${fiText('reason','作废原因')}<p class="hint">作废号码保留在领用记录中，不会重新分配。</p>`,v=>fiCommit(d=>Finance.voidInvoiceAllocation(d,id,v)));
 if(action==='flow-view'){const r=Finance.cashFlows(data).find(x=>x.id===id);if(r)return fiDialog('本机收支详情',fiDetails(r),null);return;}
 if(action.startsWith('source-')){const key={'source-flow':'sourceFinanceRecords','source-invoice':'sourceInvoices','source-staff':'sourceStaff','source-account':'sourceFinanceAccounts','source-range':'sourceInvoiceRanges','source-period':'sourceFinancePeriods'}[action],r=data[key]?.find(x=>x.id===id);if(r)return fiDialog('原系统只读记录',fiDetails(r),null);return;}
 if(action==='entry-reverse'){const r=data.financeEntries.find(x=>x.id===id);return fiDialog('撤销手工收支',`<p class="fd-note">${escapeHTML(r.summary)} · ${escapeHTML(r.direction)} ${fiMoney(r.amountCents)} 元。保存后追加相反方向的分录，原记录保留。</p><div class="trial-form-grid">${fdInput('date','撤销日期','date',fiToday())}${fdInput('operator','经办人')}</div>${fiText('reason','撤销原因')}`,v=>fiCommit(d=>Finance.reverseEntry(d,id,v),'已登记撤销分录'));}
 if(action==='invoice-void')return fiDialog('作废本机发票登记',`<p class="fd-note">仅更新本机登记状态，不会作废税务平台上的真实发票。</p>${fdInput('date','作废日期','date',fiToday())}${fdInput('operator','经办人')}${fiText('reason','作废原因')}`,v=>fiCommit(d=>Finance.voidInvoice(d,id,v)));
 if(action==='unlock')return fiDialog('解锁已结月份',`${fdInput('operator','经办人')}${fiText('reason','解锁原因')}<p class="hint">解锁后，该月份可继续记账；本次操作会留存记录。</p>`,v=>fiCommit(d=>Finance.unlockPeriod(d,id,v)));
 if(action==='invoice-view'){const r=data.invoices.find(x=>x.id===id);if(r)return fiDialog('发票登记详情',fiDetails(r),null);}
}
function fiEntryForm(){
 const accounts=(data.financeAccounts||[]).filter(a=>a.status==='启用');
 if(!accounts.length){toast('请先到数据维护新增并启用收支账户');return;}
 fiDialog('登记本机收支',`<div class="trial-form-grid">${fdInput('date','记账日期','date',fiToday())}${fdSelect('direction','收支方向',fiChoices(['收入','支出']),'收入')}${fdInput('amount','金额（元）','number')}${fdInput('category','分类（如教材费、场地费）')}${fdSelect('accountId','收支账户',accounts.map(a=>[a.id,[a.name,a.type,a.campus].filter(Boolean).join(' · ')]),accounts.filter(a=>a.isDefault).length===1?accounts.find(a=>a.isDefault).id:'')}${fdInput('operator','经办人')}</div>${fiText('summary','摘要')}<p class="hint">前台收款、退费已自动显示，请勿重复登记。收支记录不能直接改写，录错时可登记撤销分录。</p>`,v=>fiCommit(d=>Finance.addEntry(d,v)));
}
function fiEmployeeForm(id=''){
 const e=data.employees.find(x=>x.id===id)||{code:'',name:'',role:'',department:'',status:'在职',joinedOn:''};
 fiDialog(id?'编辑本机员工':'新增本机员工',`<div class="trial-form-grid">${fdInput('name','姓名','text',e.name)}${fdInput('code','工号','text',e.code)}${fdInput('role','岗位','text',e.role)}${fdInput('department','部门','text',e.department)}${fdSelect('status','在职状态',fiChoices(['在职','离职']),e.status)}${fdInput('joinedOn','入职日期','date',e.joinedOn||'',false)}</div><p class="hint">本机基础名册；不创建登录账号，不管理工资、银行或身份证信息。</p>`,v=>{if(fiCommit(d=>Finance.saveEmployee(d,{...v,id}))){fiTab='员工名册';fiClearFilters();renderFinance();}});
}
function fiInvoices(){
 if(fiTab==='本机号段库存'){
  $('#finance-intro').innerHTML='<p class="fi-intro">登记本机发票号码库存；领用和作废均保留痕迹，号码不重复使用。这些操作不申请税务号码，也不生成税务发票。</p>';
  return fiTable(['号段名称','起始号码','结束号码','库存总数','已领用 / 作废','剩余','状态','来源'],(data.invoiceRanges||[]).map(r=>{const used=(data.invoiceAllocations||[]).filter(a=>a.rangeId===r.id).length;return {status:r.status,cells:[r.name,r.start,r.end,r.count,used,r.count-used,r.status,fiOrigin(r)],actions:fiButton('range',r.id,'编辑')+(r.status==='启用'&&used<r.count?fiButton('allocate',r.id,'领用'):'')};}));
 }
 if(fiTab==='领用记录'){
  $('#finance-intro').innerHTML='<p class="fi-intro">作废号码继续占用库存，不会恢复为可领用。领用登记与订单发票登记分别记录，便于核对。</p>';
  return fiTable(['领用日期','号段','号码','领用人','用途','状态','作废原因','来源'],(data.invoiceAllocations||[]).slice().reverse().map(r=>({date:r.date,status:r.status,cells:[r.date,(data.invoiceRanges||[]).find(x=>x.id===r.rangeId)?.name,r.number,r.person,r.purpose,r.status,r.voidReason,fiOrigin(r)],actions:r.status==='已领用'?fiButton('allocation-void',r.id,'作废号码',true):''})));
 }
 if(fiTab==='原系统号段'){
  $('#finance-intro').innerHTML='<p class="fi-intro">原系统发票库存号段为只读快照，与本机库存独立；不代表已经开出的发票。</p>';
  return fiTable(['录入日期','起始号码','结束号码','数量','已用数量','录入人','备注'],(data.sourceInvoiceRanges||[]).map(r=>({date:fiDay(r.date),status:'只读快照',cells:[r.date,r.startNumber||r.start,r.endNumber||r.end,r.quantity??r.count,r.used,r.operator,r.note],actions:fiButton('source-range',r.id,'详情')})));
 }
 $('#finance-intro').innerHTML='<p class="fi-intro">草稿和已登记发票合计不能超过订单净实收。先到前台创建订单并登记收款，再关联发票；“已登记”不表示本系统已开出税务发票。</p>';
 return fiTable(['日期','发票号码','抬头','订单 / 学员','金额','状态','经办人','来源'],data.invoices.slice().reverse().map(r=>({date:r.date,status:r.status,cells:[r.date,r.number||'尚未填写',r.title,[data.orders.find(o=>o.id===r.orderId)?.number,r.studentName].filter(Boolean).join(' / '),fiMoney(r.amountCents),r.status,r.operator,fiOrigin(r)],actions:fiButton('invoice-view',r.id,'详情')+(r.status==='草稿'?fiButton('invoice',r.id,'编辑 / 登记'):'')+(r.status!=='作废'?fiButton('invoice-void',r.id,'作废',true):'')})));
}
function fiInvoiceForm(id=''){
 const r=data.invoices.find(x=>x.id===id)||{orderId:'',title:'',number:'',amountCents:0,date:fiToday(),status:'草稿',operator:'',note:''};
 const orders=data.orders.filter(o=>Finance.invoiceAvailable(data,o.id,id)>0||o.id===r.orderId);
 if(!orders.length){toast('暂无可登记发票的订单，请先在收费中登记收款');return;}
 fiDialog(id?'编辑本机发票登记':'新增本机发票登记',`${fdSelect('orderId','关联订单',orders.map(o=>[o.id,`${o.number} · ${o.studentName}`]),r.orderId)}<p id="finance-invoice-available" class="fd-note"></p><div class="trial-form-grid">${fdInput('title','发票抬头','text',r.title)}${fdInput('number','发票号码（登记时必填）','text',r.number,false)}${fdInput('amount','登记金额（元）','number',r.amountCents?fiMoney(r.amountCents):'')}${fdInput('date','登记日期','date',r.date)}${fdSelect('status','保存状态',fiChoices(['草稿','已登记']),r.status)}${fdInput('operator','经办人','text',r.operator)}</div>${fiText('note','备注',r.note||'',false)}<p class="hint">请根据实际纸面或外部平台发票填写。如使用本机库存内的号码，请先完成号码领用。此操作仅保存本机登记记录。</p>`,v=>fiCommit(d=>Finance.saveInvoice(d,{...v,id})),form=>{
  const update=()=>{const oid=form.elements.orderId.value;$('#finance-invoice-available').textContent=oid?`订单净实收 ${fiMoney(Finance.netReceived(data,oid))} 元 · 可登记 ${fiMoney(Finance.invoiceAvailable(data,oid,id))} 元`:'请选择已收款订单';form.elements.number.required=form.elements.status.value==='已登记';};form.elements.orderId.onchange=update;form.elements.status.onchange=update;update();
 });
}
function fiLocks(){
 if(fiTab==='原系统期间'){
  $('#finance-intro').innerHTML='<p class="fi-intro">原系统期间及锁定状态为只读快照，保留原始起止日期，不自动锁定本机数据。当前本机月结按自然月执行；自动课消扣费尚未接入。</p>';
  return fiTable(['期间','开始日期','结束日期','收费锁','课消锁','来源'],(data.sourceFinancePeriods||[]).map(r=>({status:'只读快照',cells:[r.month||r.name,r.startDate,r.endDate,(r.feeLocked??r.paymentLocked)===true?'已锁定':(r.feeLocked??r.paymentLocked)===false?'未锁定':r.feeLock||'未提供',r.consumptionLocked===true?'已锁定':r.consumptionLocked===false?'未锁定':r.consumptionLock||'未提供',fiOrigin(r)]})));
 }
 $('#finance-intro').innerHTML='<div class="fi-intro"><h2>本机月结控制</h2><p>锁定月份后，禁止新增该月收支、撤销分录和发票登记，并限制该月前台收费、退费及结转。解锁需填写原因。</p><p class="hint">这是当前浏览器的业务操作限制；不提供登录验证、员工权限或防篡改保护。自动课消扣费尚未接入。</p></div>';
 return fiTable(['月份','状态','结账经办人','结账原因','结账时间','解锁原因','解锁时间'],data.financeLocks.slice().reverse().map(r=>({date:r.month+'-01',status:r.status,cells:[r.month,r.status,r.operator,r.reason,fdDate(r.createdAt),r.unlockReason,fdDate(r.unlockedAt)],actions:r.status==='已结账'?fiButton('unlock',r.id,'解锁'):'—'})));
}
function fiLockForm(){fiDialog('锁定财务月份',`<div class="trial-form-grid">${fdInput('month','结账月份','month',fiToday().slice(0,7))}${fdInput('operator','经办人')}</div>${fiText('reason','结账说明')}<p class="hint">锁定后禁止在该月份新增相关财务记录。请先核对收支流水并导出备份。</p>`,v=>fiCommit(d=>Finance.closePeriod(d,v),'该月份已锁定'));}
function fiMaintenance(){
 if(fiTab==='账户设置'){
  $('#finance-intro').innerHTML='<p class="fi-intro">维护本机记账账户。余额只汇总关联此账户的手工收支，不包含前台收费、原系统余额或银行余额。已有流水的账户可停用，历史记录保留。</p>';
  return fiTable(['账户名称','账户类型','性质','校区 / 范围','手工收支净额','默认','状态'],(data.financeAccounts||[]).map(r=>({status:r.status,cells:[r.name,r.type,r.nature,[r.campus,r.scope].filter(Boolean).join(' / '),fiMoney(Finance.accountBalance(data,r.id)),r.isDefault?'是':'否',r.status],actions:fiButton('account',r.id,'编辑')})));
 }
 if(fiTab==='商户管理'){
  $('#finance-intro').innerHTML='<p class="fi-intro">保存本机商户资料，便于核对经营主体。不提交支付平台开户申请，也不启用线上收款。</p>';
  return fiTable(['商户名称','商户编号','状态','备注'],(data.financeMerchants||[]).map(r=>({status:r.status,cells:[r.name,r.code,r.status,r.note],actions:fiButton('merchant',r.id,'编辑')})));
 }
 if(fiTab==='原系统账户'){
  $('#finance-intro').innerHTML='<p class="fi-intro">原系统账户及采集时的余额快照为只读记录，与本机账户独立。原余额不等于本机可用现金。</p>';
  return fiTable(['账户名称','类型','性质','校区','适用范围','原系统余额快照','默认','状态'],(data.sourceFinanceAccounts||[]).map(r=>({status:r.status,cells:[r.name,r.type,r.nature,r.campus,r.scope||r.usage,fiMoney(r.balanceCents),typeof r.isDefault==='boolean'?(r.isDefault?'是':'否'):'未提供',r.status],actions:fiButton('source-account',r.id,'详情')})));
 }
 if(fiTab==='操作记录'){
  $('#finance-intro').innerHTML='<p class="fi-intro">记录本机手工收支、发票、员工名册和月结变更。前台收费与退费的原始交易明细可在收支流水查看。</p>';
  return fiTable(['操作时间','操作','经办人','说明'],data.financeAudit.slice().reverse().map(r=>({date:fiDay(r.at),status:r.action,cells:[fdDate(r.at),r.action,r.operator,r.detail]})));
 }
 const issues=Finance.integrity(data),errors=issues.filter(i=>i.level==='error').length,warnings=issues.filter(i=>i.level==='warning').length;
 $('#finance-overview').innerHTML=`<section class="card fi-maintenance"><div><h2>数据核对与备份</h2><p class="muted">检查金额、关联订单、撤销分录和发票额度，保留原始记录供核对。</p><p class="fi-check-result">${issues.length?`发现 ${errors} 项错误、${warnings} 项提醒，请核对下面的记录。`:'当前检查未发现异常。'}</p></div><div class="fi-header-actions"><button id="finance-check">重新检查</button><button class="primary" id="finance-backup">导出本机完整备份</button></div></section>`;
 $('#finance-backup').onclick=()=>download(data,'schoolmanager-backup-'+fiToday()+'.json');$('#finance-check').onclick=()=>{fiClearFilters();renderFinance();toast('已重新核对当前浏览器数据');};
 $('#finance-intro').innerHTML='<p class="fi-intro">备份包含当前浏览器所有已保存业务数据；检查不会自动删除或改写历史交易。原系统历史快照不参与本机订单核销。</p>';
 return fiTable(['级别','检查结果'],issues.map(r=>({status:r.level==='error'?'错误':'提醒',cells:[r.level==='error'?'错误':'提醒',r.message]})));
}

function fiAccountForm(id=''){
 const a=(data.financeAccounts||[]).find(x=>x.id===id)||{name:'',type:'现金',nature:'自有',campus:'指南针测试校区',scope:'全校',status:'启用',isDefault:false,note:''};
 fiDialog(id?'编辑本机账户':'新增本机账户',`<div class="trial-form-grid">${fdInput('name','账户名称','text',a.name)}${fdSelect('type','账户类型',fiChoices(['现金','银行卡','微信','支付宝','虚拟货币','应收应付','其他']),a.type)}${fdInput('nature','账户性质','text',a.nature||'')}${fdInput('campus','校区','text',a.campus||'')}${fdInput('scope','适用范围','text',a.scope||'')}${fdSelect('status','状态',fiChoices(['启用','停用']),a.status)}${fdSelect('isDefault','设为默认收支账户',[['true','是'],['false','否']],String(a.isDefault))}</div>${fiText('note','备注',a.note||'',false)}<p class="hint">余额通过收支流水计算，不在账户资料中直接修改。</p>`,v=>fiCommit(d=>Finance.saveAccount(d,{...v,id,isDefault:v.isDefault==='true'})));
}
function fiMerchantForm(id=''){
 const m=(data.financeMerchants||[]).find(x=>x.id===id)||{name:'',code:'',status:'启用',note:''};
 fiDialog(id?'编辑商户资料':'新增商户资料',`<div class="trial-form-grid">${fdInput('name','商户名称','text',m.name)}${fdInput('code','商户编号（选填）','text',m.code,false)}${fdSelect('status','状态',fiChoices(['启用','停用']),m.status)}</div>${fiText('note','备注',m.note||'',false)}<p class="hint">此操作仅保存资料，不申请或开通第三方支付商户。</p>`,v=>fiCommit(d=>Finance.saveMerchant(d,{...v,id})));
}

function fiRangeForm(id=''){
 const r=(data.invoiceRanges||[]).find(x=>x.id===id)||{name:'',start:'',end:'',status:'启用',note:''};const used=(data.invoiceAllocations||[]).some(a=>a.rangeId===id);
 fiDialog(id?'编辑发票号段':'新增发票号段',`<div class="trial-form-grid">${fdInput('name','号段名称','text',r.name)}${fdSelect('status','状态',fiChoices(['启用','停用']),r.status)}${fdInput('start','起始号码','text',r.start)}${fdInput('end','结束号码','text',r.end)}</div>${fiText('note','备注',r.note||'',false)}<p class="hint">起止号码只使用数字且位数一致，保留前导零。有领用记录后不能修改起止号码。</p>`,v=>fiCommit(d=>Finance.saveInvoiceRange(d,{...v,id})),form=>{if(used){form.elements.start.readOnly=true;form.elements.end.readOnly=true;}});
}
function fiAllocateForm(id=''){
 const ranges=(data.invoiceRanges||[]).filter(r=>r.status==='启用'&&(data.invoiceAllocations||[]).filter(a=>a.rangeId===r.id).length<r.count);
 if(!ranges.length){toast('暂无可领用号码，请先新增启用的发票号段');return;}
 fiDialog('登记发票号码领用',`${fdSelect('rangeId','发票号段',ranges.map(r=>[r.id,r.name+' · '+r.start+' 至 '+r.end]),id)}<div class="trial-form-grid">${fdInput('number','领用号码（留空自动分配）','text','',false)}${fdInput('date','领用日期','date',fiToday())}${fdInput('person','领用人')}</div>${fiText('purpose','领用用途')}<p class="hint">保存后号码不能重复领用；登记有误时可作废号码并保留记录。</p>`,v=>fiCommit(d=>Finance.allocateInvoiceNumber(d,v),'已保存号码领用记录'));
}
