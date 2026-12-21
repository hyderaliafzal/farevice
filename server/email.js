const brevoEndpoint = 'https://api.brevo.com/v3/smtp/email';
const contactsEndpoint = 'https://api.brevo.com/v3/contacts';

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function brevoRequest(url, payload) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Brevo request failed (${response.status}): ${detail}`);
  }

  return response.status === 204 ? null : response.json();
}

function sender() {
  return {
    name: process.env.BREVO_SENDER_NAME || 'Farevice',
    email: process.env.BREVO_SENDER_EMAIL || 'support@farevice.com',
  };
}

export async function sendInquiryNotification(inquiry) {
  const supportEmail = process.env.INQUIRY_NOTIFICATION_EMAIL || 'support@farevice.com';
  const appUrl = process.env.APP_URL || 'https://farevice.com';
  const details = [
    ['Reference', inquiry.id],
    ['Name', inquiry.name],
    ['Email', inquiry.email],
    ['Destination', inquiry.destination],
    ['Travel date', inquiry.date || 'Not specified'],
    ['Travelers', inquiry.travelers],
    ['Budget per person', inquiry.budget],
  ];
  if (inquiry.message) details.push(['Message', inquiry.message]);
  const rows = details.map(([label, value]) => `<tr><td><strong>${escapeHtml(label)}</strong></td><td style="white-space:pre-wrap">${escapeHtml(value)}</td></tr>`).join('');

  return brevoRequest(brevoEndpoint, {
    sender: sender(),
    to: [{ email: supportEmail, name: 'Farevice Support' }],
    replyTo: { email: inquiry.email, name: inquiry.name },
    subject: `New Farevice trip inquiry from ${inquiry.name}`,
    htmlContent: `<h2>New travel inquiry</h2><table cellpadding="6">${rows}</table><p><a href="${escapeHtml(appUrl)}/admin">Open in Farevice Admin</a></p>`,
    textContent: `${details.map(([label, value]) => `${label}: ${value}`).join('\n')}\n\nOpen: ${appUrl}/admin`,
  });
}

export async function sendInquiryReply(inquiry, message) {
  return brevoRequest(brevoEndpoint, {
    sender: sender(),
    to: [{ email: inquiry.email, name: inquiry.name }],
    replyTo: { email: process.env.SUPPORT_EMAIL || 'support@farevice.com', name: 'Farevice Support' },
    subject: `Re: Your Farevice travel inquiry`,
    htmlContent: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#153b38"><p>${escapeHtml(message).replaceAll('\n', '<br>')}</p><p>Warm regards,<br><strong>Farevice Travel Team</strong><br>${escapeHtml(process.env.SUPPORT_EMAIL || 'support@farevice.com')}</p></div>`,
    textContent: `${message}\n\nWarm regards,\nFarevice Travel Team\n${process.env.SUPPORT_EMAIL || 'support@farevice.com'}`,
    headers: {
      'X-Farevice-Inquiry-ID': inquiry.id,
    },
  });
}

export async function addBrevoSubscriber(email) {
  const payload = { email, updateEnabled: true };
  const listId = Number(process.env.BREVO_NEWSLETTER_LIST_ID);
  if (Number.isInteger(listId) && listId > 0) payload.listIds = [listId];
  return brevoRequest(contactsEndpoint, payload);
}
