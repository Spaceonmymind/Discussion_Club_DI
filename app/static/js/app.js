const DiscussionClub = (() => {
    async function jsonFetch(url, options = {}) {
        const response = await fetch(url, {
            headers: { "Content-Type": "application/json", ...(options.headers || {}) },
            ...options,
        });
        if (!response.ok) {
            const detail = await response.json().catch(() => ({ detail: "Ошибка запроса" }));
            throw new Error(detail.detail || "Ошибка запроса");
        }
        return response.json();
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        }[char]));
    }

    function initParticipant() {
        const root = document.querySelector(".discussion-grid");
        if (!root) return;
        const eventId = root.dataset.eventId;
        const participantId = root.dataset.participantId;
        const preparedBox = document.querySelector("#preparedQuestions");

        async function loadPrepared() {
            const questions = await jsonFetch(`/api/events/${eventId}/prepared-questions?participant_id=${participantId}`);
            const cards = questions.map((question) => {
                const answerText = question.answer_text || "";
                const selectedOptions = answerText ? answerText.split("\n") : [];
                let input;
                if (question.question_type === "multiple_choice" || question.question_type === "single_choice") {
                    const inputType = question.question_type === "multiple_choice" ? "checkbox" : "radio";
                    input = `<div class="choice-list">${question.options.map((option) => `
                        <label class="check">
                            <input type="${inputType}" name="question-${question.id}" value="${escapeHtml(option)}" data-answer-choice="${question.id}" ${selectedOptions.includes(option) ? "checked" : ""}>
                            <span>${escapeHtml(option)}</span>
                        </label>
                    `).join("")}</div>`;
                } else {
                    input = `<textarea rows="3" data-answer-text="${question.id}" placeholder="Короткий ответ">${escapeHtml(answerText)}</textarea>`;
                }
                return `
                    <article class="question-card" data-question-id="${question.id}" data-required="${question.is_required}">
                        <p class="question-text">${escapeHtml(question.text)}${question.is_required ? " <span class=\"required\">*</span>" : ""}</p>
                        ${question.description ? `<p class="muted">${escapeHtml(question.description)}</p>` : ""}
                        ${input}
                    </article>
                `;
            }).join("");
            preparedBox.innerHTML = cards
                ? `${cards}
                    <div class="answer-actions">
                        <p class="notice" id="answersNotice"></p>
                        <button class="btn secondary" id="saveAllAnswers" type="button">Сохранить ответы</button>
                    </div>`
                : "<p class='muted'>Фокус-вопросов пока нет.</p>";
        }

        document.addEventListener("click", async (event) => {
            const saveButton = event.target.closest("#saveAllAnswers");
            if (saveButton) {
                const notice = document.querySelector("#answersNotice");
                const answers = [...document.querySelectorAll("[data-answer-text]")]
                    .map((field) => ({ questionId: field.dataset.answerText, answerText: field.value.trim() }))
                    .filter((answer) => answer.answerText);
                const choicesByQuestion = new Map();
                document.querySelectorAll("[data-answer-choice]:checked").forEach((field) => {
                    const questionId = field.dataset.answerChoice;
                    choicesByQuestion.set(questionId, [...(choicesByQuestion.get(questionId) || []), field.value]);
                });
                choicesByQuestion.forEach((choices, questionId) => answers.push({ questionId, answerText: choices.join("\n") }));
                const answeredQuestionIds = new Set(answers.map((answer) => answer.questionId));
                const missingRequired = [...document.querySelectorAll(".question-card[data-required='true']")]
                    .some((card) => !answeredQuestionIds.has(card.dataset.questionId));
                if (missingRequired) {
                    notice.textContent = "Заполните все обязательные вопросы, отмеченные *";
                    return;
                }
                try {
                    saveButton.disabled = true;
                    await Promise.all(answers.map((answer) => jsonFetch(`/api/prepared-questions/${answer.questionId}/answers`, {
                        method: "POST",
                        body: JSON.stringify({ participant_id: Number(participantId), answer_text: answer.answerText }),
                    })));
                    notice.textContent = "Ответы сохранены";
                } catch (error) {
                    notice.textContent = error.message;
                } finally {
                    saveButton.disabled = false;
                }
            }
        });

        loadPrepared();
    }

    return { initParticipant };
})();
