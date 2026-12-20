import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const dataDirectory = path.resolve(process.env.DATA_DIR || 'data');
const databaseFile = path.join(dataDirectory, 'inquiries.json');
let initialized = false;
let operation = Promise.resolve();

async function readDatabase() {
  await ensureDatabase();
  try {
    return JSON.parse(await fs.readFile(databaseFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { inquiries: [], subscribers: [] };
    throw error;
  }
}

async function ensureDatabase() {
  if (initialized) return;
  await fs.mkdir(dataDirectory, { recursive: true });
  try {
    await fs.access(databaseFile);
  } catch {
    await fs.writeFile(databaseFile, JSON.stringify({ inquiries: [], subscribers: [] }, null, 2), 'utf8');
  }
  initialized = true;
}

async function updateDatabase(callback) {
  const run = operation.then(async () => {
    const database = await readDatabase();
    const result = callback(database);
    const temporaryFile = `${databaseFile}.tmp`;
    await fs.writeFile(temporaryFile, JSON.stringify(database, null, 2), 'utf8');
    await fs.rename(temporaryFile, databaseFile);
    return result;
  });
  operation = run.catch(() => {});
  return run;
}

export async function createInquiry(input) {
  return updateDatabase((database) => {
    const inquiry = {
      id: randomUUID(),
      ...input,
      status: 'new',
      notification: 'pending',
      createdAt: new Date().toISOString(),
      replies: [],
    };
    database.inquiries.unshift(inquiry);
    return inquiry;
  });
}

export async function listInquiries() {
  const database = await readDatabase();
  return database.inquiries;
}

export async function getInquiry(id) {
  const database = await readDatabase();
  return database.inquiries.find((inquiry) => inquiry.id === id);
}

export async function updateNotification(id, notification) {
  return updateDatabase((database) => {
    const inquiry = database.inquiries.find((item) => item.id === id);
    if (!inquiry) return null;
    inquiry.notification = notification;
    inquiry.notificationUpdatedAt = new Date().toISOString();
    return inquiry;
  });
}

export async function addReply(id, reply) {
  return updateDatabase((database) => {
    const inquiry = database.inquiries.find((item) => item.id === id);
    if (!inquiry) return null;
    inquiry.replies.push({
      id: randomUUID(),
      ...reply,
      sentAt: new Date().toISOString(),
    });
    inquiry.status = 'answered';
    inquiry.updatedAt = new Date().toISOString();
    return inquiry;
  });
}

export async function updateInquiryStatus(id, status) {
  return updateDatabase((database) => {
    const inquiry = database.inquiries.find((item) => item.id === id);
    if (!inquiry) return null;
    inquiry.status = status;
    inquiry.updatedAt = new Date().toISOString();
    return inquiry;
  });
}

export async function addSubscriber(email) {
  return updateDatabase((database) => {
    const normalizedEmail = email.toLowerCase();
    if (!database.subscribers.some((subscriber) => subscriber.email === normalizedEmail)) {
      database.subscribers.push({
        id: randomUUID(),
        email: normalizedEmail,
        createdAt: new Date().toISOString(),
      });
    }
    return normalizedEmail;
  });
}
