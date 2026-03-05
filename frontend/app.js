// Configuration
// In a real environment, this might point to a specific domain. For local MVP:
const API_BASE = 'http://127.0.0.1:8000/api';

// Application State
const state = {
    originalVent: '',
    questions: [], // from gemini
    answers: [], // user's answers
    reflection: '',
    assessment: null, // latest assessment result

    // UI state
    currentView: 'ventView'
};

// UI Elements
const els = {
    loading: document.getElementById('loadingOverlay'),
    views: document.querySelectorAll('.view-section'),
    header: document.getElementById('mainHeader'),

    // Vent
    ventText: document.getElementById('ventText'),
    submitVentBtn: document.getElementById('submitVentBtn'),

    // Questions
    questionsContainer: document.getElementById('questionsContainer'),
    submitAnswersBtn: document.getElementById('submitAnswersBtn'),

    // Reflection
    reflectionText: document.getElementById('reflectionText'),
    submitReflectionBtn: document.getElementById('submitReflectionBtn'),

    // Assessment
    assessmentHeader: document.getElementById('assessmentHeader'),
    assessmentAdvice: document.getElementById('assessmentAdvice'),
    assessmentActions: document.getElementById('assessmentActions'),
    counsellorsSection: document.getElementById('counsellorsSection'),
    assessmentCounsellors: document.getElementById('assessmentCounsellors'),

    // Board
    statsText: document.getElementById('statsText'),
    postsContainer: document.getElementById('postsContainer')
};

// Core App Logic
const app = {
    init() {
        this.bindEvents();
        els.header.classList.remove('hidden');
    },

    bindEvents() {
        els.submitVentBtn.addEventListener('click', () => this.handleVentSubmit());
        els.submitAnswersBtn.addEventListener('click', () => this.handleAnswersSubmit());
        els.submitReflectionBtn.addEventListener('click', () => this.handleReflectionSubmit());

        // Dynamic answer selection validation
        els.questionsContainer.addEventListener('change', () => {
            const answeredCount = els.questionsContainer.querySelectorAll('input[type="radio"]:checked').length;
            if (answeredCount === state.questions.length) {
                els.submitAnswersBtn.disabled = false;
                els.submitAnswersBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            }
        });
    },

    switchView(viewId) {
        els.views.forEach(v => v.classList.remove('active'));
        document.getElementById(viewId).classList.add('active');
        state.currentView = viewId;

        if (viewId === 'boardView') {
            els.header.classList.add('hidden');
        } else {
            els.header.classList.remove('hidden');
        }

        window.scrollTo(0, 0);
    },

    showLoading(show) {
        if (show) els.loading.classList.remove('hidden');
        else els.loading.classList.add('hidden');
    },

    async handleVentSubmit() {
        const ventText = els.ventText.value.trim();
        if (!ventText) return alert("Please share your feelings before proceeding.");

        state.originalVent = ventText;
        this.showLoading(true);

        try {
            // https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch
            const res = await fetch(`${API_BASE}/vent`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ vent: ventText })
            });

            if (!res.ok) throw new Error("API Error");

            const data = await res.json();
            state.questions = data.questions;

            this.renderQuestions();
            this.switchView('questionsView');
        } catch (err) {
            console.error(err);
            alert("Something went wrong analyzing your input. Please try again.");
        } finally {
            this.showLoading(false);
        }
    },

    renderQuestions() {
        els.questionsContainer.innerHTML = '';
        state.questions.forEach((q, qIndex) => {
            const qDiv = document.createElement('div');
            qDiv.className = 'bg-[#1f1f1f] rounded-xl p-5 border border-[#383838]';

            let html = `<p class="font-medium text-lg text-gray-200 mb-3">${qIndex + 1}. ${q.question}</p>`;
            html += `<div class="space-y-2">`;

            q.options.forEach((opt, oIndex) => {
                const id = `q${qIndex}_o${oIndex}`;
                const name = `q${qIndex}`;
                html += `
                    <label for="${id}" class="flex items-center p-3 sm:p-4 rounded-lg border border-[#383838] bg-[#242424] hover:border-blue-500 cursor-pointer transition-colors has-[:checked]:border-blue-500 has-[:checked]:bg-[#1f2937] has-[:checked]:ring-1 has-[:checked]:ring-blue-500">
                        <input type="radio" id="${id}" name="${name}" value="${opt}" class="w-4 h-4 text-blue-600 focus:ring-blue-500 border-gray-600 bg-transparent">
                        <span class="ml-3 text-gray-300">${opt}</span>
                    </label>
                `;
            });

            html += `</div>`;
            qDiv.innerHTML = html;
            els.questionsContainer.appendChild(qDiv);
        });

        els.submitAnswersBtn.disabled = true;
        els.submitAnswersBtn.classList.add('opacity-50', 'cursor-not-allowed');
    },

    handleAnswersSubmit() {
        state.answers = [];
        state.questions.forEach((q, i) => {
            const selected = document.querySelector(`input[name="q${i}"]:checked`);
            if (selected) {
                state.answers.push({
                    question: q.question,
                    answer: selected.value
                });
            }
        });

        this.switchView('reflectionView');
    },

    async handleReflectionSubmit() {
        const reflection = els.reflectionText.value.trim();
        if (!reflection) return alert("Please provide a brief reflection.");

        state.reflection = reflection;
        this.showLoading(true);

        try {
            const res = await fetch(`${API_BASE}/assess`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    vent: state.originalVent,
                    qa_list: state.answers,
                    reflection: state.reflection
                })
            });

            if (!res.ok) throw new Error("API Error");

            const data = await res.json();
            state.assessment = data;

            this.renderAssessment();
            this.switchView('assessmentView');
        } catch (err) {
            console.error(err);
            alert("Something went wrong generating your guidance. Please try again.");
        } finally {
            this.showLoading(false);
        }
    },

    renderAssessment() {
        const a = state.assessment;

        // 5. Action Routing based on severity
        let headerColor = 'bg-[#1a2f24] border-[#224731] text-[#a7f3d0]'; // green dark mode
        let statusText = 'Low Stress Level';

        if (a.severity.toLowerCase() === 'medium' || a.burnout_likelihood.toLowerCase() === 'medium') {
            headerColor = 'bg-[#3b2a16] border-[#5e3e1b] text-[#fcd34d]'; // amber dark mode
            statusText = 'Moderate Stress / Possible Burnout';
        } else if (a.severity.toLowerCase() === 'high' || a.burnout_likelihood.toLowerCase() === 'high') {
            headerColor = 'bg-[#3b1c1c] border-[#5e2121] text-[#fca5a5]'; // red dark mode
            statusText = 'High Stress — Please reach out for support';
        }

        els.assessmentHeader.className = `rounded-xl p-6 mb-8 text-center border ${headerColor}`;
        els.assessmentHeader.innerHTML = `
            <span class="block text-sm font-semibold uppercase tracking-wider mb-1 opacity-80">Assessment Category: ${a.emotional_category}</span>
            <span class="text-2xl font-bold">${statusText}</span>
        `;

        els.assessmentAdvice.textContent = a.supportive_advice;

        els.assessmentActions.innerHTML = '';
        a.recommended_actions.forEach(action => {
            const li = document.createElement('li');
            li.className = 'flex items-start';
            li.innerHTML = `
                <svg class="w-6 h-6 text-blue-400 mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                <span class="text-gray-300"> ${action}</span>
            `;
            els.assessmentActions.appendChild(li);
        });

        // Counsellors handling
        if (a.counsellors && a.counsellors.length > 0) {
            els.counsellorsSection.classList.remove('hidden');
            els.assessmentCounsellors.innerHTML = '';
            a.counsellors.forEach(c => {
                const li = document.createElement('li');
                li.className = 'bg-[#1f1f1f] border border-[#383838] p-4 rounded-lg';
                li.innerHTML = `
                    <div class="font-bold text-gray-200">${c.name}</div>
                    <div class="text-sm text-gray-400">${c.location}</div>
                    <div class="text-blue-400 mt-1">${c.phone}</div>
                `;
                els.assessmentCounsellors.appendChild(li);
            });
        } else {
            if (els.counsellorsSection) els.counsellorsSection.classList.add('hidden');
            if (els.assessmentCounsellors) els.assessmentCounsellors.innerHTML = '';
        }
    },

    async postToBoard() {
        if (!state.assessment) return;

        this.showLoading(true);
        try {
            const req = {
                original_vent: state.originalVent,
                category: state.assessment.emotional_category,
                stress_level: state.assessment.severity,
                summary: state.assessment.vent_summary
            };

            const res = await fetch(`${API_BASE}/board`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(req)
            });

            if (!res.ok) throw new Error("API Error");

            await this.showBoard();
        } catch (err) {
            console.error(err);
            alert("Failed to post to board.");
        } finally {
            this.showLoading(false);
        }
    },

    async showBoard() {
        this.switchView('boardView');
        this.showLoading(true);
        els.postsContainer.innerHTML = '<div class="text-center text-slate-500 py-10">Loading community voices...</div>';

        try {
            // Load stats
            const statsRes = await fetch(`${API_BASE}/stats`);
            if (statsRes.ok) {
                const stats = await statsRes.json();
                if (stats.total_reports > 0) {
                    els.statsText.innerHTML = `<strong>${stats.total_reports} students</strong> have sought support recently.<br>
                    Most common feelings: ${stats.categories.map(c => c.category).join(', ')}`;
                } else {
                    els.statsText.innerHTML = "You are the first to seek support here today. Welcome.";
                }
            }

            // Load posts
            const postsRes = await fetch(`${API_BASE}/board`);
            if (!postsRes.ok) throw new Error("API Error");

            const data = await postsRes.json();
            this.renderBoardPosts(data.posts);

        } catch (err) {
            console.error(err);
            els.postsContainer.innerHTML = '<div class="text-center text-red-500 py-10">Failed to load the community board.</div>';
        } finally {
            this.showLoading(false);
        }
    },

    renderBoardPosts(posts) {
        if (!posts || posts.length === 0) {
            els.postsContainer.innerHTML = '<div class="text-center text-gray-400 py-10 bg-[#1f1f1f] rounded-xl border border-[#383838]">No posts yet. Be the first to share.</div>';
            return;
        }

        els.postsContainer.innerHTML = '';
        posts.forEach(p => {
            const time = new Date(p.created_at + 'Z').toLocaleString();
            let repliesHtml = p.replies.map(r => `
                <div class="bg-[#242424] p-3 sm:p-4 rounded-lg text-gray-300 text-sm border border-[#383838]">
                    ${r.content}
                </div>
            `).join('');

            let severityColor = 'text-[#a7f3d0] bg-[#1a2f24] hover:bg-[#224731] border-[#224731]';
            if (p.stress_level.toLowerCase() === 'medium') severityColor = 'text-[#fcd34d] bg-[#3b2a16] hover:bg-[#5e3e1b] border-[#5e3e1b]';
            if (p.stress_level.toLowerCase() === 'high') severityColor = 'text-[#fca5a5] bg-[#3b1c1c] hover:bg-[#5e2121] border-[#5e2121]';

            const postDiv = document.createElement('div');
            postDiv.className = 'bg-[#1f1f1f] border border-[#383838] rounded-xl overflow-hidden shadow-sm transition-shadow hover:shadow-md';
            postDiv.innerHTML = `
                <div class="p-5 sm:p-6 pb-4">
                    <div class="flex flex-wrap gap-2 mb-3">
                        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${severityColor} border transition-colors">${p.category}</span>
                    </div>
                    <p class="text-gray-200 text-lg leading-snug mb-2 font-medium">"${p.summary}"</p>
                    <p class="text-xs text-gray-500">${time}</p>
                </div>
                
                <div class="bg-[#2a2a2a] border-t border-[#383838] p-5 sm:p-6">
                    <div class="space-y-3 mb-4">
                        ${repliesHtml}
                    </div>
                    <div class="flex gap-2 relative">
                        <input type="text" id="replyInput_${p.id}" class="w-full text-sm p-3 border border-[#383838] bg-[#1f1f1f] text-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" placeholder="Offer support...">
                        <button onclick="app.postReply(${p.id})" class="absolute right-1 top-1 bottom-1 bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 rounded-md transition-colors shadow-sm text-sm">Reply</button>
                    </div>
                </div>
            `;
            els.postsContainer.appendChild(postDiv);
        });
    },

    async postReply(postId) {
        const input = document.getElementById(`replyInput_${postId}`);
        const content = input.value.trim();
        if (!content) return;

        input.disabled = true;
        try {
            const res = await fetch(`${API_BASE}/board/reply`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ post_id: postId, content: content })
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || "Failed to post");
            }

            // Reload board
            await this.showBoard();
        } catch (err) {
            console.error(err);
            alert("Error posting reply: " + err.message);
            input.disabled = false;
        }
    },

    resetFlow() {
        state.originalVent = '';
        state.questions = [];
        state.answers = [];
        state.reflection = '';
        state.assessment = null;

        els.ventText.value = '';
        els.reflectionText.value = '';

        this.switchView('ventView');
    }
};

// Start app
document.addEventListener('DOMContentLoaded', () => app.init());
