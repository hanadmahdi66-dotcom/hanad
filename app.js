/* ═══════════════════════════════════════════
   HANOVA — App Logic
   ═══════════════════════════════════════════ */

// ── State ──────────────────────────────────
const State = {
  user: null,
  plan: 'free',
  uploadCount: 0,
  uploadDate: null,
  history: [],
  firebase: null,
};

// ── Helpers ────────────────────────────────
const $ = id => document.getElementById(id);
const screens = {};

function showScreen(name, prev) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = $('screen-' + name);
  if (el) el.classList.add('active');
}

function formatDate(d) {
  return new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}

function getUploadCount() {
  const today = getTodayStr();
  if (State.uploadDate !== today) {
    State.uploadDate = today;
    State.uploadCount = 0;
    saveLocal();
  }
  return State.uploadCount;
}

function saveLocal() {
  localStorage.setItem('hanova_state', JSON.stringify({
    plan: State.plan,
    uploadCount: State.uploadCount,
    uploadDate: State.uploadDate,
    history: State.history.slice(0, 50),
  }));
}

function loadLocal() {
  try {
    const raw = localStorage.getItem('hanova_state');
    if (!raw) return;
    const data = JSON.parse(raw);
    State.plan = data.plan || 'free';
    State.uploadCount = data.uploadCount || 0;
    State.uploadDate = data.uploadDate || null;
    State.history = data.history || [];
  } catch (_) {}
}

// ── Init after Firebase ready ───────────────
function initApp(auth, fns) {
  loadLocal();

  // Auth state observer
  fns.onAuthStateChanged(auth, (user) => {
    State.user = user;
    if (user) {
      // Already logged in — skip auth, go to home (or plan screen first time)
      const skipPlan = localStorage.getItem('hanova_plan_set') === 'true';
      if (skipPlan) {
        initHome();
        showScreen('home');
      } else {
        showScreen('plans');
      }
    }
    // else: stay on splash/auth
  });

  // Splash → Auth after 6s
  setTimeout(() => {
    if (!State.user) showScreen('auth');
  }, 6000);

  // ── Auth tabs ──
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      $('form-signup').classList.toggle('hidden', tab !== 'signup');
      $('form-login').classList.toggle('hidden', tab !== 'login');
    });
  });

  // ── Sign Up ──
  $('btn-signup').addEventListener('click', async () => {
    const name = $('signup-name').value.trim();
    const email = $('signup-email').value.trim();
    const pass = $('signup-password').value;
    const errEl = $('signup-error');
    errEl.textContent = '';
    if (!name) return (errEl.textContent = 'Please enter your name.');
    if (!email.endsWith('@gmail.com') && !email.includes('@')) return (errEl.textContent = 'Please enter a valid email.');
    if (pass.length < 6) return (errEl.textContent = 'Password must be at least 6 characters.');
    try {
      const cred = await fns.createUserWithEmailAndPassword(auth, email, pass);
      await fns.updateProfile(cred.user, { displayName: name });
      State.user = cred.user;
      showScreen('plans');
    } catch (e) {
      errEl.textContent = friendlyAuthError(e.code);
    }
  });

  // ── Log In ──
  $('btn-login').addEventListener('click', async () => {
    const email = $('login-email').value.trim();
    const pass = $('login-password').value;
    const errEl = $('login-error');
    errEl.textContent = '';
    if (!email) return (errEl.textContent = 'Please enter your email.');
    if (!pass) return (errEl.textContent = 'Please enter your password.');
    try {
      const cred = await fns.signInWithEmailAndPassword(auth, email, pass);
      State.user = cred.user;
      const skipPlan = localStorage.getItem('hanova_plan_set') === 'true';
      if (skipPlan) { initHome(); showScreen('home'); }
      else showScreen('plans');
    } catch (e) {
      errEl.textContent = friendlyAuthError(e.code);
    }
  });

  // Enter key on inputs
  ['signup-password', 'login-password'].forEach(id => {
    $(id)?.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        if (id.includes('signup')) $('btn-signup').click();
        else $('btn-login').click();
      }
    });
  });

  // ── Plan Selection ──
  document.querySelectorAll('.plan-card').forEach(card => {
    const planBtns = card.querySelectorAll('.btn-plan');
    planBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectPlan(card);
      });
    });
    card.addEventListener('click', () => selectPlan(card));
  });

  function selectPlan(card) {
    const plan = card.dataset.plan;
    const amount = parseFloat(card.dataset.amount);
    State.plan = plan;
    saveLocal();
    localStorage.setItem('hanova_plan_set', 'true');

    if (amount === 0) {
      // Free plan → go straight to home
      initHome();
      showScreen('home');
    } else {
      // Paid plan → payment screen
      setupPaymentScreen(plan, amount);
      showScreen('payment');
    }
  }

  function setupPaymentScreen(plan, amount) {
    const planNames = { starter: 'Starter Plan', pro: 'Pro Plan', elite: 'Elite Plan' };
    $('pay-amount-label').textContent = `$${amount.toFixed(2)}`;
    $('pay-plan-label').textContent = planNames[plan] || plan;
    $('payment-code-text').textContent = `2200633718556*${amount.toFixed(2)}#`;
  }

  // Copy code
  $('btn-copy-code').addEventListener('click', () => {
    const code = $('payment-code-text').textContent;
    navigator.clipboard.writeText(code).then(() => {
      const btn = $('btn-copy-code');
      btn.querySelector('span').textContent = 'Copied!';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.querySelector('span').textContent = 'Copy';
        btn.classList.remove('copied');
      }, 2000);
    }).catch(() => {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      const btn = $('btn-copy-code');
      btn.querySelector('span').textContent = 'Copied!';
      btn.classList.add('copied');
      setTimeout(() => { btn.querySelector('span').textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
    });
  });

  // Payment sent
  $('btn-payment-sent').addEventListener('click', () => {
    showWaitingModal();
  });

  function showWaitingModal() {
    $('modal-waiting').classList.remove('hidden');
    // Random wait: 2–5 min simulated as 4 seconds for demo
    setTimeout(() => {
      $('modal-waiting').classList.add('hidden');
      initHome();
      showScreen('home');
    }, 4000);
  }

  // ── Home Init ──
  function initHome() {
    const name = State.user?.displayName || State.user?.email?.split('@')[0] || 'Friend';
    $('home-username').textContent = name;
    $('settings-name').textContent = name;
    $('settings-email').textContent = State.user?.email || '';
    $('settings-avatar').textContent = name[0].toUpperCase();

    const planLabels = { free: 'Free', starter: 'Starter', pro: 'Pro', elite: 'Elite' };
    const planLabel = planLabels[State.plan] || 'Free';
    $('header-plan-badge').textContent = planLabel;
    $('settings-plan-label').textContent = planLabel;

    const isPremium = State.plan !== 'free';
    if (isPremium) {
      $('ai-plan-note').textContent = `${planLabel} · Unlimited`;
      $('text-input-area').classList.remove('hidden');
      $('text-locked-notice').classList.add('hidden');
      $('upload-hint').textContent = 'Supports JPG, PNG, PDF · Unlimited';
    } else {
      const count = getUploadCount();
      $('ai-plan-note').textContent = `Free · ${20 - count}/20 uploads today`;
      $('text-input-area').classList.add('hidden');
      $('text-locked-notice').classList.remove('hidden');
    }
  }

  // ── Upload ──
  $('btn-upload').addEventListener('click', () => $('file-input').click());
  $('upload-zone').addEventListener('click', (e) => {
    if (e.target !== $('btn-upload')) $('file-input').click();
  });

  // Drag & Drop
  $('upload-zone').addEventListener('dragover', e => { e.preventDefault(); $('upload-zone').classList.add('dragover'); });
  $('upload-zone').addEventListener('dragleave', () => $('upload-zone').classList.remove('dragover'));
  $('upload-zone').addEventListener('drop', e => {
    e.preventDefault();
    $('upload-zone').classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  });

  $('file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) processFile(file);
    e.target.value = '';
  });

  async function processFile(file) {
    // Check upload limit for free
    if (State.plan === 'free') {
      const count = getUploadCount();
      if (count >= 20) {
        showAIResponse('⚠️ You\'ve reached your 20 uploads/day limit on the Free plan. Upgrade to continue using Hanova without limits.');
        return;
      }
    }

    showLoading(true);
    hideResponse();

    // Read file
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const isImage = file.type.startsWith('image/');
      let prompt, messages;

      if (isImage) {
        const base64 = ev.target.result.split(',')[1];
        const mediaType = file.type;
        messages = [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
            { type: 'text', text: 'You are Hanova, an eloquent and insightful AI assistant. Please analyze this image and provide a thoughtful, detailed, and elegantly written response. Be poetic but precise. Describe what you observe, identify key elements, and offer meaningful insight.' }
          ]
        }];
      } else {
        // Text file
        const textContent = ev.target.result;
        messages = [{
          role: 'user',
          content: `You are Hanova, an eloquent and insightful AI. Analyze the following content and provide a thoughtful, detailed, beautifully written response:\n\n${textContent.substring(0, 3000)}`
        }];
      }

      // Increment count
      State.uploadCount++;
      saveLocal();
      if (State.plan === 'free') {
        $('ai-plan-note').textContent = `Free · ${20 - State.uploadCount}/20 uploads today`;
      }

      try {
        const response = await callClaudeAPI(messages);
        const entry = { type: isImage ? 'Image' : 'Text File', preview: file.name, response: response, time: Date.now() };
        State.history.unshift(entry);
        saveLocal();
        showLoading(false);
        showAIResponse(response);
      } catch (err) {
        showLoading(false);
        showAIResponse('I encountered an issue processing your file. Please try again shortly.');
      }
    };

    if (file.type.startsWith('image/')) reader.readAsDataURL(file);
    else reader.readAsText(file);
  }

  // ── Text send (Premium only) ──
  $('btn-send-text')?.addEventListener('click', sendTextPrompt);
  $('ai-text-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendTextPrompt();
  });
  $('ai-text-input')?.addEventListener('input', () => {
    const len = $('ai-text-input').value.length;
    $('char-counter').textContent = `${len} / 1000`;
  });

  async function sendTextPrompt() {
    const text = $('ai-text-input')?.value?.trim();
    if (!text) return;
    showLoading(true);
    hideResponse();
    $('ai-text-input').value = '';
    $('char-counter').textContent = '0 / 1000';

    const messages = [{
      role: 'user',
      content: `You are Hanova, an eloquent, wise, and insightful AI assistant with a refined literary voice. A user has asked you the following. Please respond thoughtfully and beautifully:\n\n${text.substring(0, 1000)}`
    }];

    try {
      const response = await callClaudeAPI(messages);
      const entry = { type: 'Text Prompt', preview: text.substring(0, 60), response: response, time: Date.now() };
      State.history.unshift(entry);
      saveLocal();
      showLoading(false);
      showAIResponse(response);
    } catch (err) {
      showLoading(false);
      showAIResponse('I had trouble processing your question. Please try again.');
    }
  }

  // Upgrade link
  $('upgrade-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    localStorage.removeItem('hanova_plan_set');
    showScreen('plans');
  });

  // ── Claude API ──
  async function callClaudeAPI(messages) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: 'You are Hanova, a refined and eloquent AI assistant. Your responses are thoughtful, beautifully written, and insightful. You speak with clarity, warmth, and a touch of literary grace. Always provide genuinely helpful and meaningful responses.',
        messages: messages
      })
    });
    if (!response.ok) throw new Error('API error');
    const data = await response.json();
    return data.content.map(b => b.text || '').join('');
  }

  function showLoading(show) {
    $('ai-loading').classList.toggle('hidden', !show);
  }
  function hideResponse() {
    $('ai-response').classList.add('hidden');
  }
  function showAIResponse(text) {
    $('ai-response-body').innerHTML = formatResponse(text);
    $('ai-response').classList.remove('hidden');
  }
  function formatResponse(text) {
    return text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>')
      .replace(/^/, '<p>')
      .replace(/$/, '</p>');
  }

  // ── Navigation ──
  $('btn-history').addEventListener('click', () => {
    renderHistory();
    showScreen('history');
  });
  $('btn-settings').addEventListener('click', () => showScreen('settings'));
  $('btn-credits').addEventListener('click', () => showScreen('credits'));
  $('btn-upgrade-home').addEventListener('click', () => {
    localStorage.removeItem('hanova_plan_set');
    showScreen('plans');
  });

  document.querySelectorAll('.back-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const back = btn.dataset.back || 'home';
      if (back === 'home') { initHome(); }
      showScreen(back);
    });
  });

  // Sign out
  function doSignOut() {
    fns.signOut(auth).then(() => {
      State.user = null;
      State.plan = 'free';
      localStorage.removeItem('hanova_plan_set');
      saveLocal();
      showScreen('auth');
    });
  }
  $('btn-signout').addEventListener('click', doSignOut);
  $('btn-signout-settings').addEventListener('click', doSignOut);

  // ── History render ──
  function renderHistory() {
    const list = $('history-list');
    if (!State.history.length) {
      list.innerHTML = '<p class="empty-state">No history yet. Start asking Hanova!</p>';
      return;
    }
    list.innerHTML = State.history.slice(0, 30).map(item => `
      <div class="history-item">
        <span class="h-time">${formatDate(item.time)}</span>
        <span class="h-type">${item.type}</span>
        <p class="h-preview">${escapeHTML(item.preview)}</p>
        <p class="h-preview" style="margin-top:4px; font-size:12px; color:var(--text-dim)">${escapeHTML(item.response.substring(0, 120))}…</p>
      </div>
    `).join('');
  }

  function escapeHTML(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
}

function friendlyAuthError(code) {
  const map = {
    'auth/email-already-in-use': 'This email is already registered. Try logging in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-credential': 'Invalid email or password.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
  };
  return map[code] || 'Something went wrong. Please try again.';
}

// ── Bootstrap ──────────────────────────────
window.addEventListener('firebaseReady', () => {
  const auth = window._firebaseAuth;
  const fns = window._firebaseFns;
  initApp(auth, fns);
});

// Fallback if event already fired
if (window._firebaseAuth && window._firebaseFns) {
  initApp(window._firebaseAuth, window._firebaseFns);
}
