const log = document.getElementById("log");
const all = document.getElementById("all");
const slots = [...document.querySelectorAll(".slot")];

const isOn = (slot) => slot.getAttribute("aria-pressed") === "true";

// A reel per digit: a dash, then 0 to 9.
const reel = ["-", 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => `<span>${c}</span>`).join("");

for (const slot of slots) {
  const digits = [...slot.dataset.port].map(
    (_, i) => `<span class="digit"><i style="--delay: ${i * 60}ms">${reel}</i></span>`
  );
  slot.querySelector(".port").innerHTML = `<span>:</span>${digits.join("")}`;
}

function set(slot, on) {
  const { port, ready } = slot.dataset;
  const name = slot.querySelector(".name").textContent;
  slot.setAttribute("aria-pressed", String(on));
  slot.querySelector(".state").textContent = on ? `running on port ${port}` : "stopped";
  slot.querySelectorAll(".digit i").forEach((digit, i) => {
    digit.style.setProperty("--n", on ? Number(port[i]) + 1 : 0);
  });
  log.textContent = on ? `${name}: ${ready}` : `${name}: stopped, port ${port} is free`;
  all.textContent = slots.every(isOn) ? "Stop all" : "Start all";
}

for (const slot of slots) {
  slot.addEventListener("click", () => set(slot, !isOn(slot)));
}

all.addEventListener("click", () => {
  const on = !slots.every(isOn);
  slots.filter((slot) => isOn(slot) !== on).forEach((slot) => set(slot, on));
  log.textContent = on ? "5 projects running on 5 ports" : "All projects stopped";
});

// Two start on their own, to show what a press does.
[slots[0], slots[2]].forEach((slot, i) => {
  setTimeout(() => {
    if (!isOn(slot)) set(slot, true);
  }, 600 + i * 700);
});
