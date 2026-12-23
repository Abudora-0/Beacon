const log = document.getElementById("log");
const all = document.getElementById("all");
const masts = [...document.querySelectorAll(".mast")];

const isOn = (mast) => mast.getAttribute("aria-pressed") === "true";

function set(mast, on) {
  const { name, cmd, port, ready } = mast.dataset;
  mast.setAttribute("aria-pressed", String(on));
  mast.querySelector(".port").textContent = on ? `:${port}` : "stopped";
  log.textContent = on ? `${name}: ${cmd}. ${ready}` : `${name}: stopped, port ${port} is free`;
  all.textContent = masts.every(isOn) ? "Stop all" : "Start all";
}

for (const mast of masts) {
  mast.addEventListener("click", () => set(mast, !isOn(mast)));
}

all.addEventListener("click", () => {
  const on = !masts.every(isOn);
  masts.filter((mast) => isOn(mast) !== on).forEach((mast) => set(mast, on));
  log.textContent = on ? "5 projects running on 5 ports" : "All projects stopped";
});

// The first lamp comes on by itself to show what a press does.
setTimeout(() => {
  if (!masts.some(isOn)) set(masts[0], true);
}, 900);
