import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSessionToken, getSessionSecret, verifyPassword, verifySessionToken } from './auth.js';
import { sendInquiryNotification, sendInquiryReply, addBrevoSubscriber } from './email.js';
import { addReply, addSubscriber, createInquiry, getInquiry, listInquiries, updateInquiryStatus, updateNotification } from './store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = express();
const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: production
    ? {
        directives: {
          imgSrc: ["'self'", 'data:', 'https://images.unsplash.com'],
        },
      }
    : false,
}));
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes and try again.' },
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
});

function requiredText(value, label, maxLength = 200) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required`);
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new Error(`${label} is too long`);
  return normalized;
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw new Error(`${label} is invalid`);
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new Error(`${label} is too long`);
  return normalized;
}

function requiredEmail(value) {
  const email = requiredText(value, 'Email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid email address is required');
  return email;
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function requireAdmin(req, res, next) {
  const session = verifySessionToken(req.cookies.farevice_admin);
  if (!session) return res.status(401).json({ error: 'Authentication required' });
  req.admin = session;
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'farevice' }));

app.post('/api/inquiries', publicLimiter, asyncRoute(async (req, res) => {
  if (req.body.website) return res.status(202).json({ accepted: true });
  const inquiry = await createInquiry({
    name: requiredText(req.body.name, 'Name', 120),
    email: requiredEmail(req.body.email),
    destination: requiredText(req.body.destination, 'Destination', 250),
    date: typeof req.body.date === 'string' ? req.body.date.slice(0, 10) : '',
    travelers: requiredText(req.body.travelers, 'Number of travelers', 40),
    budget: requiredText(req.body.budget, 'Budget', 80),
    message: optionalText(req.body.message, 'Message', 2000),
  });

  let notification = 'sent';
  try {
    await sendInquiryNotification(inquiry);
  } catch (error) {
    notification = 'failed';
    console.error('Unable to forward inquiry to the travel team:', error.message);
  }
  await updateNotification(inquiry.id, notification);
  res.status(202).json({ id: inquiry.id, accepted: true, notification });
}));

app.post('/api/newsletter', publicLimiter, asyncRoute(async (req, res) => {
  const email = requiredEmail(req.body.email);
  await addSubscriber(email);
  try {
    await addBrevoSubscriber(email);
  } catch (error) {
    console.error('Unable to add newsletter subscriber to Brevo:', error.message);
    return res.status(202).json({ accepted: true, delivery: 'pending' });
  }
  res.status(202).json({ accepted: true, delivery: 'sent' });
}));

app.post('/api/admin/login', loginLimiter, asyncRoute(async (req, res) => {
  const email = requiredEmail(req.body.email);
  const password = requiredText(req.body.password, 'Password', 500);
  const configuredEmail = (process.env.ADMIN_EMAIL || 'admin@farevice.com').toLowerCase();
  getSessionSecret();
  if (email !== configuredEmail || !verifyPassword(password)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.cookie('farevice_admin', createSessionToken(email), {
    httpOnly: true,
    sameSite: 'strict',
    secure: production,
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
  res.json({ email });
}));

app.post('/api/admin/logout', requireAdmin, (_req, res) => {
  res.clearCookie('farevice_admin', { path: '/' });
  res.json({ ok: true });
});

app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ email: req.admin.email }));

app.get('/api/admin/inquiries', requireAdmin, asyncRoute(async (_req, res) => {
  res.json({ inquiries: await listInquiries() });
}));

app.patch('/api/admin/inquiries/:id', requireAdmin, asyncRoute(async (req, res) => {
  if (!['new', 'open', 'answered', 'closed'].includes(req.body.status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const inquiry = await updateInquiryStatus(req.params.id, req.body.status);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });
  res.json({ inquiry });
}));

app.post('/api/admin/inquiries/:id/replies', requireAdmin, asyncRoute(async (req, res) => {
  const inquiry = await getInquiry(req.params.id);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });
  const message = requiredText(req.body.message, 'Reply', 10_000);
  await sendInquiryReply(inquiry, message);
  const updated = await addReply(inquiry.id, { message, sentBy: req.admin.email });
  res.status(201).json({ inquiry: updated });
}));

app.post('/api/admin/inquiries/:id/notify', requireAdmin, asyncRoute(async (req, res) => {
  const inquiry = await getInquiry(req.params.id);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });
  try {
    await sendInquiryNotification(inquiry);
  } catch (error) {
    await updateNotification(inquiry.id, 'failed');
    throw error;
  }
  const updated = await updateNotification(inquiry.id, 'sent');
  res.json({ inquiry: updated });
}));

app.get('/admin', (_req, res) => res.redirect('/admin.html'));

app.use((error, req, res, _next) => {
  console.error(`[${req.method} ${req.path}]`, error);
  const clientError = /^(Name|Email|Destination|Number of travelers|Budget|Message|Password|Reply|A valid email)/.test(error.message);
  res.status(clientError ? 400 : 500).json({
    error: clientError ? error.message : 'The server could not complete this request.',
  });
});

if (production) {
  app.use(express.static(path.join(root, 'dist')));
  app.use((_req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

app.listen(port, () => {
  console.log(`Farevice is running at http://localhost:${port}`);
});
