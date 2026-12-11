'use strict';
// The calendar values are local school wall-clock times, not UTC timestamps.
const TrialModel = (() => {
  const attendance = ['待试听', '已到课', '未到课', '已取消'];
  const results = ['未转化', '转化成功'];
  const personKey = row => row.personId || ('manual:' + row.name.trim() + ':' + row.phone.trim());
  const courseKey = row => row.courseId || row.course;
  function validate(row, rows) {
    if (!row.name?.trim() || !row.course?.trim()) return '请填写学员姓名并选择试听课程。';
    if (!row.personId && !row.phone?.trim()) return '新客户请填写联系方式，便于区分同名学员。';
    if (!['跟班试听', '单独试听'].includes(row.type)) return '请选择试听方式。';
    if (row.type === '跟班试听' && !row.classId) return '跟班试听必须选择班级。';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.end)) return '请填写完整的试听日期、开始和结束时间。';
    const date = new Date(row.date + 'T12:00:00');
    if (Number.isNaN(date.getTime()) || [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-') !== row.date) return '试听日期无效。';
    if (row.end <= row.start) return '结束时间必须晚于开始时间。';
    if (!attendance.includes(row.attendance) || !results.includes(row.result)) return '试听状态或结果无效。';
    if (row.result === '转化成功' && row.attendance !== '已到课') return '只有已到课的试听才能标记转化成功。';
    if (row.attendance !== '已取消' && rows.some(other => other.id !== row.id && other.attendance !== '已取消' && other.date === row.date && personKey(other) === personKey(row) && row.start < other.end && row.end > other.start)) return '该学员在此时段已有试听安排，请调整时间。';
    return '';
  }
  function filter(rows, f) {
    return rows.filter(r => (!f.q || [r.name,r.phone,r.course,r.className,r.owner,r.source].join(' ').toLowerCase().includes(f.q.toLowerCase())) && (!f.course || courseKey(r) === f.course) && (!f.attendance || r.attendance === f.attendance) && (!f.result || r.result === f.result) && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to));
  }
  function aggregate(rows) {
    const groups = new Map();
    for (const row of rows) {
      const key = JSON.stringify([personKey(row), courseKey(row)]);
      if (!groups.has(key)) groups.set(key, {name:row.name,phone:row.phone,course:row.course,owner:row.owner,source:row.source,rows:[]});
      groups.get(key).rows.push(row);
    }
    return [...groups.values()].map(g => ({...g,total:g.rows.length,attended:g.rows.filter(r=>r.attendance==='已到课').length,cancelled:g.rows.filter(r=>r.attendance==='已取消').length,converted:g.rows.some(r=>r.result==='转化成功'&&r.attendance==='已到课'),latest:g.rows.map(r=>r.date).sort().at(-1)}));
  }
  function conversion(rows) {
    const groups = new Map();
    for (const row of rows.filter(r=>r.attendance!=='已取消')) {
      const key = courseKey(row);
      if (!groups.has(key)) groups.set(key,{course:row.course,people:new Set(),attended:new Set(),converted:new Set()});
      const g = groups.get(key), person = personKey(row);
      g.people.add(person);
      if (row.attendance==='已到课') {g.attended.add(person);if(row.result==='转化成功')g.converted.add(person);}
    }
    return [...groups.values()].map(g=>({course:g.course,people:g.people.size,attended:g.attended.size,converted:g.converted.size,rate:g.attended.size?(100*g.converted.size/g.attended.size).toFixed(1)+'%':'—'}));
  }
  return {attendance,results,validate,filter,aggregate,conversion};
})();
if (typeof module !== 'undefined') module.exports = TrialModel;
