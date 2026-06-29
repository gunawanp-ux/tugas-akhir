// ==========================================
// 1. ANIMATION & SMOOTH SCROLL (Untuk Index & Demo)
// ==========================================

// Animasi model bar saat scroll masuk viewport
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.querySelectorAll('.model-fill').forEach(el => {
        el.style.width = el.dataset.val + '%';
      });
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.3 });

document.querySelectorAll('.model-grid').forEach(el => observer.observe(el));

// Jalankan animasi langsung jika elemen sudah ada di layar (untuk halaman demo)
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll('.model-fill').forEach(fill => {
    const value = fill.getAttribute('data-val');
    if (value) fill.style.width = value + '%';
  });
});

// Smooth scroll
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    e.preventDefault();
    const target = document.querySelector(a.getAttribute('href'));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});


// ==========================================
// 2. CORE LOGIC FOR DEMO HATE SPEECH SYSTEM
// ==========================================

const inputEl = document.getElementById('text-input'); // Sesuai demo.html

if (inputEl) {
  // Char counter (Disesuaikan ke 280 karakter sesuai limit Twitter)
  inputEl.addEventListener('input', () => {
    document.getElementById('char-count').textContent = inputEl.value.length + ' / 280 karakter';
  });

  // Ctrl+Enter shortcut untuk eksekusi cepat
  inputEl.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      eksekusiKlasifikasi();
    }
  });

  // Handle submit form
  const formKlasifikasi = document.getElementById('form-klasifikasi');
  if (formKlasifikasi) {
    formKlasifikasi.addEventListener('submit', e => {
      e.preventDefault();
      eksekusiKlasifikasi();
    });
  }
}

// Status bar helper
function setStatus(type, text) {
  const dot = document.getElementById('status-dot');
  if (dot) dot.className = 'status-dot ' + type;
  
  const txt = document.getElementById('status-text');
  if (txt) txt.textContent = text;
}

// State switcher (Idle, Loading, Result)
function showState(state) {
  const idle = document.getElementById('state-idle');
  const loading = document.getElementById('state-loading');
  const result = document.getElementById('state-result');

  if (idle) idle.style.display = state === 'idle' ? 'block' : 'none';
  if (loading) loading.style.display = state === 'loading' ? 'block' : 'none';
  if (result) result.style.display = state === 'result' ? 'block' : 'none';
}


async function eksekusiKlasifikasi() {
  const textValue = inputEl.value.trim();

  // Validasi minimal karakter
  if (textValue.length < 3) {
    inputEl.style.borderColor = '#dc2626';
    setTimeout(() => { inputEl.style.borderColor = ''; }, 1200);
    setStatus('idle', 'Teks terlalu pendek (minimal 3 karakter)');
    return;
  }

  const btnSubmit = document.getElementById('btn-submit');
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Menganalisis...';
  }

  document.getElementById('conf-fill').style.width = '0';
  document.getElementById('prob-safe-fill').style.width = '0';
  document.getElementById('prob-hate-fill').style.width = '0';

  setStatus('analyzing', 'Sedang memproses teks...');
  showState('loading');

  try {
    const res = await fetch('/predict', { // Sesuai route di app.py
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify({ text: textValue }) // Sesuai key 'text' di app.py
    });
    
    const data = await res.json();

    if (data.error) {
      setStatus('idle', data.error);
      showState('idle');
      return;
    }

    tampilkanHasil(data);

  } catch (e) {
    setStatus('idle', 'Gagal terhubung ke server');
    showState('idle');
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Klasifikasi';
    }
  }
}


function tampilkanHasil(data) {
  const isHate = data.label === 1;
  showState('result');

  
  const verdictBox = document.getElementById('verdict-box');
  if (verdictBox) {
    verdictBox.className = 'verdict-box ' + (isHate ? 'hate' : 'safe');
  }
  
  document.getElementById('verdict-label').textContent = data.hasil;
  document.getElementById('verdict-conf').textContent = 'Tingkat Kepercayaan Model: ' + data.confidence;

  // Status bar
  setStatus(
    isHate ? 'hate' : 'safe',
    isHate ? 'Analisis selesai: Terdeteksi Hate Speech.' : 'Analisis selesai: Teks Aman.'
  );

  // Metrik Kamus
  document.getElementById('val-tfidf').textContent = data.tokens;
  document.getElementById('val-slang').textContent = data.slang_count;
  
  // Bar Tingkat Kepercayaan
  setTimeout(() => {
    document.getElementById('conf-fill').style.width = data.confidence;
  }, 80);

  // Bar Probabilitas Distribusi Kelas
  document.getElementById('prob-safe-num').textContent = data.prob_safe + '%';
  document.getElementById('prob-hate-num').textContent = data.prob_hate + '%';
  setTimeout(() => {
    document.getElementById('prob-safe-fill').style.width = data.prob_safe + '%';
    document.getElementById('prob-hate-fill').style.width = data.prob_hate + '%';
  }, 200);

  // Alasan / Interpretasi Fitur
  document.getElementById('explain-text').textContent = data.alasan;

  // Render Kata Kunci (Chips)
  const chipsContainer = document.getElementById('feature-chips');
  if (chipsContainer) {
    if (data.top_words && data.top_words.length > 0) {
      chipsContainer.innerHTML = data.top_words
        .map(w => `<span class="tw-chip">${w}</span>`)
        .join('');
    } else {
      chipsContainer.innerHTML = '<span style="font-size:12px; color:var(--ink4);">Tidak ada token dominan</span>';
    }
  }
}

// ==========================================
// 3. EVENT LISTENERS BUTTON ACTIONS
// ==========================================

// Tombol Bersihkan Form
const btnClear = document.getElementById('btn-clear');
if (btnClear) {
  btnClear.addEventListener('click', () => {
    if (inputEl) {
      inputEl.value = '';
      inputEl.focus();
    }
    document.getElementById('char-count').textContent = '0 / 280 karakter';
    setStatus('idle', 'Sistem siap menerima input.');
    showState('idle');
  });
}


const btnReset = document.getElementById('btn-reset');
if (btnReset) {
  btnReset.addEventListener('click', () => {
    if (inputEl) {
      inputEl.value = '';
      inputEl.focus();
    }
    document.getElementById('char-count').textContent = '0 / 280 karakter';
    document.getElementById('conf-fill').style.width = '0';
    document.getElementById('prob-safe-fill').style.width = '0';
    document.getElementById('prob-hate-fill').style.width = '0';
    showState('idle');
    setStatus('idle', 'Sistem siap menerima input.');
  });
}