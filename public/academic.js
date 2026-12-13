'use strict';
const academicRoutes=['课程管理','班级管理','排课管理','约课管理','课表和点名','补课管理','学管师带班','物品设置'];
let acRoute='',acQuery='',acStatus='',acTab='',acFrom='',acTo='';
const acWallNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).replace(' ','T');
const acToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const acName=(kind,id)=>data[kind].find(r=>r.id===id)?.name||'—';
const acLessonLabel=l=>`${l.date} ${l.start}–${l.end} · ${l.className} · ${l.teacher}`;
const acChoice=(values,currentValue)=>[...new Set([...values,...(currentValue&&!values.includes(currentValue)?[currentValue]:[])])].map(v=>[v,v]);
const acClasses=()=>data.classes.filter(c=>!['已结业','停用'].includes(c.status)).map(c=>[c.id,c.name]);
const acStudents=()=>data.students.filter(s=>s.status==='在读').map(s=>[s.id,s.name+(s.code?' · '+s.code:'')]);
const acCourses=()=>data.courses.filter(c=>c.status!=='停用').map(c=>[c.id,c.name]);
const acButton=(action,id,label,danger=false)=>`<button type="button" ${danger?'class="danger"':''} data-ac-action="${action}" data-id="${escapeHTML(id)}">${escapeHTML(label)}</button>`;
const acNote=(key,label,value='')=>`<label class="field">${label}<textarea name="${key}" rows="3" maxlength="500">${escapeHTML(value)}</textarea></label>`;
const acOrigin=r=>r._source?'原系统':r._demo?'演示数据':'本机';
function acCommit(action,success='已保存到当前浏览器'){
 try{const draft=structuredClone(data);action(draft);if(!save(draft))return false;$('#academic-dialog')?.close();renderAcademic();toast(success);return true;}
 catch(error){const target=$('#academic-error');if(target)target.textContent=error.message;else toast(error.message);return false;}
}
function acDialog(title,html,submit,setup){
 $('#academic-dialog')?.remove();const dialog=document.createElement('dialog');dialog.id='academic-dialog';dialog.className='trial-dialog academic-dialog';
 dialog.innerHTML=`<form id="academic-form"><div class="dialog-title"><h2>${escapeHTML(title)}</h2><button type="button" aria-label="关闭教务表单" data-ac-close>×</button></div>${html}<p id="academic-error" class="danger" role="alert"></p><div class="dialog-actions"><button type="button" data-ac-close>取消</button>${submit?'<button class="primary" type="submit">保存教务记录</button>':''}</div></form>`;
 document.body.append(dialog);dialog.querySelectorAll('[data-ac-close]').forEach(b=>b.onclick=()=>dialog.close());
 const form=$('#academic-form');form.onsubmit=e=>{e.preventDefault();if(submit)submit(Object.fromEntries(new FormData(form)),form);};setup?.(form);dialog.showModal();
}
function acBindActions(container){container.querySelectorAll('[data-ac-action]').forEach(b=>b.onclick=()=>acAction(b.dataset.acAction,b.dataset.id));}
function acTable(headers,rows){
 const visible=rows.filter(r=>(!acStatus||r.status===acStatus)&&(!acQuery||r.cells.join(' ').toLowerCase().includes(acQuery.toLowerCase()))&&(!acFrom||!r.date||r.date>=acFrom)&&(!acTo||!r.date||r.date<=acTo));
 $('#academic-table').innerHTML=`<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${escapeHTML(h)}</th>`).join('')}<th>操作</th></tr></thead><tbody>${visible.map(r=>`<tr>${r.cells.map(c=>`<td>${escapeHTML(c??'')||'—'}</td>`).join('')}<td>${r.actions||'—'}</td></tr>`).join('')||`<tr><td class="empty" colspan="${headers.length+1}">暂无符合条件的记录</td></tr>`}</tbody></table></div><div class="table-footer"><span>显示 ${visible.length} 条 / 共 ${rows.length} 条</span><span>本机数据 · 自动保存</span></div>`;
 acBindActions($('#academic-table'));$('#academic-export').onclick=()=>download(visible.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r.cells[i]]))),acRoute+'-记录.json');
 const select=$('#academic-status');if(select){const statuses=[...new Set(rows.map(r=>r.status).filter(Boolean))];select.innerHTML='<option value="">全部状态</option>'+fdOptions(statuses.map(s=>[s,s]),acStatus);}
}
function renderAcademic(){
 const route=schema[current]?.title||current;if(route!==acRoute){acRoute=route;acQuery='';acStatus='';acTab='';acFrom='';acTo='';}
 const tabMap={'课表和点名':['课表','到课记录'],'物品设置':['物品库存','库存流水'],'学管师带班':['学员分配','分配历史']};const tabs=tabMap[route]||[];if(!tabs.includes(acTab))acTab=tabs[0]||'';
 const info={
 '课程管理':['维护课程、价格与启停状态；已生成订单和课程记录保留原始信息。','新增课程'],
 '班级管理':['设置班级、教师、教室和容量，管理在班学员。','新增班级'],
 '排课管理':['安排单次或每周课程，保存前检查教师、教室、班级与学员时段冲突。','新增排课'],
 '约课管理':['为在读学员预约已有课次，校验容量和时段；取消预约后释放名额。','新增约课'],
 '课表和点名':['按课次记录出勤、请假与缺席；修改点名更新统计，不重复累计。',''],
 '补课管理':['将请假或缺席记录关联到同课程课次，到课后自动完成补课。','安排补课'],
 '学管师带班':['为学员分配学管师，维护联系方式和跟进备注。','分配学管师'],
 '物品设置':['维护物品目录与本机登记库存，记录出入库流水。','新增物品']};
 const dateFilter=['排课管理','约课管理','课表和点名','补课管理'].includes(route);
 $('#main').innerHTML=`<div class="title-row"><div><div class="eyebrow">ACADEMIC AFFAIRS</div><h1>${escapeHTML(route)}</h1><p class="muted">${info[route][0]}</p></div>${info[route][1]?`<button class="primary" id="academic-primary">＋ ${info[route][1]}</button>`:''}</div><p class="fd-note">教务操作保存在当前浏览器。点名仅统计到课课时，不扣减学费、不发送通知。原系统记录与演示记录会标明来源。</p>${tabs.length?`<div class="trial-tabs">${tabs.map(t=>`<button type="button" class="${acTab===t?'active':''}" data-ac-tab="${t}">${t}</button>`).join('')}</div>`:''}<section class="card"><div class="toolbar academic-toolbar"><input id="academic-search" aria-label="搜索教务记录" placeholder="搜索名称、学员、老师或教室" value="${escapeHTML(acQuery)}"><select id="academic-status" aria-label="教务状态筛选"><option value="">全部状态</option></select>${dateFilter?`<label>从 <input type="date" id="academic-from" aria-label="教务开始日期" value="${acFrom}"></label><label>至 <input type="date" id="academic-to" aria-label="教务结束日期" value="${acTo}"></label>`:''}<button id="academic-export">导出当前列表</button></div><div id="academic-summary" class="academic-summary"></div><div id="academic-table"></div></section>`;
 $('#academic-search').oninput=e=>{acQuery=e.target.value;acPaint();};$('#academic-status').onchange=e=>{acStatus=e.target.value;acPaint();};
 if(dateFilter){$('#academic-from').onchange=e=>{acFrom=e.target.value;acPaint();};$('#academic-to').onchange=e=>{acTo=e.target.value;acPaint();};}
 document.querySelectorAll('[data-ac-tab]').forEach(b=>b.onclick=()=>{acTab=b.dataset.acTab;acStatus='';acQuery='';renderAcademic();});
 if($('#academic-primary'))$('#academic-primary').onclick=()=>acAction(route,'');acPaint();
}
function acPaint(){
 $('#academic-summary').textContent='';
 if(acRoute==='课程管理')return acTable(['课程名称','科目','单价（元）','单位','状态','来源'],data.courses.map(c=>({status:c.status,cells:[c.name,c.subject,c.price,c.unit,c.status,acOrigin(c)],actions:acButton('course',c.id,'编辑')+acButton('course-toggle',c.id,c.status==='停用'?'启用':'停用')+acButton('course-delete',c.id,'删除',true)})));
 if(acRoute==='班级管理')return acTable(['班级名称','课程','教师','教室','在班 / 容量','校区','状态','来源'],data.classes.map(c=>({status:c.status,cells:[c.name,c.course,c.teacher,c.room,`${data.enrollments.filter(e=>e.classId===c.id&&e.status==='在班').length} / ${c.capacity||'未设置'}`,c.campus,c.status,acOrigin(c)],actions:acButton('class',c.id,'编辑')+acButton('members',c.id,'学员')+acButton('class-schedule',c.id,'排课')+acButton('class-delete',c.id,'删除',true)})));
 if(acRoute==='排课管理'||acRoute==='课表和点名'&&acTab==='课表'){
  const lessons=[...data.lessons].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  $('#academic-summary').textContent=`已排课 ${lessons.filter(l=>l.status!=='已取消').length} 节 · 已登记 ${data.attendance.length} 条点名记录`;
  return acTable(['日期','时间','班级 / 课程','教师','教室','人数 / 容量','课时','状态','来源'],lessons.map(l=>({date:l.date,status:l.status,cells:[l.date,`${l.start}–${l.end}`,`${l.className} / ${l.courseName}`,l.teacher,l.room,`${Academic.roster(data,l.id).length} / ${l.capacity}`,l.hours,l.status,acOrigin(l)],actions:l.status==='已取消'?'':acButton('attendance',l.id,'点名')+acButton('lesson',l.id,'调课')+acButton('lesson-cancel',l.id,'取消',true)})));
 }
 if(acRoute==='课表和点名'){
  const records=data.attendance.map(a=>({...a,lesson:data.lessons.find(l=>l.id===a.lessonId)}));
  const valid=records.filter(a=>a.status==='出勤'&&(!acFrom||a.lesson?.date>=acFrom)&&(!acTo||a.lesson?.date<=acTo)&&(!acQuery||[a.studentName,a.lesson?.className,a.lesson?.courseName].join(' ').toLowerCase().includes(acQuery.toLowerCase()))&&(!acStatus||a.status===acStatus));
  $('#academic-summary').textContent=`筛选范围内出勤 ${valid.length} 人次 · 到课 ${Math.round(valid.reduce((sum,a)=>sum+Number(a.hours||0),0)*100)/100} 课时（不涉及费用）`;
  return acTable(['日期','时间','学员','班级 / 课程','点名状态','到课课时','备注'],records.map(a=>({date:a.lesson?.date,status:a.status,cells:[a.lesson?.date,a.lesson?`${a.lesson.start}–${a.lesson.end}`:'',a.studentName,a.lesson?`${a.lesson.className} / ${a.lesson.courseName}`:'',a.status,a.hours,a.note],actions:acButton('attendance',a.lessonId,'修改点名')+(['请假','缺席'].includes(a.status)?acButton('makeup',a.id,'安排补课'):'')})));
 }
 if(acRoute==='约课管理')return acTable(['学员','日期','时间','班级','课程','状态','来源'],[...data.bookings].reverse().map(b=>{const l=data.lessons.find(l=>l.id===b.lessonId);return {date:l?.date,status:b.status,cells:[b.studentName||acName('students',b.studentId),l?.date,l?`${l.start}–${l.end}`:'',l?.className,l?.courseName,b.status,acOrigin(b)],actions:b.status==='已预约'?acButton('booking-cancel',b.id,'取消预约',true):''};}));
 if(acRoute==='补课管理')return acTable(['学员','原课日期','补课日期','时间','补课班级','状态','来源'],[...data.makeups].reverse().map(m=>{const from=data.lessons.find(l=>l.id===m.fromLessonId),to=data.lessons.find(l=>l.id===m.lessonId);return {date:to?.date,status:m.status,cells:[m.studentName,from?.date,to?.date,to?`${to.start}–${to.end}`:'',to?.className,m.status,acOrigin(m)],actions:m.status==='待补课'?acButton('attendance',m.lessonId,'补课点名')+acButton('makeup-cancel',m.id,'取消补课',true):''};}));
 if(acRoute==='学管师带班'&&acTab==='分配历史')return acTable(['学员','学号','学管师','联系方式','分配时间','结束时间','状态','备注'],[...data.advisors].reverse().map(a=>({status:a.status,cells:[a.studentName,a.studentCode,a.name,a.phone,fdDate(a.at||a.updatedAt),fdDate(a.endedAt),a.status,a.note],actions:a.status==='任职中'?acButton('advisor-remove',a.id,'移除',true):''})));
 if(acRoute==='学管师带班')return acTable(['学员','学号','学员联系方式','校区','学管师','学管师联系方式','分配时间','备注'],data.students.map(s=>{const a=data.advisors.find(a=>a.studentId===s.id&&a.status==='任职中');return {status:a?'已分配':'未分配',cells:[s.name,s.code,s.phone,s.campus,a?.name,a?.phone,fdDate(a?.updatedAt),a?.note],actions:acButton('advisor',s.id,a?'调整':'分配')+(a?acButton('advisor-remove',a.id,'移除',true):'')};}));
 if(acRoute==='物品设置'&&acTab==='物品库存')return acTable(['物品名称','分类','规格','编号','单位','售价（元）','本机登记库存','状态','来源'],data.items.map(i=>({status:i.status,cells:[i.name,i.category,i.spec,i.code,i.unit,i.price,Academic.stock(data,i.id),i.status,acOrigin(i)],actions:acButton('item',i.id,'编辑')+acButton('stock',i.id,'出入库')+acButton('item-delete',i.id,'删除',true)})));
 if(acRoute==='物品设置')return acTable(['时间','物品','类型','数量变化','备注','来源'],[...data.stockMoves].reverse().map(s=>({status:s.kind,cells:[fdDate(s.at),acName('items',s.itemId),s.kind,s.delta,s.note,acOrigin(s)]})));
}
function acAction(action,id){
 if(action==='课程管理'||action==='course')return acCourseForm(id);
 if(action==='班级管理'||action==='class')return acClassForm(id);
 if(action==='members')return acMembers(id);
 if(action==='排课管理'||action==='lesson'||action==='class-schedule')return acLessonForm(action==='lesson'?id:'',action==='class-schedule'?id:'');
 if(action==='约课管理')return acBookingForm();
 if(action==='attendance')return acAttendanceForm(id);
 if(action==='补课管理'||action==='makeup')return acMakeupForm(id);
 if(action==='学管师带班'||action==='advisor')return acAdvisorForm(id);
 if(action==='物品设置'||action==='item')return acItemForm(id);
 if(action==='stock')return acStockForm(id);
 if(action==='course-toggle'){const c=data.courses.find(c=>c.id===id);return acCommit(d=>Academic.saveCourse(d,{...c,status:c.status==='停用'?'启用':'停用'}));}
 const actions={'course-delete':['删除此课程？有业务关联的记录不能删除。',d=>Academic.remove(d,'courses',id)],'class-delete':['删除此班级？有学员或课次记录的班级不能删除。',d=>Academic.remove(d,'classes',id)],'item-delete':['删除此物品？已有库存流水的物品不能删除。',d=>Academic.remove(d,'items',id)],'advisor-remove':['移除该学员的学管师分配？',d=>Academic.cancelAdvisor(d,id)],'lesson-cancel':['取消这节课及关联预约、待补课安排？已点名课次不能取消。',d=>Academic.cancelLesson(d,id)],'booking-cancel':['取消此预约并释放名额？',d=>Academic.cancelBooking(d,id)],'makeup-cancel':['取消此补课安排？原请假或缺席记录仍然保留。',d=>Academic.cancelMakeup(d,id)]};
 if(actions[action]&&confirm(actions[action][0]))acCommit(actions[action][1]);
}
function acCourseForm(id=''){
 const c=data.courses.find(c=>c.id===id)||{name:'',subject:'',price:'0',unit:'课时',status:'启用'};
 acDialog(id?'编辑课程':'新增课程',`<div class="trial-form-grid">${fdInput('name','课程名称','text',c.name)}${fdInput('subject','科目','text',c.subject||'',false)}${fdInput('price','单价（元）','number',c.price)}${fdSelect('unit','计费单位',acChoice(['课时','小时','期'],c.unit),c.unit)}${fdSelect('status','课程状态',acChoice(['启用','停用'],c.status),c.status)}</div><p class="hint">停用后不能新增排课和订单；已保存的订单及课次保持原信息。</p>`,v=>acCommit(d=>Academic.saveCourse(d,{...v,id})));
}
function acClassForm(id=''){
 const c=data.classes.find(c=>c.id===id)||{name:'',teacher:'',room:'',status:'未开班',capacity:20,campus:'指南针测试校区'};
 const courseId=c.courseId||Academic.classCourse(data,id)?.id||'';
 const choices=acCourses();if(courseId&&!choices.some(x=>x[0]===courseId)){const course=data.courses.find(x=>x.id===courseId);if(course)choices.push([course.id,course.name+'（停用）']);}
 acDialog(id?'编辑班级':'新增班级',`<div class="trial-form-grid">${fdInput('name','班级名称','text',c.name)}${fdSelect('courseId','所属课程',choices,courseId)}${fdInput('teacher','任课老师','text',c.teacher||'')}${fdInput('room','默认教室','text',c.room||'')}${fdInput('capacity','班级容量','number',c.capacity||20)}${fdInput('campus','校区','text',c.campus||'',false)}${fdSelect('status','班级状态',acChoice(['未开班','开课中','已结业'],c.status),c.status)}</div>${!courseId&&id?`<p class="fd-note">原课程「${escapeHTML(c.course)}」尚未匹配到课程目录，请先补充课程或选择对应课程。</p>`:''}<p class="hint">已有学员或课次的班级不能随意更换课程。调整默认教师和教室不会改写已有课次。</p>`,v=>acCommit(d=>Academic.saveClass(d,{...v,id})));
}
function acMembers(classId){
 const c=data.classes.find(c=>c.id===classId);const members=data.enrollments.filter(e=>e.classId===classId&&e.status==='在班');
 acDialog(c.name+' · 班级学员',`<p class="fd-note">当前 ${members.length} 人 / 容量 ${c.capacity||'未设置'}。入班时校验已有未来课次，退班保留历史到课记录。</p><div class="toolbar">${fdSelect('studentId','选择入班学员',acStudents().filter(([id])=>!members.some(e=>e.studentId===id)))}<button class="primary" type="button" id="academic-enroll">加入班级</button></div><div class="table-wrap"><table><thead><tr><th>学员</th><th>学号</th><th>状态</th><th>操作</th></tr></thead><tbody>${members.map(e=>`<tr><td>${escapeHTML(e.studentName||acName('students',e.studentId))}</td><td>${escapeHTML(data.students.find(s=>s.id===e.studentId)?.code)}</td><td>在班</td><td><button class="danger" type="button" data-enrollment="${escapeHTML(e.id)}">退班</button></td></tr>`).join('')||'<tr><td colspan="4">暂无在班学员</td></tr>'}</tbody></table></div>`,null,form=>{
  $('#academic-enroll').onclick=()=>{if(acCommit(d=>Academic.enroll(d,{classId,studentId:form.elements.studentId.value}),'已加入班级'))acMembers(classId);};
  form.querySelectorAll('[data-enrollment]').forEach(b=>b.onclick=()=>{if(confirm('办理退班？历史点名记录会保留。')&&acCommit(d=>Academic.leave(d,{enrollmentId:b.dataset.enrollment}),'已退班'))acMembers(classId);});
 });
}
function acLessonForm(id='',classId=''){
 const l=data.lessons.find(l=>l.id===id)||{classId,date:acToday(),start:'09:00',end:'10:00',hours:1,teacher:'',room:'',capacity:20,note:''};
 const classes=acClasses();if(l.classId&&!classes.some(x=>x[0]===l.classId)){const c=data.classes.find(c=>c.id===l.classId);if(c)classes.push([c.id,c.name]);}
 acDialog(id?'调整课次':'新增排课',`<div class="trial-form-grid">${fdSelect('classId','班级',classes,l.classId)}${fdInput('date',id?'上课日期':'首次上课日期','date',l.date)}${fdInput('start','开始时间','time',l.start)}${fdInput('end','结束时间','time',l.end)}${fdInput('teacher','任课老师','text',l.teacher)}${fdInput('room','教室','text',l.room)}${fdInput('capacity','人数上限','number',l.capacity)}${fdInput('hours','记录课时','number',l.hours)}${!id?fdInput('repeat','每周重复次数（含首次）','number','1'):''}</div>${acNote('note','备注',l.note)}<p class="hint">重复排课最多 52 次。任一课次有冲突时整批不保存。课时用于到课统计，不会自动扣费。</p>`,v=>acCommit(d=>{
  const count=id?1:Number(v.repeat);if(!Number.isInteger(count)||count<1||count>52)throw Error('重复次数须为 1 至 52 的整数。');
  for(let i=0;i<count;i++){const day=new Date(v.date+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+i*7);Academic.saveLesson(d,{...v,id,date:day.toISOString().slice(0,10)});}
 },id?'课次已更新':'排课已保存'),form=>{
  const select=form.elements.classId;const update=()=>{const c=data.classes.find(c=>c.id===select.value);if(c){form.elements.teacher.value=c.teacher||'';form.elements.room.value=c.room||'';form.elements.capacity.value=c.capacity||20;}};select.onchange=update;if(!id&&classId)update();
 });
}
function acBookingForm(){
 const lessons=data.lessons.filter(l=>l.status!=='已取消'&&l.date+'T'+l.end>acWallNow()&&!data.attendance.some(a=>a.lessonId===l.id));
 acDialog('新增约课',`${fdSelect('studentId','学员',acStudents())}${fdSelect('lessonId','课次',lessons.map(l=>[l.id,acLessonLabel(l)]))}<p id="academic-availability" class="fd-note">请选择课次查看人数。</p><p class="hint">在班学员已计入本班课次，无需重复预约；已停课、结业学员不可约课。</p>`,v=>acCommit(d=>Academic.book(d,v)),form=>{form.elements.lessonId.onchange=()=>{const l=lessons.find(l=>l.id===form.elements.lessonId.value);$('#academic-availability').textContent=l?`当前 ${Academic.roster(data,l.id).length} 人 / 上限 ${l.capacity} 人`:'请选择课次。';};});
}
function acAttendanceForm(lessonId){
 const lesson=data.lessons.find(l=>l.id===lessonId);
 if(!lesson||lesson.status==='已取消'){toast('该课次已取消或不存在');return;}
 const roster=Academic.roster(data,lessonId);
 const records=new Map(data.attendance.map(record=>[record.id,record]));
 const rows=roster.map(s=>{
  const record=records.get(s.attendanceId);
  const disabled=s.via==='历史点名'?'disabled':'';
  const amount=Number.isSafeInteger(record?.consumptionCents)?(record.consumptionCents/100).toFixed(2):'';
  return `<tr><td>${escapeHTML(s.name)}</td><td>${escapeHTML(s.via)}</td>
   <td><select ${disabled} data-student="${escapeHTML(s.id)}" aria-label="${escapeHTML(s.name)}点名状态"><option value="">未点名</option>${fdOptions(['出勤','请假','缺席'].map(v=>[v,v]),record?.status||'')}</select></td>
   <td><input type="text" inputmode="decimal" data-consumption-amount aria-label="${escapeHTML(s.name)}已核对课消金额（元）" placeholder="未提供" value="${amount}"></td>
   <td><input ${disabled} data-attendance-note="${escapeHTML(s.id)}" aria-label="${escapeHTML(s.name)}点名备注" maxlength="300" value="${escapeHTML(record?.note)}"></td></tr>`;
 }).join('');
 const html=`<p class="fd-note">${escapeHTML(acLessonLabel(lesson))} · ${lesson.hours} 课时。课次开始后可点名，修改记录时保留历史。</p>
  <div class="table-wrap"><table><thead><tr><th>学员</th><th>来源</th><th>点名状态</th><th>已核对课消金额（元）</th><th>备注</th></tr></thead><tbody>${rows||'<tr><td colspan="5">暂无学员，请先安排入班或约课。</td></tr>'}</tbody></table></div>
  <p class="hint">金额选填，仅用于课消报表。请填写本课次该学员实际已核对的金额，精确至分。留空表示未提供，填写 0 表示已核对为零。清空原金额并保存，即可撤销该金额。</p>`;
 acDialog('课次点名',html,roster.length?(v,form)=>acCommit(d=>{
  let changed=0;
  for(const select of form.querySelectorAll('[data-student]')){
   const row=select.closest('tr');
   const amount=row.querySelector('[data-consumption-amount]');
   const amountChanged=amount.value!==amount.defaultValue;
   if(!select.value){
    if(amountChanged)throw Error('请先选择该学员的点名状态，再登记课消金额。');
    continue;
   }
   const studentId=select.dataset.student;
   const student=roster.find(s=>s.id===studentId);
   const prior=records.get(student.attendanceId);
   const note=row.querySelector('[data-attendance-note]').value;
   if(!select.disabled&&(!prior||prior.status!==select.value||(prior.note||'')!==note)){
    const mark={lessonId,studentId,status:select.value,note};
    if(amountChanged)mark.consumptionAmount=amount.value;
    Academic.markAttendance(d,mark);
   }else if(amountChanged){
    Academic.setConsumptionAmount(d,lessonId,studentId,amount.value);
   }else continue;
   changed++;
  }
  if(!changed)throw Error('请新增点名或修改点名状态、备注、已核对课消金额后保存。');
 },'点名记录已保存'):null);
}
function acMakeupForm(attendanceId=''){
 const eligible=data.attendance.filter(a=>['缺席','请假'].includes(a.status)&&!data.makeups.some(m=>m.attendanceId===a.id&&m.status!=='已取消'));
 if(!eligible.length){toast('暂无待安排补课的请假或缺席记录');return;}
 acDialog('安排补课',`${fdSelect('attendanceId','原缺课记录',eligible.map(a=>{const l=data.lessons.find(l=>l.id===a.lessonId);return [a.id,`${a.studentName} · ${l?.date||''} · ${l?.courseName||''} · ${a.status}`];}),attendanceId)}${fdSelect('lessonId','补课课次',[])}<p class="hint">只显示原课之后的同课程有效课次。保存时再次校验重复补课、人数和学员时间冲突。</p>`,v=>acCommit(d=>Academic.planMakeup(d,v)),form=>{
  const update=()=>{const a=eligible.find(a=>a.id===form.elements.attendanceId.value),original=data.lessons.find(l=>l.id===a?.lessonId);const targets=original?data.lessons.filter(l=>l.status!=='已取消'&&l.courseId===original.courseId&&(l.date+l.start)>(original.date+original.end)&&l.date+'T'+l.start>acWallNow()):[];form.elements.lessonId.innerHTML='<option value="">请选择</option>'+fdOptions(targets.map(l=>[l.id,acLessonLabel(l)]));};form.elements.attendanceId.onchange=update;update();
 });
}
function acAdvisorForm(studentId=''){
 const a=data.advisors.find(a=>a.studentId===studentId&&a.status==='任职中')||{name:'',phone:'',note:''};
 acDialog('分配学管师',`${fdSelect('studentId','负责学员',data.students.map(s=>[s.id,s.name+(s.code?' · '+s.code:'')]),studentId)}${fdInput('name','学管师姓名','text',a.name)}${fdInput('phone','学管师联系方式','text',a.phone,false)}${acNote('note','跟进备注',a.note)}<p class="hint">每位学员保留一位当前学管师，调整分配不会改变任课老师。</p>`,v=>acCommit(d=>Academic.saveAdvisor(d,v)),form=>{form.elements.studentId.onchange=()=>{const value=data.advisors.find(a=>a.studentId===form.elements.studentId.value&&a.status==='任职中');form.elements.name.value=value?.name||'';form.elements.phone.value=value?.phone||'';form.elements.note.value=value?.note||'';};});
}
function acItemForm(id=''){
 const i=data.items.find(i=>i.id===id)||{name:'',code:'',unit:'件',price:'0',status:'启用'};
 acDialog(id?'编辑物品':'新增物品',`<div class="trial-form-grid">${fdInput('name','物品名称','text',i.name)}${fdInput('code','物品编号','text',i.code||'',false)}${fdInput('category','分类','text',i.category||'',false)}${fdInput('spec','规格','text',i.spec||'',false)}${fdInput('unit','单位','text',i.unit)}${fdInput('price','售价（元）','number',i.price)}${fdInput('purchasePrice','进价（元）','number',i.purchasePrice||'0',false)}${fdSelect('status','物品状态',acChoice(['启用','停用'],i.status),i.status)}</div><p class="hint">本机登记库存通过出入库流水调整，不代表原系统库存；售价不产生收费订单。</p>`,v=>acCommit(d=>Academic.saveItem(d,{...v,id})));
}
function acStockForm(itemId){
 const item=data.items.find(i=>i.id===itemId);
 acDialog(item.name+' · 出入库',`<p class="fd-note">本机登记库存：${Academic.stock(data,itemId)} ${escapeHTML(item.unit)}</p><div class="trial-form-grid">${fdSelect('kind','变动类型',[['入库','入库'],['出库','出库']],'入库')}${fdInput('quantity','数量','number','1')}</div>${fdInput('note','变动原因','text','')}<p class="hint">流水保存后不可删除。纠错请登记反向流水，并填写原因。</p>`,v=>acCommit(d=>Academic.moveStock(d,{...v,itemId})));
}
