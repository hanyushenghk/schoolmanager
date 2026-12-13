const assert = require('node:assert/strict');
const Reports = require('../public/reports-model.js');

const data = Reports.migrate({
  students: [
    {id:'s1',name:'学员甲',code:'ONE',status:'在读',campus:'北校',_source:{},sourceClassNames:'一班'},
    {id:'s2',name:'学员甲',code:'TWO',status:'在读',campus:'北校',_source:{},sourceClassNames:''},
    {id:'s3',name:'学员丙',status:'停课',campus:'南校'},
    {id:'s4',name:'学员丁',status:'在读',campus:'北校',_source:{}}
  ],
  leads: [
    {id:'l1',name:'甲',status:'转化成功',source:'转介绍',owner:'顾问甲'},
    {id:'l2',name:'乙',status:'待跟进',source:'推广'}
  ],
  reportRecordFacts: [
    {id:'fs1',kind:'students',recordId:'s1',registeredOn:'2026-02-28',referrer:'介绍甲',admissionStaff:'顾问甲'},
    {id:'fs2',kind:'students',recordId:'s2',registeredOn:'2026-02-30'},
    {id:'other',kind:'leads',recordId:'s2',createdOn:'2026-02-28',campus:'东校'},
    {id:'fl1',kind:'leads',recordId:'l1',createdOn:'2026-01-31',convertedOn:'2026-02-28',campus:'东校',stage:'商务阶段',validity:'有效'}
  ],
  orders: [
    {id:'o1',number:'ORDER-A',totalCents:1000,createdAt:'2026-02-01T16:00:00Z',closed:false,title:'套餐'},
    {id:'o2',number:'ORDER-B',totalCents:1000,createdAt:'2026-01-01T04:00:00Z',closed:true}
  ],
  ledger: [
    {id:'p1',kind:'payment',orderId:'o1',tx:'tx1',cents:101,at:'2026-02-28T16:00:00Z',method:'现金',studentName:'甲'},
    {id:'p2',kind:'payment',orderId:'o1',tx:'tx1',cents:202,at:'2026-02-28T16:00:00Z',method:'现金',studentName:'甲'},
    {id:'r1',kind:'refund',orderId:'o1',tx:'tx2',cents:-103,at:'2026-03-01T09:00:00+08:00',method:'转账',studentName:'甲'},
    {id:'t1',kind:'transfer_out',orderId:'o1',tx:'tx3',cents:-20},
    {id:'t2',kind:'transfer_in',orderId:'o1',tx:'tx3',cents:20}
  ],
  sourceFinanceRecords: [
    {id:'sr1',category:'收费',number:'S-001',date:'2026-03-01',account:'转账',campus:'南校',incomeCents:4200,expenseCents:0,operator:'经办甲',staff:'人员乙'},
    {id:'sr2',category:'退费',number:'S-002',date:'2026-03-01',account:'转账',campus:'南校',incomeCents:0,expenseCents:7},
    {id:'sr3',category:'采购',date:'2026-03-01',incomeCents:0,expenseCents:77777}
  ],
  financeEntries: [{id:'manual',amountCents:9000}],
  classes: [{id:'c1',name:'一班',status:'开课中',capacity:4,campus:'北校'}, {id:'c2',name:'二班',status:'开课中'}],
  enrollments: [
    {classId:'c1',studentId:'s1',status:'在班'},{classId:'c1',studentId:'s1',status:'在班'},
    {classId:'c2',studentId:'s1',status:'在班'},{classId:'c2',studentId:'s2',status:'已退班'}
  ],
  lessons: [
    {id:'a',classId:'c1',className:'一班',date:'2026-03-03',hours:1.25,status:'已排课',campus:'北校',teacher:'老师甲'},
    {id:'b',classId:'c1',date:'2026-03-04',hours:2,status:'已取消'}
  ],
  attendance: [
    {id:'a1',lessonId:'a',studentId:'s1',studentName:'同名学员',hours:0,status:'缺席',updatedAt:'2026-03-03T02:00:00Z'},
    {id:'a2',lessonId:'a',studentId:'s1',studentName:'同名学员',hours:1.25,status:'出勤',updatedAt:'2026-03-03T04:00:00Z'},
    {id:'a3',lessonId:'a',studentId:'s2',studentName:'同名学员',hours:0,status:'请假'}
  ],
  trials: [
    {id:'t1',name:'试听甲',personId:'leads:l1',date:'2026-03-01',course:'英语',attendance:'已到课',result:'转化成功'},
    {id:'t2',name:'试听甲',personId:'leads:l1',date:'2026-03-02',course:'数学',attendance:'已到课',result:'未转化'},
    {id:'t3',name:'试听乙',personId:'leads:l2',date:'2026-03-01',course:'英语',attendance:'已取消',result:'未转化'}
  ]
});
const original = JSON.stringify(data);
let count = 0;
function check(value, expected) { assert.deepEqual(value, expected); count++; }
function run(route, view, extra = {}) { return Reports.run(data, route, {view, ...extra}); }
function values(report) { return report.metrics.map(m => m.value); }

check(values(run('收费报表','localFees')), [2,'3.03','1.03','2.00']);
check(values(run('收费报表','localFees',{from:'2026-03-01',to:'2026-03-01'})), [2,'3.03','1.03','2.00']);
check(run('收费报表','localFees',{to:'2026-02-28'}).detailRows.length, 0);
check(values(run('收费报表','sourceFees')), [2,'42.00','0.07','41.93']);
const oldReceipt = {sourceFinanceRecords:[{id:'old', category:'收费', date:'2026-03-01', amountCents:703}]};
check(values(Reports.run(oldReceipt,'收费报表',{view:'sourceFees'})),[1,'7.03','0.00','7.03']);
check(values(run('收费报表','sourceFees',{campus:'南校',query:'S-002'})),[1,'0.00','0.07','-0.07']);
check(run('业绩报表','sourceAttribution').groupKeys,['未分配']);
check(values(run('收费报表','orders')), [2,'20.00','2.00','0.00']);

check(values(run('招生分析报表','leads')), [2,1,'50.0']);
check(values(run('招生分析报表','leadSources')), [2,1,0,0,1,'50.0',1,'50.0']);
check(run('招生分析报表','leadCreation',{campus:'东校'}).detailRows.length,1);
check(run('招生分析报表','leadCreation').undatedCount,1);
check(run('招生分析报表','leadConversions').detailRows.length,1);
check(run('招生分析报表','leadConversions').undatedCount,0);
check(values(run('招生分析报表','trials')), [2,1,1,1,'100.0']);
check(run('招生分析报表','funnel').groupKeys.includes('商务阶段'),true);

check(run('学员分析报表','students',{from:'2099-01-01'}).detailRows.length,4);
check(run('学员分析报表','registrations',{from:'2026-02-28',to:'2026-02-28'}).detailRows.length,1);
check(run('学员分析报表','registrations').undatedCount,3);
check(run('学员分析报表','studentReferrals').detailRows.length,1);
check(run('学员分析报表','unassigned').detailRows.map(row=>row[0]),['TWO']);
check(run('学员分析报表','studentAttendance').rows.length,2);
check(values(run('班级报表','classMembers')), [1,2,2]);
check(values(run('班级报表','classes')), [2,2,'25.0',1]);
check(values(run('课消报表','lessons')), [1,1,1.25,1]);
check(values(run('课消报表','attendance')), [2,1,1.25,'50.0']);
check(values(run('课消报表','attendance',{group:'老师甲',dimension:'teacher'})),[2,1,1.25,'50.0']);
check(run('招生分析报表','leads',{query:'此人不存在'}).rows.length,0);
check(run('业绩报表','admissionStaff').groupKeys,['顾问甲']);

assert.throws(()=>run('收费报表','localFees',{from:'2026-02-30'}),/有效起止日期/);count++;
assert.throws(()=>run('收费报表','localFees',{from:'2026-03-01',to:'2026-02-28'}),/有效起止日期/);count++;
for (const route of Reports.routes) {
  const entries = Reports.views(route);
  check(entries.length > 0, true);
  const ids = entries.map(entry => entry.id);
  check(new Set(ids).size,ids.length);
  for (const view of entries) {
    const blank = Reports.run(Reports.migrate({}),route,{view:view.id});
    assert.equal(blank.detailRows.length,0);
    assert.ok(blank.metrics.length > 0,view.id);
    const report = run(route,view.id);
    assert.ok(report.rows.every(row=>row.length===report.columns.length),view.id);
    assert.ok(report.detailRows.every(row=>row.length===report.detailColumns.length),view.id);
  }
}
check(JSON.stringify(data),original);
console.log(count+' report checks passed');
