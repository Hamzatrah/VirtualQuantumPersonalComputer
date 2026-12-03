function revealSection(id) {
  const target = document.getElementById(id);
  const details = target?.closest('.disclosure')?.querySelector('details');
  if (details && !details.open) {
    details.open = true;
    return target;
  }
}

function openLinkedSection() {
  const id = location.hash.slice(1);
  if ((id === 'design' || id === 'design-heading') && document.getElementById('work')) {
    location.replace('design.html');
    return;
  }
  revealSection(id)?.scrollIntoView();
}

for (const link of document.querySelectorAll('.site-header nav a[href^="#"]')) {
  link.addEventListener('click', () => revealSection(link.hash.slice(1)));
}
window.addEventListener('hashchange', openLinkedSection);
openLinkedSection();
