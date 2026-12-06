// DOM rendering, sanitization, and UI utilities

export const escapeHtml = value =>
  String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

export const sanitizeMediaUrl = (value, allowPdf = false) => {
  const url = String(value || '').trim();
  if (!url) return '';
  if (/^https:\/\//i.test(url) || /^blob:/i.test(url)) return url;
  if (/^\/api\/storage\/file\?bucket=(?:renewal-documents|application-files)&path=[a-zA-Z0-9%._\/-]+$/i.test(url)) return url;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url)) return url;
  if (allowPdf && /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i.test(url)) return url;
  return '';
};

export const icon = (name, size = 18) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;

export const displayName = user => escapeHtml(user?.name || 'Student');

export const userAvatar = (user, className = 'avatar') => {
  const safePhoto = sanitizeMediaUrl(user?.photo);
  return `<div class="${className}">${safePhoto ? `<img src="${escapeHtml(safePhoto)}" alt="${escapeHtml(user?.name || 'User')}'s profile photo">` : icon('user-round', className === 'editable-avatar' ? 30 : 18)}</div>`;
};

export const setTheme = (dark, animate = true) => {
  const applyTheme = () => {
    if (animate) {
      document.body.classList.add('theme-transitioning');
    }
    document.body.classList.toggle('dark', dark);
    localStorage.setItem('scholarHubTheme', dark ? 'dark' : 'light');
    if (animate) {
      setTimeout(() => {
        document.body.classList.remove('theme-transitioning');
      }, 400);
    }
  };

  if (
    animate &&
    typeof document.startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    document.startViewTransition(() => applyTheme());
  } else {
    applyTheme();
  }
};

export const withLoading = async (button, action) => {
  if (!button || button.disabled) return;
  button.disabled = true;
  const original = button.innerHTML;
  try {
    await action();
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
};
