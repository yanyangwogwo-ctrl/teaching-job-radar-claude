import { filterJobs, dayKey, defaultCriteria, validScope } from './search.mjs?v=20261225-sheet';
import { loadDataset, loadArchive, needsArchive, lastCrawlAt } from './data-source.mjs?v=20261225-sheet';
import { sourceStatus } from './source-health.mjs?v=20261225-sheet';
import { safeLink, dueLabel, employmentLabel, referenceLabel } from './labels.mjs?v=20261225-sheet';

const app = document.querySelector('#app');
const views = { jobs: '全部職位', sources: '來源' };
const scopes = { fit: '相關教席', teaching: '所有教學職位', all: '全部職位' };
let dataset, dataURL, criteria, view = 'jobs', notice = '';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const today = () => dayKey(new Date().toISOString());
const shortDay = key => { const [, month, day] = String(key).split('-').map(Number); return month && day ? `${month}月${day}日` : ''; };
const clock = value => {
  const date = new Date(value);
  return Number.isNaN(+date) ? '' : new Intl.DateTimeFormat('zh-HK', { timeZone: 'Asia/Hong_Kong', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
};
const outside = (url, text) => url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text);

// One post, as a line on the sheet: closing date in the margin, the advert beside it.
function post(job) {
  const due = dueLabel(job, today());
  const reference = referenceLabel(job);
  const listed = job.posted_date ? `${shortDay(job.posted_date)}刊登` : `${shortDay(dayKey(job.first_seen))}首次見到`;
  const facts = [
    [employmentLabel(job.employment_type), ''],
    ...(job.subjects ?? []).map(subject => [subject.label, 'subject']),
    [listed, ''],
    [job.detail_complete === false ? '未讀到內文' : '', ''],
  ].filter(([text]) => text);
  return `<li class="post">
    <p class="due ${due.kind}${due.near ? ' near' : ''}">${esc(due.text)}</p>
    <div class="advert">
      <h3>${outside(safeLink(job.url), job.title)}</h3>
      <p class="org">${esc(job.institution)}${job.department ? `<span class="dept">${esc(job.department)}</span>` : ''}${reference ? `<span class="ref">${esc(reference)}</span>` : ''}</p>
      <p class="facts">${facts.map(([text, kind]) => `<span${kind ? ` class="${kind}"` : ''}>${esc(text)}</span>`).join('')}</p>
      ${job.description ? `<details data-advert="${esc(job.id)}"><summary>睇廣告內文</summary><p class="fulltext"></p></details>` : ''}
    </div>
  </li>`;
}

// What the chosen scope keeps, in the reader's terms.
function scopeNote() {
  const scope = validScope(criteria.scope);
  const subjects = (dataset.meta.subjects ?? []).map(subject => subject.label).join('、');
  if (scope === 'fit') return `相關教席即係：職位名係講師、導師或者教導員，而且廣告同呢啲科目有關：${subjects}。`;
  if (scope === 'teaching') return '教學職位即係職位名係講師、導師或者教導員（Lecturer、Tutor、Instructor、Teaching Fellow 等）；教授同研究職位喺「全部職位」度搵。';
  return '';
}

function jobsView() {
  const counted = dataset.sources.filter(source => dataset.jobs.some(job => job.source_id === source.id));
  const picked = criteria.institutions.length === 1 ? criteria.institutions[0] : '';
  const option = (value, label, chosen) => `<option value="${esc(value)}"${chosen ? ' selected' : ''}>${esc(label)}</option>`;
  return `<div class="finder">
      <label class="search"><span class="sr">搵職位</span>
        <input type="search" id="query" value="${esc(criteria.query)}" placeholder="搵職位、科目或者部門，例如 philosophy、通識、兼職" autocomplete="off" maxlength="200"></label>
      <div class="scope" role="group" aria-label="顯示邊啲職位">
        ${Object.entries(scopes).map(([value, label]) => `<button type="button" data-scope="${value}" aria-pressed="${validScope(criteria.scope) === value}">${label}</button>`).join('')}
      </div>
      <div class="selects">
        <label>院校<select id="org">${option('', '全部院校', !picked)}${counted.map(source => option(source.id, source.institution, picked === source.id)).join('')}</select></label>
        <label>出現時間<select id="range">${[['7', '最近 7 日'], ['30', '最近 30 日'], ['all', '全部']].map(([value, label]) => option(value, label, criteria.recentDays === value)).join('')}</select></label>
        <label>排序<select id="sort">${[['newest', '最新先'], ['deadline', '快截止先'], ['institution', '按院校']].map(([value, label]) => option(value, label, criteria.sort === value)).join('')}</select></label>
      </div>
    </div>
    <p class="count" id="count" role="status"></p>
    <ul class="posts" id="list"></ul>`;
}

function listJobs() {
  const jobs = filterJobs(dataset.jobs, criteria);
  const note = scopeNote();
  document.querySelector('#count').innerHTML = `<strong>${jobs.length}</strong> 個未截止嘅職位${note ? `<span>${esc(note)}</span>` : ''}`;
  const shown = jobs.slice(0, 300);
  document.querySelector('#list').innerHTML = shown.map(post).join('')
    || '<li class="empty">冇符合嘅職位。試下揀「所有教學職位」，或者將出現時間改做「全部」。</li>';
  if (jobs.length > shown.length) document.querySelector('#list').insertAdjacentHTML('beforeend', `<li class="empty">仲有 ${jobs.length - shown.length} 個，請用搜尋收窄。</li>`);
}

function sourcesView() {
  const stale = dataset.meta.stale_after_hours || 36;
  const state = source => sourceStatus(source, stale);
  // How much of the advert text was read, when it was not all of it.
  const unread = source => Number.isInteger(source.detail_total_count) && source.detail_total_count > 0 && source.detail_complete_count < source.detail_total_count
    ? `內文讀到 ${source.detail_complete_count}／${source.detail_total_count} 個，其餘只有職位名同部門。` : '';
  const words = source => ({ ok: `讀到 ${source.count} 個職位`, limited: `讀到 ${source.count} 個職位`, partial: `未讀齊，暫時 ${source.count} 個`, manual: '要自己睇',
    unreachable: '今日讀唔到', stale: '資料過時', error: source.count ? `讀到 ${source.count} 個，可能唔齊` : '讀取出錯', pending: '未接通', unverified: '未讀過' })[state(source)] || '未知';
  // Why a source falls short today, in the reader's terms.
  const why = source => ({
    manual: '程式讀唔到呢個網站，或者網站唔准自動讀取。請自己開官方招聘頁睇。',
    unreachable: '網站今日擋住程式或者連唔到；舊職位保留，下次再試。請先開官方招聘頁睇。',
    partial: unread(source) || '今日未讀齊，下次再補。',
    limited: unread(source),
    stale: '已經超過一日冇更新。',
    error: source.count ? '今次讀取有錯，職位可能有遺漏，要修理。請同時開官方招聘頁睇。' : '程式讀呢個網站出錯，要修理；舊職位保留。請先開官方招聘頁睇。',
  })[state(source)] || '';
  const trouble = source => !['ok', 'limited'].includes(state(source));
  const failed = source => ['unreachable', 'error', 'stale'].includes(state(source));
  const order = source => failed(source) ? 0 : trouble(source) ? 1 : 2;
  const row = source => `<li class="${trouble(source) ? 'trouble' : ''}${failed(source) ? ' failed' : ''}">
      <span class="who">${outside(safeLink(source.url), source.institution)}</span><span class="state">${esc(words(source))}</span>
      ${why(source) ? `<span class="why">${esc(why(source))}</span>` : ''}</li>`;
  const manual = dataset.sources.filter(source => state(source) === 'manual');
  const automatic = dataset.sources.filter(source => state(source) !== 'manual').sort((a, b) => order(a) - order(b));
  return `<section class="group">
      <h2>每日自動讀嘅來源<span class="n">${automatic.length}</span></h2>
      <p class="hint">撳院校名會開佢個官方招聘頁。紅字嗰啲今日讀唔到或者出錯，職位可能未齊。</p>
      <ul class="sources">${automatic.map(row).join('')}</ul>
    </section>
    ${manual.length ? `<section class="group">
      <h2>要自己睇嘅院校<span class="n">${manual.length}</span></h2>
      <ul class="sources">${manual.map(row).join('')}</ul>
    </section>` : ''}`;
}

function show() {
  app.innerHTML = `<nav class="tabs" aria-label="分頁">${Object.entries(views).map(([key, label]) =>
    `<button type="button" data-view="${key}"${view === key ? ' aria-current="page"' : ''}>${label}</button>`).join('')}</nav>
    ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}<div id="view" tabindex="-1">${{ jobs: jobsView, sources: sourcesView }[view]()}</div>`;
  if (view === 'jobs') listJobs();
}

async function wholeArchive() {
  if (!needsArchive(dataset, criteria)) return;
  try { dataset = await loadArchive(dataset, dataURL); } catch { notice = '較舊嘅職位暫時讀唔到，以下只係最近 30 日。'; }
}

app.addEventListener('click', event => {
  const tab = event.target.closest('[data-view]');
  if (tab) { view = tab.dataset.view; history.replaceState(null, '', view === 'jobs' ? location.pathname + location.search : '#' + view); show(); return; }
  const scope = event.target.closest('[data-scope]');
  if (scope) { criteria.scope = scope.dataset.scope; show(); }
});
app.addEventListener('input', async event => {
  if (event.target.id === 'query') { criteria.query = event.target.value; listJobs(); }
  if (event.target.id === 'sort') { criteria.sort = event.target.value; listJobs(); }
  if (event.target.id === 'org') { criteria.institutions = event.target.value ? [event.target.value] : dataset.sources.map(source => source.id); listJobs(); }
  if (event.target.id === 'range') { criteria.recentDays = event.target.value; await wholeArchive(); listJobs(); }
});
// The advert text is filled in only when someone opens it.
app.addEventListener('toggle', event => {
  const box = event.target;
  if (!box.matches?.('details[data-advert]') || !box.open) return;
  const text = box.querySelector('.fulltext');
  // Whole adverts: a tutor advert may list the course that matters near its end.
  if (!text.textContent) text.textContent = (dataset.jobs.find(job => job.id === box.dataset.advert)?.description || '').slice(0, 12000);
}, true);

try {
  const loaded = await loadDataset();
  ({ dataset, dataURL } = loaded);
  // A run that never started cannot report itself; the page says so when the data is old.
  const staleHours = dataset.meta.stale_after_hours || 36;
  const age = Date.now() - Date.parse(lastCrawlAt(dataset));
  notice = [loaded.warning, age > staleHours * 3600000 ? `資料已經超過 ${staleHours} 小時冇更新，可能未包括最新職位。` : ''].filter(Boolean).join(' ');
  criteria = defaultCriteria(dataset);
  view = location.hash === '#sources' ? 'sources' : 'jobs';
  document.querySelector('#updated').textContent = `資料更新 ${clock(lastCrawlAt(dataset))}`;
  show();
} catch {
  app.innerHTML = '<p class="notice">職位資料暫時讀唔到，請遲啲再試。</p>';
} finally {
  app.setAttribute('aria-busy', 'false');
}
