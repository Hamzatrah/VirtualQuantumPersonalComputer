// Full exhibition records remain on the sculpture and CV pages after each run.
const notice = document.getElementById('exhibition-notice');
if (notice) {
  const todayInBoston = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const rows = [...notice.querySelectorAll('[data-exhibition]')];
  let visible = false;
  let onView = false;
  for (const row of rows.length ? rows : [notice]) {
    const [firstDay, lastDay] = row.querySelectorAll('time');
    if (!firstDay || !lastDay) continue;
    const show = todayInBoston <= lastDay.dateTime;
    row.hidden = !show;
    visible ||= show;
    onView ||= show && todayInBoston >= firstDay.dateTime;
  }
  notice.hidden = !visible;
  document.getElementById('exhibition-heading').textContent = onView ? 'On view' : 'Upcoming exhibition';
}
