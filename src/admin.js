const loginScreen = document.querySelector('#login-screen');
const dashboard = document.querySelector('#dashboard');
const inquiryList = document.querySelector('#inquiry-list');
const inquiryDetail = document.querySelector('#inquiry-detail');
const toast = document.querySelector('#admin-toast');
let inquiries = [];
let currentFilter = 'all';
let selectedInquiryId = null;
let toastTimer;

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4000);
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const payload = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(payload?.error || 'Request failed');
  return payload;
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function renderSummary() {
  const counts = Object.fromEntries(['new', 'open', 'answered', 'closed'].map((status) => [status, inquiries.filter((item) => item.status === status).length]));
  document.querySelector('#all-count').textContent = inquiries.length;
  Object.entries(counts).forEach(([status, count]) => {
    document.querySelector(`#${status}-count`).textContent = count;
  });
  document.querySelector('#summary').innerHTML = `
    <div class="summary-card"><span>Total inquiries</span><strong>${inquiries.length}</strong></div>
    <div class="summary-card"><span>Needs attention</span><strong>${counts.new + counts.open}</strong></div>
    <div class="summary-card"><span>Answered</span><strong>${counts.answered}</strong></div>`;
}

function renderList() {
  const visible = inquiries.filter((inquiry) => currentFilter === 'all' || inquiry.status === currentFilter);
  inquiryList.innerHTML = visible.length ? visible.map((inquiry) => `
    <button class="inquiry-item ${inquiry.id === selectedInquiryId ? 'selected' : ''}" data-inquiry="${escapeHtml(inquiry.id)}">
      <div class="inquiry-item-head"><strong>${escapeHtml(inquiry.name)}</strong><span class="status status-${escapeHtml(inquiry.status)}">${escapeHtml(inquiry.status)}</span></div>
      <p>${escapeHtml(inquiry.destination)} · ${escapeHtml(inquiry.travelers)}</p>
      <time>${formatDate(inquiry.createdAt)}</time>
    </button>`).join('') : '<p class="empty-list">No inquiries in this view.</p>';
}

function renderDetail() {
  const inquiry = inquiries.find((item) => item.id === selectedInquiryId);
  if (!inquiry) {
    inquiryDetail.innerHTML = '<div class="empty-detail"><span>↗</span><h2>Select an inquiry</h2><p>Customer details and reply history will appear here.</p></div>';
    return;
  }
  inquiryDetail.innerHTML = `
    <div class="detail-title">
      <div><h2>${escapeHtml(inquiry.name)}</h2><a href="mailto:${escapeHtml(inquiry.email)}">${escapeHtml(inquiry.email)}</a><div class="detail-reference">REF ${escapeHtml(inquiry.id)}</div></div>
      <div class="detail-controls">
        <select id="status-select" aria-label="Inquiry status">
          ${['new', 'open', 'answered', 'closed'].map((status) => `<option ${inquiry.status === status ? 'selected' : ''}>${status}</option>`).join('')}
        </select>
      </div>
    </div>
    ${inquiry.notification === 'failed' ? '<div class="delivery-warning"><span>Support notification failed. Please retry delivery.</span><button id="retry-notification">Retry email</button></div>' : ''}
    <div class="detail-grid">
      <div><span>Destination</span><strong>${escapeHtml(inquiry.destination)}</strong></div>
      <div><span>Travel date</span><strong>${escapeHtml(inquiry.date || 'Flexible / not specified')}</strong></div>
      <div><span>Travelers</span><strong>${escapeHtml(inquiry.travelers)}</strong></div>
      <div><span>Budget per person</span><strong>${escapeHtml(inquiry.budget)}</strong></div>
      <div><span>Received</span><strong>${formatDate(inquiry.createdAt)}</strong></div>
      <div><span>Support email</span><strong>${inquiry.notification === 'sent' ? 'Delivered to Brevo' : inquiry.notification}</strong></div>
      ${inquiry.message ? `<div class="detail-message"><span>Customer message</span><p>${escapeHtml(inquiry.message)}</p></div>` : ''}
    </div>
    <section class="reply-history">
      <h3>Reply history</h3>
      ${(inquiry.replies || []).map((reply) => `
        <article class="reply"><p>${escapeHtml(reply.message)}</p><footer>${escapeHtml(reply.sentBy)} · ${formatDate(reply.sentAt)}</footer></article>`).join('') || '<p class="empty-list">No replies sent yet.</p>'}
    </section>
    <form class="reply-form" id="reply-form">
      <label>Reply to ${escapeHtml(inquiry.name)}<textarea name="message" placeholder="Write a personal response..." required></textarea></label>
      <button class="primary-button" type="submit">Send email to traveler ↗</button>
    </form>`;
}

async function loadInquiries() {
  const payload = await request('/api/admin/inquiries');
  inquiries = payload.inquiries;
  if (selectedInquiryId && !inquiries.some((inquiry) => inquiry.id === selectedInquiryId)) selectedInquiryId = null;
  renderSummary();
  renderList();
  renderDetail();
}

function showDashboard(email) {
  document.querySelector('#admin-email').textContent = email;
  loginScreen.hidden = true;
  dashboard.hidden = false;
  loadInquiries().catch((error) => showToast(error.message));
}

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  const message = document.querySelector('#login-message');
  message.textContent = '';
  button.disabled = true;
  try {
    const payload = await request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    showDashboard(payload.email);
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  await request('/api/admin/logout', { method: 'POST' });
  window.location.reload();
});
document.querySelector('#refresh-button').addEventListener('click', () => loadInquiries().then(() => showToast('Inbox refreshed.')).catch((error) => showToast(error.message)));

inquiryList.addEventListener('click', (event) => {
  const item = event.target.closest('[data-inquiry]');
  if (!item) return;
  selectedInquiryId = item.dataset.inquiry;
  renderList();
  renderDetail();
});

document.querySelectorAll('.nav-item').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelector('.nav-item.active')?.classList.remove('active');
    button.classList.add('active');
    currentFilter = button.dataset.status;
    renderList();
  });
});

inquiryDetail.addEventListener('change', async (event) => {
  if (event.target.id !== 'status-select') return;
  try {
    const payload = await request(`/api/admin/inquiries/${selectedInquiryId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: event.target.value }),
    });
    inquiries = inquiries.map((item) => item.id === selectedInquiryId ? payload.inquiry : item);
    renderSummary();
    renderList();
    showToast('Inquiry status updated.');
  } catch (error) {
    showToast(error.message);
  }
});

inquiryDetail.addEventListener('submit', async (event) => {
  if (event.target.id !== 'reply-form') return;
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const payload = await request(`/api/admin/inquiries/${selectedInquiryId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ message: new FormData(form).get('message') }),
    });
    inquiries = inquiries.map((item) => item.id === selectedInquiryId ? payload.inquiry : item);
    renderSummary();
    renderList();
    renderDetail();
    showToast('Reply sent to the traveler.');
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
});

inquiryDetail.addEventListener('click', async (event) => {
  if (event.target.id !== 'retry-notification') return;
  event.target.disabled = true;
  try {
    const payload = await request(`/api/admin/inquiries/${selectedInquiryId}/notify`, { method: 'POST' });
    inquiries = inquiries.map((item) => item.id === selectedInquiryId ? payload.inquiry : item);
    renderDetail();
    showToast('Support notification sent.');
  } catch (error) {
    showToast(error.message);
    event.target.disabled = false;
  }
});

request('/api/admin/me')
  .then((payload) => showDashboard(payload.email))
  .catch(() => {});
