(function () {
  "use strict";

  const setsMap = window.SETS || {};
  const setList = Object.values(setsMap);

  const tabsContainer = document.getElementById("set-tabs");
  const setTitleEl = document.getElementById("set-title");
  const progressEl = document.getElementById("progress-indicator");
  const quizContainer = document.getElementById("quiz-container");
  const audioPlayer = document.getElementById("audio-player");
  const audioStatusEl = document.getElementById("audio-status");
  const localAudioInput = document.getElementById("local-audio-input");
  const speedButtons = Array.from(document.querySelectorAll(".speed-btn"));
  const checkBtn = document.getElementById("check-btn");
  const resetBtn = document.getElementById("reset-btn");
  const scoreDisplayEl = document.getElementById("score-display");

  const state = {
    activeSetId: setList.length > 0 ? setList[0].id : null,
    playbackRate: 1,
    audioLoadError: false,
    setState: {}
  };

  function getSetState(setId) {
    if (!state.setState[setId]) {
      state.setState[setId] = {
        answers: {},
        checked: false,
        localAudioUrl: null,
        localAudioName: null
      };
    }
    return state.setState[setId];
  }

  function getActiveSet() {
    return setsMap[state.activeSetId] || setList[0] || null;
  }

  function getAllQuestions(set) {
    if (!set || !Array.isArray(set.sections)) return [];
    return set.sections.reduce((acc, section) => acc.concat(section.questions || []), []);
  }

  function getChoiceLayoutClass(options) {
    const trimmed = options.map((opt) => opt.trim());
    if (trimmed.every((opt) => opt.length <= 2)) {
      return "choices-grid-4";
    }
    const maxLen = Math.max(...trimmed.map((opt) => opt.length));
    if (maxLen <= 6) {
      return "choices-grid-compact";
    }
    return "choices-vertical";
  }

  function applyPlaybackRate() {
    if (audioPlayer.playbackRate !== state.playbackRate) {
      audioPlayer.playbackRate = state.playbackRate;
    }
  }

  function updateSpeedButtons() {
    speedButtons.forEach((btn) => {
      const speed = parseFloat(btn.dataset.speed);
      const isActive = Math.abs(speed - state.playbackRate) < 0.01;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  }

  function renderAudioStatus() {
    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    audioStatusEl.innerHTML = "";
    audioStatusEl.classList.remove("audio-status-warning");

    if (currentState.localAudioUrl) {
      const label = document.createElement("span");
      label.textContent = "Local MP3: " + currentState.localAudioName;

      const resetLink = document.createElement("button");
      resetLink.type = "button";
      resetLink.className = "audio-reset-link";
      resetLink.textContent = "Use default (" + activeSet.audio + ")";
      resetLink.addEventListener("click", () => {
        URL.revokeObjectURL(currentState.localAudioUrl);
        currentState.localAudioUrl = null;
        currentState.localAudioName = null;
        localAudioInput.value = "";
        bindActiveAudio();
      });

      audioStatusEl.appendChild(label);
      audioStatusEl.appendChild(resetLink);
      return;
    }

    if (state.audioLoadError) {
      audioStatusEl.classList.add("audio-status-warning");
      audioStatusEl.textContent =
        "Audio file not found at " +
        activeSet.audio +
        " — use \"Load Local MP3\" to test locally.";
    } else {
      audioStatusEl.textContent = "Audio source: " + activeSet.audio;
    }
  }

  function bindActiveAudio() {
    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    const source = currentState.localAudioUrl || activeSet.audio;

    state.audioLoadError = false;
    audioPlayer.pause();
    audioPlayer.src = source;
    audioPlayer.load();
    applyPlaybackRate();
    renderAudioStatus();
  }

  function renderTabs() {
    tabsContainer.innerHTML = "";

    setList.forEach((set) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "set-tab" + (set.id === state.activeSetId ? " active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", set.id === state.activeSetId ? "true" : "false");
      btn.textContent = set.title;

      btn.addEventListener("click", () => {
        if (state.activeSetId === set.id) return;
        state.activeSetId = set.id;
        renderTabs();
        bindActiveAudio();
        renderQuiz();
      });

      tabsContainer.appendChild(btn);
    });
  }

  function updateProgress() {
    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    const total = getAllQuestions(activeSet).length;
    const answeredCount = Object.keys(currentState.answers).length;
    progressEl.textContent = answeredCount + " / " + total + " answered";
  }

  function createImagePlaceholder(imagePath) {
    const box = document.createElement("div");
    box.className = "image-placeholder";

    box.innerHTML =
      '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>' +
      '<circle cx="8.5" cy="8.5" r="1.5"></circle>' +
      '<polyline points="21 15 16 10 5 21"></polyline>' +
      "</svg>";

    const text = document.createElement("span");
    text.appendChild(document.createTextNode("Place image at "));
    const code = document.createElement("code");
    code.textContent = imagePath;
    text.appendChild(code);

    box.appendChild(text);
    return box;
  }

  function renderScoreAndGrading() {
    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    const questions = getAllQuestions(activeSet);
    const total = questions.length;
    let correctCount = 0;
    let answeredCount = 0;

    questions.forEach((question) => {
      const selected = currentState.answers[question.number];
      const hasAnswer = typeof selected === "number";
      if (hasAnswer) answeredCount += 1;

      const block = quizContainer.querySelector('[data-question="' + question.number + '"]');
      if (!block) return;

      const feedbackEl = block.querySelector(".question-feedback");
      const labels = block.querySelectorAll(".choice-label");

      block.classList.remove("question-correct", "question-wrong", "question-unanswered");
      labels.forEach((label) => label.classList.remove("is-correct", "is-wrong"));

      if (!currentState.checked) {
        if (feedbackEl) {
          feedbackEl.hidden = true;
          feedbackEl.textContent = "";
          feedbackEl.className = "question-feedback";
        }
        return;
      }

      const isCorrect = selected === question.answer;
      if (isCorrect) {
        correctCount += 1;
        block.classList.add("question-correct");
      } else if (hasAnswer) {
        block.classList.add("question-wrong");
      } else {
        block.classList.add("question-unanswered");
      }

      if (feedbackEl) {
        feedbackEl.hidden = false;
        feedbackEl.className = "question-feedback " + (isCorrect ? "is-correct" : hasAnswer ? "is-wrong" : "is-unanswered");
        feedbackEl.textContent = isCorrect ? "Correct" : hasAnswer ? "Incorrect" : "Unanswered";
      }

      labels.forEach((label) => {
        const optionNumber = parseInt(label.dataset.option, 10);
        if (optionNumber === question.answer) {
          label.classList.add("is-correct");
        } else if (hasAnswer && optionNumber === selected) {
          label.classList.add("is-wrong");
        }
      });
    });

    if (!currentState.checked) {
      scoreDisplayEl.hidden = true;
      scoreDisplayEl.innerHTML = "";
      return;
    }

    const percent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    scoreDisplayEl.hidden = false;
    scoreDisplayEl.innerHTML = "";

    const scoreText = document.createElement("span");
    scoreText.textContent = "Score: " + correctCount + " / " + total;

    const percentBadge = document.createElement("span");
    percentBadge.className = "score-percent";
    percentBadge.textContent = percent + "%";

    scoreDisplayEl.appendChild(scoreText);
    scoreDisplayEl.appendChild(percentBadge);

    if (answeredCount < total) {
      const note = document.createElement("span");
      note.className = "score-note";
      note.textContent = "(" + (total - answeredCount) + " unanswered)";
      scoreDisplayEl.appendChild(note);
    }
  }

  function renderQuiz() {
    const activeSet = getActiveSet();
    if (!activeSet) {
      setTitleEl.textContent = "No quiz sets found";
      quizContainer.innerHTML = "<p>Please ensure sets/set1.js, sets/set2.js, and sets/set3.js are loaded.</p>";
      return;
    }

    const currentState = getSetState(activeSet.id);
    setTitleEl.textContent = activeSet.title;
    quizContainer.innerHTML = "";

    activeSet.sections.forEach((section) => {
      const sectionCard = document.createElement("section");
      sectionCard.className = "section-card";

      const heading = document.createElement("h3");
      heading.className = "section-instruction";
      heading.textContent = section.instruction;
      sectionCard.appendChild(heading);

      const questionsWrap = document.createElement("div");
      questionsWrap.className = "section-questions";

      section.questions.forEach((question) => {
        const qBlock = document.createElement("article");
        qBlock.className = "question-block";
        qBlock.dataset.question = String(question.number);

        const qHeader = document.createElement("div");
        qHeader.className = "question-header";

        const titleGroup = document.createElement("div");
        titleGroup.className = "question-title-group";

        const numEl = document.createElement("span");
        numEl.className = "question-number";
        numEl.textContent = question.number + ".";
        titleGroup.appendChild(numEl);

        if (question.prompt) {
          const promptEl = document.createElement("p");
          promptEl.className = "question-prompt";
          promptEl.textContent = question.prompt;
          titleGroup.appendChild(promptEl);
        }

        const feedbackEl = document.createElement("span");
        feedbackEl.className = "question-feedback";
        feedbackEl.hidden = true;

        qHeader.appendChild(titleGroup);
        qHeader.appendChild(feedbackEl);
        qBlock.appendChild(qHeader);

        if (question.image) {
          const imgWrap = document.createElement("div");
          imgWrap.className = "question-image-wrap";

          const img = document.createElement("img");
          img.className = "question-image";
          img.alt = "Question " + question.number + " illustration";

          const placeholder = createImagePlaceholder(question.image);
          placeholder.hidden = true;

          img.addEventListener("load", () => {
            img.hidden = false;
            placeholder.hidden = true;
          });

          img.addEventListener("error", () => {
            img.hidden = true;
            placeholder.hidden = false;
          });

          img.src = question.image;
          imgWrap.appendChild(img);
          imgWrap.appendChild(placeholder);
          qBlock.appendChild(imgWrap);
        }

        const choicesList = document.createElement("div");
        choicesList.className = "choices-list " + getChoiceLayoutClass(question.options);

        question.options.forEach((optText, idx) => {
          const optionNumber = idx + 1;
          const inputId = activeSet.id + "-q" + question.number + "-opt" + optionNumber;
          const inputName = activeSet.id + "-q" + question.number;

          const item = document.createElement("div");
          item.className = "choice-item";

          const radio = document.createElement("input");
          radio.type = "radio";
          radio.className = "choice-input";
          radio.id = inputId;
          radio.name = inputName;
          radio.value = String(optionNumber);
          radio.checked = currentState.answers[question.number] === optionNumber;

          radio.addEventListener("change", () => {
            currentState.answers[question.number] = optionNumber;
            if (currentState.checked) {
              currentState.checked = false;
            }
            updateProgress();
            renderScoreAndGrading();
          });

          const label = document.createElement("label");
          label.className = "choice-label";
          label.setAttribute("for", inputId);
          label.dataset.option = String(optionNumber);

          const indicator = document.createElement("span");
          indicator.className = "choice-indicator";
          indicator.setAttribute("aria-hidden", "true");

          const textSpan = document.createElement("span");
          textSpan.className = "choice-text";
          textSpan.textContent = optText;

          label.appendChild(indicator);
          label.appendChild(textSpan);

          item.appendChild(radio);
          item.appendChild(label);
          choicesList.appendChild(item);
        });

        qBlock.appendChild(choicesList);
        questionsWrap.appendChild(qBlock);
      });

      sectionCard.appendChild(questionsWrap);
      quizContainer.appendChild(sectionCard);
    });

    updateProgress();
    renderScoreAndGrading();
  }

  // Event wiring
  speedButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const speed = parseFloat(btn.dataset.speed);
      if (Number.isNaN(speed)) return;
      state.playbackRate = speed;
      updateSpeedButtons();
      applyPlaybackRate();
    });
  });

  audioPlayer.addEventListener("loadedmetadata", applyPlaybackRate);
  audioPlayer.addEventListener("play", applyPlaybackRate);
  audioPlayer.addEventListener("canplay", () => {
    if (state.audioLoadError) {
      state.audioLoadError = false;
      renderAudioStatus();
    }
  });
  audioPlayer.addEventListener("error", () => {
    const activeSet = getActiveSet();
    if (!activeSet) return;
    const currentState = getSetState(activeSet.id);
    if (!currentState.localAudioUrl) {
      state.audioLoadError = true;
      renderAudioStatus();
    }
  });

  localAudioInput.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    if (currentState.localAudioUrl) {
      URL.revokeObjectURL(currentState.localAudioUrl);
    }

    currentState.localAudioUrl = URL.createObjectURL(file);
    currentState.localAudioName = file.name;
    localAudioInput.value = "";
    bindActiveAudio();
  });

  checkBtn.addEventListener("click", () => {
    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    currentState.checked = true;
    renderScoreAndGrading();
  });

  resetBtn.addEventListener("click", () => {
    const activeSet = getActiveSet();
    if (!activeSet) return;

    const currentState = getSetState(activeSet.id);
    currentState.answers = {};
    currentState.checked = false;

    const radios = quizContainer.querySelectorAll('input[type="radio"]');
    radios.forEach((radio) => {
      radio.checked = false;
    });

    updateProgress();
    renderScoreAndGrading();
  });

  // Initialize app
  updateSpeedButtons();
  renderTabs();
  bindActiveAudio();
  renderQuiz();
})();
