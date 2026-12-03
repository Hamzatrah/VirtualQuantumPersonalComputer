const closedBeforePrinting = new Set();

window.addEventListener('beforeprint', () => {
  for (const section of document.querySelectorAll('.cv-group > details:not([open])')) {
    closedBeforePrinting.add(section);
    section.open = true;
  }
});

window.addEventListener('afterprint', () => {
  for (const section of closedBeforePrinting) {
    section.open = false;
  }
  closedBeforePrinting.clear();
});
