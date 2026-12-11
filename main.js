import { pals } from "./pals.js";
import { TIMED_LIMIT_MS, elapsedMs, remainingMs, formatTime, findPal, suggestPals, normalizeName } from "./quiz.js?v=2";
import { nextPracticeRecord, selectPracticeDeck, practiceDueCount } from "./practice.js?v=1";

const STORAGE_KEY = "paldeck-challenge-run-v1";
const PRACTICE_KEY = "paldeck-practice-records-v1";
const TOTAL = pals.length;
const validNumbers = new Set(pals.map((pal) => pal.number));
const palByNumber = new Map(pals.map((pal) => [pal.number, pal]));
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
let guessInputTimeout;

function loadRun() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !["timed", "untimed", "practice"].includes(saved.mode) || !["playing", "paused", "finished"].includes(saved.phase)) return null;
    if (saved.mode === "practice") {
      if (saved.phase === "paused") return null;
      const practice = saved.practice;
      if (!practice || !Array.isArray(practice.deck) || !practice.deck.length || practice.deck.some((number) => !validNumbers.has(number)) || !Number.isInteger(practice.position) || practice.position < 0 || practice.position >= practice.deck.length) return null;
      return {
        mode: "practice", phase: saved.phase,
        practice: {
          deck: practice.deck,
          position: practice.position,
          recalled: Array.isArray(practice.recalled) ? practice.recalled.filter((number) => validNumbers.has(number)) : [],
          missed: Array.isArray(practice.missed) ? practice.missed.filter((number) => validNumbers.has(number)) : [],
          hinted: !!practice.hinted,
          answer: practice.answer && typeof practice.answer === "object" ? practice.answer : null,
        },
      };
    }
    return {
      mode: saved.mode,
      phase: saved.phase,
      found: [...new Set(Array.isArray(saved.found) ? saved.found.filter((number) => validNumbers.has(number)) : [])],
      clueMode: ["hidden", "silhouette", "pictures"].includes(saved.clueMode) ? saved.clueMode : saved.showPictures === true ? "pictures" : "hidden",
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
  if (mode === "practice") {
    startPractice();
    return;
  }
  run = { mode, phase: "playing", found: [], clueMode: document.querySelector('input[name="clueMode"]:checked').value, elapsedMs: 0, startedAt: Date.now(), endReason: null };
  filter = "all";
  clearTimeout(guessInputTimeout);
  clearSuggestions();
  saveRun();
  render();
  $("guessInput").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function finishRun(reason) {
  if (!run || run.mode === "practice" || run.phase === "finished") return;
  clearTimeout(guessInputTimeout);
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
  clearTimeout(guessInputTimeout);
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
      node.textContent = "Correct names are added automatically.";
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
  clearTimeout(guessInputTimeout);
  const input = $("guessInput");
  clearSuggestions();
  if (run.found.includes(pal.number)) {
    setFeedback(`${pal.name} is already in your Palpedia.`, "error");
    input.focus();
    return;
  }
  run.found.push(pal.number);
  input.value = "";
  saveRun();
  setFeedback(`+1 found! ${pal.name} added to your Palpedia.`, "success");
  renderGame(pal);
  if (run.found.length === TOTAL) finishRun("complete");
  else input.focus();
}

function submitGuess(event) {
  event.preventDefault();
  if (!run || run.phase !== "playing") return;
  clearTimeout(guessInputTimeout);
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
      setFeedback("Choose a suggestion to add that Pal.", "error", true);
    } else {
      clearSuggestions();
      setFeedback("No match. Try the full Pal name, including its variant.", "error");
    }
    input.focus();
  }
}

function handleGuessInput() {
  clearTimeout(guessInputTimeout);
  if (!run || run.phase !== "playing") return;
  const input = $("guessInput");
  const guess = input.value.trim();
  if (!$("suggestions").hidden) {
    clearSuggestions();
    setFeedback("Correct names are added automatically.");
  }
  if (!guess) return;

  const pal = findPal(guess, pals);
  if (pal) {
    const key = normalizeName(pal.name);
    const hasLongerName = pals.some((other) => other.number !== pal.number && normalizeName(other.name).startsWith(key));
    if (run.found.includes(pal.number)) {
      setFeedback(hasLongerName ? `${pal.name} is already found. Keep typing for a variant.` : `${pal.name} is already in your Palpedia.`, "error");
      return;
    }
    if (!hasLongerName) {
      acceptPal(pal);
    } else {
      guessInputTimeout = setTimeout(() => {
        if (run?.phase === "playing" && findPal(input.value, pals)?.number === pal.number) acceptPal(pal);
      }, 650);
    }
    return;
  }

  guessInputTimeout = setTimeout(() => {
    if (run?.phase !== "playing" || input.value.trim() !== guess) return;
    const matches = suggestPals(guess, pals);
    if (matches.length) showSuggestions(matches);
  }, 450);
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

function loadPracticeRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRACTICE_KEY));
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([number, record]) =>
      validNumbers.has(number) && record && Number.isFinite(record.dueAt) && Number.isFinite(record.streak) && Number.isFinite(record.misses),
    ));
  } catch {
    return {};
  }
}

function savePracticeRecords(records) {
  try { localStorage.setItem(PRACTICE_KEY, JSON.stringify(records)); } catch { /* Private browsing may block storage. */ }
}

function startPractice(focusNumbers = []) {
  const deck = selectPracticeDeck(pals, loadPracticeRecords(), focusNumbers);
  run = { mode: "practice", phase: "playing", practice: { deck, position: 0, recalled: [], missed: [], hinted: false, answer: null } };
  saveRun();
  render();
  $("practiceInput").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function practiceTarget() {
  return palByNumber.get(run.practice.deck[run.practice.position]);
}

function answerPractice(guess, reveal = false) {
  if (run?.mode !== "practice" || run.phase !== "playing" || run.practice.answer) return;
  const pal = practiceTarget();
  const correct = !reveal && findPal(guess, pals)?.number === pal.number;
  const recalled = correct && !run.practice.hinted;
  const records = loadPracticeRecords();
  records[pal.number] = nextPracticeRecord(records[pal.number], recalled);
  savePracticeRecords(records);
  (recalled ? run.practice.recalled : run.practice.missed).push(pal.number);
  run.practice.answer = { correct, recalled, guess: reveal ? "" : guess.trim() };
  saveRun();
  renderPractice();
  $("practiceNextButton").focus();
}

function nextPracticeCard() {
  if (run?.mode !== "practice" || !run.practice.answer) return;
  if (run.practice.position === run.practice.deck.length - 1) {
    run.phase = "finished";
  } else {
    run.practice.position++;
    run.practice.hinted = false;
    run.practice.answer = null;
  }
  saveRun();
  render();
  if (run.phase === "playing") $("practiceInput").focus();
}

function leavePractice() {
  run = null;
  localStorage.removeItem(STORAGE_KEY);
  document.querySelector('input[name="mode"][value="practice"]').checked = true;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderPracticeResult() {
  const { deck, recalled, missed } = run.practice;
  $("practiceResultSummary").textContent = `${recalled.length} of ${deck.length} recalled without help. ${missed.length ? `${missed.length} ${missed.length === 1 ? "Pal needs" : "Pals need"} another look and will come up in a later deck.` : "Every Pal in this deck is set for a later review."}`;
  const list = $("practiceReviewList");
  list.replaceChildren();
  for (const number of missed) {
    const pal = palByNumber.get(number);
    const item = document.createElement("div");
    item.className = "practice-review-item";
    const image = document.createElement("img");
    image.src = palImage(pal);
    image.alt = "";
    const name = document.createElement("span");
    name.textContent = `#${pal.number} ${pal.name}`;
    item.append(image, name);
    list.append(item);
  }
  $("practiceAgainButton").textContent = missed.length ? "Review these in another deck ↗" : "Practice another deck ↗";
}

function renderPractice() {
  const practice = run.practice;
  const finished = run.phase === "finished";
  $("practicePlay").hidden = finished;
  $("practiceResult").hidden = !finished;
  $("practiceProgress").textContent = finished ? `${practice.deck.length} / ${practice.deck.length}` : `${practice.position + 1} / ${practice.deck.length}`;
  if (finished) {
    renderPracticeResult();
    return;
  }
  const pal = practiceTarget();
  const answer = practice.answer;
  $("practiceNumber").textContent = `PAL #${pal.number}`;
  $("practiceCardCount").textContent = `CARD ${practice.position + 1} OF ${practice.deck.length}`;
  $("practiceImage").src = palImage(pal);
  $("practiceRecalled").textContent = String(practice.recalled.length);
  $("practiceMissed").textContent = String(practice.missed.length);
  $("practiceMeterFill").style.width = `${((practice.position + (answer ? 1 : 0)) / practice.deck.length) * 100}%`;
  $("practicePrompt").hidden = !!answer;
  $("practiceFeedback").hidden = !answer;
  $("practiceHintText").hidden = !practice.hinted;
  $("practiceHintText").textContent = `Starts with ${pal.name[0]} · ${pal.element} element`;
  $("practiceInput").value = answer ? answer.guess : "";
  if (answer) {
    $("practiceFeedback").classList.toggle("needs-review", !answer.recalled);
    $("practiceFeedbackLabel").textContent = answer.recalled ? "RECALLED ✦" : "REVIEW LATER ↻";
    $("practiceAnswerName").textContent = pal.name;
    $("practiceAnswerDetail").textContent = answer.recalled
      ? `Correct. You'll see this Pal again in a later practice session.`
      : answer.correct ? "Correct with a hint. Try to recall it unaided next time."
        : answer.guess ? `You entered “${answer.guess}”. The correct name is above; this Pal will return for review.`
          : "Now you know the name. This Pal will return for review.";
    $("practiceNextButton").firstChild.textContent = practice.position === practice.deck.length - 1 ? "See deck results " : "Next Pal ";
  }
}

function tileFor(pal, found, finished, clueMode) {
  const tile = document.createElement("div");
  tile.dataset.palNumber = pal.number;
  tile.className = `pal-tile ${found ? "found" : finished ? "missed" : clueMode === "silhouette" ? "unknown silhouette-clue" : clueMode === "pictures" ? "unknown picture-clue" : "unknown"}`;
  tile.setAttribute("aria-label", `Number ${pal.number}: ${found || finished ? pal.name : clueMode === "silhouette" ? "name unknown, silhouette clue shown" : clueMode === "pictures" ? "name unknown, portrait clue shown" : "unknown"}`);

  const number = document.createElement("span");
  number.className = "pal-tile-number";
  number.textContent = `#${pal.number}`;
  tile.append(number);

  const mark = document.createElement("span");
  mark.className = "pal-tile-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = found ? "✓" : finished ? "×" : "?";
  tile.append(mark);

  if (found || finished || clueMode !== "hidden") {
    const image = document.createElement("img");
    image.className = "pal-tile-image";
    image.src = palImage(pal);
    image.alt = found || finished ? "" : clueMode === "silhouette" ? "Pal silhouette clue" : "Pal portrait clue";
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
    grid.append(...entries.map((pal) => tileFor(pal, found.has(pal.number), finished, run.clueMode)));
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

function renderGame(changedPal = null) {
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
  $("indexSubtitle").textContent = finished ? "The remaining names are revealed below." : run.clueMode === "silhouette" ? "Name each Pal from its silhouette. Correct guesses reveal the full picture." : run.clueMode === "pictures" ? "Use the portraits as clues. Names appear when you remember them." : "Names appear as you remember them. Variants have their own slots.";
  $("clueModeControl").hidden = finished;
  $("clueModeSelect").value = run.clueMode;
  $("guessInput").disabled = finished || paused;
  $("guessForm").hidden = finished;
  $("runActions").hidden = finished;
  $("pauseButton").textContent = paused ? "Resume run" : "Pause run";
  $("resultPanel").hidden = !finished;
  $("practiceMissesButton").hidden = !finished || run.found.length === TOTAL;
  if (paused) setFeedback("Paused. Resume your run to keep guessing.");
  if (finished) {
    $("resultTitle").textContent = run.endReason === "complete" ? "Palpedia complete!" : run.endReason === "time" ? "Time's up!" : "Run ended.";
    $("resultMessage").textContent = run.endReason === "complete" ? "You named every single Pal. That's some serious Pal knowledge." : `You found ${run.found.length} of ${TOTAL} Pals. Explore the index to see who you missed.`;
    $("resultScore").textContent = String(run.found.length);
    $("resultTime").textContent = formatTime(run.elapsedMs);
  }
  updateTimer();
  if (finished) $("timer").textContent = formatTime(run.mode === "timed" ? Math.max(0, TIMED_LIMIT_MS - run.elapsedMs) : run.elapsedMs);
  const currentTile = changedPal && filter === "all" && $("indexGroups").querySelector(`[data-pal-number="${changedPal.number}"]`);
  if (currentTile) currentTile.replaceWith(tileFor(changedPal, true, finished, run.clueMode));
  else renderIndex();
}

function render() {
  $("homeScreen").hidden = !!run;
  $("gameScreen").hidden = !run || run.mode === "practice";
  $("practiceScreen").hidden = !run || run.mode !== "practice";
  if (run?.mode === "practice") renderPractice();
  else if (run) renderGame();
  else updateModeSelection();
}

function updateModeSelection() {
  document.querySelectorAll(".mode-option").forEach((option) => option.classList.toggle("selected", option.querySelector("input").checked));
  const practice = document.querySelector('input[name="mode"]:checked')?.value === "practice";
  $("clueModeOption").hidden = practice;
  $("startButton").firstChild.textContent = practice ? "Start practicing " : "Start the challenge ";
  const due = practiceDueCount(pals, loadPracticeRecords());
  $("setupNote").textContent = practice
    ? `${due ? `${due} ${due === 1 ? "Pal is" : "Pals are"} due for review. ` : ""}Name portraits from memory; missed answers are shown for later review.`
    : "Names are accepted in any order and added as you type.";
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
$("clueModeSelect").addEventListener("change", () => {
  if (!run || run.mode === "practice" || run.phase === "finished") return;
  run.clueMode = $("clueModeSelect").value;
  document.querySelector(`input[name="clueMode"][value="${run.clueMode}"]`).checked = true;
  saveRun();
  renderGame();
});
$("guessForm").addEventListener("submit", submitGuess);
$("guessInput").addEventListener("input", handleGuessInput);
$("pauseButton").addEventListener("click", togglePause);
$("giveUpButton").addEventListener("click", openDialog);
$("dialogCancel").addEventListener("click", () => { closeDialog(); $("giveUpButton").focus(); });
$("dialogConfirm").addEventListener("click", () => finishRun("giveup"));
$("confirmDialog").addEventListener("click", (event) => { if (event.target === $("confirmDialog")) closeDialog(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !$("confirmDialog").hidden) closeDialog(); });
$("newRunButton").addEventListener("click", () => {
  clearTimeout(guessInputTimeout);
  const lastMode = run.mode;
  if (run.clueMode) document.querySelector(`input[name="clueMode"][value="${run.clueMode}"]`).checked = true;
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
$("practiceMissesButton").addEventListener("click", () => startPractice(pals.filter((pal) => !run.found.includes(pal.number)).map((pal) => pal.number)));
$("practiceForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const guess = $("practiceInput").value.trim();
  if (guess) answerPractice(guess);
});
$("practiceHintButton").addEventListener("click", () => {
  if (run?.mode !== "practice" || run.phase !== "playing" || run.practice.answer) return;
  run.practice.hinted = true;
  saveRun();
  const pal = practiceTarget();
  $("practiceHintText").textContent = `Starts with ${pal.name[0]} · ${pal.element} element`;
  $("practiceHintText").hidden = false;
  $("practiceInput").focus();
});
$("practiceRevealButton").addEventListener("click", () => answerPractice("", true));
$("practiceNextButton").addEventListener("click", nextPracticeCard);
$("practiceExitButton").addEventListener("click", leavePractice);
$("practiceAgainButton").addEventListener("click", () => startPractice(run.practice.missed));
$("practiceHomeButton").addEventListener("click", leavePractice);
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
