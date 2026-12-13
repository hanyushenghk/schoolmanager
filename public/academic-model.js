'use strict';
// Academic records are browser-local. Attendance hours never change money ledgers.
const Academic = (() => {
 const collections=['enrollments','lessons','bookings','attendance','makeups','advisors','items','stockMoves'];
 const attendanceStatuses=['出勤','请假','缺席'];
 const uid=()=>crypto.randomUUID(), now=()=>new Date().toISOString();
 const wallNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).replace(' ','T');
 const today=()=>wallNow().slice(0,10);
 const ensure=(v,m)=>{if(!v)throw Error(m);};
 const text=(v)=>String(v??'').trim();
 const integer=(v,min=1,max=500)=>{const n=Number(v);ensure(Number.isSafeInteger(n)&&n>=min&&n<=max,`数量须为 ${min} 至 ${max} 的整数。`);return n;};
 function decimal(v,label,max=999999999){const s=text(v);ensure(/^\d+(\.\d{1,2})?$/.test(s)&&Number(s)<=max,`${label}须为非负数，最多两位小数。`);return Number(s);}
 function migrate(raw){const d=structuredClone(raw);for(const k of collections)if(!Array.isArray(d[k]))d[k]=[];return d;}
 const getStudent=(d,id)=>{const s=d.students.find(s=>s.id===id);ensure(s,'学员不存在。');return s;};
 const activeStudent=(d,id)=>{const s=getStudent(d,id);ensure(s.status==='在读','只能为在读学员办理入班或约课。');return s;};
 const getClass=(d,id)=>{const c=d.classes.find(c=>c.id===id);ensure(c,'班级不存在。');return c;};
 function classCourse(d,id){const c=d.classes.find(c=>c.id===id);return c&&(c.courseId?d.courses.find(x=>x.id===c.courseId):d.courses.find(x=>x.name===c.course));}
 function getLesson(d,id){const l=d.lessons.find(l=>l.id===id);ensure(l,'课次不存在。');return l;}
 function activeLesson(d,id){const l=getLesson(d,id);ensure(l.status!=='已取消','课次已取消。');return l;}
 const activeMembers=(d,id)=>d.enrollments.filter(e=>e.classId===id&&e.status==='在班');
 const overlap=(a,b)=>a.date===b.date&&a.start<b.end&&b.start<a.end;
 function participantIds(d,l){return [...new Set([...(l.studentIds||[]),...d.bookings.filter(b=>b.lessonId===l.id&&b.status==='已预约').map(b=>b.studentId),...d.makeups.filter(m=>m.lessonId===l.id&&m.status!=='已取消').map(m=>m.studentId)])];}
 function latestAttendance(d,lessonId,studentId){
  let latest;
  for(const record of d.attendance){
   if(record.lessonId!==lessonId||record.studentId!==studentId)continue;
   if(!latest||String(record.updatedAt||'')>=String(latest.updatedAt||''))latest=record;
  }
  return latest;
 }
 function roster(d,id){const l=getLesson(d,id);return [...new Set([...participantIds(d,l),...d.attendance.filter(a=>a.lessonId===id).map(a=>a.studentId)])].map(studentId=>{const s=getStudent(d,studentId),a=latestAttendance(d,id,studentId);return {...s,attendanceStatus:a?.status||'未点名',attendanceId:a?.id||'',via:d.makeups.some(m=>m.lessonId===id&&m.studentId===studentId&&m.status!=='已取消')?'补课':(l.studentIds||[]).includes(studentId)?'班级':d.bookings.some(b=>b.lessonId===id&&b.studentId===studentId&&b.status==='已预约')?'约课':'历史点名'};});}
 function studentConflict(d,studentId,l,ignoreId=l.id){
  ensure(!d.lessons.some(x=>x.id!==ignoreId&&x.status!=='已取消'&&overlap(l,x)&&participantIds(d,x).includes(studentId)),'学员在该时段已有其他课次。');
  ensure(!(d.trials||[]).some(t=>t.personId==='students:'+studentId&&t.attendance!=='已取消'&&overlap(l,t)),'学员在该时段已有试听。');
 }
 function sharesTrialLesson(l,t){return t.type==='跟班试听'&&t.classId===l.classId&&t.date===l.date&&t.start===l.start&&t.end===l.end;}
 function trialResourceConflict(l,t){return t.attendance!=='已取消'&&overlap(l,t)&&!sharesTrialLesson(l,t)&&((t.classId&&t.classId===l.classId)||(text(t.teacher)&&text(t.teacher)===l.teacher)||(text(t.room)&&text(t.room)===l.room&&text(t.campus)===text(l.campus)));}
 function validateTrial(d,row){
  if(row.attendance==='已取消')return '';
  const lessons=d.lessons.filter(l=>l.status!=='已取消'&&overlap(l,row));
  if(row.personId?.startsWith('students:')&&lessons.some(l=>participantIds(d,l).includes(row.personId.slice(9))))return '该学员在此时段已有正式课次，请调整试听时间。';
  if(lessons.some(l=>trialResourceConflict(l,row)))return '试听与正式课次的老师、教室或班级冲突；跟班试听须匹配同班同一时段。';
  return '';
 }
 function lessonChecks(d,l){
  ensure(!d.lessons.some(x=>x.id!==l.id&&x.status!=='已取消'&&overlap(l,x)&&(x.classId===l.classId||x.teacher===l.teacher||(x.room===l.room&&(x.campus||'')===(l.campus||'')))),'班级、老师或教室在该时段冲突。');
  ensure(!(d.trials||[]).some(t=>trialResourceConflict(l,t)),'老师、教室或班级在该时段已有试听安排。');
  const ids=participantIds(d,l);ensure(ids.length<=l.capacity,'人数超过课次容量。');for(const id of ids)studentConflict(d,id,l);
 }
 function linked(d,kind,id){
  if(typeof Family!=='undefined'&&Family.linked(d,kind,id))return true;
  if(typeof Teaching!=='undefined'&&Teaching.linked(d,kind,id))return true;
  if(kind==='students')return d.advisors.some(a=>a.studentId===id)||d.enrollments.some(e=>e.studentId===id)||d.bookings.some(b=>b.studentId===id)||d.attendance.some(a=>a.studentId===id)||d.makeups.some(m=>m.studentId===id)||d.lessons.some(l=>(l.studentIds||[]).includes(id));
  if(kind==='classes')return d.lessons.some(l=>l.classId===id)||d.enrollments.some(e=>e.classId===id)||d.advisors.some(a=>a.classId===id)||(d.trials||[]).some(t=>t.classId===id);
  if(kind==='courses'){const c=d.courses.find(c=>c.id===id);return d.classes.some(b=>b.courseId===id||(!b.courseId&&b.course===c?.name))||d.lessons.some(l=>l.courseId===id)||(d.ledger||[]).some(l=>l.courseId===id)||(d.orders||[]).some(o=>o.lines.some(l=>l.courseId===id))||(d.packages||[]).some(p=>p.items.some(i=>i.courseId===id))||(d.trials||[]).some(t=>t.courseId===id);}
  return false;
 }
 function saveCourse(d,v){
  const old=v.id?d.courses.find(c=>c.id===v.id):null;ensure(!v.id||old,'课程不存在。');const name=text(v.name);ensure(name,'请输入课程名称。');ensure(!d.courses.some(c=>c.id!==v.id&&c.name===name),'课程名称已存在。');decimal(v.price,'课程单价');ensure(['启用','停用'].includes(v.status)||old?.status===v.status,'课程状态无效。');ensure(text(v.unit),'请输入计费单位。');
  const c={...old,id:old?.id||uid(),name,subject:text(v.subject),price:text(v.price),unit:text(v.unit),status:v.status};
  if(old&&old.name!==name){ensure(!linked(d,'courses',old.id),'课程已有业务关联，不能改名；可新建课程或停用旧课程。');}
  if(old)d.courses[d.courses.indexOf(old)]=c;else d.courses.push(c);return c;
 }
 function saveClass(d,v){
  const old=v.id?d.classes.find(c=>c.id===v.id):null;ensure(!v.id||old,'班级不存在。');const course=d.courses.find(c=>c.id===v.courseId);ensure(course&&course.status!=='停用','请选择启用课程。');const name=text(v.name),capacity=integer(v.capacity===undefined||v.capacity===''?30:v.capacity);ensure(name,'请输入班级名称。');ensure(!d.classes.some(c=>c.id!==v.id&&c.name===name),'班级名称已存在。');
  ensure(['未开班','开课中','已结业','未结业','未知'].includes(v.status)||old?.status===v.status,'班级状态无效。');ensure(capacity>=activeMembers(d,v.id).length,'班级容量不能少于在班人数。');
  if(old&&linked(d,'classes',old.id)){const priorCourse=classCourse(d,old.id);ensure(priorCourse?priorCourse.id===course.id:!d.lessons.some(l=>l.classId===old.id)&&!(d.trials||[]).some(t=>t.classId===old.id),'班级已有课程历史，不能更换所属课程。');}
  const c={...old,id:old?.id||uid(),name,courseId:course.id,course:course.name,teacher:text(v.teacher),room:text(v.room),campus:text(v.campus)||old?.campus||'指南针测试校区',capacity,status:v.status};
  if(old)d.classes[d.classes.indexOf(old)]=c;else d.classes.push(c);return c;
 }
 function remove(d,kind,id){ensure(['courses','classes','items'].includes(kind),'不支持删除此类型。');const row=d[kind].find(r=>r.id===id);ensure(row,'记录不存在。');ensure(kind==='items'?!d.stockMoves.some(m=>m.itemId===id):!linked(d,kind,id),'已有业务记录，不能删除；请停用或结业。');d[kind]=d[kind].filter(r=>r.id!==id);}
 function enroll(d,v){
  const s=activeStudent(d,v.studentId),c=getClass(d,v.classId);ensure(c.status!=='已结业','已结业班级不能入班。');ensure(!activeMembers(d,c.id).some(e=>e.studentId===s.id),'学员已在该班级。');ensure(activeMembers(d,c.id).length<(c.capacity||30),'班级已满。');
  const changes=d.lessons.filter(l=>l.classId===c.id&&l.status!=='已取消'&&l.date+'T'+l.start>wallNow()&&!d.attendance.some(a=>a.lessonId===l.id)).map(l=>({...l,studentIds:[...new Set([...(l.studentIds||[]),s.id])]}));
  for(const l of changes)lessonChecks(d,l);
  const e={id:uid(),classId:c.id,className:c.name,studentId:s.id,studentName:s.name,status:'在班',at:now()};d.enrollments.push(e);for(const l of changes)d.lessons[d.lessons.findIndex(x=>x.id===l.id)]=l;return e;
 }
 function leave(d,v){const e=d.enrollments.find(e=>e.id===v.enrollmentId&&e.status==='在班');ensure(e,'在班记录不存在。');e.status='已退班';e.leftAt=now();for(const l of d.lessons.filter(l=>l.classId===e.classId&&l.status!=='已取消'&&l.date+'T'+l.start>wallNow()&&!d.attendance.some(a=>a.lessonId===l.id))){l.studentIds=(l.studentIds||[]).filter(id=>id!==e.studentId);}return e;}
 function validDate(v){ensure(/^\d{4}-\d{2}-\d{2}$/.test(v),'请填写有效日期。');const d=new Date(v+'T12:00:00Z');ensure(!Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v,'日期不存在。');}
 function saveLesson(d,v){
  const old=v.id?d.lessons.find(l=>l.id===v.id):null;ensure(!old||typeof Family==='undefined'||!Family.linked(d,'lessons',old.id),'课次已有家校点评或评价，不能改排。');ensure(!v.id||old,'课次不存在。');ensure(!old||old.status!=='已取消','已取消课次不能编辑，请新建课次。');ensure(!old||!d.attendance.some(a=>a.lessonId===old.id),'已点名课次不能改排；可修正点名。');
  const c=getClass(d,v.classId),course=classCourse(d,c.id);ensure(c.status!=='已结业'&&course&&course.status!=='停用','班级已结业或课程未关联/已停用，不能排课。');
  validDate(v.date);ensure(/^([01]\d|2[0-3]):[0-5]\d$/.test(v.start)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end)&&v.start<v.end,'开始、结束时间无效。');const hours=decimal(v.hours,'课时',24);ensure(hours>0,'课时必须大于 0。');const teacher=text(v.teacher),room=text(v.room);ensure(teacher&&room,'请填写老师和教室。');
  ensure(!old||old.classId===c.id||!d.bookings.some(b=>b.lessonId===old.id)&&!d.makeups.some(m=>m.lessonId===old.id),'已有约课或补课关联，不能更换班级。');
  const l={...old,id:old?.id||uid(),classId:c.id,className:c.name,courseId:course.id,courseName:course.name,date:v.date,start:v.start,end:v.end,teacher,room,campus:c.campus||'',capacity:integer(v.capacity===undefined||v.capacity===''?(c.capacity||30):v.capacity),hours,note:text(v.note),studentIds:old&&old.classId===c.id?[...(old.studentIds||[])]:activeMembers(d,c.id).map(e=>e.studentId),status:'已排课',updatedAt:now()};
  lessonChecks(d,l);
  for(const m of d.makeups.filter(m=>m.lessonId===l.id&&m.status!=='已取消')){const source=getLesson(d,m.fromLessonId);ensure(l.date+'T'+l.start>source.date+'T'+source.end&&l.courseId===source.courseId,'改排不能让补课早于原课或改变课程。');}
  if(old)d.lessons[d.lessons.indexOf(old)]=l;else d.lessons.push(l);return l;
 }
 function cancelLesson(d,id){const l=activeLesson(d,id);ensure(typeof Family==='undefined'||!Family.linked(d,'lessons',id),'课次已有家校点评或评价，不能取消。');ensure(!d.attendance.some(a=>a.lessonId===id),'已点名课次不能取消。');l.status='已取消';l.cancelledAt=now();for(const b of d.bookings.filter(b=>b.lessonId===id&&b.status==='已预约')){b.status='已取消';b.cancelledAt=now();}for(const m of d.makeups.filter(m=>m.lessonId===id&&m.status==='待补课')){m.status='已取消';m.cancelledAt=now();}return l;}
 function book(d,v){const l=activeLesson(d,v.lessonId),s=activeStudent(d,v.studentId);ensure(l.date+'T'+l.end>wallNow(),'已结束课次不能约课。');ensure(!d.attendance.some(a=>a.lessonId===l.id),'已点名课次不能新增约课。');ensure(!participantIds(d,l).includes(s.id),'学员已在该课次名单。');ensure(participantIds(d,l).length<l.capacity,'课次已满。');studentConflict(d,s.id,l);const b={id:uid(),lessonId:l.id,studentId:s.id,studentName:s.name,status:'已预约',at:now()};d.bookings.push(b);return b;}
 function cancelBooking(d,id){const b=d.bookings.find(b=>b.id===id&&b.status==='已预约');ensure(b,'有效约课记录不存在。');ensure(!d.attendance.some(a=>a.lessonId===b.lessonId&&a.studentId===b.studentId),'已点名约课不能取消。');b.status='已取消';b.cancelledAt=now();return b;}
 function consumptionAmountCents(value){
  const amount=text(value);
  if(!amount)return null;
  decimal(amount,'已核对课消金额');
  const [whole,fraction='']=amount.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
 }
 function saveAttendanceRecord(d,record,previous){
  if(!previous){d.attendance.push(record);return record;}
  const entry={status:previous.status,hours:previous.hours,note:previous.note,at:previous.updatedAt};
  if(Object.hasOwn(previous,'consumptionCents'))entry.consumptionCents=previous.consumptionCents;
  record.history=[...(previous.history||[]),entry];
  d.attendance[d.attendance.indexOf(previous)]=record;
  return record;
 }
 function setConsumptionAmount(d,lessonId,studentId,value){
  const previous=latestAttendance(d,lessonId,studentId);
  ensure(previous,'请先为该学员点名。');
  const cents=consumptionAmountCents(value);
  if(cents===(previous.consumptionCents??null))return previous;
  return saveAttendanceRecord(d,{...previous,consumptionCents:cents,updatedAt:now()},previous);
 }
 function markAttendance(d,v){
  const l=activeLesson(d,v.lessonId);ensure(l.date+'T'+l.start<=wallNow(),'课次尚未开始，不能点名。');ensure(participantIds(d,l).includes(v.studentId),'学员不在本课次名单中。');ensure(attendanceStatuses.includes(v.status),'点名状态无效。');const s=getStudent(d,v.studentId),old=latestAttendance(d,l.id,s.id);
  if(old&&v.status==='出勤')ensure(!d.makeups.some(m=>m.attendanceId===old.id&&m.status!=='已取消'),'已安排补课，请先取消补课后改为出勤。');
  const a={...old,id:old?.id||uid(),lessonId:l.id,classId:l.classId,courseId:l.courseId,studentId:s.id,studentName:s.name,status:v.status,hours:v.status==='出勤'?l.hours:0,note:text(v.note),updatedAt:now()};
  if(Object.hasOwn(v,'consumptionAmount'))a.consumptionCents=consumptionAmountCents(v.consumptionAmount);
  saveAttendanceRecord(d,a,old);
  for(const m of d.makeups.filter(m=>m.lessonId===l.id&&m.studentId===s.id&&m.status!=='已取消')){m.status=v.status==='出勤'?'已完成':'待补课';m.completedAt=v.status==='出勤'?now():'';}return a;
 }
 function planMakeup(d,v){
  const a=d.attendance.find(a=>a.id===v.attendanceId);ensure(a&&['请假','缺席'].includes(a.status),'只能为请假或缺席记录安排补课。');ensure(!d.makeups.some(m=>m.attendanceId===a.id&&m.status!=='已取消'),'该缺课已有补课安排。');const from=activeLesson(d,a.lessonId),target=activeLesson(d,v.lessonId),s=activeStudent(d,a.studentId);
  ensure(target.courseId===from.courseId,'补课必须选择相同课程。');ensure(target.date+'T'+target.start>from.date+'T'+from.end&&target.date+'T'+target.start>wallNow(),'请选择原课之后、尚未开始的课次。');ensure(!d.attendance.some(x=>x.lessonId===target.id),'已点名课次不能安排补课。');ensure(!participantIds(d,target).includes(s.id),'学员已经在目标课次，不可重复补课。');ensure(participantIds(d,target).length<target.capacity,'目标课次已满。');studentConflict(d,s.id,target);
  const m={id:uid(),attendanceId:a.id,fromLessonId:from.id,lessonId:target.id,studentId:s.id,studentName:s.name,status:'待补课',at:now()};d.makeups.push(m);return m;
 }
 function cancelMakeup(d,id){const m=d.makeups.find(m=>m.id===id&&m.status!=='已取消');ensure(m,'补课记录不存在或已取消。');ensure(m.status!=='已完成'&&!d.attendance.some(a=>a.lessonId===m.lessonId&&a.studentId===m.studentId&&a.status==='出勤'),'已出勤补课不能取消；请先修正点名。');m.status='已取消';m.cancelledAt=now();return m;}
 function saveAdvisor(d,v){const student=getStudent(d,v.studentId),name=text(v.name);ensure(name,'请输入学管师姓名。');const old=d.advisors.find(a=>a.studentId===student.id&&a.status==='任职中'),at=now(),a={id:uid(),studentId:student.id,studentName:student.name,studentCode:student.code||'',name,phone:text(v.phone),note:text(v.note),status:'任职中',at,updatedAt:at};if(old){old.status='已取消';old.endedAt=at;}d.advisors.push(a);return a;}
 function cancelAdvisor(d,id){const a=d.advisors.find(a=>a.id===id&&a.status==='任职中');ensure(a,'当前学管师任职记录不存在。');a.status='已取消';a.endedAt=now();return a;}
 function saveItem(d,v){const old=v.id?d.items.find(i=>i.id===v.id):null;ensure(!v.id||old,'物品不存在。');const name=text(v.name),code=text(v.code),unit=text(v.unit);ensure(name&&unit,'请输入物品名称和单位。');ensure(!code||!d.items.some(i=>i.id!==v.id&&i.code===code),'物品编号重复。');decimal(v.price,'物品单价');if(text(v.purchasePrice))decimal(v.purchasePrice,'进价');ensure(['启用','停用'].includes(v.status),'物品状态无效。');if(old&&old.unit!==unit)ensure(!d.stockMoves.some(m=>m.itemId===old.id),'已有库存流水，不能修改单位。');const item={...old,id:old?.id||uid(),name,code,unit,price:text(v.price),category:text(v.category),spec:text(v.spec),purchasePrice:text(v.purchasePrice),status:v.status,updatedAt:now()};if(old)d.items[d.items.indexOf(old)]=item;else d.items.push(item);return item;}
 function stock(d,id){return d.stockMoves.filter(m=>m.itemId===id).reduce((n,m)=>n+m.delta,0);}
 function moveStock(d,v){const item=d.items.find(i=>i.id===v.itemId&&i.status==='启用');ensure(item,'请选择启用物品。');ensure(['入库','出库'].includes(v.kind),'库存操作无效。');const quantity=integer(v.quantity,1,1000000),delta=v.kind==='入库'?quantity:-quantity;ensure(text(v.note),'请填写库存变动原因。');ensure(stock(d,item.id)+delta>=0,'库存不足。');const m={id:uid(),itemId:item.id,itemName:item.name,unit:item.unit,kind:v.kind,quantity,delta,note:text(v.note),at:now()};d.stockMoves.push(m);return m;}
 return {collections,attendanceStatuses,migrate,today,validateTrial,classCourse,activeMembers,roster,linked,saveCourse,saveClass,remove,enroll,leave,saveLesson,cancelLesson,book,cancelBooking,markAttendance,setConsumptionAmount,planMakeup,cancelMakeup,saveAdvisor,cancelAdvisor,saveItem,moveStock,stock};
})();
if(typeof module!=='undefined')module.exports=Academic;
