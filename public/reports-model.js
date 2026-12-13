'use strict';

const Reports = (() => {
  const collections = ['sourceReportSnapshots', 'reportRecordFacts'];
  const missing = '未提供';
  const blank = '—';
  const dimensions = {
    product: '商品', source: '招生来源', owner: '责任人', status: '状态', campus: '校区', month: '月份',
    teacher: '任课老师', course: '课程', method: '收付账户 / 方式', kind: '收付类型',
    className: '班级名称', advisor: '学管师', attribution: '业绩归属', provenance: '记录来源',
    stage: '当前销售阶段', intentLevel: '意向级别', validity: '有效标记', referrer: '介绍人',
    admissionSource: '报名来源', admissionStaff: '报名经办人', studentName: '学员'
  };
  const dateFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
  });

  function validDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const time = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }

  function schoolDate(value) {
    if (typeof value !== 'string') return '';
    if (validDay(value)) return value;
    if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || !validDay(value.slice(0, 10))) return '';
    if (!/([+-]\d{2}:?\d{2}|Z)$/i.test(value)) return value.slice(0, 10);
    const time = Date.parse(value);
    if (!Number.isFinite(time)) return '';
    const parts = Object.fromEntries(dateFormat.formatToParts(time).map(p => [p.type, p.value]));
    return [parts.year, parts.month, parts.day].join('-');
  }

  function records(data, key) { return Array.isArray(data[key]) ? data[key] : []; }
  function byId(data, key) { return new Map(records(data, key).map(row => [row.id, row])); }
  function groupBy(rows, keyOf) {
    const result = new Map();
    for (const row of rows) {
      const key = keyOf(row);
      if (!result.has(key)) result.set(key, []);
      result.get(key).push(row);
    }
    return result;
  }
  const label = value => String(value ?? '').trim() || missing;
  const money = cents => Number.isSafeInteger(cents) ? (cents / 100).toFixed(2) : blank;
  const percent = (part, total) => total ? (part * 100 / total).toFixed(1) : blank;
  const sum = (rows, field) => rows.reduce((n, r) => n + r[field], 0);
  const unique = (rows, field) => new Set(rows.map(r => r[field]).filter(Boolean)).size;
  const metric = (label, value, unit = '') => ({label, value, unit});
  const origin = row => row._source ? '原系统导入' : row._demo ? '演示数据' : '本机名册 / 记录';
  const isConverted = row => ['已转化', '转化成功'].includes(row.status);

  function factsFor(data, kind) {
    return new Map(records(data, 'reportRecordFacts')
      .filter(r => r.kind === kind).map(r => [r.recordId, r]));
  }

  function leads(data) {
    const facts = factsFor(data, 'leads');
    return records(data, 'leads').map(row => {
      const info = facts.get(row.id) || {};
      return {
        ...row, owner: label(row.owner), campus: label(row.campus || info.campus),
        stage: row.stage || info.stage || row.status, intentLevel: row.intentLevel || info.intentLevel,
        validity: row.validity || info.validity, created: schoolDate(row.createdOn || info.createdOn),
        converted: schoolDate(row.convertedOn || info.convertedOn), provenance: origin(row)
      };
    });
  }
  function sourceMetrics(rows) {
    const validCount = state => unique(rows.filter(row => row.validity === state), 'id');
    const count = unique(rows, 'id');
    const valid = validCount('有效'), invalid = validCount('无效'), pending = validCount('待定');
    return [metric('客户数', count, '人'), metric('有效', valid, '人'), metric('无效', invalid, '人'),
      metric('待定', pending, '人'), metric('其他或未标记', count-valid-invalid-pending, '人'),
      metric('有效率', percent(valid,count), '%'), ...leadMetrics(rows).slice(1)];
  }
  function leadMetrics(rows) {
    const converted = unique(rows.filter(isConverted), 'id');
    const count = unique(rows, 'id');
    return [metric('意向人数', count, '人'), metric('当前已转化', converted, '人'),
      metric('当前转化占比', percent(converted, count), '%')];
  }

  function students(data) {
    const facts = factsFor(data, 'students');
    const advisors = groupBy(records(data, 'advisors').filter(r => r.status === '任职中'), r => r.studentId);
    return records(data, 'students').map(row => {
      const info = facts.get(row.id) || {};
      return {
        ...row, campus: label(row.campus || info.campus),
        referrer: row.referrer || info.referrer, admissionStaff: row.admissionStaff || info.admissionStaff,
        admissionSource: row.admissionSource || info.admissionSource,
        date: schoolDate(row.registeredOn || info.registeredOn),
        advisor: (advisors.get(row.id) || []).map(a => a.name).filter(Boolean).join('、') || missing,
        provenance: origin(row)
      };
    });
  }
  function unassigned(data) {
    const assignedIds = new Set(memberships(data).map(row => row.studentId));
    return students(data).filter(row => {
      if (row.status !== '在读' || assignedIds.has(row.id)) return false;
      if (row._source) {
        if (typeof row.sourceClassNames === 'string') return row.sourceClassNames.trim() === '';
        return Array.isArray(row.sourceClassNames) && row.sourceClassNames.length === 0;
      }
      return true;
    });
  }
  function studentMetrics(rows) {
    return [metric('学员人数', unique(rows, 'id'), '人'),
      metric('在读', unique(rows.filter(r => r.status === '在读'), 'id'), '人'),
      metric('停课', unique(rows.filter(r => r.status === '停课'), 'id'), '人'),
      metric('其他状态', unique(rows.filter(r => !['在读','停课'].includes(r.status)), 'id'), '人')];
  }

  function trials(data) {
    return records(data, 'trials').map(row => ({
      ...row, date: schoolDate(row.date), status: row.attendance, campus: label(row.campus),
      person: row.personId || JSON.stringify([row.name, row.phone]), provenance: origin(row)
    }));
  }
  function trialMetrics(rows) {
    const active = rows.filter(r => r.attendance !== '已取消');
    const attended = active.filter(r => r.attendance === '已到课');
    const arrived = unique(attended, 'person');
    const converted = unique(attended.filter(r => r.result === '转化成功'), 'person');
    return [metric('有效试听', active.length, '次'), metric('预约人数', unique(active, 'person'), '人'),
      metric('到课人数', arrived, '人'), metric('转化人数', converted, '人'),
      metric('到课后转化率', percent(converted, arrived), '%')];
  }

  function memberships(data) {
    const classes = byId(data, 'classes');
    const students = byId(data, 'students');
    const active = records(data, 'enrollments').filter(e => e.status === '在班');
    return [...groupBy(active, e => JSON.stringify([e.classId, e.studentId])).values()].map(([e]) => {
      const cl = classes.get(e.classId) || {};
      return {...e, name: students.get(e.studentId)?.name || e.studentName,
        campus: label(cl.campus), className: cl.name || e.className,
        teacher: cl.teacher, course: cl.course, provenance: origin(e)};
    });
  }
  function memberMetrics(rows) {
    return [metric('在班学员', unique(rows, 'studentId'), '人'), metric('在班人次', rows.length, '人次'),
      metric('涉及班级', unique(rows, 'classId'), '个')];
  }

  function classes(data) {
    const members = groupBy(memberships(data), m => m.classId);
    return records(data, 'classes').map(row => ({
      ...row, campus: label(row.campus), memberCount: members.get(row.id)?.length || 0,
      capacityValue: Number.isSafeInteger(row.capacity) && row.capacity > 0 ? row.capacity : null,
      provenance: origin(row)
    }));
  }
  function classMetrics(rows) {
    const known = rows.filter(r => r.capacityValue !== null);
    return [metric('班级数', unique(rows, 'id'), '个'), metric('在班人次', sum(rows, 'memberCount'), '人次'),
      metric('已知班额利用率', percent(sum(known, 'memberCount'), sum(known, 'capacityValue')), '%'),
      metric('班额未知班级', rows.length - known.length, '个')];
  }

  function lessons(data) {
    return records(data, 'lessons').map(row => ({
      ...row, date: schoolDate(row.date), campus: label(row.campus), course: row.courseName,
      hundredthHours: Math.round(Number(row.hours || 0) * 100), provenance: origin(row)
    }));
  }

  function lessonMetrics(rows) {
    const active = rows.filter(r => r.status !== '已取消');
    return [metric('有效排课', active.length, '次'), metric('已取消', rows.length - active.length, '次'),
      metric('排课课时', sum(active,'hundredthHours') / 100, '课时'),
      metric('排课班级', unique(active,'classId'), '个')];
  }

  function attendance(data) {
    const lessonMap = byId(data, 'lessons');
    const marks = records(data, 'attendance');
    return [...groupBy(marks, a => JSON.stringify([a.lessonId, a.studentId])).values()].map(group => {
      const a = group.reduce((last, next) => String(next.updatedAt || '') >= String(last.updatedAt || '') ? next : last);
      const lesson = lessonMap.get(a.lessonId) || {};
      return {...a, date: schoolDate(lesson.date), campus: label(lesson.campus), teacher: lesson.teacher,
        className: lesson.className, course: lesson.courseName, provenance: origin(a),
        hundredthHours: a.status === '出勤' ? Math.round(Number(a.hours || 0) * 100) : 0};
    });
  }

  function attendanceMetrics(rows) {
    const present = rows.filter(r => r.status === '出勤');
    return [metric('已点名人次', rows.length, '人次'), metric('出勤人次', present.length, '人次'),
      metric('出勤课时', sum(rows, 'hundredthHours') / 100, '课时'),
      metric('已点名出勤率', percent(present.length, rows.length), '%')];
  }

  function localFees(data) {
    const orders = byId(data, 'orders');
    const cash = records(data, 'ledger').filter(e => ['payment', 'refund'].includes(e.kind));
    // A package payment may have several course allocations sharing one transaction.
    const transactions = groupBy(cash, e => JSON.stringify([e.tx || e.id, e.orderId, e.kind]));
    return [...transactions.values()].map(lines => {
      const e = lines[0];
      const o = orders.get(e.orderId) || {};
      const net = sum(lines, 'cents');
      return {number: e.tx || e.id, orderNumber: o.number, date: schoolDate(e.at),
        name: e.studentName, campus: label(e.campus || o.campus), method: e.method,
        provenance: origin(e), kind: e.kind === 'payment' ? '收费' : '退费',
        attribution: o.performanceOwner || '未分配', income: e.kind === 'payment' ? net : 0,
        refund: e.kind === 'refund' ? -net : 0, net};
    });
  }

  function sourceFees(data) {
    const rows = records(data, 'sourceFinanceRecords').filter(r => ['收费', '退费'].includes(r.category));
    return rows.map(row => {
      // Older imports store the absolute amount on only one side of the receipt.
      const income = row.incomeCents ?? (row.category === '收费' ? row.amountCents : 0);
      const refund = row.expenseCents ?? (row.category === '退费' ? row.amountCents : 0);
      return {
        number: row.number || row.id, date: schoolDate(row.date), name: row.studentName,
        campus: label(row.campus), method: row.account, provenance: '原系统财务流水',
        kind: row.category, attribution: row.performanceOwner || '未分配', income, refund,
        net: Number.isSafeInteger(income) && Number.isSafeInteger(refund) ? income - refund : undefined
      };
    });
  }

  function cashMetrics(rows) {
    const total = key => rows.every(row => Number.isSafeInteger(row[key])) ? money(sum(rows, key)) : blank;
    return [metric('交易笔数', rows.length, '笔'), metric('收费', total('income'), '元'),
      metric('退费', total('refund'), '元'), metric('净收款', total('net'), '元')];
  }

  function orders(data) {
    const payments = groupBy(records(data, 'ledger').filter(r => r.kind === 'payment'), r => r.orderId);
    const refunds = groupBy(records(data, 'ledger').filter(r => r.kind === 'refund'), r => r.orderId);
    return records(data, 'orders').map(row => {
      const paid = sum(payments.get(row.id) || [], 'cents');
      const refunded = -sum(refunds.get(row.id) || [], 'cents');
      const payable = !row.closed && !refunded;
      const status = row.closed ? '已关闭' : refunded ? '有退费' : paid === row.totalCents ? '已付清' : paid ? '部分付款' : '待付款';
      return {...row, status, date: schoolDate(row.createdAt), campus: label(row.campus),
        paid, refunded, due: payable ? Math.max(0, row.totalCents - paid) : 0, provenance: origin(row)};
    });
  }

  function orderMetrics(rows) {
    return [metric('订单', rows.length, '单'), metric('订单面额', money(sum(rows, 'totalCents')), '元'),
      metric('当前净收款', money(sum(rows, 'paid') - sum(rows, 'refunded')), '元'),
      metric('当前可收尾款', money(sum(rows, 'due')), '元')];
  }

  const leadFields = [['name','意向学员'],['source','招生来源'],['owner','责任人'],['status','当前状态'],
    ['stage','销售阶段'],['validity','有效标记'],['intentLevel','意向级别'],
    ['created','录入日期'],['converted','转化日期'],['campus','校区'],['provenance','记录来源']];
  const studentFields = [['code','学号'],['name','学员'],['status','当前状态'],['course','名册课程'],
    ['advisor','学管师'],['date','报名日期'],['campus','校区'],['admissionSource','报名来源'],
    ['admissionStaff','报名经办人'],['referrer','介绍人'],['provenance','记录来源']];
  const memberFields = [['name','学员'],['className','班级'],['course','课程'],['teacher','任课老师'],
    ['campus','校区'],['provenance','记录来源']];
  const cashFields = [['number','交易号 / 收据号'],['date','交易日期'],['name','学员'],['campus','校区'],
    ['method','收付账户 / 方式'],['kind','类型'],['income','收费（元）',money],
    ['refund','退费（元）',money],['net','净收款（元）',money],['provenance','记录来源']];
  const lessonFields = [['date','上课日期'],['className','班级'],['course','课程'],['teacher','老师'],
    ['start','开始时间'],['end','结束时间'],['hours','排课课时'],['status','状态'],['campus','校区'],['provenance','记录来源']];
  const leadScope = '按当前意向名册去重。已转化采用“已转化”或“转化成功”状态。';
  const memberScope = '按当前在班关系统计。同一学员在不同班级分别计为在班人次，总人数按学员编号去重。';
  const lessonScope = '按上课日期统计课表上的课次和排课课时，已取消课次单列。';
  const localCashScope = '按前台收费或退费发生日期统计，同笔课程分摊合并。校区取交易或订单记载值，结转、手工收支和商城模拟订单单独核算。';
  const sourceCashScope = '按导入的原系统收据日期统计。若一项金额有缺失，该组合计显示为「—」。';
  const performanceScope = '金额按明确记录的业绩归属汇总，缺失归属列为未分配。';
  const validityScope = '按当前客户名册汇总，有效率为标记有效人数除以全部客户数，转化占比为当前已转化人数除以全部客户数。';
  const referralScope = '统计名册明确登记介绍人的学员，每名学员按编号计一次。';
  const attendanceFields = [['date','上课日期'],['className','班级'],['course','课程'],['teacher','老师'],
    ['studentName','学员'],['status','点名结果'],['hundredthHours','出勤课时',v=>v/100],['campus','校区']];

  function view(id, label, dimensions, dated, scope, read, measure, fields) {
    return {id, label, dimensions: dimensions.split(' '), dated, scope, read, measure, fields};
  }

  const catalog = {
    '招生分析报表': [
      view('leads','意向名册','source status owner campus',false,leadScope,leads,leadMetrics,leadFields),
      view('leadSources','招生来源分析','source owner campus validity',false,validityScope,leads,sourceMetrics,leadFields),
      view('intentLevels','意向级别分析','intentLevel validity campus',false,validityScope,leads,sourceMetrics,leadFields),
      view('funnel','销售漏斗','stage owner campus',false,'按客户当前所在阶段计数，每人只归入一个阶段。'+validityScope,leads,sourceMetrics,leadFields),
      view('referrals','学员转介绍统计','referrer admissionSource campus',false,referralScope,d=>students(d).filter(r=>r.referrer),studentMetrics,studentFields),
      view('leadCreation','意向录入','month source owner campus',true,'按已知录入日期统计意向客户及其当前转化情况。',d=>leads(d).map(r=>({...r,date:r.created})),leadMetrics,leadFields),
      view('leadConversions','期间转化','month source owner campus',true,'按有明确转化日期的客户记录统计。',d=>leads(d).filter(r=>r.converted || isConverted(r)).map(r=>({...r,date:r.converted})),r=>[metric('有日期的转化人数',unique(r,'id'),'人')],leadFields),
      view('trials','试听到课与转化','course owner source campus month',true,'按试听日期统计，取消预约从有效试听中剔除。转化率按到课的不同人员计算。',trials,trialMetrics,
        [['date','试听日期'],['name','试听人员'],['course','课程'],['owner','责任人'],['source','招生来源'],['campus','校区'],['attendance','到课状态'],['result','试听结果']])
    ],
    '学员分析报表': [
      view('students','学员名册','status campus course advisor',false,'按学员编号统计当前名册及状态。',students,studentMetrics,studentFields),
      view('paused','停课学员明细','campus course advisor',false,'按名册当前停课状态列出学员。',d=>students(d).filter(r=>r.status==='停课'),studentMetrics,studentFields),
      view('activeCourses','在读课程统计','course campus advisor',false,'统计在读学员名册的就读课程字段，多课程组合按名册原文展示。',d=>students(d).filter(r=>r.status==='在读'),studentMetrics,studentFields),
      view('unassigned','未分班学员','campus course advisor',false,'统计当前在读且没有在班关系的学员。导入学员还须有明确的空班级名单，缺少原班级资料的学员不计入。',unassigned,studentMetrics,studentFields),
      view('studentReferrals','转介绍统计','referrer admissionSource campus',false,referralScope,d=>students(d).filter(r=>r.referrer),studentMetrics,studentFields),
      view('studentAttendance','学员出勤汇总','studentName className month campus',true,'按上课日期和点名结果汇总，同一学员同一课次只计最后一次记录。学员分组显示姓名与编号。',d=>attendance(d).map(r=>({...r,studentName:label(r.studentName)+' · '+(r.studentId||missing)})),attendanceMetrics,attendanceFields),
      view('registrations','报名日期统计','month campus course status',true,'按报名日期统计学员，状态和课程取当前名册。',students,studentMetrics,studentFields),
      view('enrollments','在班学员','className course teacher campus',false,memberScope,memberships,memberMetrics,memberFields)
    ],
    '收费报表': [
      view('localFees','本机收费流水','method kind month campus',true,localCashScope,localFees,cashMetrics,cashFields),
      view('sourceFees','原系统收费流水','month method kind campus',true,sourceCashScope,sourceFees,cashMetrics,cashFields),
      view('sourceRefunds','原系统退费汇总表','month method campus',true,sourceCashScope+'仅计入退费收据。',d=>sourceFees(d).filter(row=>row.kind==='退费'),cashMetrics,cashFields),
      view('orders','订单收款进度','status month campus',true,'按订单创建日期筛选，金额反映当前收款进度。已关闭和发生退款的订单不再收取尾款。',orders,orderMetrics,
        [['number','订单号'],['date','创建日期'],['studentName','学员'],['title','项目'],['status','状态'],['totalCents','面额（元）',money],['paid','累计收费（元）',money],['refunded','累计退款（元）',money],['due','可收尾款（元）',money],['campus','校区']])
    ],
    '课消报表': [
      view('attendance','点名课时','course teacher className campus month status',true,'按上课日期汇总最近一次有效点名，按学员累加出勤课时。已登记的实际课消金额可在课消汇总表查看。',attendance,attendanceMetrics,
        attendanceFields),
      view('lessons','排课课时','teacher course className campus month',true,lessonScope,lessons,lessonMetrics,lessonFields)
    ],
    '业绩报表': [
      view('leadOwners','招生责任人转化','owner source status campus',false,leadScope,leads,leadMetrics,leadFields),
      view('admissionStaff','报名经办人统计','admissionStaff admissionSource month campus',true,'按报名日期统计工作人员登记的报名学员，缺失经办人单列。',students,studentMetrics,studentFields),
      view('instructors','任课老师授课统计','teacher month course campus',true,lessonScope,lessons,lessonMetrics,lessonFields),
      view('instructorAttendance','任课老师点名课时','teacher course month campus',true,'按上课日期汇总任课老师名下的点名人次、出勤人次及出勤课时。',attendance,attendanceMetrics,attendanceFields),
      view('advisorLoad','学管师带生统计','advisor campus course',false,'按当前学管师分配统计名册人员和在读人数。',students,studentMetrics,studentFields),
      view('localAttribution','本机收款归属','attribution month campus',true,performanceScope+localCashScope,localFees,cashMetrics,[...cashFields,['attribution','业绩归属']]),
      view('sourceAttribution','原系统收款归属核对','attribution month campus',true,performanceScope+sourceCashScope,sourceFees,cashMetrics,[...cashFields,['attribution','业绩归属']])
    ],
    '班级报表': [
      view('classes','班级规模','status campus course teacher',false,'班额利用率仅统计有明确容量的班级，在班人数取当前登记的在班关系。',classes,classMetrics,
        [['name','班级'],['course','课程'],['teacher','老师'],['campus','校区'],['status','班级状态'],['memberCount','在班人数'],['capacityValue','班额'],['provenance','记录来源']]),
      view('classMembers','分班名册','className course teacher campus',false,memberScope,memberships,memberMetrics,memberFields),
      view('classSchedule','班级排课','className teacher course month campus',true,lessonScope,lessons,lessonMetrics,lessonFields)
    ]
  };

  // Published pages load the balance reports before this script.
  const balances = typeof ReportBalances !== 'undefined' ? ReportBalances :
    (typeof module !== 'undefined' ? require('./report-balances.js') : null);
  if (balances) {
    for (const [route, reports] of Object.entries(balances.views(schoolDate, attendance))) catalog[route].push(...reports);
  }

  function views(route) {
    return (catalog[route] || []).map(v => ({
      id:v.id, label:v.label, dated:v.dated, scope:v.scope,
      dimensions:v.dimensions.map(id=>({id,label:dimensions[id] || id}))
    }));
  }

  function detailRow(row, fields) {
    return fields.map(([key, , format]) => {
      const value = row[key];
      if (value === undefined || value === null || value === '') return blank;
      return format ? format(value) : value;
    });
  }

  function displayMetric(metric) {
    return metric.unit === '%' && metric.value !== blank ? metric.value + '%' : metric.value;
  }

  function run(data, route, options = {}) {
    const entries = catalog[route];
    if (!entries) throw Error('报表类型无效。');
    const selected = options.view ? entries.find(v => v.id === options.view) : entries[0];
    if (!selected) throw Error('子报表无效。');
    const dimension = options.dimension || selected.dimensions[0];
    if (!selected.dimensions.includes(dimension)) throw Error('分组维度无效。');
    const from = selected.dated && options.from, to = selected.dated && options.to;
    if ((from && !validDay(from)) || (to && !validDay(to)) || (from && to && from > to)) {
      throw Error('请输入有效起止日期，开始日期须早于或等于结束日期。');
    }
    const facts = selected.read(data);
    const campuses = [...new Set(facts.map(row=>label(row.campus)))].sort();
    const groupOf = row => dimension === 'month' ? (row.date?.slice(0,7) || missing) : label(row[dimension]);
    const query = String(options.query || '').trim().toLowerCase();
    const relevant = facts.filter(row => {
      if (options.campus && label(row.campus) !== options.campus) return false;
      return !query || detailRow(row,selected.fields).join(' ').toLowerCase().includes(query);
    });
    const undatedCount = selected.dated ? relevant.filter(row => !row.date).length : 0;
    const rows = relevant.filter(row => {
      if (selected.dated && !row.date) return false;
      if ((from && row.date < from) || (to && row.date > to)) return false;
      return !options.group || groupOf(row) === options.group;
    });
    const metrics = selected.measure(rows);
    const groups = groupBy(rows, groupOf);
    const groupKeys = [...groups.keys()].sort((a,b) => a.localeCompare(b,'zh-CN',{numeric:true}));
    return {
      view: selected.id, dimension, campuses, metrics, undatedCount, groupKeys,
      note: selected.scope,
      columns: [dimensions[dimension] || dimension,...metrics.map(m=>m.unit && m.unit !== '%' ? m.label+'（'+m.unit+'）' : m.label)],
      rows: groupKeys.map(key=>[key,...selected.measure(groups.get(key)).map(displayMetric)]),
      detailColumns: selected.fields.map(field=>field[1]),
      detailRows: rows.map(row=>detailRow(row, selected.fields))
    };
  }

  function migrate(raw) {
    const data = structuredClone(raw);
    for (const key of collections) if (!Array.isArray(data[key])) data[key] = [];
    return data;
  }

  return {collections, routes:Object.keys(catalog), views, run, migrate};
})();

if (typeof module !== 'undefined') module.exports = Reports;
