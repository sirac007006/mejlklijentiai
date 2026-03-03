// Dashboard client-side JS
document.addEventListener('DOMContentLoaded', () => {
  // Auto-refresh stats every 60s
  if (document.querySelector('.metrics-grid')) {
    setInterval(refreshStats, 60000);
  }

  // Search debounce
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    let timeout;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        document.getElementById('filterForm').submit();
      }, 500);
    });
  }
});

async function refreshStats() {
  try {
    const res = await fetch('/api/stats');
    const stats = await res.json();
    
    // Update metric values if they exist
    const updates = {
      'total-found': stats.overview.totalFound,
      'emails-sent': stats.overview.emailsSent,
      'responded': stats.overview.responded,
      'interested': stats.overview.interested,
      'response-rate': stats.overview.responseRate + '%',
      'conversion-rate': stats.overview.conversionRate + '%'
    };
    
    for (const [id, value] of Object.entries(updates)) {
      const el = document.getElementById(id);
      if (el && el.textContent !== String(value)) {
        el.textContent = value;
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 600);
      }
    }
  } catch (e) {
    // Silent fail
  }
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now - d;
  
  if (diff < 60000) return 'upravo';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' min';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h';
  
  return d.toLocaleDateString('sr-Latn', { day: 'numeric', month: 'short' });
}

// Notes inline editing
async function saveNote(uid) {
  const textarea = document.getElementById(`note-${uid}`);
  if (!textarea) return;
  
  try {
    await fetch(`/api/businesses/${uid}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: textarea.value })
    });
    textarea.classList.add('saved');
    setTimeout(() => textarea.classList.remove('saved'), 1000);
  } catch (e) {
    alert('Greška pri čuvanju bilješke');
  }
}
