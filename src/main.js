const dialog = document.querySelector('#planner-dialog');
const menuToggle = document.querySelector('.menu-toggle');
const header = document.querySelector('.site-header');
const toast = document.querySelector('.toast');
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4200);
}

document.querySelectorAll('[data-open-planner]').forEach((button) => {
  button.addEventListener('click', () => {
    const destination = button.dataset.destination;
    if (destination) document.querySelector('#destination-input').value = destination;
    dialog.showModal();
    document.body.classList.add('modal-open');
  });
});

document.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener('close', () => document.body.classList.remove('modal-open'));

menuToggle.addEventListener('click', () => {
  const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!expanded));
  header.classList.toggle('menu-open');
});

document.querySelectorAll('.desktop-nav a').forEach((link) => {
  link.addEventListener('click', () => {
    header.classList.remove('menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
  });
});

document.querySelectorAll('.filter').forEach((filterButton) => {
  filterButton.addEventListener('click', () => {
    document.querySelector('.filter.active')?.classList.remove('active');
    filterButton.classList.add('active');
    const selected = filterButton.dataset.filter;
    document.querySelectorAll('.destination-card').forEach((card) => {
      const matches = selected === 'all' || card.dataset.category === selected;
      card.hidden = !matches;
    });
  });
});

document.querySelector('#planner-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const inquiry = Object.fromEntries(new FormData(event.currentTarget));
  const savedInquiries = JSON.parse(localStorage.getItem('farevice-inquiries') || '[]');
  savedInquiries.push({ ...inquiry, submittedAt: new Date().toISOString() });
  localStorage.setItem('farevice-inquiries', JSON.stringify(savedInquiries));
  const name = inquiry.name.split(' ')[0];
  dialog.close();
  event.currentTarget.reset();
  showToast(`Thanks, ${name}! Your trip ideas are saved. This preview is ready to connect to your email service.`);
});

document.querySelector('#newsletter-form').addEventListener('submit', (event) => {
  event.preventDefault();
  localStorage.setItem('farevice-newsletter-email', new FormData(event.currentTarget).entries().next().value?.[1] || '');
  event.currentTarget.reset();
  showToast('Email saved in this preview. Connect your newsletter service before launch.');
});

const today = new Date().toISOString().split('T')[0];
document.querySelector('#travel-date').min = today;
document.querySelector('#year').textContent = new Date().getFullYear();

const quotes = [
  ['The best journeys aren’t measured in landmarks, but in the small moments you find yourself talking about years later.', 'Our travel philosophy', 'A Farevice field note'],
  ['Slow down enough to notice the place. The best table, the quietest cove, the right conversation often lives one turn off the main road.', 'Travel differently', 'A Farevice field note'],
  ['A great trip leaves room for surprise. We plan the important things, then make space for the moments no checklist can predict.', 'Leave room for wonder', 'A Farevice field note'],
];
let quoteIndex = 0;
const quoteControls = document.querySelectorAll('.quote-controls button');

function renderQuote(direction) {
  quoteIndex = (quoteIndex + direction + quotes.length) % quotes.length;
  const [text, author, trip] = quotes[quoteIndex];
  document.querySelector('blockquote').textContent = text;
  document.querySelector('.quote-inner > p strong').textContent = author;
  document.querySelector('.quote-inner > p span').textContent = trip;
  document.querySelector('.quote-controls span').textContent = `${quoteIndex + 1} / ${quotes.length}`;
}

quoteControls[0].addEventListener('click', () => renderQuote(-1));
quoteControls[1].addEventListener('click', () => renderQuote(1));
