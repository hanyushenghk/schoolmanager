'use strict';
const familyRoutes=['AI家校圈','网上商城','课后点评','通知','老师评价学生','家长评价老师','投诉与建议'];
let faRoute='',faTab='',faQuery='',faStatus='',faFrom='',faTo='';
const faChoices=xs=>xs.map(x=>[x,x]);
const faToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const faDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?v:v&&!Number.isNaN(new Date(v).getTime())?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(v)):'';
const faOrigin=r=>r._source?'原系统快照':r._demo?'演示数据':'本机记录';
const faMoney=v=>Number.isSafeInteger(v)?fdMoney(v):'未提供';
const faButton=(action,id,label,danger=false)=>`<button type="button" ${danger?'class="danger"':''} data-fa-action="${escapeHTML(action)}" data-id="${escapeHTML(id)}">${escapeHTML(label)}</button>`;
const faText=(name,label,value='',required=true)=>`<label class="field">${escapeHTML(label)}${required?' *':''}<textarea name="${escapeHTML(name)}" rows="4" maxlength="5000" ${required?'required':''}>${escapeHTML(value)}</textarea></label>`;
const faNumber=(name,label,value='',min=0,max=1000000)=>`<label class="field">${escapeHTML(label)} *<input name="${escapeHTML(name)}" type="number" min="${min}" max="${max}" step="1" value="${escapeHTML(value)}" required></label>`;
function faCommit(action,message='已保存到当前浏览器'){
 try{const draft=structuredClone(data);action(draft);if(!save(draft))return false;$('#family-dialog')?.close();renderFamily();toast(message);return true;}catch(e){const target=$('#family-dialog')?.open?$('#family-error'):null;if(target)target.textContent=e.message;else toast(e.message);return false;}
}
function faDialog(title,html,onSubmit,setup,button='保存记录'){
 $('#family-dialog')?.remove();const dialog=document.createElement('dialog');dialog.id='family-dialog';dialog.className='trial-dialog family-dialog';dialog.innerHTML=`<form id="family-form"><div class="dialog-title"><h2>${escapeHTML(title)}</h2><button type="button" data-fa-close aria-label="关闭家校表单">×</button></div>${html}<p id="family-error" role="alert" class="danger"></p><div class="dialog-actions"><button type="button" data-fa-close>关闭</button>${onSubmit?`<button type="submit" class="primary">${escapeHTML(button)}</button>`:''}</div></form>`;document.body.append(dialog);dialog.querySelectorAll('[data-fa-close]').forEach(b=>b.onclick=()=>dialog.close());const form=$('#family-form');form.onsubmit=e=>{e.preventDefault();onSubmit?.(Object.fromEntries(new FormData(form)),form);};setup?.(form);dialog.showModal();
}
function faBind(root){root.querySelectorAll('[data-fa-action]').forEach(b=>b.onclick=()=>faAction(b.dataset.faAction,b.dataset.id));}
function faClear(){faQuery='';faStatus='';faFrom='';faTo='';}
function faTable(headers,rows){
 const invalid=faFrom&&faTo&&faFrom>faTo;const shown=invalid?[]:rows.filter(r=>(!faStatus||r.status===faStatus)&&(!faFrom||r.date&&r.date>=faFrom)&&(!faTo||r.date&&r.date<=faTo)&&(!faQuery||r.cells.join(' ').toLowerCase().includes(faQuery.trim().toLowerCase())));
 $('#family-table').innerHTML=`${invalid?'<p class="danger" role="alert">开始日期不能晚于结束日期。</p>':''}<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${escapeHTML(h)}</th>`).join('')}<th>操作</th></tr></thead><tbody>${shown.map(r=>`<tr>${r.cells.map(c=>`<td>${escapeHTML(c??'')||'—'}</td>`).join('')}<td>${r.actions||'—'}</td></tr>`).join('')||`<tr><td class="empty" colspan="${headers.length+1}">暂无符合条件的记录</td></tr>`}</tbody></table></div><div class="table-footer"><span>显示 ${shown.length} 条 / 共 ${rows.length} 条</span><span>${faTab.startsWith('原系统')?'原系统只读快照':'本机测试 · 自动保存'}</span></div>`;
 $('#family-status').innerHTML='<option value="">全部状态 / 类型</option>'+fdOptions(faChoices([...new Set(rows.map(r=>r.status).filter(Boolean))]),faStatus);$('#family-export').onclick=()=>download(shown.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r.cells[i]]))),faRoute+'-'+faTab+'-记录.json');faBind($('#family-table'));
}
function renderFamily(){
 if(current!==faRoute){faRoute=current;faTab='';faClear();}
 const tabs={'AI家校圈':['本机家校圈','原系统家校圈'],'网上商城':['本机商品','模拟订单','原系统商品'],'课后点评':['本机点评','原系统点评'],'通知':['本机通知','回执登记','原系统通知'],'老师评价学生':['本机老师评价','原系统老师评价'],'家长评价老师':['本机代录评价','原系统家长评价'],'投诉与建议':['本机受理记录','原系统反馈']};if(!tabs[faRoute].includes(faTab))faTab=tabs[faRoute][0];
 const desc={'AI家校圈':'记录班级动态、整理文案并在本机预览。模板辅助不调用 AI 服务。','网上商城':'维护商品和库存，体验本机下单、完成与取消流程。','课后点评':'根据课次记录学员表现和后续建议。','通知':'准备通知、保存收件人名单，并手工登记回执。','老师评价学生':'记录老师对学员的表现评价。','家长评价老师':'代录已收集的家长评价，保留反馈来源。','投诉与建议':'登记反馈、分派经办人并跟踪处理结果。'};
 const primary={'AI家校圈':['post','新增动态'],'网上商城':faTab==='模拟订单'?['order','新增模拟订单']:['product','新增商品'],'课后点评':['comment','新增课后点评'],'通知':faTab==='回执登记'?null:['notice','新增通知'],'老师评价学生':['teacher-review','新增老师评价'],'家长评价老师':['parent-review','代录家长评价'],'投诉与建议':['feedback','登记投诉建议']};const p=faTab.startsWith('原系统')?null:primary[faRoute];
 $('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">FAMILY & SCHOOL</div><h1>${escapeHTML(faRoute)}</h1><p class="muted">${desc[faRoute]}</p></div><div class="fa-header-actions"><button id="family-demo">加载家校演示</button>${p?`<button class="primary" data-fa-action="${p[0]}" data-id="">＋ ${p[1]}</button>`:''}</div></div><p class="fd-note">家校服务本机测试版：动态、点评和通知不会发送给家长，商城不发起支付或配送。家长评价与回执为手工代录；原系统记录单独展示。</p><div class="trial-tabs fa-tabs">${tabs[faRoute].map(t=>`<button data-fa-tab="${t}" class="${faTab===t?'active':''}">${t}</button>`).join('')}</div><section class="card"><div id="family-intro"></div><div class="toolbar family-toolbar"><input id="family-search" aria-label="搜索家校记录" placeholder="搜索标题、学员、老师或内容" value="${escapeHTML(faQuery)}"><select id="family-status" aria-label="家校状态筛选"></select><label>开始日期<input type="date" id="family-from" aria-label="家校开始日期" value="${escapeHTML(faFrom)}"></label><label>结束日期<input type="date" id="family-to" aria-label="家校结束日期" value="${escapeHTML(faTo)}"></label><button id="family-clear">清除筛选</button><button id="family-export">导出当前列表</button></div><div id="family-table"></div></section>`;
 faBind($('#main'));$('#family-demo').onclick=()=>{try{if(save(Family.demoData(data))){renderFamily();toast('已加载家校演示，已有记录保留且不会重复添加');}}catch(e){toast(e.message);}};
 document.querySelectorAll('[data-fa-tab]').forEach(b=>b.onclick=()=>{faTab=b.dataset.faTab;faClear();renderFamily();});$('#family-search').oninput=e=>{faQuery=e.target.value;faPaint();};$('#family-status').onchange=e=>{faStatus=e.target.value;faPaint();};$('#family-from').onchange=e=>{faFrom=e.target.value;faPaint();};$('#family-to').onchange=e=>{faTo=e.target.value;faPaint();};$('#family-clear').onclick=()=>{faClear();renderFamily();};faPaint();
}
function faPaint(){
 $('#family-intro').innerHTML='';const dates=!['本机商品','原系统商品'].includes(faTab);$('#family-from').parentElement.hidden=!dates;$('#family-to').parentElement.hidden=!dates;
 if(faTab.startsWith('原系统'))return faSource();
 if(faRoute==='AI家校圈')return faTable(['标题','作者','内容','状态','更新日期','来源'],data.familyPosts.slice().reverse().map(r=>({date:faDay(r.updatedAt||r.createdAt),status:r.status,cells:[r.title,r.author,r.body,r.status,fdDate(r.updatedAt||r.createdAt),faOrigin(r)],actions:faButton('post-view',r.id,'详情')+(r.status==='草稿'?faButton('post',r.id,'编辑')+faButton('post-show',r.id,'本机展示'):r.status==='已展示'?faButton('post-withdraw',r.id,'撤回',true):'')})));
 if(faRoute==='网上商城')return faShop();
 if(faRoute==='课后点评')return faComments();
 if(faRoute==='通知')return faNotices();
 if(['老师评价学生','家长评价老师'].includes(faRoute))return faReviews();
 if(faRoute==='投诉与建议')return faFeedback();
}
function faSource(){
 const collections={'AI家校圈':'sourceFamilyPosts','网上商城':'sourceShopProducts','课后点评':'sourceLessonComments','通知':'sourceFamilyNotices','老师评价学生':'sourceTeacherReviews','家长评价老师':'sourceParentReviews','投诉与建议':'sourceFeedback'},key=collections[faRoute],rows=data[key]||[];
 const scope={'AI家校圈':'原系统动态管理“全部”筛选结果；本次采集未查到动态。','网上商城':'本次采集包含课程商品、班级商品与物品商品；“起价”保留原文，多校区商品不合并为固定单价。','课后点评':'本次采集为原系统本周课次点评汇总，包含已评 / 应评人数；未迁移逐位学员的点评正文。','老师评价学生':'本次采集范围为原系统 2026 年 12 月查询结果，未覆盖其他月份。'};
 $('#family-intro').innerHTML=`<p class="fa-intro">已采集的原系统只读快照，可查询、筛选和导出。${scope[faRoute]||''}</p>`;
 if(faRoute==='网上商城')return faTable(['商品','类型','售价','限报 / 已报 / 剩余','售卖校区','售卖时间','状态','来源'],rows.map(r=>({status:r.status,cells:[r.name||r.title,r.type||r.category,r.priceText||(Number.isSafeInteger(r.priceCents)?faMoney(r.priceCents)+' 元':r.price||'未提供'),[r.stockLimit??'未提供',r.sold??'未提供',r.stock??'未提供'].join(' / '),r.campusText,[r.availableFrom,r.availableTo].filter(Boolean).join(' 至 '),r.status,faOrigin(r)],actions:faButton('source:'+key,r.id,'详情')})));
 if(faRoute==='通知')return faTable(['时间','标题','老师','班级','校区','确认 / 应收人数','已读人数','来源'],rows.map(r=>({date:faDay(r.date),status:r.status,cells:[r.date,r.title,r.teacher,r.className,r.campus,[r.confirmedCount??'未提供',r.audienceCount??'未提供'].join(' / '),r.readCount??'未提供',faOrigin(r)],actions:faButton('source:'+key,r.id,'详情')})));
 if(faRoute==='课后点评'&&rows.every(r=>r.kind==='lesson'))return faTable(['上课时间','班级 / 课程','教室','上课内容','已评 / 应评','状态','记录类型'],rows.map(r=>({date:faDay(r.date||r.lessonDate),status:r.status,cells:[r.lessonTime||[r.date||r.lessonDate,r.start,r.end].filter(Boolean).join(' '),[r.className,r.courseName].filter(Boolean).join(' / '),r.room,r.lessonContent||r.content||r.body||r.note,[r.evaluatedCount??r.commentedCount??'未提供',r.studentCount??r.expectedCount??'未提供'].join(' / '),r.status,'课次汇总'],actions:faButton('source:'+key,r.id,'详情')})));
 if(faRoute==='课后点评')return faTable(['上课时间','班级 / 课程','教室','记录类型','学员','点评内容','已评 / 应评','状态','来源'],rows.map(r=>({date:faDay(r.date||r.lessonDate),status:r.status,cells:[r.lessonTime||[r.date||r.lessonDate,r.start,r.end].filter(Boolean).join(' '),[r.className,r.courseName].filter(Boolean).join(' / '),r.room,r.kind==='lesson'?'课次汇总':'学员点评',r.studentName,r.content||r.lessonContent||r.body||r.note,[r.evaluatedCount??r.commentedCount??'未提供',r.studentCount??r.expectedCount??'未提供'].join(' / '),r.status,faOrigin(r)],actions:faButton('source:'+key,r.id,'详情')})));

 if(['老师评价学生','家长评价老师'].includes(faRoute))return faTable(['日期','学员','老师','原评分 / 等级','评价内容','来源'],rows.map(r=>({date:faDay(r.date||r.createdAt),status:r.status,cells:[r.date||fdDate(r.createdAt),r.studentName,r.teacher,r.ratingText??r.rating??r.score??'未提供',r.content||r.body||r.comment||r.note,faOrigin(r)],actions:faButton('source:'+key,r.id,'详情')})));
 return faTable(['日期','标题 / 类型','学员 / 对象','老师 / 作者','内容','状态','来源'],rows.map(r=>({date:faDay(r.date||r.createdAt||r.publishedAt),status:r.status||r.type,cells:[r.date||fdDate(r.createdAt||r.publishedAt),r.title||r.type||r.className,r.studentName||r.audience||r.recipient,r.teacher||r.author||r.operator,r.body||r.content||r.comment||r.note,r.status||r.type,faOrigin(r)],actions:faButton('source:'+key,r.id,'详情')})));
}
function faDetails(r){
 const fields={ratingText:'原评分 / 等级',ratingScale:'原评分尺度',resolution:'处理结果',replyContent:'处理回复',contentUnavailableReason:'内容采集说明',sourceNote:'采集说明',lessonTime:'上课时间',lessonContent:'上课内容',room:'教室',start:'开始时间',end:'结束时间',evaluatedCount:'已评人数',commentedCount:'已评人数',studentCount:'应评人数',expectedCount:'应评人数',confirmedCount:'已确认人数',audienceCount:'通知人数',readCount:'已读人数',campus:'校区',campusText:'售卖校区',priceText:'售价说明',stockLimit:'限报数量',sold:'已报数量',availableFrom:'售卖开始',availableTo:'售卖结束',marketingText:'营销活动',title:'标题',name:'名称',body:r.kind==='lesson'?'上课内容':'正文',content:'内容',description:'说明',author:'作者',studentName:'学员',teacher:'老师',className:'班级',date:'日期',category:'分类',priceCents:'价格（元）',totalCents:'金额（元）',stock:'当前库存',quantity:'数量',productName:'商品',status:'状态',score:'评分',rating:'评分',strengths:'表现亮点',suggestion:'建议',comment:'评价内容',feedback:'反馈',parentName:'家长称呼',recorder:'代录人',operator:'经办人',owner:'负责人',type:'类型',note:'备注',reason:'原因',reply:'处理意见',at:'登记时间',homePractice:'家庭练习建议',lessonDate:'上课日期',courseName:'课程',displayedAt:'本机展示时间',mode:'登记方式',createdAt:'创建时间',updatedAt:'更新时间',publishedAt:'本机发布时间',withdrawReason:'撤回原因'};
 return `<dl class="fa-details">${Object.entries(fields).filter(([k])=>r[k]!==undefined&&r[k]!==null).map(([k,label])=>`<dt>${label}</dt><dd>${escapeHTML(k.endsWith('Cents')?faMoney(r[k]):k.endsWith('At')||k==='at'?fdDate(r[k]):r[k])}</dd>`).join('')}</dl>${r._source?`<p class="hint">原系统快照 · 采集日期 ${escapeHTML(r._source.capturedOn||'')}</p>`:''}`;
}
function faPostForm(id=''){
 const r=data.familyPosts.find(x=>x.id===id)||{title:'',body:'',author:''};faDialog(id?'编辑家校动态':'新增家校动态',`${fdInput('title','动态标题','text',r.title)}${fdInput('author','作者','text',r.author)}${faText('body','动态正文',r.body)}<details class="fa-template"><summary>使用文案模板</summary>${fdInput('topic','主题','text','',false)}${faText('highlights','活动亮点','',false)}${faText('nextStep','后续安排','',false)}<button type="button" id="family-template">填入模板文案</button><p class="hint">按填写内容组合固定模板，替换正文前会提示；未调用 AI。</p></details>`,v=>faCommit(d=>Family.savePost(d,{id,title:v.title,body:v.body,author:v.author,status:'草稿'})),form=>{$('#family-template').onclick=()=>{if(form.elements.body.value&&!confirm('用模板文案替换当前正文？'))return;try{form.elements.body.value=Family.templateText({topic:form.elements.topic.value,highlights:form.elements.highlights.value,nextStep:form.elements.nextStep.value});}catch(e){$('#family-error').textContent=e.message;}};});
}
function faShop(){
 if(faTab==='本机商品')return faTable(['商品','分类','售价（元）','可用库存','状态','来源'],data.shopProducts.map(r=>({status:r.status,cells:[r.name,r.category,faMoney(r.priceCents),r.stock,r.status,faOrigin(r)],actions:faButton('product',r.id,'编辑')+(r.status==='上架'?faButton('product-down',r.id,'下架',true):faButton('product-up',r.id,'上架'))})));
 $('#family-intro').innerHTML='<p class="fa-intro">模拟订单占用商品库存，取消时退回库存；完成仅表示本机流程结束，不表示已支付或已配送。不会写入前台收费账。</p>';
 return faTable(['单号','学员','商品','数量','金额（元）','状态','创建时间','来源'],data.shopOrders.slice().reverse().map(r=>({date:faDay(r.createdAt),status:r.status,cells:[r.number,r.studentName,r.productName,r.quantity,faMoney(r.totalCents),r.status,fdDate(r.createdAt),faOrigin(r)],actions:faButton('order-view',r.id,'详情')+(r.status==='待处理'?faButton('order-complete',r.id,'完成模拟')+faButton('order-cancel',r.id,'取消',true):'')})));
}
function faProductForm(id=''){
 const r=data.shopProducts.find(x=>x.id===id)||{name:'',category:'教材',priceCents:0,stock:0,status:'下架',description:''};faDialog(id?'编辑商品':'新增商品',`<div class="trial-form-grid">${fdInput('name','商品名称','text',r.name)}${fdInput('category','商品分类','text',r.category)}${fdInput('price','售价（元）','number',faMoney(r.priceCents))}${faNumber('stock','当前可用库存',r.stock)}${fdSelect('status','商品状态',faChoices(['上架','下架']),r.status)}</div>${faText('description','商品说明',r.description,false)}<p class="hint">库存为当前可售数量，不含已被模拟订单占用的数量。</p>`,v=>faCommit(d=>Family.saveProduct(d,{...v,id})));
}
function faOrderForm(){
 const products=data.shopProducts.filter(p=>p.status==='上架'&&p.stock>0);if(!products.length){toast('暂无可售商品，请先新增上架商品并设置库存');return;}
 faDialog('创建本机模拟订单',`${fdSelect('studentId','学员',data.students.filter(s=>s.status==='在读').map(s=>[s.id,s.name+(s.code?' · '+s.code:'')]))}${fdSelect('productId','商品',products.map(p=>[p.id,`${p.name} · ${faMoney(p.priceCents)} 元 · 库存 ${p.stock}`]))}${faNumber('quantity','购买数量',1,1,10000)}${faText('note','备注','',false)}<p class="fd-note">本操作仅占用本机商品库存，不向家长收费或发货。</p>`,v=>faCommit(d=>Family.createShopOrder(d,v),'模拟订单已创建'));
}
function faComments(){
 const lessons=data.lessons.filter(l=>l.status!=='已取消').slice().sort((a,b)=>b.date.localeCompare(a.date));
 $('#family-intro').innerHTML=`<details class="fa-lesson-summary"><summary>课次点评概况（${lessons.length} 个课次）</summary><p class="hint">按当前课次名单统计，已展示点评计入已评；草稿不计入已评。未来课次结束后才能新增点评。</p><div class="table-wrap"><table><thead><tr><th>上课时间</th><th>课程 / 班级</th><th>教室</th><th>已评 / 应评</th><th>草稿</th><th>操作</th></tr></thead><tbody>${lessons.map(l=>{const members=Family.lessonStudents(data,l.id),comments=data.lessonComments.filter(c=>c.lessonId===l.id);return `<tr><td>${escapeHTML(l.date+' '+l.start+'–'+l.end)}</td><td>${escapeHTML([l.courseName,l.className].filter(Boolean).join(' / '))}</td><td>${escapeHTML(l.room||'—')}</td><td>${comments.filter(c=>c.status==='已展示'&&members.some(m=>m.id===c.studentId)).length} / ${members.length}</td><td>${comments.filter(c=>c.status==='草稿').length}</td><td>${new Date(l.date+'T'+l.end+':00+08:00').getTime()<=Date.now()?faButton('comment-lesson',l.id,'去点评'):'待课次结束'}</td></tr>`;}).join('')||'<tr><td colspan="6">暂无课次</td></tr>'}</tbody></table></div></details>`;faBind($('#family-intro'));
 return faTable(['课次','学员','老师 / 记录人','点评','家庭练习','状态','来源'],data.lessonComments.slice().reverse().map(r=>({date:faDay(data.lessons.find(l=>l.id===r.lessonId)?.date||r.createdAt),status:r.status,cells:[r.lessonLabel||[data.lessons.find(l=>l.id===r.lessonId)?.date,data.lessons.find(l=>l.id===r.lessonId)?.className].filter(Boolean).join(' '),r.studentName,r.author,r.content,r.homePractice,r.status,faOrigin(r)],actions:faButton('comment-view',r.id,'详情')+(r.status==='草稿'?faButton('comment',r.id,'编辑')+faButton('comment-show',r.id,'本机展示'):r.status==='已展示'?faButton('comment-withdraw',r.id,'撤回',true):'')})));
}
function faCommentForm(id='',lessonId=''){
 const r=data.lessonComments.find(x=>x.id===id)||{lessonId,studentId:'',content:'',homePractice:'',author:''},lessons=data.lessons.filter(l=>l.id===r.lessonId||(l.status!=='已取消'&&new Date(l.date+'T'+l.end+':00+08:00').getTime()<=Date.now()));
 if(!lessons.length){toast('暂无已结束课次，请先在教务管理安排课次和学员名单');return;}
 faDialog(id?'编辑课后点评':'新增课后点评',`${fdSelect('lessonId','关联课次',lessons.map(l=>[l.id,[l.date,l.start,l.className,l.teacher].filter(Boolean).join(' · ')]),r.lessonId)}${fdSelect('studentId','点评学员',[],r.studentId)}${fdInput('author','老师 / 记录人','text',r.author)}${faText('content','课堂表现',r.content)}${faText('homePractice','家庭练习建议',r.homePractice,false)}<p class="hint">只可点评课次名单中的学员。本机展示后内容锁定；需要更正时先撤回并新建。</p>`,v=>faCommit(d=>Family.saveLessonComment(d,{...v,id,status:'草稿'})),form=>{
  const update=()=>{const lesson=lessons.find(l=>l.id===form.elements.lessonId.value);const candidates=lesson?Family.lessonStudents(data,lesson.id):[];form.elements.studentId.innerHTML='<option value="">请选择</option>'+fdOptions(candidates.map(s=>[s.id,s.name]),r.studentId);if(!form.elements.author.value&&lesson)form.elements.author.value=lesson.teacher||'';};form.elements.lessonId.onchange=update;update();
 });
}
function faStudentPicker(ids=[]){return `<fieldset class="fa-recipients"><legend>通知收件学员 *</legend><input id="family-recipient-search" type="search" aria-label="筛选通知学员" placeholder="按姓名或学号筛选"><div class="fa-recipient-actions"><button type="button" id="family-select-visible">选中当前显示学员</button><button type="button" id="family-unselect">清空选择</button><span id="family-recipient-count"></span></div><div class="fa-recipient-grid">${data.students.filter(s=>s.status==='在读'||ids.includes(s.id)).map(s=>`<label data-fa-person="${escapeHTML([s.name,s.code].filter(Boolean).join(' ').toLowerCase())}"><input type="checkbox" name="recipient" value="${escapeHTML(s.id)}" ${ids.includes(s.id)?'checked':''}> ${escapeHTML(s.name)} <small>${escapeHTML(s.code||'')}</small></label>`).join('')}</div></fieldset>`;}
function faSetupPicker(form){const count=()=>{$('#family-recipient-count').textContent=`已选 ${form.querySelectorAll('[name="recipient"]:checked').length} 位`;};$('#family-recipient-search').oninput=e=>form.querySelectorAll('[data-fa-person]').forEach(el=>{el.hidden=!el.dataset.faPerson.includes(e.target.value.trim().toLowerCase());});$('#family-select-visible').onclick=()=>{form.querySelectorAll('[data-fa-person]:not([hidden]) input').forEach(el=>{el.checked=true;});count();};$('#family-unselect').onclick=()=>{form.querySelectorAll('[name="recipient"]').forEach(el=>{el.checked=false;});count();};form.querySelectorAll('[name="recipient"]').forEach(el=>el.onchange=count);count();}
function faNotices(){
 if(faTab==='回执登记'){
  $('#family-intro').innerHTML='<p class="fa-intro">回执由工作人员根据已收到的家长反馈手工录入，不表示系统已发送或家长已在线阅读。</p>';
  return faTable(['通知','学员','代录人','备注','录入时间','来源'],data.familyReceipts.slice().reverse().map(r=>({date:faDay(r.at||r.createdAt),status:'已代录',cells:[data.familyNotices.find(n=>n.id===r.noticeId)?.title,r.studentName,r.operator,r.note,fdDate(r.at||r.createdAt),faOrigin(r)],actions:faButton('receipt-view',r.id,'详情')})));
 }
 return faTable(['通知标题','作者','收件人数','已代录回执','状态','更新日期','来源'],data.familyNotices.slice().reverse().map(r=>({date:faDay(r.updatedAt||r.createdAt),status:r.status,cells:[r.title,r.author,(r.studentIds||[]).length,data.familyReceipts.filter(x=>x.noticeId===r.id).length,r.status,fdDate(r.updatedAt||r.createdAt),faOrigin(r)],actions:faButton('notice-view',r.id,'详情')+(r.status==='草稿'?faButton('notice',r.id,'编辑')+faButton('notice-show',r.id,'本机展示'):r.status==='已展示'?faButton('receipt',r.id,'代录回执')+faButton('notice-withdraw',r.id,'撤回',true):'')})));
}
function faNoticeForm(id=''){
 const r=data.familyNotices.find(x=>x.id===id)||{title:'',body:'',author:'',studentIds:[]};faDialog(id?'编辑家校通知':'新增家校通知',`${fdInput('title','通知标题','text',r.title)}${fdInput('author','记录人','text',r.author)}${faText('body','通知正文',r.body)}${faStudentPicker(r.studentIds)}<p class="hint">本机展示时保存收件人快照，之后不会随班级名单自动变化；不发送短信、微信或站外通知。</p>`,(v,form)=>faCommit(d=>Family.saveFamilyNotice(d,{...v,id,status:'草稿',studentIds:[...form.querySelectorAll('[name="recipient"]:checked')].map(e=>e.value)})),faSetupPicker);
}
function faReceiptForm(id){
 const notice=data.familyNotices.find(n=>n.id===id),done=new Set(data.familyReceipts.filter(x=>x.noticeId===id).map(x=>x.studentId));const remaining=(notice.studentIds||[]).filter(sid=>!done.has(sid));if(!remaining.length){toast('该通知的所有收件人均已有手工回执');return;}
 faDialog('手工代录家长回执',`<p class="fd-note">${escapeHTML(notice.title)}</p>${fdSelect('studentId','回执学员',remaining.map(sid=>[sid,data.students.find(s=>s.id===sid)?.name||'历史学员']))}${fdInput('operator','代录人')}${faText('note','反馈说明','',false)}<p class="hint">请根据实际收到的反馈登记，不会代家长发送回复。</p>`,v=>faCommit(d=>Family.recordReceipt(d,{...v,noticeId:id}),'回执已手工登记'));
}
function faReviews(){
 const parent=faRoute==='家长评价老师',rows=parent?data.parentReviews:data.teacherReviews;$('#family-intro').innerHTML=`<p class="fa-intro">${parent?'工作人员代录家长反馈，请填写代录人；本机未接入家长账号或在线评价。':'记录老师对学员的评价。评分为 1 至 5 分，同一学员、老师、日期不重复登记。'}</p>`;
 return faTable(['日期','学员','老师','评分','评价内容',...(parent?['代录人']:[]),'来源'],rows.slice().reverse().map(r=>({date:r.date,status:String(r.rating)+' 分',cells:[r.date,r.studentName,r.teacher,r.rating+' / 5',r.content,...(parent?[r.recorder]:[]),faOrigin(r)],actions:faButton(parent?'parent-review-view':'teacher-review-view',r.id,'详情')})));
}
function faReviewForm(parent){
 const teachers=Family.teacherOptions(data);if(!teachers.length){toast('请先在班级管理或员工名册中登记老师');return;}
 faDialog(parent?'代录家长评价老师':'新增老师评价学生',`<div class="trial-form-grid">${fdSelect('studentId','学员',data.students.map(s=>[s.id,s.name+(s.code?' · '+s.code:'')]))}${fdSelect('teacher','老师',faChoices(teachers))}${fdInput('date','评价日期','date',faToday())}${fdSelect('rating','评分',parent?[[5,'5 分 · 非常满意'],[4,'4 分 · 满意'],[3,'3 分 · 一般'],[2,'2 分 · 需改进'],[1,'1 分 · 较差']]:[[5,'5 分 · 表现优秀'],[4,'4 分 · 表现良好'],[3,'3 分 · 基本达标'],[2,'2 分 · 需加强'],[1,'1 分 · 需重点支持']],'5')}${parent?fdInput('recorder','代录人'):''}</div>${faText('content','评价内容')}<p class="hint">保存后保留原评价，不能直接改写。${parent?'本操作为工作人员代录，不能验证家长身份。':''}</p>`,v=>faCommit(d=>(parent?Family.saveParentReview:Family.saveTeacherReview)(d,v)));
}
function faFeedback(){
 return faTable(['日期','类型','标题','学员','反馈人','经办人','状态','最近更新','来源'],data.familyFeedback.slice().reverse().map(r=>({date:r.date,status:r.status,cells:[r.date,r.type,r.title,r.studentName||'未关联',r.reporter,r.owner,r.status,fdDate(r.updatedAt||r.createdAt),faOrigin(r)],actions:faButton('feedback-view',r.id,'详情 / 跟进记录')+faButton('feedback-follow',r.id,r.status==='已关闭'?'重新处理':'跟进处理')})));
}
function faFeedbackForm(){
 faDialog('登记投诉与建议',`<div class="trial-form-grid">${fdSelect('type','反馈类型',faChoices(['投诉','建议']),'建议')}${fdInput('date','反馈日期','date',faToday())}${fdSelect('studentId','关联学员（选填）',data.students.map(s=>[s.id,s.name]),'',false)}${fdInput('reporter','反馈人称呼')}${fdInput('owner','经办人')}</div>${fdInput('title','反馈标题')}${faText('content','反馈内容')}<p class="hint">本机受理与跟进记录，不会自动向反馈人发送处理通知。</p>`,v=>faCommit(d=>Family.saveFeedback(d,v)));
}
function faFollowForm(id){
 const r=data.familyFeedback.find(x=>x.id===id),next={'待处理':['处理中','已解决'],'处理中':['处理中','已解决'],'已解决':['处理中','已关闭'],'已关闭':['处理中']}[r.status]||[];faDialog('跟进反馈 · '+r.title,`${fdSelect('status','处理后状态',faChoices(next),next[0])}${fdInput('operator','本次经办人','text',r.owner||'')}${faText('content','处理说明')}<p class="hint">每次跟进均保留记录；已关闭的问题可重新进入处理中。</p>`,v=>faCommit(d=>Family.followFeedback(d,id,v)));
}
function faAction(action,id){
 if(action==='comment-lesson')return faCommentForm('',id);if(action==='post')return faPostForm(id);if(action==='product')return faProductForm(id);if(action==='order')return faOrderForm();if(action==='comment')return faCommentForm(id);if(action==='notice')return faNoticeForm(id);if(action==='receipt')return faReceiptForm(id);if(action==='teacher-review')return faReviewForm(false);if(action==='parent-review')return faReviewForm(true);if(action==='feedback')return faFeedbackForm();if(action==='feedback-follow')return faFollowForm(id);
 if(action.startsWith('source:')){const r=(data[action.slice(7)]||[]).find(x=>x.id===id);if(r)return faDialog('原系统只读记录',faDetails(r)+faSourceExtras(r),null);return;}
 if(action.endsWith('-view')){
  const key={'post-view':'familyPosts','order-view':'shopOrders','comment-view':'lessonComments','notice-view':'familyNotices','receipt-view':'familyReceipts','teacher-review-view':'teacherReviews','parent-review-view':'parentReviews','feedback-view':'familyFeedback'}[action],r=data[key]?.find(x=>x.id===id);if(!r)return;
  let extra='';if(action==='notice-view')extra=`<section class="fa-history"><h3>通知收件人（${(r.studentIds||[]).length} 位）</h3><p>${(r.studentIds||[]).map(sid=>escapeHTML(r.studentNames?.find(s=>s.id===sid)?.name||data.students.find(s=>s.id===sid)?.name||'历史学员')).join('、')}</p></section>`;
  if(action==='feedback-view')extra=`<section class="fa-history"><h3>处理记录</h3>${(r.history||[]).map(h=>`<div><b>${escapeHTML(h.to||h.status||h.toStatus||'')}</b> · ${escapeHTML(h.operator)} · ${escapeHTML(fdDate(h.at||h.createdAt))}<p>${escapeHTML(h.content)}</p></div>`).join('')||'<p>暂无跟进记录</p>'}</section>`;
  return faDialog('家校记录详情',faDetails(r)+extra,null);
 }
 if(action==='post-show')return faCommit(d=>Family.setPostStatus(d,id,'已展示'),'动态已在本机展示，未发送给家长');
 if(action==='post-withdraw')return faCommit(d=>Family.setPostStatus(d,id,'已撤回'),'动态已从本机展示中撤回');
 if(action==='comment-show')return faCommit(d=>Family.setLessonCommentStatus(d,id,'已展示'),'点评已在本机展示');
 if(action==='comment-withdraw')return faCommit(d=>Family.setLessonCommentStatus(d,id,'已撤回'),'点评已从本机展示中撤回');
 if(action==='notice-show')return faCommit(d=>Family.setNoticeStatus(d,id,'已展示'),'通知已在本机展示，未向家长发送');
 if(action==='notice-withdraw')return faCommit(d=>Family.setNoticeStatus(d,id,'已撤回'),'通知已从本机展示中撤回');
 if(action==='product-up'||action==='product-down'){const r=data.shopProducts.find(x=>x.id===id);return faCommit(d=>Family.saveProduct(d,{...r,price:faMoney(r.priceCents),status:action==='product-up'?'上架':'下架'}));}
 if(action==='order-complete'||action==='order-cancel')return faDialog(action==='order-complete'?'完成本机模拟订单':'取消本机模拟订单',`${faText('reason',action==='order-complete'?'完成说明':'取消原因')}<p class="hint">${action==='order-cancel'?'取消后数量将退回商品可用库存，历史订单保留。':'仅结束本机测试流程，不表示已支付或已发货。'}</p>`,v=>faCommit(d=>Family.setShopOrderStatus(d,id,action==='order-complete'?'已完成':'已取消',v.reason)));
}

function faSourceExtras(r){
 let html='';if(Array.isArray(r.ratings)&&r.ratings.length)html+=`<section class="fa-history"><h3>原系统评价项目</h3>${r.ratings.map(x=>`<div>${escapeHTML(x.name||x.label||x.dimension||'评价项')}：${escapeHTML(x.value??x.rating??x.score??'未提供')}</div>`).join('')}</section>`;
 const history=r.history||r.replies||r.followups;if(Array.isArray(history)&&history.length)html+=`<section class="fa-history"><h3>原系统处理记录</h3>${history.map(h=>`<div><b>${escapeHTML(h.status||'')}</b> ${escapeHTML(h.operator||h.author||h.teacher||'')} ${escapeHTML(h.date||fdDate(h.at||h.createdAt))}<p>${escapeHTML(h.content||h.reply||h.note||'')}</p></div>`).join('')}</section>`;return html;
}
