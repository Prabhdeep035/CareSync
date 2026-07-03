import nodemailer from 'nodemailer';
import EmailQueue from '@/models/EmailQueue';
import dbConnect from './db';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'localhost',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_PORT === '465',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
});

const EMAIL_FROM = process.env.EMAIL_FROM || 'Clinic Appointments <no-reply@clinic.com>';

export async function sendEmailDirect(to, subject, html) {
  const info = await transporter.sendMail({
    from: EMAIL_FROM,
    to,
    subject,
    html,
  });
  console.log(`Email sent successfully: ${info.messageId}`);
}

export async function queueEmail(to, subject, htmlBody) {
  await dbConnect();
  const item = await EmailQueue.create({
    to,
    subject,
    body: htmlBody,
    status: 'PENDING',
  });
  return item.id;
}

export async function processEmailQueue() {
  await dbConnect();
  let sentCount = 0;
  let failedCount = 0;

  const queue = await EmailQueue.find({
    $or: [
      { status: 'PENDING' },
      { status: 'FAILED', attempts: { $lt: 3 } },
    ],
  }).limit(10);

  for (const item of queue) {
    try {
      if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        console.warn(`[SMTP Mock] Sending email to ${item.to}:`);
        console.warn(`Subject: ${item.subject}`);
        console.warn(`Body Preview: ${item.body.slice(0, 100)}...`);

        item.status = 'SENT';
        item.attempts += 1;
        item.lastError = null;
        await item.save();
        
        sentCount++;
        continue;
      }

      await sendEmailDirect(item.to, item.subject, item.body);

      item.status = 'SENT';
      item.attempts += 1;
      item.lastError = null;
      await item.save();
      sentCount++;
    } catch (error) {
      console.error(`Failed to send queued email ID ${item.id}:`, error);
      item.status = 'FAILED';
      item.attempts += 1;
      item.lastError = error.message || String(error);
      await item.save();
      failedCount++;
    }
  }

  return { sent: sentCount, failed: failedCount };
}
