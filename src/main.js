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

document.querySelector('#planner-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const inquiry = Object.fromEntries(new FormData(form));
  const name = inquiry.name.split(' ')[0];
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const response = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inquiry),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'We could not send your inquiry.');
    dialog.close();
    form.reset();
    showToast(`Thanks, ${name}! Your trip request has been sent to the Farevice team.`);
  } catch (error) {
    showToast(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector('#newsletter-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const response = await fetch('/api/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'We could not subscribe you.');
    form.reset();
    showToast("You're on the list. Your next Farevice postcard is coming soon.");
  } catch (error) {
    showToast(error.message);
  }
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
