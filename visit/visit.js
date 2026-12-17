"use strict";

const scheduler = document.getElementById("studio-scheduler");
// Only pass through the fixed public screen selector, never codes or query data.
if (window.location.hash === "#reschedule") {
  scheduler.src = "https://1000faces.site/visit/hamzat#reschedule";
}
window.addEventListener("message", (event) => {
  if (event.origin !== "https://1000faces.site" || event.source !== scheduler.contentWindow) return;
  const data = event.data;
  if (data?.type !== "hamzat-studio-visit:size" ||
      !Number.isSafeInteger(data.height) || data.height < 1 || data.height > 16000) return;
  scheduler.style.height = `${data.height + 2}px`;
});
