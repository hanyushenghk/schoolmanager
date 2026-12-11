const assert=require('node:assert/strict');
const A=require('../public/academic-model.js');
const F=require('../public/family-model.js');
const priorFamily=global.Family,RealDate=Date;
global.Family=F;
global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:['2026-12-11T04:00:00Z']));}static now(){return new RealDate('2026-12-11T04:00:00Z').getTime();}};
let checks=0;
const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
const reject=(d,action,pattern)=>{const before=JSON.stringify(d);assert.throws(action,pattern);assert.equal(JSON.stringify(d),before,'rejected cross-module operation must preserve every record');checks++;};
const seed=()=>F.migrate(A.migrate({students:[{id:'s',name:'测试学员',status:'在读'}],classes:[{id:'cl',name:'测试班',courseId:'course',course:'测试课',teacher:'测试老师',room:'101',campus:'测试校区',status:'开课中',capacity:20}],courses:[{id:'course',name:'测试课',price:'100',unit:'课时',status:'启用'}],trials:[],orders:[],packages:[],ledger:[{id:'retained-finance',cents:123}]}));
try{
 const d=seed();
 const lesson=A.saveLesson(d,{classId:'cl',date:'2026-12-10',start:'09:00',end:'10:00',teacher:'测试老师',room:'101',hours:1,capacity:20});
 // The lesson has no enrollment, booking, or attendance relation. Its membership is a historical snapshot.
 lesson.studentIds=['s'];
 const comment=F.saveLessonComment(d,{lessonId:lesson.id,studentId:'s',content:'课堂测试记录',author:'测试老师',status:'草稿'});
 eq(F.lessonLinked(d,lesson.id),true,'draft comment protects lesson');
 reject(d,()=>A.saveLesson(d,{...lesson,start:'11:00',end:'12:00'}),/家校点评/);
 reject(d,()=>A.cancelLesson(d,lesson.id),/家校点评/);
 F.setLessonCommentStatus(d,comment.id,'已展示');
 reject(d,()=>A.saveLesson(d,{...lesson,date:'2026-12-09'}),/家校点评/);
 reject(d,()=>A.cancelLesson(d,lesson.id),/家校点评/);
 F.setLessonCommentStatus(d,comment.id,'已撤回');
 reject(d,()=>A.saveLesson(d,{...lesson,teacher:'另一老师'}),/家校点评/);
 reject(d,()=>A.cancelLesson(d,lesson.id),/家校点评/);
 eq(A.linked(d,'students','s'),true,'academic deletion guard sees family comment');
 eq(A.linked(d,'classes','cl'),true,'comment protects class');
 reject(d,()=>A.remove(d,'classes','cl'),/业务记录/);
 eq(d.ledger,[{id:'retained-finance',cents:123}],'family linkage never changes finance');
 // Isolate family links: no lessons, enrollments or attendance remain in this separate fixture.
 const n=seed();
 eq(A.linked(n,'students','s'),false,'no pre-existing academic student links');
 eq(A.linked(n,'classes','cl'),false,'no pre-existing academic class links');
 const notice=F.saveFamilyNotice(n,{title:'测试家校通知',body:'只在本机展示',author:'测试老师',classId:'cl',studentIds:['s'],status:'草稿'});
 eq(A.linked(n,'students','s'),true,'family recipient prevents generic student deletion');
 eq(A.linked(n,'classes','cl'),true,'family notice prevents class deletion');
 reject(n,()=>A.remove(n,'classes','cl'),/业务记录/);
 F.setNoticeStatus(n,notice.id,'已展示');
 reject(n,()=>A.remove(n,'classes','cl'),/业务记录/);
 F.setNoticeStatus(n,notice.id,'已撤回');
 reject(n,()=>A.remove(n,'classes','cl'),/业务记录/);
 eq(A.linked(n,'students','s'),true,'withdrawal preserves historic recipient relation');
 const r=seed();
 F.saveParentReview(r,{studentId:'s',teacher:'测试老师',date:'2026-12-11',rating:5,content:'代录测试',recorder:'测试教务'});
 eq(A.linked(r,'students','s'),true,'parent review protects referenced student independently');
 console.log(checks+' family integration checks passed');
}finally{
 global.Date=RealDate;
 if(priorFamily===undefined)delete global.Family;else global.Family=priorFamily;
}
