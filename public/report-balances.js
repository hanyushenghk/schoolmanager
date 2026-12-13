'use strict';

const ReportBalances = (() => {
  const yuan = cents => (cents / 100).toFixed(2);
  const metric = (label, value, unit = '') => ({label, value, unit});
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  const isMoney = Number.isSafeInteger;
  const knownSum = (rows, key) => {
    const known = rows.filter(row => isMoney(row[key]));
    return known.length ? yuan(sum(known, key)) : '—';
  };
  const known = (row, key) => isMoney(row[key]) ? row[key] : null;

  function rosterBalances(data) {
    const students = new Map((data.students || []).map(student => [student.id, student]));
    const records = new Map();
    for (const fact of data.reportRecordFacts || []) {
      if (fact.kind !== 'students' || !students.has(fact.recordId)) continue;
      const student = students.get(fact.recordId);
      const hasBalance = ['walletCents','arrearsCents','remainingTuitionCents','remainingQuantityText','expiryOn','expiredQuantityText','expiredCents']
        .some(key => Object.hasOwn(fact, key));
      if (!hasBalance) continue;
      records.set(student.id, {
        id: student.id, name: student.name, code: student.code,
        campus: fact.campus || student.campus, status: student.status,
        walletCents: known(fact, 'walletCents'), arrearsCents: known(fact, 'arrearsCents'),
        remainingTuitionCents: known(fact, 'remainingTuitionCents'), remainingQuantityText: fact.remainingQuantityText,
        expiryOn: fact.expiryOn, expiryText: fact.expiryOn || fact.expiryText, expiredQuantityText: fact.expiredQuantityText, expiredCents: known(fact, 'expiredCents'),
        captured: fact._source?.capturedOn || '', provenance: '原系统学员名册'
      });
    }
    return [...records.values()];
  }

  function warningReasons(row) {
    const reasons = [];
    if (isMoney(row.remainingTuitionCents) && row.remainingTuitionCents <= 0) reasons.push('剩余学费≤0');
    const isoDay = /^\d{4}-\d{2}-\d{2}$/;
    if (isoDay.test(row.expiryOn) && isoDay.test(row.captured)) {
      const days = (Date.parse(row.expiryOn) - Date.parse(row.captured)) / 86400000;
      if (days >= 0 && days <= 30) reasons.push('30天内到期');
    }
    return reasons;
  }

  function hasExpiredBalance(row) {
    if (isMoney(row.expiredCents) && row.expiredCents > 0) return true;
    const quantity = String(row.expiredQuantityText ?? '').trim();
    return /^\d+(\.\d+)?$/.test(quantity) && Number(quantity) > 0;
  }

  function walletMetrics(rows) {
    return [metric('名册记录', rows.length, '人'), metric('已知钱包余额', knownSum(rows, 'walletCents'), '元'),
      metric('余额未提供', rows.filter(row => row.walletCents === null).length, '人')];
  }

  function arrearsMetrics(rows) {
    return [metric('名册记录', rows.length, '人'),
      metric('有欠交', rows.filter(row => row.arrearsCents > 0).length, '人'),
      metric('已知欠交金额', knownSum(rows, 'arrearsCents'), '元'),
      metric('欠交金额未提供', rows.filter(row => row.arrearsCents === null).length, '人')];
  }

  function tuitionMetrics(rows) {
    return [metric('学员数', rows.length, '人'), metric('已知剩余学费', knownSum(rows, 'remainingTuitionCents'), '元'),
      metric('剩余学费未提供', rows.filter(row => row.remainingTuitionCents === null).length, '人')];
  }

  function courseSales(data, schoolDate) {
    return (data.orders || []).flatMap(order => {
      if (order.closed) return [];
      return (order.lines || []).map(line => ({
        orderId: order.id, number: order.number, studentName: order.studentName,
        campus: order.campus, date: schoolDate(order.createdAt), course: line.name,
        lineCents: known(line, 'amountCents'), quantity: line.quantity, provenance: order._demo ? '演示数据' : '本机订单'
      }));
    });
  }

  function courseReceipts(data, schoolDate) {
    const orders = new Map((data.orders || []).map(order => [order.id, order]));
    return (data.ledger || []).filter(line => line.kind === 'payment' || line.kind === 'refund').map(line => {
      const order = orders.get(line.orderId);
      const isRefund = line.kind === 'refund';
      const cents = known(line, 'cents');
      return {
        date: schoolDate(line.at), campus: line.campus || order?.campus, number: order?.number,
        tx: line.tx || line.id, studentName: line.studentName, course: line.courseName,
        kind: isRefund ? '退费' : '收费', method: line.method, reason: line.note,
        receivedCents: isRefund ? 0 : cents, refundedCents: isRefund && cents !== null ? -cents : (isRefund ? null : 0),
        netCents: cents, provenance: line._demo ? '演示数据' : '本机收费流水'
      };
    });
  }

  function paymentMetrics(rows) {
    return [metric('涉及交易', new Set(rows.map(row => row.tx)).size, '笔'),
      metric('分摊行数', rows.length, '行'), metric('已知收费', knownSum(rows, 'receivedCents'), '元'),
      metric('已知退款', knownSum(rows, 'refundedCents'), '元'), metric('已知净收款', knownSum(rows, 'netCents'), '元')];
  }

  function completedShopOrders(data, schoolDate) {
    return (data.shopOrders || []).filter(order => order.status === '已完成').map(order => ({
      ...order, product: order.productName, date: schoolDate(order.updatedAt),
      totalCents: known(order, 'totalCents'), provenance: order._demo ? '演示数据' : '本机模拟订单'
    }));
  }

  function consumptionFacts(data, attendance) {
    const students = new Map((data.students || []).map(student => [student.id, student]));
    return attendance(data).map(mark => {
      const student = students.get(mark.studentId);
      const name = mark.studentName || student?.name || '姓名未提供';
      const code = student?.code || mark.studentId;
      const consumptionCents = known(mark, 'consumptionCents');
      return {...mark, studentName: code ? name + ' · ' + code : name, consumptionCents,
        amountStatus: consumptionCents === null ? '未提供' : '已核对'};
    });
  }

  function consumptionMetrics(rows) {
    const recorded = rows.filter(row => row.consumptionCents !== null);
    return [metric('涉及学员', new Set(rows.map(r => r.studentId)).size, '人'),
      metric('已核对金额', recorded.length ? yuan(sum(recorded, 'consumptionCents')) : '未提供', '元'),
      metric('金额已核对', recorded.length, '人次'), metric('金额未提供', rows.length - recorded.length, '人次')];
  }

  function views(schoolDate, attendance) {
    const nameFields = [['name','姓名'],['code','学号'],['campus','校区']];
    const captured = ['captured','名册采集日期'];
    const feeFields = [...nameFields,['status','学员状态'],['remainingTuitionCents','剩余学费（元）',yuan],
      ['remainingQuantityText','剩余数量（原口径）'],['expiryText','有效期至'],captured];
    const txFields = [['date','发生日期'],['tx','交易号'],['number','订单号'],['studentName','学员'],['course','课程'],
      ['kind','类型'],['method','方式'],['receivedCents','收费（元）',yuan],
      ['refundedCents','退费（元）',yuan],['netCents','净收款（元）',yuan],['provenance','记录来源']];
    const rosterScope = '金额取导入学员名册采集时的记录，合计仅含已提供金额。';
    const sourceView = (id, label, scope, read, measure, fields) => ({
      id, label, scope: rosterScope + scope, dimensions: ['campus','status'], dated: false, read, measure, fields
    });
    const consumptionView = {
      dated: true, read: data => consumptionFacts(data, attendance), measure: consumptionMetrics,
      scope: '按上课日期统计，每名学员每个课次取最近一次点名。金额仅取点名时登记的已核对课消金额，未填写的人次单列，明确填写的零元计入已核对人次。',
      fields: [['date','上课日期'],['studentName','学员'],['course','课程'],['className','班级'],
        ['teacher','任课老师'],['campus','校区'],['status','点名状态'],['consumptionCents','已核对课消（元）',yuan],
        ['amountStatus','金额登记状态'],['note','点名备注']]
    };

    return {
      '收费报表': [
        sourceView('studentWallet','学员电子钱包统计','',rosterBalances,walletMetrics,
          [...nameFields,['status','学员状态'],['walletCents','钱包余额（元）',yuan],captured]),
        sourceView('studentArrears','学员欠交查询','正数记入欠交人数。',rosterBalances,arrearsMetrics,
          [...nameFields,['status','学员状态'],['arrearsCents','欠交金额（元）',yuan],captured]),
        {id:'courseSales',label:'课程销售汇总表',dimensions:['course','month','campus','provenance'],dated:true,
          scope:'按创建日汇总本机未关闭订单的课程行。金额为优惠后订单面额。套餐拆为各课程后，跨课程订单数在合计中去重。',
          read:data=>courseSales(data,schoolDate),measure:rows=>[metric('涉及订单',new Set(rows.map(r=>r.orderId)).size,'单'),
            metric('课程行数',rows.length,'行'),metric('已知订单面额',knownSum(rows,'lineCents'),'元')],
          fields:[['date','创建日期'],['number','订单号'],['studentName','学员'],['course','课程'],['quantity','订单数量'],
            ['lineCents','课程面额（元）',yuan],['provenance','记录来源']]},
        {id:'courseReceipts',label:'课程实收分摊',dimensions:['course','month','kind','method','campus'],dated:true,
          scope:'按实际收退款发生日期汇总本机课程分摊行，同一交易在合计中只计一次。课程金额结转单独记录。',
          read:data=>courseReceipts(data,schoolDate),measure:paymentMetrics,fields:txFields},
        {id:'refundSummary',label:'本机退费汇总表',dimensions:['course','method','month','campus'],dated:true,
          scope:'按退费登记日汇总本机课程退款，退费金额以正数显示。',read:data=>courseReceipts(data,schoolDate).filter(r=>r.kind==='退费'),
          measure:rows=>[metric('退费交易',new Set(rows.map(r=>r.tx)).size,'笔'),metric('已知退费',knownSum(rows,'refundedCents'),'元')],
          fields:[['date','退费日期'],['number','订单号'],['tx','交易号'],['studentName','学员'],['course','课程'],['method','方式'],
            ['refundedCents','退费（元）',yuan],['reason','退费原因']]},
        {id:'sourceGoods',label:'原商城物品销量',dimensions:['product','campus','status'],dated:false,
          scope:'按原商城物品页采集时的累计已售件数汇总。校区沿用商品展示范围。明细中的库存和销量分别取自原表。',
          read:data=>(data.sourceShopProducts || []).filter(item=>item.type==='物品').map(item=>({
            product:item.name, campus:item.campusText, status:item.status, sold:known(item,'sold'), stock:known(item,'stock'),
            captured:item._source?.capturedOn
          })),
          measure:rows=>{
            const knownRows=rows.filter(row=>Number.isSafeInteger(row.sold));
            return [metric('物品条目',rows.length,'项'),metric('已知累计销量',knownRows.length?sum(knownRows,'sold'):'—','件'),
              metric('销量未提供',rows.length-knownRows.length,'项')];
          },
          fields:[['product','物品名称'],['campus','适用校区'],['status','状态'],['sold','累计已售（件）'],['stock','库存（件）'],['captured','采集日期']]},
        {id:'completedShopSales',label:'物品销售汇总表（模拟）',dimensions:['product','month','provenance'],dated:true,
          scope:'按完成日期统计本机商城模拟订单的商品件数和订单面额。',read:data=>completedShopOrders(data,schoolDate),
          measure:rows=>[metric('已完成订单',rows.length,'单'),metric('商品数量',sum(rows,'quantity'),'件'),
            metric('模拟面额',knownSum(rows,'totalCents'),'元')],fields:[['date','完成日期'],['number','订单号'],['studentName','学员'],
            ['product','商品'],['quantity','件数'],['totalCents','模拟面额（元）',yuan],['provenance','记录来源']]}
      ],
      '课消报表': [
        {...consumptionView, id:'consumptionSummary', label:'课消汇总表', dimensions:['course','month','teacher','className','campus','status']},
        {...consumptionView, id:'studentConsumption', label:'学员课消明细表', dimensions:['studentName','course','month','className','teacher','campus','status']},
        sourceView('studentFees','学员费用表','剩余数量沿用原计费单位，逐人展示。',rosterBalances,tuitionMetrics,feeFields),
        sourceView('feeWarnings','学员费用预警查询','列出剩余学费≤0元，或有效期在采集当日至其后30天（含）内的学员。两项均满足时只计一人。',
          data=>rosterBalances(data).map(row=>({...row,reasons:warningReasons(row).join('、')})).filter(row=>row.reasons),
          tuitionMetrics,[...feeFields,['reasons','预警原因']]),
        sourceView('expiredFees','过期费用查询','列出名册记录的过期费用或过期数量大于零的学员。过期数量只按人展示。',
          data=>rosterBalances(data).filter(hasExpiredBalance),
          rows=>[metric('涉及学员',rows.length,'人'),metric('已知过期费用',knownSum(rows,'expiredCents'),'元')],
          [...nameFields,['status','学员状态'],['expiredQuantityText','过期数量（原口径）'],['expiredCents','过期费用（元）',yuan],captured])
      ]
    };
  }

  return {views};
})();

if (typeof module !== 'undefined') module.exports = ReportBalances;
