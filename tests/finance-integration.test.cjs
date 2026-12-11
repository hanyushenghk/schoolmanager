const assert = require('node:assert/strict');
const FrontDesk = require('../public/frontdesk-model.js');
global.Finance = require('../public/finance-model.js');
const Finance = global.Finance;
const RealDate = Date;
let clock = '2026-12-11T04:00:00Z';
global.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [clock])); }
  static now() { return new RealDate(clock).getTime(); }
};
let checks = 0;
const same = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const rejected = (d, action, pattern) => {
  const before = JSON.stringify(d);
  assert.throws(action, pattern);
  assert.equal(JSON.stringify(d), before, 'rejected operation must preserve all records');
  checks++;
};
try {
  const d = Finance.migrate(FrontDesk.migrate({
    students: [{ id: 'student', name: '测试学员' }],
    courses: [{ id: 'course', name: '测试课程', price: '100', status: '启用' }, { id: 'other', name: '第二课程', price: '50', status: '启用' }],
    trials: []
  }));
  const order = FrontDesk.createOrder(d, { studentId: 'student', courseId: 'course', quantity: 2 });
  FrontDesk.pay(d, { orderId: order.id, amount: '200', method: '现金' });
  const invoice = Finance.saveInvoice(d, { orderId: order.id, date: '2026-12-11', amount: '180', title: '测试抬头', number: 'TEST-001', status: '草稿', operator: '测试经办人' });
  rejected(d, () => FrontDesk.refund(d, { orderId: order.id, courseId: 'course', amount: '21', reason: '测试', method: '现金' }), /发票/);
  FrontDesk.refund(d, { orderId: order.id, courseId: 'course', amount: '20', reason: '测试', method: '现金' });
  same(Finance.netReceived(d, order.id), 18000);
  Finance.voidInvoice(d, invoice.id, { date: '2026-12-11', operator: '测试经办人', reason: '测试作废' });
  FrontDesk.refund(d, { orderId: order.id, courseId: 'course', amount: '10', reason: '测试', method: '现金' });
  FrontDesk.carry(d, { orderId: order.id, fromCourseId: 'course', toCourseId: 'other', amount: '50', reason: '测试结转' });
  same(Finance.summary(d), { incomeCents: 20000, expenseCents: 3000, netCents: 17000, count: 3 });
  same(Finance.integrity(d).filter(i => i.level === 'error'), []);
  const second = FrontDesk.createOrder(d, { studentId: 'student', courseId: 'course', quantity: 1 });
  const lock = Finance.closePeriod(d, { month: '2026-12', operator: '测试经办人', reason: '月结联动测试' });
  rejected(d, () => FrontDesk.pay(d, { orderId: second.id, amount: '100', method: '现金' }), /已结账/);
  rejected(d, () => FrontDesk.refund(d, { orderId: order.id, courseId: 'course', amount: '1', reason: '测试', method: '现金' }), /已结账/);
  rejected(d, () => FrontDesk.carry(d, { orderId: order.id, fromCourseId: 'course', toCourseId: 'other', amount: '1', reason: '测试' }), /已结账/);
  Finance.unlockPeriod(d, lock.id, { operator: '测试经办人', reason: '继续测试' });
  FrontDesk.pay(d, { orderId: second.id, amount: '100', method: '现金' });
  same(Finance.netReceived(d, second.id), 10000);
  // 16:00 UTC is midnight in the configured business timezone.
  clock = '2026-12-31T16:00:00Z';
  const january = Finance.closePeriod(d, { month: '2027-01', operator: '测试经办人', reason: '时区边界测试' });
  rejected(d, () => FrontDesk.refund(d, { orderId: second.id, courseId: 'course', amount: '1', reason: '跨月', method: '现金' }), /2027-01 已结账/);
  Finance.unlockPeriod(d, january.id, { operator: '测试经办人', reason: '完成测试' });
  same(Finance.integrity(d).filter(i => i.level === 'error'), []);
} finally {
  global.Date = RealDate;
  delete global.Finance;
}
console.log(checks + ' finance integration checks passed');
