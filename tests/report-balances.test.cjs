'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Reports = require('../public/reports-model.js');
const Academic = require('../public/academic-model.js');

test('原系统退费与商品已售数沿用采集值，缺失金额保留未知', () => {
  const data = {
    sourceFinanceRecords:[
      {category:'收费',number:'A',date:'2026-12-02',amountCents:900},
      {category:'退费',number:'B',date:'2026-12-03',amountCents:101},
      {category:'退费',number:'C',date:'2026-12-04'}
    ],
    sourceShopProducts:[
      {type:'物品',name:'练习册',sold:0,stock:1},{type:'物品',name:'水杯',sold:null,stock:5},
      {type:'课程',name:'数学',sold:7}
    ]
  };
  const run = (view, extra={}) => Reports.run(data,'收费报表',{view,...extra});
  assert.deepEqual(run('sourceRefunds',{to:'2026-12-03'}).metrics.map(m=>m.value),[1,'0.00','1.01','-1.01']);
  assert.deepEqual(run('sourceRefunds').metrics.map(m=>m.value),[2,'0.00','—','—']);
  assert.deepEqual(run('sourceGoods').metrics.map(m=>m.value),[2,0,1]);
});

const source = {system: 'test', capturedOn: '2026-12-01'};
function rosterFixture() {
  const ids = ['a','b','c','d'];
  const fact = (recordId, values) => ({kind: 'students', recordId, _source: source, ...values});
  return {
    students: ids.map(id => ({id, name: id, status:'在读', campus:'测试校区'})),
    reportRecordFacts: [
      fact('a', {walletCents: 101, arrearsCents: 0, remainingTuitionCents: 0, expiryOn: '2026-12-31', expiredQuantityText: '2.00', expiredCents: 0}),
      fact('b', {walletCents: 99, arrearsCents: 1321, remainingTuitionCents: 7200, expiryOn: '2027-01-01', expiredCents: 50}),
      fact('c', {walletCents: null, arrearsCents: null, remainingTuitionCents: null, expiryText: '不限', expiredCents: null})
    ]
  };
}

function values(report) { return Object.fromEntries(report.metrics.map(m => [m.label,m.value])); }

test('名册快照保留未知金额、零余额及原始有效期文字', () => {
  const data = rosterFixture();
  const run = view => Reports.run(data, '收费报表', {view});
  assert.deepEqual(values(run('studentWallet')), {'名册记录':3,'已知钱包余额':'2.00','余额未提供':1});
  assert.deepEqual(values(run('studentArrears')), {'名册记录':3,'有欠交':1,'已知欠交金额':'13.21','欠交金额未提供':1});
  assert.equal(values(Reports.run(data,'收费报表',{view:'studentWallet',query:'c'}))['已知钱包余额'],'—');
  const fees = Reports.run(data,'课消报表',{view:'studentFees',query:'不限'});
  assert.equal(fees.detailRows.length,1);
  assert.ok(fees.detailRows[0].includes('不限'));
});

test('预警边界与过期明细分别按快照日期和已登记数量、费用筛选', () => {
  const data = rosterFixture();
  const run = view => Reports.run(data,'课消报表',{view});
  const warnings = run('feeWarnings');
  assert.equal(warnings.detailRows.length,1);
  assert.ok(warnings.detailRows[0].includes('剩余学费≤0、30天内到期'));
  const expired = run('expiredFees');
  assert.equal(expired.detailRows.length,2);
  assert.deepEqual(values(expired), {'涉及学员':2,'已知过期费用':'0.50'});
  assert.equal(expired.columns.some(label=>label.includes('数量')),false);
});

test('套餐拆分后按交易去重，结转与关闭订单不重复计入', () => {
  const data = {
    orders:[{id:'o',number:'N',createdAt:'2026-12-01',lines:[{name:'甲',amountCents:101,quantity:1},{name:'乙',amountCents:50,quantity:2}]},{id:'closed',closed:true,createdAt:'2026-12-01',lines:[{name:'甲',amountCents:100}]}],
    ledger:[['payment',101,'p','甲'],['payment',50,'p','乙'],['refund',-40,'r','甲'],['transfer_in',11,'t','甲'],['transfer_out',-11,'t','乙']].map(([kind,cents,tx,courseName])=>({kind,cents,tx,courseName,orderId:'o',at:'2026-12-01T17:00:00Z'})),
    shopOrders:[{id:'s',status:'已完成',quantity:2,totalCents:200,productName:'练习册',updatedAt:'2026-12-03'}, {id:'v',status:'已取消',quantity:3,totalCents:300,updatedAt:'2026-12-03'}]
  };
  const run = (view, extra={})=>Reports.run(data,'收费报表',{view,...extra});
  assert.deepEqual(values(run('courseSales')), {'涉及订单':1,'课程行数':2,'已知订单面额':'1.51'});
  const receipts = run('courseReceipts',{from:'2026-12-02',to:'2026-12-02'});
  assert.deepEqual(values(receipts), {'涉及交易':2,'分摊行数':3,'已知收费':'1.51','已知退款':'0.40','已知净收款':'1.11'});
  assert.equal(run('refundSummary').detailRows.length,1);
  assert.deepEqual(values(run('completedShopSales')), {'已完成订单':1,'商品数量':2,'模拟面额':'2.00'});
});

test('可登记、修正、清除逐人课消金额，普通点名保留原金额及修订历史', () => {
  const data = Academic.migrate({
    lessons: [{id:'l', date:'2020-02-01', start:'15:00', hours:2, studentIds:['a','b']}],
    students: [{id:'a',name:'甲',walletCents:42000},{id:'b',name:'乙'}],
    ledger:[{id:'p',cents:9000}]
  });
  const mark = {lessonId:'l',studentId:'a',status:'出勤'};
  const set = value => Academic.setConsumptionAmount(data,'l','a',value);
  const original = Academic.markAttendance(data,mark);
  assert.equal(Object.hasOwn(original,'consumptionCents'),false);
  const monetary = () => [data.ledger, data.students];
  const beforeMoney = structuredClone(monetary());
  assert.equal(set('10.01').consumptionCents,1001);
  const correction = Academic.markAttendance(data,{...mark, note:'修正备注'});
  assert.equal(correction.consumptionCents,1001);
  assert.equal(correction.history.at(-1).consumptionCents,1001);
  const beforeError = structuredClone(data);
  for (const invalid of ['0.001','-1','1e2','NaN','十元']) {
    assert.throws(()=>set(invalid),/课消金额/);
    assert.throws(()=>Academic.markAttendance(data,{...mark,consumptionAmount:invalid}),/课消金额/);
  }
  assert.deepEqual(data,beforeError);
  // A former makeup participant may have an attendance record after leaving the roster.
  data.lessons[0].studentIds=['b'];
  assert.equal(Academic.roster(data,'l').find(s=>s.id==='a').via,'历史点名');
  assert.equal(set('0.00').consumptionCents,0);
  assert.equal(set('').consumptionCents,null);
  assert.equal(data.attendance[0].history.at(-1).consumptionCents,0);
  assert.equal(data.attendance[0].status,'出勤');
  assert.equal(data.attendance[0].hours,2);
  assert.equal(data.attendance.length,1);
  assert.throws(()=>Academic.setConsumptionAmount(data,'l','b','1'),/点名/);
  assert.equal(Academic.markAttendance(data,{...mark,studentId:'b',consumptionAmount:'0.29'}).consumptionCents,29);
  assert.deepEqual(monetary(),beforeMoney);
});

test('课消汇总和学员明细按上课日、最后点名统计，区分未知、零和修正', () => {
  const data = {
    courses:[{id:'c',price:9999}],
    students:[{id:'a',code:'01',name:'甲'},{id:'b',code:'02',name:'甲'}],
    lessons:[{id:'l',date:'2026-11-30',courseName:'美术',campus:'东校',className:'一班'},
      {id:'m',date:'2026-12-01',courseName:'历史',campus:'西校',className:'二班'}],
    attendance:[
      {id:'old',lessonId:'l',studentId:'a',status:'出勤',hours:3,consumptionCents:100,updatedAt:'2026-12-02'},
      {id:'new',lessonId:'l',studentId:'a',status:'出勤',hours:3,consumptionCents:1029,updatedAt:'2026-12-03'},
      {id:'zero',lessonId:'l',studentId:'b',status:'请假',hours:0,consumptionCents:0},
      {id:'legacy',lessonId:'m',studentId:'a',status:'出勤',hours:2}]
  };
  const run = (view,options={}) => Reports.run(data,'课消报表',{view,...options});
  const summary = run('consumptionSummary');
  assert.deepEqual(values(summary),{'涉及学员':2,'已核对金额':'10.29','金额已核对':2,'金额未提供':1});
  const december = run('consumptionSummary',{from:'2026-12-01',dimension:'month'});
  assert.deepEqual(december.rows,[['2026-12',1,'未提供',0,1]]);
  const east = run('studentConsumption',{campus:'东校',from:'2026-11-30',to:'2026-11-30'});
  assert.deepEqual(east.groupKeys,['甲 · 01','甲 · 02']);
  const zero = run('studentConsumption',{group:'甲 · 02'});
  assert.equal(values(zero)['已核对金额'],'0.00');
  assert.equal(zero.detailRows[0][zero.detailColumns.indexOf('金额登记状态')],'已核对');
  const unknown = run('studentConsumption',{query:'未提供'});
  assert.equal(unknown.detailRows.length,1);
  assert.equal(unknown.detailRows[0][unknown.detailColumns.indexOf('已核对课消（元）')],'—');
  const local = Academic.migrate(data);
  Academic.setConsumptionAmount(local,'l','a','');
  assert.equal(local.attendance.find(r=>r.id==='old').consumptionCents,100);
  assert.equal(local.attendance.find(r=>r.id==='new').consumptionCents,null);
  assert.equal(values(Reports.run(local,'课消报表',{view:'consumptionSummary'}))['已核对金额'],'0.00');
});
