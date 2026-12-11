'use strict';
let trialTab='manage';
let trialFilters={q:'',course:'',attendance:'',result:'',from:'',to:''};
const trialOptions=(values,selected='')=>values.map(v=>{const [value,label]=Array.isArray(v)?v:[v,v];return `<option value="${escapeHTML(value)}" ${value===selected?'selected':''}>${escapeHTML(label)}</option>`;}).join('');
function renderTrials(){
 const courses=[...new Map(data.trials.map(r=>[r.courseId||r.course,r.course])).entries()];
 $('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">TRIAL LESSONS</div><h1>试听管理</h1><p class="muted">从安排试听到到课跟进，记录每一次学习体验。</p></div><button class="primary" id="trial-add">＋ 安排试听</button></div><div class="trial-tabs" role="tablist" aria-label="试听视图">${[['manage','试听管理'],['detail','试听明细'],['conversion','试听转化率']].map(([key,label])=>`<button role="tab" aria-selected="${trialTab===key}" class="${trialTab===key?'active':''}" data-trial-tab="${key}">${label}</button>`).join('')}</div><section class="card"><div class="trial-filters"><label class="field">搜索<input id="trial-search" placeholder="姓名、电话、课程或责任人" value="${escapeHTML(trialFilters.q)}"></label><label class="field">课程<select id="trial-course"><option value="">全部课程</option>${trialOptions(courses,trialFilters.course)}</select></label><label class="field">到课状态<select id="trial-attendance"><option value="">全部状态</option>${trialOptions(TrialModel.attendance,trialFilters.attendance)}</select></label><label class="field">试听结果<select id="trial-result"><option value="">全部结果</option>${trialOptions(TrialModel.results,trialFilters.result)}</select></label><label class="field">试听日期从<input id="trial-from" type="date" value="${escapeHTML(trialFilters.from)}"></label><label class="field">试听日期至<input id="trial-to" type="date" value="${escapeHTML(trialFilters.to)}"></label></div><div class="toolbar"><button id="trial-reset">重置筛选</button><button id="trial-export">导出筛选明细 JSON</button><span class="hint">按试听日期筛选 · 当前浏览器数据</span></div><p id="trial-filter-error" role="alert" class="danger"></p><div id="trial-summary" class="trial-summary"></div><div class="table-wrap" id="trial-table"></div><p id="trial-footnote" class="hint" style="margin-top:18px"></p></section>`;
 $('#trial-add').onclick=()=>openTrialEditor();
 document.querySelectorAll('[data-trial-tab]').forEach(b=>b.onclick=()=>{trialTab=b.dataset.trialTab;renderTrials();});
 for(const key of ['q','course','attendance','result','from','to']) {const input=$('#trial-'+(key==='q'?'search':key));input.oninput=()=>{trialFilters[key]=input.value;renderTrialRows();};}
 $('#trial-reset').onclick=()=>{trialFilters={q:'',course:'',attendance:'',result:'',from:'',to:''};renderTrials();};
 $('#trial-export').onclick=()=>{if(!validTrialRange())return;download(TrialModel.filter(data.trials,trialFilters),'trial-lessons.json');};
 renderTrialRows();
}
function validTrialRange(){const invalid=trialFilters.from&&trialFilters.to&&trialFilters.from>trialFilters.to;$('#trial-filter-error').textContent=invalid?'开始日期不能晚于结束日期。':'';return !invalid;}
function renderTrialRows(){
 const valid=validTrialRange(), rows=valid?TrialModel.filter(data.trials,trialFilters):[];
 const attended=rows.filter(r=>r.attendance==='已到课').length;
 $('#trial-summary').innerHTML=`<span>安排 <b>${rows.length}</b> 次</span><span>已到课 <b>${attended}</b> 次</span><span>待试听 <b>${rows.filter(r=>r.attendance==='待试听').length}</b> 次</span><span>已取消 <b>${rows.filter(r=>r.attendance==='已取消').length}</b> 次</span>`;
 let headers=[],body='';
 if(trialTab==='manage'){
  headers=['学员姓名','联系方式','试听课程','主责任人','招生来源','安排次数','已到课次数','已取消次数','最近试听日期','试听结果'];
  body=TrialModel.aggregate(rows).map(g=>`<tr>${[g.name,g.phone,g.course,g.owner,g.source,g.total,g.attended,g.cancelled,g.latest,g.converted?'转化成功':'未转化'].map(v=>`<td>${escapeHTML(v)||'—'}</td>`).join('')}</tr>`).join('');
  $('#trial-footnote').textContent='按学员与课程汇总当前筛选记录；同名学员按关联身份或姓名与联系方式区分。编辑、到课登记请进入「试听明细」。';
 }else if(trialTab==='conversion'){
  headers=['试听课程','安排人数','到课人数','转化人数','到课转化率'];
  body=TrialModel.conversion(rows).map(g=>`<tr>${[g.course,g.people,g.attended,g.converted,g.rate].map(v=>`<td>${escapeHTML(v)}</td>`).join('')}</tr>`).join('');
  $('#trial-footnote').textContent='按当前筛选统计；同一课程内学员去重，排除已取消记录。到课转化率 = 转化成功人数 ÷ 已到课人数；未到课时显示 —。转化结果仅作跟进记录，不自动办理报名或收费。';
 }else{
  headers=['学员姓名','联系方式','试听方式','课程 / 班级','试听日期','时间','校区 / 教室','任课老师','主责任人','到课状态','试听结果','备注','操作'];
  body=[...rows].sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start)).map(r=>`<tr>${[r.name,r.phone,r.type,r.course+(r.className?' / '+r.className:''),r.date,r.start+'–'+r.end,r.campus+(r.room?' / '+r.room:''),r.teacher,r.owner,r.attendance,r.result,r.notes].map(v=>`<td>${escapeHTML(v)||'—'}</td>`).join('')}<td>${r.attendance==='待试听'?`<button data-trial-arrive="${escapeHTML(r.id)}">登记到课</button>`:''}<button data-trial-edit="${escapeHTML(r.id)}">编辑</button><button class="danger" data-trial-delete="${escapeHTML(r.id)}">删除</button></td></tr>`).join('');
  $('#trial-footnote').textContent='每一行对应一次试听安排。可通过编辑记录未到课、取消或转化结果；取消不计入转化统计。';
 }
 $('#trial-table').innerHTML=`<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body||`<tr><td colspan="${headers.length}" class="empty">${data.trials.length?'没有符合条件的试听记录。':'还没有试听安排，点击「安排试听」开始。'}</td></tr>`}</tbody></table>`;
 document.querySelectorAll('[data-trial-edit]').forEach(b=>b.onclick=()=>openTrialEditor(b.dataset.trialEdit));
 document.querySelectorAll('[data-trial-arrive]').forEach(b=>b.onclick=()=>{const next=structuredClone(data);const row=next.trials.find(r=>r.id===b.dataset.trialArrive);row.attendance='已到课';row.updatedAt=new Date().toISOString();if(save(next)){renderTrialRows();toast('已登记到课');}});
 document.querySelectorAll('[data-trial-delete]').forEach(b=>b.onclick=()=>{const row=data.trials.find(r=>r.id===b.dataset.trialDelete);if(confirm(`删除「${row.name}」在 ${row.date} 的试听记录？`)){const next=structuredClone(data);next.trials=next.trials.filter(r=>r.id!==row.id);if(save(next)){renderTrials();toast('试听记录已删除');}}});
}
function openTrialEditor(id){
 const original=data.trials.find(r=>r.id===id);
 const r=original||{name:'',phone:'',personId:'',type:'跟班试听',courseId:'',classId:'',date:'',start:'',end:'',attendance:'待试听',result:'未转化',campus:'指南针测试校区'};
 $('#trial-editor')?.remove();const dialog=document.createElement('dialog');dialog.id='trial-editor';dialog.className='trial-dialog';document.body.append(dialog);
 const people=[...data.students.map(p=>['students:'+p.id,p.name+'（学员）']),...data.leads.map(p=>['leads:'+p.id,p.name+'（意向客户）'])];
 if(r.personId&&!people.some(([key])=>key===r.personId))people.push([r.personId,r.name+'（原记录已删除）']);
 const courseOptions=data.courses.filter(c=>c.status!=='停用'||c.id===r.courseId).map(c=>[c.id,c.name]);
 if(r.courseId&&!courseOptions.some(([key])=>key===r.courseId))courseOptions.push([r.courseId,r.course+'（原记录已删除）']);
 const field=(name,label,type='text',required=false)=>`<label class="field">${label}${required?' *':''}<input name="${name}" type="${type}" ${required?'required':''} maxlength="${name==='notes'?1000:120}" value="${escapeHTML(r[name])}"></label>`;
 dialog.innerHTML=`<form id="trial-form"><div class="dialog-title"><h2>${id?'编辑':'安排'}试听</h2><button type="button" data-trial-close aria-label="关闭试听表单">×</button></div><div class="trial-form-grid"><label class="field">关联学员 / 意向客户<select name="personId"><option value="">手动填写新客户</option>${trialOptions(people,r.personId)}</select></label><label class="field">试听方式<select name="type">${trialOptions(['跟班试听','单独试听'],r.type)}</select></label>${field('name','学员姓名','text',true)}${field('phone','联系方式')}<label class="field">试听课程 *<select name="courseId" required><option value="">请选择课程</option>${trialOptions(courseOptions,r.courseId)}</select></label><label class="field">试听班级<select name="classId"></select></label>${field('date','试听日期','date',true)}${field('start','开始时间','time',true)}${field('end','结束时间','time',true)}${field('teacher','任课老师')}${field('room','教室')}${field('campus','试听校区','text',true)}${field('owner','主责任人')}${field('source','招生来源')}<label class="field">到课状态<select name="attendance">${trialOptions(TrialModel.attendance,r.attendance)}</select></label><label class="field">试听结果<select name="result">${trialOptions(TrialModel.results,r.result)}</select></label></div>${field('notes','备注')}<p class="hint">跟班试听关联现有班级，但不会修改原班级课表。转化成功仅记录跟进结果，不自动报名或收费。</p><p id="trial-error" role="alert" class="danger"></p><div class="dialog-actions"><button type="button" data-trial-close>取消</button><button class="primary" type="submit">保存试听</button></div></form>`;
 const form=$('#trial-form'),el=n=>form.elements.namedItem(n);
 function updateClasses(selected=''){
  const course=data.courses.find(c=>c.id===el('courseId').value),courseName=course?.name||(el('courseId').value===r.courseId?r.course:'');
  const options=data.classes.filter(c=>c.course===courseName&&c.status!=='已结业').map(c=>[c.id,c.name]);
  if(selected===r.classId&&r.classId&&!options.some(([key])=>key===r.classId)&&el('courseId').value===r.courseId)options.push([r.classId,r.className+'（历史班级）']);
  el('classId').innerHTML='<option value="">请选择班级</option>'+trialOptions(options,selected);
  el('classId').disabled=el('type').value==='单独试听';el('classId').required=!el('classId').disabled;
 }
 updateClasses(r.classId);
 el('courseId').onchange=()=>updateClasses();el('type').onchange=()=>updateClasses(el('classId').value);
 el('classId').onchange=()=>{const cls=data.classes.find(c=>c.id===el('classId').value);if(cls){el('teacher').value=cls.teacher||'';el('room').value=cls.room||'';}};
 el('personId').onchange=()=>{const [kind,personId]=el('personId').value.split(':');const person=data[kind]?.find(p=>p.id===personId);if(person){for(const key of ['name','phone','owner','source'])el(key).value=person[key]||'';}};
 dialog.querySelectorAll('[data-trial-close]').forEach(b=>b.onclick=()=>dialog.close());
 form.onsubmit=e=>{
  e.preventDefault();const row=Object.fromEntries(new FormData(form));for(const key in row)row[key]=row[key].trim();
  row.id=id||crypto.randomUUID();row.classId=row.type==='单独试听'?'':row.classId;
  const course=data.courses.find(c=>c.id===row.courseId),cls=data.classes.find(c=>c.id===row.classId);
  row.course=course?.name||(row.courseId===r.courseId?r.course:'');row.className=cls?.name||(row.classId&&row.classId===r.classId?r.className:'');
  if(row.classId&&cls&&cls.course!==row.course){$('#trial-error').textContent='所选班级与课程不一致，请重新选择。';return;}
  const error=TrialModel.validate(row,data.trials)||Academic.validateTrial(data,row);if(error){$('#trial-error').textContent=error;return;}
  row.createdAt=original?.createdAt||new Date().toISOString();row.updatedAt=new Date().toISOString();
  const next=structuredClone(data);if(id)next.trials=next.trials.map(item=>item.id===id?row:item);else next.trials.push(row);
  if(save(next)){dialog.close();trialTab='detail';renderTrials();toast('试听安排已保存到当前浏览器');}
 };
 dialog.showModal();
}
