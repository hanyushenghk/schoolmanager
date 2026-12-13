'use strict';

const reportRoutes = ['招生分析报表', '学员分析报表', '收费报表', '课消报表', '业绩报表', '班级报表'];

function defaultReportState(route) {
  return {
    route, tab: 'live', view: '', dimension: '', campus: '', from: '', to: '',
    query: '', group: '', snapshot: '', snapshotQuery: '', page: 0, snapshotPage: 0
  };
}
let reportState = defaultReportState('');
const reportPageSize = 50;

function reportCsvCell(value) {
  let content = String(value ?? '');
  const signedNumber = /^[+-]?\d+(?:\.\d+)?$/.test(content);
  if (!signedNumber && /^[\u0000-\u0020\s]*[=+\-@＝＋－＠]/u.test(content)) {
    content = "'" + content;
  }
  return '"' + content.replaceAll('"', '""') + '"';
}

function downloadReportCsv(columns, rows, filename) {
  const lines = [columns, ...rows].map(row => row.map(reportCsvCell).join(','));
  const blob = new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('已导出 CSV');
}

function reportExportControls(live) {
  const csv = live
    ? '<option value="detail">当前明细 CSV</option><option value="group">分组汇总 CSV</option>'
    : '<option value="snapshot">当前原表 CSV</option>';
  return `<div class="report-export-controls"><label>导出内容<select id="report-export-type">${csv}<option value="json">当前查询 JSON</option></select></label><button id="report-export" class="primary">导出</button></div>`;
}

function bindReportExport(labels, handlers) {
  const select = $('#report-export-type');
  const button = $('#report-export');
  button.disabled = false;
  const updateLabel = () => { button.textContent = labels[select.value]; };
  select.onchange = updateLabel;
  updateLabel();
  button.onclick = () => handlers[select.value]();
}

function reportOptions(items, selected) {
  return items.map(item => `<option value="${escapeHTML(item.id)}"${item.id === selected ? ' selected' : ''}>${escapeHTML(item.label)}</option>`).join('');
}

function reportSelect(label, id, items, selected) {
  return `<label>${escapeHTML(label)}<select id="${id}">${reportOptions(items, selected)}</select></label>`;
}

function reportCaption(label, count) {
  return `<div class="report-section-title"><h2>${escapeHTML(label)}</h2><span class="report-count">${escapeHTML(count)} 行</span></div>`;
}

function reportTable(columns, rows, label, action = null) {
  const head = columns.map(value => `<th scope="col">${escapeHTML(value)}</th>`).join('');
  const body = rows.map((row, index) => {
    const cells = columns.map((_, column) => {
      const value = row[column];
      return `<td>${value == null || value === '' ? '—' : escapeHTML(value)}</td>`;
    }).join('');
    return `<tr>${cells}${action ? `<td>${action(index)}</td>` : ''}</tr>`;
  }).join('');
  const width = Math.max(1, columns.length + Number(Boolean(action)));
  return `<div class="table-wrap report-scroll" tabindex="0" aria-label="${escapeHTML(label)}"><table><thead><tr>${head}${action ? '<th scope="col">操作</th>' : ''}</tr></thead><tbody>${body || `<tr><td class="report-empty" colspan="${width}">当前条件下没有记录</td></tr>`}</tbody></table></div>`;
}

function reportPage(rows, pageIndex) {
  const pages = Math.max(1, Math.ceil(rows.length / reportPageSize));
  const page = Math.min(Math.max(pageIndex, 0), pages - 1);
  return { page, pages, rows: rows.slice(page * reportPageSize, (page + 1) * reportPageSize) };
}

function reportPageControls(page) {
  if (page.pages === 1) return '';
  return `<div class="report-pages"><button id="report-prev" ${page.page === 0 ? 'disabled' : ''}>上一页</button><span>第 ${page.page + 1} / ${page.pages} 页</span><button id="report-next" ${page.page + 1 === page.pages ? 'disabled' : ''}>下一页</button></div>`;
}

function bindReportPages(page, field, renderAgain) {
  for (const [selector, delta] of [['#report-prev', -1], ['#report-next', 1]]) {
    const button = $(selector);
    if (button) button.onclick = () => {
      reportState[field] = page.page + delta;
      renderAgain();
    };
  }
}

function renderReports() {
  if (reportState.route !== current) reportState = defaultReportState(current);
  const live = reportState.tab === 'live';
  $('#main').innerHTML = `<div class="title-row report-title"><h1>${escapeHTML(current)}</h1>${reportExportControls(live)}</div>
    <div class="trial-tabs report-tabs" aria-label="报表来源"><button id="report-live" aria-pressed="${live}" class="${live ? 'active' : ''}">业务统计</button><button id="report-snapshots" aria-pressed="${!live}" class="${!live ? 'active' : ''}">原系统报表</button></div>
    <div id="report-content"></div>`;
  $('#report-live').onclick = () => { reportState.tab = 'live'; renderReports(); };
  $('#report-snapshots').onclick = () => { reportState.tab = 'snapshots'; renderReports(); };
  if (live) renderLiveReport();
  else renderSnapshotReport();
}

function renderLiveReport() {
  const state = reportState;
  const views = Reports.views(state.route);
  if (!state.view && state.route === '收费报表' && data.sourceFinanceRecords?.some(row => ['收费','退费'].includes(row.category))) {
    state.view = 'sourceFees';
  }
  if (!state.view && state.route === '课消报表' && !data.attendance?.length &&
      data.reportRecordFacts?.some(row => row.kind === 'students' && Number.isSafeInteger(row.remainingTuitionCents))) {
    state.view = 'studentFees';
  }
  const selectedView = views.find(item => item.id === state.view) || views[0];
  state.view = selectedView.id;
  if (!selectedView.dimensions.some(item => item.id === state.dimension)) {
    state.dimension = selectedView.dimensions[0].id;
  }
  const dates = selectedView.dated ? `<label>开始日期<input type="date" id="report-from" value="${escapeHTML(state.from)}"></label><label>结束日期<input type="date" id="report-to" value="${escapeHTML(state.to)}"></label>` : '';
  $('#report-content').innerHTML = `<form class="card report-filters" id="report-filters">
    ${reportSelect('统计项目', 'report-view', views, state.view)}
    ${reportSelect('分组方式', 'report-dimension', selectedView.dimensions, state.dimension)}
    <label>校区<select id="report-campus"></select></label>${dates}
    <label class="report-query">关键词<input type="search" id="report-query" placeholder="搜索明细中的内容" value="${escapeHTML(state.query)}"></label>
    <button id="report-reset" type="button">重置条件</button></form>
    <div id="report-result" aria-live="polite"></div>`;
  $('#report-filters').onsubmit = event => event.preventDefault();
  $('#report-view').onchange = event => {
    reportState = { ...defaultReportState(state.route), view: event.target.value };
    renderLiveReport();
  };
  const refreshField = (field, value) => {
    state[field] = value;
    state.group = '';
    state.page = 0;
    paintLiveReport();
  };
  $('#report-dimension').onchange = event => refreshField('dimension', event.target.value);
  $('#report-campus').onchange = event => refreshField('campus', event.target.value);
  $('#report-query').oninput = event => refreshField('query', event.target.value);
  if (selectedView.dated) {
    $('#report-from').onchange = event => refreshField('from', event.target.value);
    $('#report-to').onchange = event => refreshField('to', event.target.value);
  }
  $('#report-reset').onclick = () => {
    reportState = { ...defaultReportState(state.route), view: state.view };
    renderLiveReport();
  };
  paintLiveReport();
}

function paintLiveReport() {
  const state = reportState;
  const target = $('#report-result');
  const exportButton = $('#report-export');
  exportButton.disabled = true;
  exportButton.onclick = null;
  if (state.from && state.to && state.from > state.to) {
    target.innerHTML = '<p class="report-error" role="alert">开始日期不能晚于结束日期，请调整日期范围。</p>';
    return;
  }
  const filters = { view: state.view, dimension: state.dimension, campus: state.campus,
    from: state.from, to: state.to, query: state.query };
  let result, selection;
  try {
    result = Reports.run(data, state.route, filters);
    selection = state.group ? Reports.run(data, state.route, { ...filters, group: state.group }) : result;
  } catch (error) {
    target.innerHTML = `<p class="report-error" role="alert">${escapeHTML(error.message || '无法生成报表，请重新查询。')}</p>`;
    return;
  }
  $('#report-campus').innerHTML = reportOptions([{ id: '', label: '全部校区' }, ...result.campuses.map(campus => ({ id: campus, label: campus }))], state.campus);
  const metrics = result.metrics.map(metric => {
    const value = metric.value ?? '—';
    const unit = value === '—' ? '' : metric.unit;
    return `<div class="card"><div class="stat-head">${escapeHTML(metric.label)}</div><p class="number">${escapeHTML(value)} <small>${escapeHTML(unit || '')}</small></p></div>`;
  }).join('');
  const detailPage = reportPage(selection.detailRows, state.page);
  const detailTitle = state.group ? `${state.group} · 明细` : '明细';
  const resetGroup = state.group ? '<button id="report-all-details">查看全部明细</button>' : '';
  const groupAction = index => `<button type="button" data-report-group="${index}" aria-label="查看${escapeHTML(result.rows[index][0])}明细">查看明细</button>`;
  const undated = result.undatedCount ? `另有 ${result.undatedCount} 条记录缺少该项业务日期，未计入本表。` : '';
  target.innerHTML = `<p class="report-method">${escapeHTML(result.note || '')} ${escapeHTML(undated)}</p><div class="stats report-stats">${metrics}</div>
    <section class="card report-block">${reportCaption('分组汇总', result.rows.length)}${reportTable(result.columns, result.rows, '分组汇总', groupAction)}
    </section>
    <section class="card report-block" id="report-detail-block"><div class="report-details-heading">${reportCaption(detailTitle, selection.detailRows.length)}${resetGroup}</div>
    ${reportTable(selection.detailColumns, detailPage.rows, '报表明细')}${reportPageControls(detailPage)}</section>`;
  target.querySelectorAll('[data-report-group]').forEach(button => {
    button.onclick = () => {
      state.group = result.groupKeys[Number(button.dataset.reportGroup)];
      state.page = 0;
      paintLiveReport();
      $('#report-detail-block').scrollIntoView({ block: 'nearest' });
    };
  });
  if ($('#report-all-details')) $('#report-all-details').onclick = () => { state.group = ''; state.page = 0; paintLiveReport(); };
  bindReportPages(detailPage, 'page', paintLiveReport);
  const exportJson = () => download({
    报表: state.route, 统计项目: $('#report-view').selectedOptions[0].textContent,
    查询条件: { 开始日期: state.from, 结束日期: state.to, 校区: state.campus || '全部校区', 关键词: state.query,
      分组方式: $('#report-dimension').selectedOptions[0].textContent, 明细范围: state.group || '全部分组' },
    指标: result.metrics, 汇总: { 表头: result.columns, 数据: result.rows },
    明细: { 表头: selection.detailColumns, 数据: selection.detailRows }, 统计口径: result.note, 缺少业务日期记录数: result.undatedCount
  }, `${state.route}-${state.view}.json`);
  bindReportExport(
    { detail: '导出明细 CSV', group: '导出汇总 CSV', json: '导出当前查询 JSON' },
    {
      detail: () => downloadReportCsv(selection.detailColumns, selection.detailRows, `${state.route}-明细.csv`),
      group: () => downloadReportCsv(result.columns, result.rows, `${state.route}-汇总.csv`),
      json: exportJson
    }
  );
}

function renderSnapshotReport() {
  const state = reportState;
  const snapshots = (data.sourceReportSnapshots || []).filter(snapshot => snapshot.route === state.route);
  const selected = snapshots.find(snapshot => snapshot.id === state.snapshot) || snapshots[0];
  const exportButton = $('#report-export');
  exportButton.disabled = !selected;
  exportButton.onclick = null;
  if (!selected) {
    $('#report-content').innerHTML = '<section class="card empty"><h2>尚无原系统报表快照</h2><p>导入此类报表后，可以在这里查看原查询范围和结果。</p></section>';
    return;
  }
  state.snapshot = selected.id;
  const choices = snapshots.map(snapshot => ({ id: snapshot.id, label: snapshot.title }));
  $('#report-content').innerHTML = `<div class="card report-filters">
    ${reportSelect('原系统报表', 'report-snapshot', choices, state.snapshot)}
    <label class="report-query">查找行<input id="report-snapshot-query" type="search" placeholder="在原表中查找" value="${escapeHTML(state.snapshotQuery)}"></label>
    <p class="report-scope">${escapeHTML(selected.scope || '')} · 采集于 ${escapeHTML(selected.capturedOn || selected._source?.capturedOn || '未提供')}</p></div>
    <section class="card report-block" id="report-snapshot-result" aria-live="polite"></section>`;
  $('#report-snapshot').onchange = event => {
    state.snapshot = event.target.value;
    state.snapshotQuery = '';
    state.snapshotPage = 0;
    renderSnapshotReport();
  };
  function paintSnapshotRows() {
    const query = state.snapshotQuery.trim().toLowerCase();
    const rows = selected.rows.filter(row => row.some(value => String(value ?? '').toLowerCase().includes(query)));
    const page = reportPage(rows, state.snapshotPage);
    $('#report-snapshot-result').innerHTML = `${reportCaption(selected.title, rows.length)}
      ${query ? '<p class="report-scope">查找仅筛选显示行，原表合计保留采集时的数值。</p>' : ''}
      ${reportTable(selected.columns, page.rows, selected.title)}${reportPageControls(page)}`;
    bindReportPages(page, 'snapshotPage', paintSnapshotRows);
    const exportJson = () => download({
      报表: selected.title, 分类: state.route, 原查询范围: selected.scope, 采集日期: selected.capturedOn,
      当前搜索: state.snapshotQuery, 表头: selected.columns, 当前行: rows
    }, `${state.route}-原系统报表.json`);
    bindReportExport(
      { snapshot: '导出原表 CSV', json: '导出当前查询 JSON' },
      {
        snapshot: () => downloadReportCsv(selected.columns, rows, `${selected.title}-原表.csv`),
        json: exportJson
      }
    );
  }
  $('#report-snapshot-query').oninput = event => {
    state.snapshotQuery = event.target.value;
    state.snapshotPage = 0;
    paintSnapshotRows();
  };
  paintSnapshotRows();
}
