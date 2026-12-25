// The small facts the page prints beside a post. Nothing here touches the document.

export function safeLink(value) {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function daysBetween(fromKey, toKey) {
  return Math.round((Date.parse(toKey + 'T00:00:00Z') - Date.parse(fromKey + 'T00:00:00Z')) / 86400000);
}

// A closing date as the margin prints it, and whether it is near.
export function deadlineLabel(deadline, todayKey) {
  if (!deadline) return { text: '未列截止日', near: false, past: false };
  const left = daysBetween(todayKey, deadline);
  const [, month, day] = deadline.split('-').map(Number);
  const when = left === 0 ? '今日截止' : left === 1 ? '聽日截止' : `${month}月${day}日截止`;
  return { text: when, near: left >= 0 && left <= 3, past: left < 0 };
}

// What goes in the margin beside a teaching advert. Only a closing date is a
// deadline: the day a panel starts reading applications is said to be that,
// and a post open until filled says so.
export function dueLabel(job, todayKey) {
  const day = /^20\d\d-\d\d-\d\d$/.test(job?.deadline ?? '') ? job.deadline : '';
  if (job?.deadline_type === 'closing' && day) {
    const { text, near } = deadlineLabel(day, todayKey);
    return { text, near, kind: 'closing' };
  }
  if (job?.deadline_type === 'review') {
    if (!day) return { text: '持續審閱', near: false, kind: 'open' };
    const [, month, date] = day.split('-').map(Number);
    return { text: `${month}月${date}日起審閱`, near: false, kind: 'open' };
  }
  if (job?.deadline_type === 'until-filled') return { text: '招滿即止', near: false, kind: 'open' };
  return { text: '未列截止日', near: false, kind: 'none' };
}

const employment = { 'part-time': '兼職', hourly: '時薪', mixed: '全職或兼職', 'full-time': '全職' };
export function employmentLabel(value) {
  return employment[value] ?? '';
}

// A reference worth printing is the institution's own number, not a web address slug.
export function referenceLabel(job) {
  const reference = String(job?.reference ?? '').trim();
  if (!reference || reference.length > 30 || /^[a-z]+(-[a-z]+)+$/.test(reference)) return '';
  return String(job.title ?? '').includes(reference) ? '' : reference;
}
