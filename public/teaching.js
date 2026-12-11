'use strict';
const teachingRoutes=['学员学情','题库','试卷','测评','打卡','课后练习'];
let teRoute='',teQuery='',teStatus='',teTab='',teStudent='';
const teToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const teOrigin=r=>r._source?'原系统':r._demo?'演示数据':'本机';
const teText=(key,label,value='',required=false,rows=4)=>`<label class="field">${escapeHTML(label)}${required?' *':''}<textarea name="${key}" rows="${rows}" maxlength="10000" ${required?'required':''}>${escapeHTML(value)}</textarea></label>`;
const teChoice=xs=>xs.map(x=>[x,x]);
const tePeople=()=>data.students.map(s=>[s.id,s.name+(s.code?' · '+s.code:'')]);
const teButton=(action,id,label,kind='')=>`<button type="button" data-te-action="${action}" data-id="${escapeHTML(id)}" data-kind="${kind}">${escapeHTML(label)}</button>`;
const teTitle=(kind,id)=>data[kind].find(x=>x.id===id)?.title||'—';
function teCommit(action,message='已保存到当前浏览器'){
 try{const draft=structuredClone(data);action(draft);if(!save(draft))return false;$('#teaching-dialog')?.close();renderTeaching();toast(message);return true;}
 catch(error){const el=$('#teaching-dialog')?.open?$('#teaching-error'):null;if(el)el.textContent=error.message;else toast(error.message);return false;}
}
function teDialog(title,html,submit,setup,buttonText='保存教学记录'){
 $('#teaching-dialog')?.remove();const dialog=document.createElement('dialog');dialog.id='teaching-dialog';dialog.className='trial-dialog teaching-dialog';
 dialog.innerHTML=`<form id="teaching-form"><div class="dialog-title"><h2>${escapeHTML(title)}</h2><button type="button" data-te-close aria-label="关闭教学表单">×</button></div>${html}<p id="teaching-error" class="danger" role="alert"></p><div class="dialog-actions"><button type="button" data-te-close>关闭</button>${submit?`<button type="submit" class="primary">${escapeHTML(buttonText)}</button>`:''}</div></form>`;
 document.body.append(dialog);dialog.querySelectorAll('[data-te-close]').forEach(b=>b.onclick=()=>dialog.close());
 const form=$('#teaching-form');form.onsubmit=e=>{e.preventDefault();submit?.(Object.fromEntries(new FormData(form)),form);};setup?.(form);dialog.showModal();
}
function teBind(root){root.querySelectorAll('[data-te-action]').forEach(b=>b.onclick=()=>teAction(b.dataset.teAction,b.dataset.id,b.dataset.kind));}
function teTable(headers,rows){
 const visible=rows.filter(r=>(!teStatus||r.status===teStatus)&&(!teQuery||r.cells.join(' ').toLowerCase().includes(teQuery.trim().toLowerCase())));
 $('#teaching-table').innerHTML=`<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${escapeHTML(h)}</th>`).join('')}<th>操作</th></tr></thead><tbody>${visible.map(r=>`<tr>${r.cells.map(c=>`<td>${escapeHTML(c??'')||'—'}</td>`).join('')}<td>${r.actions||'—'}</td></tr>`).join('')||`<tr><td colspan="${headers.length+1}" class="empty">暂无符合条件的记录</td></tr>`}</tbody></table></div><div class="table-footer">显示 ${visible.length} 条 / 共 ${rows.length} 条</div>`;
 teBind($('#teaching-table'));
 $('#teaching-export').onclick=()=>download(visible.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r.cells[i]]))),teRoute+'-记录.json');
 $('#teaching-status').innerHTML='<option value="">全部状态</option>'+fdOptions(teChoice([...new Set(rows.map(r=>r.status).filter(Boolean))]),teStatus);
}
function renderTeaching(){
 if(current!==teRoute){teRoute=current;teQuery='';teStatus='';teTab='';}
 const tabs={'测评':['测评任务','作答与批改'],'课后练习':['练习任务','提交与批改'],'打卡':['打卡计划','打卡记录']};if(!(tabs[teRoute]||[]).includes(teTab))teTab=tabs[teRoute]?.[0]||'';
 const info={
  '学员学情':['汇总到课、测评、课后练习和打卡记录，维护教师学情笔记。','新增学情笔记'],
  '题库':['维护单选、多选、判断和简答题，保存答案与解析。','新增题目'],
  '试卷':['从题库选题并分配分值，发布后保留题目快照。','新建试卷'],
  '测评':['分配测评任务、录入本机作答并批改，客观题自动计分。','新建测评'],
  '打卡':['设置打卡计划，登记每日学习内容与教师反馈。','新建打卡计划'],
  '课后练习':['分配试卷练习或文字任务，跟进提交、批改和反馈。','布置课后练习']};
 $('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">TEACHING & LEARNING</div><h1>${escapeHTML(teRoute)}</h1><p class="muted">${info[teRoute][0]}</p></div><div class="te-header-actions">${teRoute==='题库'?'<button id="teaching-demo">加载教学演示</button>':''}<button class="primary" id="teaching-primary">＋ ${info[teRoute][1]}</button></div></div><p class="fd-note">教学任务与作答保存在当前浏览器。“发布”仅开放本机录入，不发送给家长或学员。演示记录会明确标注，不代表真实成绩。</p>${tabs[teRoute]?`<div class="trial-tabs">${tabs[teRoute].map(t=>`<button data-te-tab="${t}" class="${teTab===t?'active':''}">${t}</button>`).join('')}</div>`:''}<section class="card">${teRoute==='学员学情'?'<div id="teaching-profile"></div>':`<div class="toolbar teaching-toolbar"><input id="teaching-search" aria-label="搜索教学记录" placeholder="搜索标题、内容、科目或学员" value="${escapeHTML(teQuery)}"><select id="teaching-status" aria-label="教学状态筛选"><option value="">全部状态</option></select><button id="teaching-export">导出当前列表</button></div><div id="teaching-summary" class="academic-summary"></div><div id="teaching-table"></div>`}</section>`;
 $('#teaching-primary').onclick=()=>teAction(teRoute,'');if($('#teaching-demo'))$('#teaching-demo').onclick=()=>{try{if(save(Teaching.demoData(data))){renderTeaching();toast('教学演示已加载；已有记录保留，不会重复添加');}}catch(e){toast(e.message);}};document.querySelectorAll('[data-te-tab]').forEach(b=>b.onclick=()=>{teTab=b.dataset.teTab;teQuery='';teStatus='';renderTeaching();});
 if(teRoute==='学员学情')return teProfile();
 $('#teaching-search').oninput=e=>{teQuery=e.target.value;tePaint();};$('#teaching-status').onchange=e=>{teStatus=e.target.value;tePaint();};tePaint();
}
function tePaint(){
 $('#teaching-summary').textContent='';
 if(teRoute==='题库')return teTable(['题目','类型','科目','难度','标签','状态','来源'],data.questions.map(q=>({status:q.status,cells:[q.prompt,q.type,q.subject,q.difficulty,q.tags,q.status,teOrigin(q)],actions:teButton('question-view',q.id,'预览')+teButton('question',q.id,'编辑')+teButton('question-toggle',q.id,q.status==='启用'?'停用':'启用')+teButton('delete',q.id,'删除','questions')})));
 if(teRoute==='试卷')return teTable(['试卷名称','科目','题数','总分','状态','来源'],data.papers.map(p=>({status:p.status,cells:[p.title,p.subject,p.items.length,p.totalScore,p.status,teOrigin(p)],actions:teButton('paper-view',p.id,'预览')+(p.status==='草稿'?teButton('paper',p.id,'编辑')+teButton('paper-publish',p.id,'发布')+teButton('delete',p.id,'删除','papers'):p.status==='已发布'?teButton('paper-archive',p.id,'归档'):'')})));
 if(['测评','课后练习'].includes(teRoute)){
  const kind=teRoute==='测评'?'assessment':'homework',list=kind==='assessment'?data.assessments:data.homeworks,attempts=kind==='assessment'?data.assessmentAttempts:data.homeworkSubmissions;
  if(teTab.includes('任务'))return teTable(['任务名称','试卷 / 形式','起止日期','已提交 / 人数','状态','来源'],list.map(a=>({status:a.status,cells:[a.title,a.paperId?teTitle('papers',a.paperId):'文字任务',`${a.startDate} 至 ${a.dueDate}`,`${attempts.filter(s=>s.assignmentId===a.id).length} / ${a.studentIds.length}`,a.status,teOrigin(a)],actions:teButton('assignment-view',a.id,'任务详情',kind)+(a.status==='草稿'?teButton('assignment',a.id,'编辑',kind)+teButton('assignment-publish',a.id,'发布',kind)+teButton('delete',a.id,'删除',kind==='assessment'?'assessments':'homeworks'):a.status==='已发布'?teButton('answer',a.id,'录入作答',kind)+teButton('assignment-end',a.id,'结束',kind):'')})));
  return teTable(['任务','学员','提交时间','得分 / 总分','状态','反馈'],[...attempts].reverse().map(a=>({status:a.status,cells:[list.find(x=>x.id===a.assignmentId)?.title,a.studentName||data.students.find(s=>s.id===a.studentId)?.name,fdDate(a.submittedAt||a.createdAt),`${a.score??'待批改'} / ${a.maxScore}`,a.status,a.feedback],actions:teButton('grade',a.id,a.status==='已批改'?'查看 / 修正':'批改',kind)})));
 }
 if(teRoute==='打卡'&&teTab==='打卡计划')return teTable(['计划名称','起止日期','学员人数','打卡记录数','状态','来源'],data.checkinPlans.map(p=>({status:p.status,cells:[p.title,`${p.startDate} 至 ${p.endDate}`,p.studentIds.length,data.checkins.filter(c=>c.planId===p.id).length,p.status,teOrigin(p)],actions:teButton('checkin-plan-view',p.id,'详情')+(p.status==='进行中'?teButton('checkin-record',p.id,'登记打卡')+(!data.checkins.some(c=>c.planId===p.id)?teButton('checkin-plan',p.id,'编辑'):'')+teButton('checkin-end',p.id,'结束'):'')+teButton('delete',p.id,'删除','checkinPlans')})));
 if(teRoute==='打卡')return teTable(['计划','学员','日期','打卡内容','教师反馈','来源'],[...data.checkins].reverse().map(c=>({status:c.feedback?'已反馈':'待反馈',cells:[teTitle('checkinPlans',c.planId),c.studentName||data.students.find(s=>s.id===c.studentId)?.name,c.date,c.content,c.feedback,teOrigin(c)],actions:teButton('checkin-review',c.id,'反馈')})));
}
function teAction(action,id,kind){
 if(action==='题库'||action==='question')return teQuestionForm(id);
 if(action==='试卷'||action==='paper')return tePaperForm(id);
 if(action==='测评'||action==='课后练习'||action==='assignment')return teAssignmentForm(kind||(action==='测评'?'assessment':'homework'),id);
 if(action==='answer')return teAnswerForm(kind,id);
 if(action==='grade')return teGradeForm(kind,id);
 if(action==='打卡'||action==='checkin-plan')return teCheckinPlanForm(id);
 if(action==='checkin-record')return teCheckinForm(id);
 if(action==='checkin-review')return teCheckinReview(id);
 if(action==='学员学情'||action==='note')return teNoteForm(id);
 if(action==='question-view'){const q=data.questions.find(q=>q.id===id);return teDialog('题目预览（教师）',teQuestionPreview(q,true),null);}
 if(action==='question-toggle'){const q=data.questions.find(q=>q.id===id);return teCommit(d=>Teaching.saveQuestion(d,{...q,status:q.status==='启用'?'停用':'启用'}));}
 if(action==='paper-view'){const p=data.papers.find(p=>p.id===id);return teDialog(p.title+' · 教师预览',`<p class="fd-note">${p.items.length} 题 · 总分 ${p.totalScore} · ${escapeHTML(p.status)}</p>${tePaperPreview(p,true)}`,null);}
 if(action==='paper-publish'||action==='paper-archive')return teCommit(d=>Teaching.setPaperStatus(d,id,action==='paper-publish'?'已发布':'已归档'));
 if(action==='assignment-publish'||action==='assignment-end')return teCommit(d=>Teaching.setAssignmentStatus(d,kind,id,action==='assignment-publish'?'已发布':'已结束'));
 if(action==='assignment-view')return teAssignmentView(kind,id);
 if(action==='checkin-plan-view'){const p=data.checkinPlans.find(p=>p.id===id);return teDialog(p.title,`<p class="fd-body">${escapeHTML(p.instructions)}</p><p>${escapeHTML(p.startDate)} 至 ${escapeHTML(p.endDate)} · ${escapeHTML(p.status)}</p><div class="te-people">${p.studentIds.map(s=>`<span class="tag">${escapeHTML(data.students.find(x=>x.id===s)?.name||'历史学员')}</span>`).join('')}</div>`,null);}
 if(action==='checkin-end')return teCommit(d=>Teaching.endCheckinPlan(d,id));
 if(action==='delete'&&confirm('删除此记录？已有业务关联的记录不能删除。'))return teCommit(d=>Teaching.remove(d,kind,id));
}
function teQuestionPreview(q,answers=false){
 const answer=Array.isArray(q.answer)?q.answer.map(a=>q.type==='判断'?a:q.options?.[Number(a)]??a).join('；'):q.answer;
 return `<div class="te-question"><div class="hint">${escapeHTML(q.type)} · ${escapeHTML(q.subject)} · ${escapeHTML(q.difficulty)}</div><p class="te-content">${escapeHTML(q.prompt)}</p>${q.options?.length?`<ol type="A">${q.options.map(o=>`<li>${escapeHTML(o)}</li>`).join('')}</ol>`:''}${answers?`<div class="te-solution"><p><b>参考答案：</b>${escapeHTML(answer)}</p><p><b>解析：</b>${escapeHTML(q.explanation)||'—'}</p></div>`:''}</div>`;
}
function teItemQuestion(item){return item.question||item.snapshot||item;}
function tePaperPreview(p,answers){return (p.items||[]).map((item,i)=>`<section><h3>第 ${i+1} 题 · ${item.score} 分</h3>${teQuestionPreview(teItemQuestion(item),answers)}</section>`).join('');}
function teQuestionForm(id=''){
 const q=data.questions.find(q=>q.id===id)||{type:'单选',prompt:'',options:['',''],answer:['0'],subject:'',difficulty:'基础',tags:'',status:'启用',explanation:''};
 const answer=Array.isArray(q.answer)?q.answer.map(x=>q.type==='判断'?x:String.fromCharCode(65+Number(x))).join(','):q.answer||'';
 teDialog(id?'编辑题目':'新增题目',`<div class="trial-form-grid">${fdSelect('type','题型',teChoice(['单选','多选','判断','简答']),q.type)}${fdInput('subject','科目','text',q.subject||'',false)}${fdSelect('difficulty','难度',teChoice(['基础','提高','挑战']),q.difficulty)}${fdSelect('status','状态',teChoice(['启用','停用']),q.status)}</div>${teText('prompt','题目',q.prompt,true)}<div id="te-options">${teText('optionsText','选项（每行一项，依次为 A、B、C…）',(q.options||[]).join('\n'),false)}</div><div id="te-answer"></div>${fdInput('tags','标签','text',q.tags||'',false)}${teText('explanation','答案解析',q.explanation||'')}<p class="hint">已发布试卷保留原题目快照，修改题库不会改写历史成绩。</p>`,(v,form)=>{
  let value;if(['单选','多选'].includes(v.type))value=v.answerText.toUpperCase().split(/[\s,，、]+/).filter(Boolean).map(x=>/^[A-Z]$/.test(x)?String(x.charCodeAt(0)-65):x);else if(v.type==='判断')value=[v.answerText];else value=v.answerText;
  teCommit(d=>Teaching.saveQuestion(d,{...v,id,options:['单选','多选'].includes(v.type)?v.optionsText.split('\n').map(s=>s.trim()).filter(Boolean):[],answer:value}));
 },form=>{let savedType=q.type;const update=()=>{const type=form.elements.type.value;$('#te-options').hidden=!['单选','多选'].includes(type);const value=type===savedType?answer:'';$('#te-answer').innerHTML=type==='判断'?fdSelect('answerText','正确答案',teChoice(['对','错']),type===q.type?q.answer?.[0]:'对'):type==='简答'?teText('answerText','参考答案',type===q.type?String(q.answer||''):'',true):fdInput('answerText',type==='单选'?'正确答案（如 A）':'正确答案（如 A,C）','text',value);};form.elements.type.onchange=update;update();});
}
function tePaperForm(id=''){
 const p=data.papers.find(p=>p.id===id)||{title:'',subject:'',items:[],status:'草稿'};const questions=data.questions.filter(q=>q.status==='启用'||p.items.some(i=>i.questionId===q.id));
 teDialog(id?'编辑试卷':'新建试卷',`<div class="trial-form-grid">${fdInput('title','试卷名称','text',p.title)}${fdInput('subject','科目','text',p.subject||'',false)}</div><p class="hint">勾选题目并设置分值；保存为草稿后可预览和发布。</p><div class="te-question-list">${questions.map(q=>{const selected=p.items.find(i=>i.questionId===q.id);return `<div class="te-question-choice"><label><input type="checkbox" data-te-question value="${escapeHTML(q.id)}" ${selected?'checked':''}> <b>${escapeHTML(q.type)}</b> ${escapeHTML(q.prompt)}</label><label class="te-score">分值 <input type="number" aria-label="题目分值 ${escapeHTML(q.prompt)}" min="0.01" max="1000" step="0.01" value="${selected?.score||10}" data-te-score="${escapeHTML(q.id)}"></label></div>`;}).join('')||'<p class="muted">暂无启用题目，请先到题库新增题目。</p>'}</div>`,(v,form)=>{const items=[...form.querySelectorAll('[data-te-question]:checked')].map(box=>({questionId:box.value,score:[...form.querySelectorAll('[data-te-score]')].find(i=>i.dataset.teScore===box.value).value}));teCommit(d=>Teaching.savePaper(d,{...v,id,items,status:'草稿'}));});
}
function teStudentPicker(ids=[]){
 return `<div class="te-student-picker"><div class="toolbar"><label class="field">从班级选学员<select id="te-class-picker"><option value="">请选择班级</option>${fdOptions(data.classes.map(c=>[c.id,c.name]))}</select></label><button type="button" id="te-add-class">勾选该班在班学员</button></div><p class="hint">任务名单按本次勾选保存，后续班级变动不会改写已发布名单。</p><div class="te-people-grid">${data.students.map(s=>`<label><input type="checkbox" data-te-student value="${escapeHTML(s.id)}" ${ids.includes(s.id)?'checked':''}> ${escapeHTML(s.name)} <small>${escapeHTML(s.code)}</small></label>`).join('')}</div><p id="te-selected-count" class="hint"></p></div>`;
}
function teSetupPicker(form){
 const count=()=>{$('#te-selected-count').textContent='已选择 '+form.querySelectorAll('[data-te-student]:checked').length+' 位学员';};form.querySelectorAll('[data-te-student]').forEach(c=>c.onchange=count);
 $('#te-add-class').onclick=()=>{const id=$('#te-class-picker').value,members=data.enrollments.filter(e=>e.classId===id&&e.status==='在班').map(e=>e.studentId);if(!id||!members.length){$('#teaching-error').textContent='该班级暂无可选的在班学员。';return;}form.querySelectorAll('[data-te-student]').forEach(c=>{if(members.includes(c.value))c.checked=true;});$('#teaching-error').textContent='';count();};count();
}
const teSelected=form=>[...form.querySelectorAll('[data-te-student]:checked')].map(c=>c.value);
const teWeekLater=()=>{const d=new Date(teToday()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+7);return d.toISOString().slice(0,10);};
function teAssignmentForm(kind,id=''){
 const list=kind==='assessment'?data.assessments:data.homeworks;
 const a=list.find(x=>x.id===id)||{title:'',paperId:'',studentIds:[],startDate:teToday(),dueDate:teWeekLater(),instructions:'',maxScore:100};
 teDialog(id?'编辑教学任务':kind==='assessment'?'新建测评':'布置课后练习',`${fdInput('title','任务名称','text',a.title)}${fdSelect('paperId',kind==='assessment'?'测评试卷':'练习试卷（不选则为文字任务）',data.papers.filter(p=>p.status==='已发布').map(p=>[p.id,`${p.title} · ${p.totalScore}分`]),a.paperId,kind==='assessment')}<div class="trial-form-grid">${fdInput('startDate','开始日期','date',a.startDate)}${fdInput('dueDate','截止日期','date',a.dueDate)}${kind==='homework'?fdInput('maxScore','文字任务总分','number',a.maxScore||100):''}</div>${teText('instructions','任务要求',a.instructions||'',false)}${teStudentPicker(a.studentIds)}<p class="hint">先保存草稿，再发布。本机录入不会发送给家长或学员。</p>`,(v,form)=>teCommit(d=>(kind==='assessment'?Teaching.saveAssessment:Teaching.saveHomework)(d,{...v,id,status:'草稿',studentIds:teSelected(form)})),form=>{teSetupPicker(form);if(kind==='homework'){const update=()=>{form.elements.maxScore.disabled=!!form.elements.paperId.value;form.elements.maxScore.required=!form.elements.paperId.value;form.elements.instructions.required=!form.elements.paperId.value;};form.elements.paperId.onchange=update;update();}});
}
function teAssignmentView(kind,id){
 const a=(kind==='assessment'?data.assessments:data.homeworks).find(x=>x.id===id),submissions=kind==='assessment'?data.assessmentAttempts:data.homeworkSubmissions;
 teDialog(a.title+' · 任务详情',`<p class="fd-note">${escapeHTML(a.startDate)} 至 ${escapeHTML(a.dueDate)} · ${escapeHTML(a.status)} · 总分 ${a.totalScore}</p><div class="te-content">${escapeHTML(a.instructions)||'无补充要求'}</div><div class="table-wrap"><table><thead><tr><th>学员</th><th>提交情况</th><th>得分</th><th>操作</th></tr></thead><tbody>${a.studentIds.map(id=>{const s=data.students.find(s=>s.id===id),attempt=submissions.find(x=>x.assignmentId===a.id&&x.studentId===id);return `<tr><td>${escapeHTML(s?.name||a.studentNames?.find(s=>s.id===id)?.name||'历史学员')}</td><td>${escapeHTML(attempt?.status||'未提交')}</td><td>${attempt?.score??'—'}</td><td>${attempt?teButton('grade',attempt.id,'查看批改',kind):''}</td></tr>`;}).join('')}</tbody></table></div><h3>任务题目（不含答案）</h3>${a.items.length?tePaperPreview(Teaching.publicPaper(a),false):'<p class="muted">文字练习</p>'}`,null,form=>teBind(form));
}
function teAnswerForm(kind,id){
 const a=(kind==='assessment'?data.assessments:data.homeworks).find(x=>x.id===id),submissions=kind==='assessment'?data.assessmentAttempts:data.homeworkSubmissions;
 const candidates=a.studentIds.filter(id=>!submissions.some(s=>s.assignmentId===a.id&&s.studentId===id));if(!candidates.length){toast('所有学员均已提交，可到批改页查看结果');return;}
 const paper=Teaching.publicPaper(a);
 teDialog(a.title+' · 本机作答',`<p class="fd-note">教师代录或模拟作答，仅用于本机测试。提交后不可重复提交；批改后可查看结果。</p>${fdSelect('studentId','作答学员',candidates.map(id=>[id,data.students.find(s=>s.id===id)?.name||'历史学员']))}<div class="te-content">${escapeHTML(a.instructions)}</div>${paper.items.map((q,i)=>`<fieldset class="te-question" data-answer-question="${escapeHTML(q.questionId)}"><legend>第 ${i+1} 题 · ${q.score} 分 · ${escapeHTML(q.type)}</legend><p class="te-content">${escapeHTML(q.prompt)}</p>${q.type==='简答'?`<label class="field">作答内容<textarea data-answer-text="${escapeHTML(q.questionId)}" aria-label="第 ${i+1} 题作答" rows="4" maxlength="10000"></textarea></label>`:`<div class="te-answer-options">${(q.type==='判断'?['对','错']:q.options).map((o,j)=>`<label><input type="${q.type==='多选'?'checkbox':'radio'}" name="answer-${escapeHTML(q.questionId)}" value="${q.type==='判断'?o:j}"> ${q.type==='判断'?'':String.fromCharCode(65+j)+'. '}${escapeHTML(o)}</label>`).join('')}</div>`}</fieldset>`).join('')}${!paper.items.length?teText('text','练习内容','',true,8):''}`, (v,form)=>{
  const answers={};for(const q of paper.items){const container=[...form.querySelectorAll('[data-answer-question]')].find(e=>e.dataset.answerQuestion===q.questionId);answers[q.questionId]=q.type==='简答'?container.querySelector('textarea').value:[...container.querySelectorAll('input:checked')].map(e=>e.value);}
  teCommit(d=>(kind==='assessment'?Teaching.submitAssessment:Teaching.submitHomework)(d,{assignmentId:id,studentId:v.studentId,answers,text:v.text||''}),'作答已提交');
 },null,'提交本机作答');
}
function teAnswerText(q,answer){return Array.isArray(answer)?answer.map(a=>q.type==='判断'?a:q.options?.[Number(a)]??a).join('；')||'未作答':String(answer||'未作答');}
function teGradeForm(kind,id){
 const attempt=(kind==='assessment'?data.assessmentAttempts:data.homeworkSubmissions).find(a=>a.id===id),assignment=(kind==='assessment'?data.assessments:data.homeworks).find(a=>a.id===attempt.assignmentId);
 teDialog('作答批改 · '+attempt.studentName,`<p class="fd-note">${escapeHTML(assignment.title)} · ${escapeHTML(attempt.status)} · 当前得分 ${attempt.score??'待批改'} / ${attempt.maxScore}</p>${assignment.items.map((q,i)=>{const result=attempt.results.find(r=>r.questionId===q.questionId);return `<section class="te-question"><h3>第 ${i+1} 题 · ${escapeHTML(q.type)} · 满分 ${q.score}</h3><p class="te-content">${escapeHTML(q.prompt)}</p><p class="te-content"><b>学员作答：</b>${escapeHTML(teAnswerText(q,attempt.answers[q.questionId]))}</p><div class="te-solution"><p><b>参考答案：</b>${escapeHTML(teAnswerText(q,q.answer))}</p><p><b>解析：</b>${escapeHTML(q.explanation)||'—'}</p></div>${q.type==='简答'?`<label class="field">简答题得分 *<input type="number" data-grade-question="${escapeHTML(q.questionId)}" aria-label="第 ${i+1} 题得分" min="0" max="${q.score}" step="0.01" required value="${result?.score??''}"></label>`:`<p class="te-auto-score">自动得分：${result?.score??0} / ${q.score}</p>`}</section>`;}).join('')}${!assignment.items.length?`<div class="te-content">${escapeHTML(attempt.text)}</div>${fdInput('score','练习得分','number',attempt.score??'')}`:''}${teText('feedback','教师反馈',attempt.feedback||'')}<details class="te-history"><summary>评分修订历史（${attempt.history?.length||0}）</summary>${(attempt.history||[]).slice().reverse().map(h=>`<p>${escapeHTML(fdDate(h.at))} · ${escapeHTML(h.status)} · ${h.score??'未批改'} 分<br>${escapeHTML(h.feedback)}</p>`).join('')||'<p>暂无修订记录</p>'}</details>`,(v,form)=>{const scores=Object.fromEntries([...form.querySelectorAll('[data-grade-question]')].map(input=>[input.dataset.gradeQuestion,input.value]));teCommit(d=>(kind==='assessment'?Teaching.gradeAssessment:Teaching.gradeHomework)(d,{id,scores,score:v.score,feedback:v.feedback}),'批改已保存');},form=>{if(form.elements.score)form.elements.score.max=assignment.totalScore;},'保存批改');
}
function teCheckinPlanForm(id=''){
 const p=data.checkinPlans.find(p=>p.id===id)||{title:'',instructions:'',startDate:teToday(),endDate:teWeekLater(),studentIds:[]};
 teDialog(id?'编辑打卡计划':'新建打卡计划',`${fdInput('title','计划名称','text',p.title)}${teText('instructions','打卡要求',p.instructions,true)}<div class="trial-form-grid">${fdInput('startDate','开始日期','date',p.startDate)}${fdInput('endDate','结束日期','date',p.endDate)}</div>${teStudentPicker(p.studentIds)}<p class="hint">同一计划内每位学员每天限一条打卡，不接受未来日期。已有打卡后计划内容锁定。</p>`,(v,form)=>teCommit(d=>Teaching.saveCheckinPlan(d,{...v,id,studentIds:teSelected(form),status:'进行中'})),teSetupPicker);
}
function teCheckinForm(id){
 const plan=data.checkinPlans.find(p=>p.id===id);
 teDialog(plan.title+' · 登记打卡',`${fdSelect('studentId','打卡学员',plan.studentIds.map(id=>[id,data.students.find(s=>s.id===id)?.name||'历史学员']))}${fdInput('date','打卡日期','date',teToday())}<p class="fd-note">${escapeHTML(plan.instructions)}</p>${teText('content','打卡内容','',true,6)}`,v=>teCommit(d=>Teaching.recordCheckin(d,{...v,planId:id}),'打卡已登记'),form=>{form.elements.date.min=plan.startDate;form.elements.date.max=plan.endDate<teToday()?plan.endDate:teToday();if(teToday()>plan.endDate)form.elements.date.value=plan.endDate;});
}
function teCheckinReview(id){
 const c=data.checkins.find(c=>c.id===id);
 teDialog('打卡点评',`<p class="fd-note">${escapeHTML(c.studentName)} · ${escapeHTML(c.date)} · ${escapeHTML(teTitle('checkinPlans',c.planId))}</p><div class="te-content">${escapeHTML(c.content)}</div>${teText('feedback','教师反馈',c.feedback||'',true)}`,v=>teCommit(d=>Teaching.reviewCheckin(d,{id,feedback:v.feedback})));
}
function teNoteForm(id=''){
 const n=data.learningNotes.find(n=>n.id===id)||{studentId:teStudent||data.students[0]?.id,date:teToday(),title:'',content:''};
 teDialog(id?'编辑学情笔记':'新增学情笔记',`${fdSelect('studentId','学员',tePeople(),n.studentId)}${fdInput('date','记录日期','date',n.date)}${fdInput('title','记录标题','text',n.title)}${teText('content','观察与建议',n.content,true,6)}`,v=>teCommit(d=>Teaching.saveLearningNote(d,{...v,id,studentId:id?n.studentId:v.studentId})),form=>{form.elements.date.max=teToday();if(id){form.elements.studentId.disabled=true;}},'保存学情笔记');
}
function teProfile(){
 if(!data.students.some(s=>s.id===teStudent))teStudent=data.students[0]?.id||'';
 $('#teaching-profile').innerHTML=`<div class="toolbar">${fdSelect('profileStudent','查看学员',tePeople(),teStudent)}<button id="te-profile-export">导出学情摘要</button></div><div id="te-profile-body"></div>`;
 const select=$('#teaching-profile select');select.onchange=()=>{teStudent=select.value;teProfileBody();};teProfileBody();
}
function teProfileBody(){
 const s=data.students.find(s=>s.id===teStudent);if(!s){$('#te-profile-body').innerHTML='<p class="empty">请选择学员</p>';$('#te-profile-export').disabled=true;return;}
 $('#te-profile-export').disabled=false;
 const sum=Teaching.learningSummary(data,s.id),graded=[...sum.assessmentAttempts,...sum.homeworkSubmissions].filter(a=>a.status==='已批改'&&a.score!==null),rate=graded.length?(graded.reduce((n,a)=>n+a.score/a.maxScore*100,0)/graded.length).toFixed(1)+'%':'—';
 const all=[...sum.assessmentAttempts.map(a=>({...a,kind:'assessment'})),...sum.homeworkSubmissions.map(a=>({...a,kind:'homework'}))];
 const wrong=[];for(const a of all){if(a.status!=='已批改')continue;const task=(a.kind==='assessment'?data.assessments:data.homeworks).find(t=>t.id===a.assignmentId);for(const r of a.results||[]){if(r.score===null||r.score>=r.maxScore)continue;const q=task?.items.find(q=>q.questionId===r.questionId);if(q)wrong.push({a,q,r});}}
 const enrollments=data.enrollments.filter(e=>e.studentId===s.id&&e.status==='在班');
 $('#te-profile-body').innerHTML=`<div class="te-profile-heading"><div><h2>${escapeHTML(s.name)}</h2><p class="muted">${escapeHTML(s.code)} · ${escapeHTML(s.status)} · ${escapeHTML(s.campus||'未设置校区')}</p></div><span class="tag">${enrollments.length} 个在读班级</span></div><div class="stats te-stats">${[['出勤课时',Math.round(sum.attendanceHours*100)/100],['已批改平均得分率',rate],['课后提交',sum.homeworkSubmissions.length+' / '+sum.homeworkAssigned],['打卡记录',sum.checkins.length]].map(([label,value])=>`<div class="card"><div class="muted">${label}</div><div class="number">${value}</div></div>`).join('')}</div><p class="hint">平均得分率仅包含已批改记录；待批改不按零分计算。测评已提交 ${sum.assessmentAttempts.length} / 已分配 ${sum.assessmentAssigned}。</p><div class="te-people">${enrollments.map(e=>`<span class="tag">${escapeHTML(e.className)}</span>`).join('')}</div><h3>测评与练习成绩</h3><div class="table-wrap"><table><thead><tr><th>任务</th><th>类型</th><th>得分 / 总分</th><th>状态</th><th>操作</th></tr></thead><tbody>${all.map(a=>`<tr><td>${escapeHTML(a.assignmentTitle)}</td><td>${a.kind==='assessment'?'测评':'课后练习'}</td><td>${a.score??'待批改'} / ${a.maxScore}</td><td>${escapeHTML(a.status)}</td><td>${teButton('grade',a.id,'查看详情',a.kind)}</td></tr>`).join('')||'<tr><td colspan="5">暂无作答或提交记录</td></tr>'}</tbody></table></div><h3>待巩固题目（${wrong.length}）</h3><div class="te-wrong-list">${wrong.map(({a,q,r})=>`<details class="te-question"><summary>${escapeHTML(q.type)} · ${escapeHTML(q.prompt)} <span class="tag">${r.score} / ${r.maxScore} 分</span></summary><p class="te-content"><b>学员作答：</b>${escapeHTML(teAnswerText(q,a.answers[q.questionId]))}</p>${teQuestionPreview(q,true)}<p class="hint">来自 ${escapeHTML(a.assignmentTitle)} · ${escapeHTML(teOrigin(a))}</p></details>`).join('')||'<p class="muted">暂无已批改的失分题目</p>'}</div><h3>教师学情笔记</h3>${sum.notes.slice().reverse().map(n=>`<article class="te-learning-note"><div><b>${escapeHTML(n.title)}</b><span class="hint">${escapeHTML(n.date)} · ${teOrigin(n)}</span></div><p class="te-content">${escapeHTML(n.content)}</p>${teButton('note',n.id,'编辑笔记')}${teButton('delete',n.id,'删除','learningNotes')}</article>`).join('')||'<p class="muted">暂无学情笔记</p>'}`;
 teBind($('#te-profile-body'));$('#te-profile-export').onclick=()=>download({student:{name:s.name,code:s.code},summary:sum},'学情摘要-'+(s.code||s.id)+'.json');
}
