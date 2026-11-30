import SaleWindow, { ISaleWindow } from '@/models/SaleWindow';
import { sendEmail } from '@/lib/email';
import { soldPricesForVins } from '@/lib/motordesk';

export const SALE_WINDOW_EMAILS = [
  'eesa@hestonautomotive.com',
  'alex@hestonautomotive.com',
  'azeem@hestonautomotive.com',
  'arslan@hestonautomotive.com',
];
export const SALE_WINDOW_MONDAY_EMAIL = SALE_WINDOW_EMAILS;

const DAY = 24 * 60 * 60 * 1000;
const ANNUAL_RATE = 0.079;
const DAY_COUNT = 365;

export const SALE_WINDOW_SEED = [
  { invoiceNumber: 'NFANLGB26002173', vin: 'LS6CMG1G8TC910061', invoiceDate: '2026-08-27', financingDate: '2026-08-28', vehicleType: 'Stock' as const, initialAmount: 37713.89, outstandingAmount: 37713.89 },
  { invoiceNumber: 'NFANLGB26002172', vin: 'LS6C3E0M3TF607461', invoiceDate: '2026-08-27', financingDate: '2026-08-28', vehicleType: 'Stock' as const, initialAmount: 36793.87, outstandingAmount: 36793.87 },
  { invoiceNumber: 'NFANLGB26002170', vin: 'LS6C3E0MXTF606842', invoiceDate: '2026-08-27', financingDate: '2026-08-28', vehicleType: 'Stock' as const, initialAmount: 36793.87, outstandingAmount: 36793.87 },
  { invoiceNumber: 'NFANLGB26002174', vin: 'LS6CME0P0TC910674', invoiceDate: '2026-08-27', financingDate: '2026-08-28', vehicleType: 'Stock' as const, initialAmount: 35873.88, outstandingAmount: 35873.88 },
  { invoiceNumber: 'NFANLGB26002171', vin: 'LS6C3E0M0TF604551', invoiceDate: '2026-08-27', financingDate: '2026-08-28', vehicleType: 'Stock' as const, initialAmount: 36793.87, outstandingAmount: 36793.87 },
  { invoiceNumber: 'NFANLGB26002245', vin: 'LS6CME0P9TC910706', invoiceDate: '2026-09-02', financingDate: '2026-09-04', vehicleType: 'Demo' as const, initialAmount: 35873.88, outstandingAmount: 35873.88 },
  { invoiceNumber: 'NFANLGB26002243', vin: 'LS6C3E0M0TF605442', invoiceDate: '2026-09-02', financingDate: '2026-09-04', vehicleType: 'Demo' as const, initialAmount: 36793.87, outstandingAmount: 36793.87 },
  { invoiceNumber: 'NFANLGB26002246', vin: 'LS6CMG1G0TC910491', invoiceDate: '2026-09-02', financingDate: '2026-09-04', vehicleType: 'Demo' as const, initialAmount: 37713.89, outstandingAmount: 37713.89 },
];

export function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY);
}

export function daysBetween(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / DAY);
}

export function formatUkDate(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatMoney(amount: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(amount);
}

export function soldInterestNote(soldAt: string, day90: string) {
  const sold = new Date(soldAt);
  const mark = new Date(day90);
  const soldUtc = Date.UTC(sold.getUTCFullYear(), sold.getUTCMonth(), sold.getUTCDate());
  const markUtc = Date.UTC(mark.getUTCFullYear(), mark.getUTCMonth(), mark.getUTCDate());
  const daysBefore = Math.round((markUtc - soldUtc) / DAY);
  const date = formatUkDate(new Date(soldUtc));
  if (daysBefore > 0) {
    return { date, note: `${daysBefore} ${daysBefore === 1 ? 'day' : 'days'} before interest` };
  }
  if (daysBefore === 0) {
    return { date, note: 'Sold as interest starts' };
  }
  const after = Math.abs(daysBefore);
  return { date, note: `${after} ${after === 1 ? 'day' : 'days'} after interest started` };
}

export type SaleWindowView = {
  id: string;
  invoiceNumber: string;
  vin: string;
  vehicleType: 'Stock' | 'Demo';
  invoiceDate: string;
  financingDate: string;
  dayNumber: number;
  status: 'Interest-free' | 'Interest-bearing' | 'Payment due';
  day90: string;
  day360: string;
  daysTo90: number;
  daysTo360: number;
  initialAmount: number;
  outstandingAmount: number;
  interestToDate: number;
  closingBalance: number;
  soldAt: string | null;
  soldPrice: number | null;
};

export function toView(record: ISaleWindow, today = utcToday()): SaleWindowView {
  const invoiceDate = new Date(record.invoiceDate);
  const financingDate = new Date(record.financingDate || record.invoiceDate);
  const day90 = addDays(financingDate, 90);
  const day360 = addDays(financingDate, 360);
  const dayNumber = Math.max(0, daysBetween(financingDate, today));
  const soldOn = record.soldAt && record.vehicleType !== 'Demo'
    ? new Date(Date.UTC(record.soldAt.getUTCFullYear(), record.soldAt.getUTCMonth(), record.soldAt.getUTCDate()))
    : null;
  const interestUntil = soldOn && soldOn.getTime() < today.getTime() ? soldOn : today;
  const interestDayNumber = Math.max(0, daysBetween(financingDate, interestUntil));
  const interestDays = Math.max(0, Math.min(interestDayNumber, 359) - 89);
  const interestToDate = record.outstandingAmount * ANNUAL_RATE / DAY_COUNT * interestDays;
  const status = interestDayNumber < 90 ? 'Interest-free' : interestDayNumber < 360 ? 'Interest-bearing' : 'Payment due';
  return {
    id: String(record._id),
    invoiceNumber: record.invoiceNumber,
    vin: record.vin,
    vehicleType: record.vehicleType === 'Demo' ? 'Demo' : 'Stock',
    invoiceDate: invoiceDate.toISOString(),
    financingDate: financingDate.toISOString(),
    dayNumber,
    status,
    day90: day90.toISOString(),
    day360: day360.toISOString(),
    daysTo90: daysBetween(today, day90),
    daysTo360: daysBetween(today, day360),
    initialAmount: record.initialAmount,
    outstandingAmount: record.outstandingAmount,
    interestToDate,
    closingBalance: record.outstandingAmount + interestToDate,
    soldAt: record.soldAt ? new Date(record.soldAt).toISOString() : null,
    soldPrice: typeof record.soldPrice === 'number' ? record.soldPrice : null,
  };
}

export async function applyMotorDeskSoldPrices(records: ISaleWindow[]) {
  const missing = records.filter((record) => record.vehicleType !== 'Demo' && record.soldPrice == null);
  if (missing.length === 0) return;
  try {
    const prices = await soldPricesForVins(missing.map((record) => record.vin));
    await Promise.all(missing.map(async (record) => {
      const price = prices[record.vin.trim().toUpperCase()];
      if (price == null) return;
      await SaleWindow.collection.updateOne(
        { _id: record._id },
        { $set: { soldPrice: price, updatedAt: new Date() } }
      );
      record.soldPrice = price;
    }));
  } catch (err) {
    console.error('Motor Desk sold price lookup failed', err);
  }
}

export async function ensureSaleWindows() {
  await SaleWindow.collection.updateMany({ vehicleType: 'New' }, { $set: { vehicleType: 'Stock' } });
  await SaleWindow.collection.updateMany({ vehicleType: 'Demo', soldAt: { $ne: null } }, { $set: { soldAt: null } });
  for (const row of SALE_WINDOW_SEED) {
    const exists = await SaleWindow.findOne({
      $or: [{ vin: row.vin }, { invoiceNumber: row.invoiceNumber }],
    });
    if (exists) continue;
    await SaleWindow.create({
      invoiceNumber: row.invoiceNumber,
      vin: row.vin,
      invoiceDate: new Date(row.invoiceDate),
      financingDate: new Date(row.financingDate),
      vehicleType: row.vehicleType,
      initialAmount: row.initialAmount,
      outstandingAmount: row.outstandingAmount,
      soldAt: null,
    });
  }
}

export function compareSaleWindows<T extends { vehicleType: string; soldAt: string | null; daysTo90: number }>(a: T, b: T) {
  const soldRank = Number(Boolean(a.soldAt)) - Number(Boolean(b.soldAt));
  if (soldRank !== 0) return soldRank;
  const typeRank = Number(a.vehicleType === 'Demo') - Number(b.vehicleType === 'Demo');
  if (typeRank !== 0) return typeRank;
  return a.daysTo90 - b.daysTo90;
}

function dayLabel(days: number) {
  if (days < 0) return `${Math.abs(days)} days over`;
  if (days === 0) return 'Due today';
  return `${days} days left`;
}

function vehiclesLabel(count: number) {
  return `${count} ${count === 1 ? 'vehicle' : 'vehicles'}`;
}

function listLine(parts: string[]) {
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function emailSummary(remaining: number, demo: number, sold: number, past90: number, dueSoon: number) {
  const opening = `${listLine([
    `${remaining} remaining to sell`,
    `${demo} demo`,
    `${sold} sold`,
  ])}.`;
  if (past90 > 0 && dueSoon > 0) {
    return `${opening} ${vehiclesLabel(past90)} ${past90 === 1 ? 'is' : 'are'} past the 90-day mark, and ${vehiclesLabel(dueSoon)} ${dueSoon === 1 ? 'is' : 'are'} due in the next 14 days.`;
  }
  if (past90 > 0) return `${opening} ${vehiclesLabel(past90)} ${past90 === 1 ? 'is' : 'are'} past the 90-day mark.`;
  if (dueSoon > 0) return `${opening} ${vehiclesLabel(dueSoon)} ${dueSoon === 1 ? 'is' : 'are'} due in the next 14 days.`;
  return opening;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function londonPart(now: Date, type: Intl.DateTimeFormatPartTypes) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  return parts.find((part) => part.type === type)?.value || '';
}

export function isLondonMondaySendWindow(now = new Date()) {
  const weekday = londonPart(now, 'weekday');
  const minutes = Number(londonPart(now, 'hour')) * 60 + Number(londonPart(now, 'minute'));
  return weekday === 'Mon' && minutes >= 9 * 60 && minutes <= 9 * 60 + 20;
}

export async function sendMondayEmailOnce() {
  if (!isLondonMondaySendWindow()) return { skipped: true, reason: 'outside-window' };
  const date = `${londonPart(new Date(), 'year')}-${londonPart(new Date(), 'month')}-${londonPart(new Date(), 'day')}`;
  const claimed = await SaleWindow.db.collection('sale_window_monday_emails').updateOne(
    { date },
    { $setOnInsert: { date, sentAt: new Date() } },
    { upsert: true }
  );
  if (!claimed.upsertedId) return { skipped: true, reason: 'already-sent', date };
  try {
    return await sendSaleWindowReminder(SALE_WINDOW_MONDAY_EMAIL);
  } catch (err) {
    await SaleWindow.db.collection('sale_window_monday_emails').deleteOne({ date });
    throw err;
  }
}

export async function sendSaleWindowReminder(recipients = SALE_WINDOW_EMAILS) {
  const today = utcToday();
  await ensureSaleWindows();
  const records = await SaleWindow.find().sort({ invoiceDate: 1 });
  await applyMotorDeskSoldPrices(records);
  const rows = records.map((record) => toView(record, today)).sort(compareSaleWindows);
  const isSold = (row: SaleWindowView) => Boolean(row.soldAt) && row.vehicleType !== 'Demo';
  const demo = rows.filter((row) => row.vehicleType === 'Demo');
  const remaining = rows.filter((row) => row.vehicleType !== 'Demo' && !row.soldAt);
  const sold = rows.filter((row) => isSold(row));
  const past90 = remaining.filter((row) => row.daysTo90 < 0).length;
  const dueSoon = remaining.filter((row) => row.daysTo90 >= 0 && row.daysTo90 <= 14).length;
  const cell = 'padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top;';
  const body = rows
    .map((row) => {
      const stock = row.vehicleType !== 'Demo';
      const soldRow = isSold(row);
      const soldNote = soldRow && row.soldAt ? soldInterestNote(row.soldAt, row.day90) : null;
      const muted = soldRow ? 'color:#0c4a6e;background:#e0f2fe;' : '';
      return `<tr style="${muted}">
        <td style="${cell}">${escapeHtml(row.vin)}<br><span style="color:#6b7280;font-size:12px;">${escapeHtml(row.invoiceNumber)}</span></td>
        <td style="${cell}"><span style="display:inline-block;padding:3px 8px;border-radius:6px;background:${stock ? '#16a34a' : '#dc2626'};color:#ffffff;font-weight:700;">${stock ? 'Stock' : 'Demo'}</span>${soldNote ? `<br><span style="display:inline-block;margin-top:6px;padding:3px 8px;border-radius:6px;background:#374151;color:#ffffff;font-weight:700;">Sold</span><br><span style="color:#0c4a6e;font-size:12px;">${escapeHtml(soldNote.date)}<br>${escapeHtml(soldNote.note)}</span>` : ''}</td>
        <td style="${cell}">${row.dayNumber}</td>
        <td style="${cell}">${escapeHtml(row.status)}</td>
        <td style="${cell}">${dayLabel(row.daysTo90)}<br><span style="color:#6b7280;font-size:12px;">${formatUkDate(new Date(row.day90))}</span></td>
        <td style="${cell}">${dayLabel(row.daysTo360)}<br><span style="color:#6b7280;font-size:12px;">${formatUkDate(new Date(row.day360))}</span></td>
        <td style="${cell}">${formatMoney(row.outstandingAmount)}</td>
        <td style="${cell}">${formatMoney(row.interestToDate)}</td>
        <td style="${cell}">${row.soldPrice == null ? '-' : formatMoney(row.soldPrice)}</td>
        <td style="${cell}">${formatMoney(row.closingBalance)}</td>
      </tr>`;
    })
    .join('');

  const appUrl = process.env.FRONTEND_URL || 'https://video.hestonautomotive.com';
  await sendEmail({
    to: recipients,
    subject: `Changan cars: ${remaining.length} remaining to sell, ${demo.length} demo, ${sold.length} sold`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#1f2937;">
        <h2 style="margin:0 0 8px;">Changan cars</h2>
        <p style="margin:0 0 16px;">${emailSummary(remaining.length, demo.length, sold.length, past90, dueSoon)}</p>
        <table style="border-collapse:collapse;width:100%;font-size:14px;">
          <thead>
            <tr style="background:#f3f4f6;text-align:left;">
              <th style="padding:8px 10px;">Vehicle</th>
              <th style="padding:8px 10px;">Status</th>
              <th style="padding:8px 10px;">Day</th>
              <th style="padding:8px 10px;">Stage</th>
              <th style="padding:8px 10px;">90 days</th>
              <th style="padding:8px 10px;">360 days</th>
              <th style="padding:8px 10px;">Balance</th>
              <th style="padding:8px 10px;">Interest</th>
              <th style="padding:8px 10px;">Sold at (£)</th>
              <th style="padding:8px 10px;">Closing</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
        <p style="margin:16px 0 0;"><a href="${appUrl}/staff/days-to-sell">Open the dashboard</a></p>
      </div>
    `,
  });

  return { sent: true, recipients, count: rows.length, remaining: remaining.length, demo: demo.length, sold: sold.length };
}
