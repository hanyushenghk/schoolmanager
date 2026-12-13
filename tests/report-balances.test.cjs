'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Reports = require('../public/reports-model.js');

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
