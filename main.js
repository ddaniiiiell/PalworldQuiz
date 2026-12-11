import { pals } from "./pals.js";
import { TIMED_LIMIT_MS, elapsedMs, remainingMs, formatTime, findPal, suggestPals } from "./quiz.js?v=2";

const STORAGE_KEY = "paldeck-challenge-run-v1";
const TOTAL = pals.length;
const validNumbers = new Set(pals.map((pal) => pal.number));
const groups = [
  { first: 1, last: 50, label: "001—050 / THE BEGINNING" },
  { first: 51, last: 100, label: "051—100 / THE WILD EXPANDS" },
  { first: 101, last: 150, label: "101—150 / DEEPER INTO THE PALPEDIA" },
  { first: 151, last: 200, label: "151—200 / THE FINAL STRETCH" },
  { first: 201, last: 203, label: "201—203 / THE LAST THREE" },
];
const $ = (id) => document.getElementById(id);
let run = loadRun();
let filter = "all";
let feedbackTimeout;

function loadRun() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !["timed", "untimed"].includes(saved.mode) || !["playing", "paused", "finished"].includes(saved.phase)) return null;
    return {
      mode: saved.mode,
      phase: saved.phase,
      found: [...new Set(Array.isArray(saved.found) ? saved.found.filter((number) => validNumbers.has(number)) : [])],
      elapsedMs: Math.max(0, Number(saved.elapsedMs) || 0),
      startedAt: Number(saved.startedAt) || Date.now(),
      endReason: saved.endReason || null,
    };
  } catch {
    return null;
  }
}

function saveRun() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(run)); } catch { /* Storage can be unavailable in private browsing. */ }
}

function startRun(mode) {
  run = { mode, phase: "playing", found: [], elapsedMs: 0, startedAt: Date.now(), endReason: null };
  filter = "all";
  clearSuggestions();
  saveRun();
  render();
  $("guessInput").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function finishRun(reason) {
  if (!run || run.phase === "finished") return;
  clearSuggestions();
  run.elapsedMs = run.mode === "timed" && reason === "time" ? TIMED_LIMIT_MS : elapsedMs(run);
  run.phase = "finished";
  run.endReason = reason;
  saveRun();
  closeDialog();
  render();
}

function togglePause() {
  if (!run || run.phase === "finished") return;
  clearSuggestions();
  if (run.phase === "playing") {
    run.elapsedMs = elapsedMs(run);
    run.phase = "paused";
  } else {
    run.startedAt = Date.now();
    run.phase = "playing";
  }
  saveRun();
  render();
  if (run.phase === "playing") $("guessInput").focus();
}

function setFeedback(message, kind = "", persistent = false) {
  const node = $("guessFeedback");
  node.textContent = message;
  node.className = `guess-feedback ${kind}`;
  clearTimeout(feedbackTimeout);
  if (kind && !persistent) feedbackTimeout = setTimeout(() => {
    if (run?.phase === "playing") {
      node.textContent = "Press Enter to add each Pal.";
      node.className = "guess-feedback";
    }
  }, 3500);
}

function clearSuggestions() {
  const container = $("suggestions");
  container.replaceChildren();
  container.hidden = true;
}

function showSuggestions(matches) {
  const container = $("suggestions");
  container.replaceChildren();
  for (const pal of matches) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion-button";
    button.textContent = `Did you mean ${pal.name}?`;
    button.addEventListener("click", () => acceptPal(pal));
    container.append(button);
  }
  container.hidden = false;
}

function acceptPal(pal) {
  if (!run || run.phase !== "playing") return;
  const input = $("guessInput");
  clearSuggestions();
  if (run.found.includes(pal.number)) {
    setFeedback(`${pal.name} is already in your Palpedia.`, "error");
    input.select();
    return;
  }
  run.found.push(pal.number);
  input.value = "";
  saveRun();
  setFeedback(`+1 found! ${pal.name} added to your Palpedia.`, "success");
  renderGame();
  if (run.found.length === TOTAL) finishRun("complete");
  else input.focus();
}

function submitGuess(event) {
  event.preventDefault();
  if (!run || run.phase !== "playing") return;
  const input = $("guessInput");
  const guess = input.value.trim();
  if (!guess) return;
  const pal = findPal(guess, pals);
  if (pal) {
    acceptPal(pal);
  } else {
    const matches = suggestPals(guess, pals);
    if (matches.length) {
      showSuggestions(matches);
      setFeedback(matches.length === 1 ? "Close! Select the suggestion to add that Pal." : "Close! Choose the Pal you meant below.", "error", true);
    } else {
      clearSuggestions();
      setFeedback("No match. Try the full Pal name, including its variant.", "error");
    }
    input.select();
  }
}

function updateTimer() {
  if (!run || run.phase === "finished") return;
  if (run.mode === "timed" && run.phase === "playing" && remainingMs(run) <= 0) {
    finishRun("time");
    return;
  }
  const value = run.mode === "timed" ? remainingMs(run) : elapsedMs(run);
  $("timer").textContent = formatTime(value);
  $("timerCard").classList.toggle("urgent", run.mode === "timed" && value <= 60000);
}

function palImage(pal) {
  const slug = pal.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `./images/pals/${slug}.png?v=2`;
}

function tileFor(pal, found, finished) {
  const tile = document.createElement("div");
  tile.className = `pal-tile ${found ? "found" : finished ? "missed" : "unknown"}`;
  tile.setAttribute("aria-label", `Number ${pal.number}: ${found || finished ? pal.name : "unknown"}`);

  const number = document.createElement("span");
  number.className = "pal-tile-number";
  number.textContent = `#${pal.number}`;
  tile.append(number);

  const mark = document.createElement("span");
  mark.className = "pal-tile-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = found ? "✓" : finished ? "×" : "?";
  tile.append(mark);

  if (found || finished) {
    const image = document.createElement("img");
    image.className = "pal-tile-image";
    image.src = palImage(pal);
    image.alt = "";
    image.loading = "lazy";
    image.onerror = () => image.remove();
    tile.append(image);
  }

  const name = document.createElement("span");
  name.className = "pal-tile-name";
  name.textContent = found || finished ? pal.name : "— — —";
  name.title = found || finished ? pal.name : "";
  tile.append(name);
  if (found || finished) {
    const element = document.createElement("span");
    element.className = "pal-tile-element";
    element.textContent = pal.element;
    tile.append(element);
  }
  return tile;
}

function renderIndex() {
  const found = new Set(run.found);
  const finished = run.phase === "finished";
  const container = $("indexGroups");
  container.replaceChildren();
  for (const group of groups) {
    const entries = pals.filter((pal) => {
      const number = Number.parseInt(pal.number, 10);
      if (number < group.first || number > group.last) return false;
      return filter === "all" || (filter === "found" ? found.has(pal.number) : !found.has(pal.number));
    });
    if (!entries.length) continue;
    const section = document.createElement("section");
    section.className = "pal-group";
    const heading = document.createElement("div");
    heading.className = "group-heading";
    const first = document.createElement("span");
    first.textContent = group.label.split(" / ")[0];
    heading.append(first, document.createTextNode(group.label.split(" / ")[1]));
    const grid = document.createElement("div");
    grid.className = "pal-grid";
    grid.append(...entries.map((pal) => tileFor(pal, found.has(pal.number), finished)));
    section.append(heading, grid);
    container.append(section);
  }
  if (!container.childElementCount) {
    const empty = document.createElement("p");
    empty.className = "empty-filter";
    empty.textContent = filter === "missing" ? "Every Pal found. Incredible!" : "No Pals found yet. Try a name above!";
    container.append(empty);
  }
}

function renderGame() {
  if (!run) return;
  const finished = run.phase === "finished";
  const paused = run.phase === "paused";
  $("runStatus").textContent = finished ? "RUN COMPLETE" : paused ? "RUN PAUSED" : "RUN IN PROGRESS";
  $("modeTitle").innerHTML = run.mode === "timed" ? "20 minute<br />sprint<span>.</span>" : "Take your<br />time<span>.</span>";
  $("timerLabel").textContent = run.mode === "timed" ? "TIME REMAINING" : "TIME ELAPSED";
  $("timerDetail").textContent = finished ? "Your final time." : paused ? "Paused. Take a breather." : run.mode === "timed" ? "The clock is ticking." : "No rush. Keep going.";
  $("scoreCount").textContent = String(run.found.length);
  $("scorePercent").textContent = `${Math.round((run.found.length / TOTAL) * 100)}%`;
  $("progressFill").style.width = `${(run.found.length / TOTAL) * 100}%`;
  $("foundFilterCount").textContent = String(run.found.length);
  $("missingFilterCount").textContent = String(TOTAL - run.found.length);
  $("allFilterCount").textContent = String(TOTAL);
  $("indexCount").textContent = String(TOTAL - run.found.length);
  $("indexSubtitle").textContent = finished ? "The remaining names are revealed below." : "Names appear as you remember them. Variants have their own slots.";
  $("guessInput").disabled = finished || paused;
  $("guessForm").hidden = finished;
  $("runActions").hidden = finished;
  $("pauseButton").textContent = paused ? "Resume run" : "Pause run";
  $("resultPanel").hidden = !finished;
  if (paused) setFeedback("Paused. Resume your run to keep guessing.");
  if (finished) {
    $("resultTitle").textContent = run.endReason === "complete" ? "Palpedia complete!" : run.endReason === "time" ? "Time's up!" : "Run ended.";
    $("resultMessage").textContent = run.endReason === "complete" ? "You named every single Pal. That's some serious Pal knowledge." : `You found ${run.found.length} of ${TOTAL} Pals. Explore the index to see who you missed.`;
    $("resultScore").textContent = String(run.found.length);
    $("resultTime").textContent = formatTime(run.elapsedMs);
  }
  updateTimer();
  if (finished) $("timer").textContent = formatTime(run.mode === "timed" ? Math.max(0, TIMED_LIMIT_MS - run.elapsedMs) : run.elapsedMs);
  renderIndex();
}

function render() {
  $("homeScreen").hidden = !!run;
  $("gameScreen").hidden = !run;
  if (run) renderGame();
  else updateModeSelection();
}

function updateModeSelection() {
  document.querySelectorAll(".mode-option").forEach((option) => option.classList.toggle("selected", option.querySelector("input").checked));
}

function openDialog() {
  $("confirmDialog").hidden = false;
  $("dialogCancel").focus();
}

function closeDialog() {
  $("confirmDialog").hidden = true;
}

document.querySelectorAll('input[name="mode"]').forEach((input) => input.addEventListener("change", updateModeSelection));
$("startButton").addEventListener("click", () => startRun(document.querySelector('input[name="mode"]:checked').value));
$("guessForm").addEventListener("submit", submitGuess);
$("guessInput").addEventListener("input", () => {
  if (!$("suggestions").hidden) {
    clearSuggestions();
    setFeedback("Press Enter to add each Pal.");
  }
});
$("pauseButton").addEventListener("click", togglePause);
$("giveUpButton").addEventListener("click", openDialog);
$("dialogCancel").addEventListener("click", () => { closeDialog(); $("giveUpButton").focus(); });
$("dialogConfirm").addEventListener("click", () => finishRun("giveup"));
$("confirmDialog").addEventListener("click", (event) => { if (event.target === $("confirmDialog")) closeDialog(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !$("confirmDialog").hidden) closeDialog(); });
$("newRunButton").addEventListener("click", () => {
  const lastMode = run.mode;
  run = null;
  localStorage.removeItem(STORAGE_KEY);
  document.querySelector(`input[name="mode"][value="${lastMode}"]`).checked = true;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
});
$("shareButton").addEventListener("click", async () => {
  const result = `Paldeck Challenge ✦ ${run.found.length}/${TOTAL} Pals named in ${formatTime(run.elapsedMs)} (${run.mode === "timed" ? "20 minute sprint" : "untimed"}).`;
  try {
    await navigator.clipboard.writeText(result);
    $("shareButton").textContent = "Result copied ✓";
    setTimeout(() => $("shareButton").textContent = "Copy result ↗", 2500);
  } catch {
    $("shareButton").textContent = "Copy unavailable";
  }
});
$("filterButtons").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-filter]");
  if (!button) return;
  filter = button.dataset.filter;
  document.querySelectorAll("#filterButtons button").forEach((item) => {
    const active = item === button;
    item.classList.toggle("active", active);
    item.setAttribute("aria-pressed", String(active));
  });
  renderIndex();
});

if (run?.mode === "timed" && run.phase === "playing" && remainingMs(run) <= 0) finishRun("time");
render();
setInterval(updateTimer, 250);
