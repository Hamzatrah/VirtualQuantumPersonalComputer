// The full exhibition record stays on the sculpture and CV pages after the run.
const notice = document.getElementById('exhibition-notice');
const [firstDay, lastDay] = notice.querySelectorAll('time');
const todayInBoston = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
if (todayInBoston <= lastDay.dateTime) {
  if (todayInBoston >= firstDay.dateTime) {
    document.getElementById('exhibition-heading').textContent = 'On view';
  }
  notice.hidden = false;
}
