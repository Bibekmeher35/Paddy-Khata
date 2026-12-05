import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  AdvanceRecord,
  BusinessSettings,
  Farmer,
  ProcurementRecord,
} from '../types';
import {
  computeFarmerUnpaidHarvestDue,
  getPendingAdvanceBreakdown,
} from './calculations';
import { formatCurrency, formatQuintals, formatWeightKg, round2, round3 } from './currency';
import { formatDateOnly, formatDateTime, formatTimeOnly } from './date';
import { getFarmerAllContacts, getFarmerDisplayNames } from './phone';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BASE_CSS = `
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #0F172A;
    font-size: 12px;
    line-height: 1.45;
    margin: 0;
    padding: 16px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 2px solid #14532D;
    padding-bottom: 10px;
    margin-bottom: 14px;
  }
  .brand-title { font-size: 20px; font-weight: 800; color: #14532D; margin: 0; }
  .muted { color: #475569; font-size: 11px; }
  .badge {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
    background: #DCFCE7;
    color: #14532D;
  }
  .card {
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 12px;
    background: #F8FAFC;
  }
  .grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 12px;
  }
  .stat {
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 8px 10px;
    background: #FFFFFF;
  }
  .stat-label { font-size: 10px; text-transform: uppercase; color: #475569; font-weight: 700; }
  .stat-val { font-size: 15px; font-weight: 800; color: #0F172A; margin-top: 2px; }
  h3 { font-size: 13px; color: #14532D; margin: 14px 0 6px; text-transform: uppercase; letter-spacing: 0.4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; font-size: 11px; vertical-align: top; }
  th { background: #14532D; color: #FFFFFF; font-weight: 700; }
  tr:nth-child(even) td { background: #F8FAFC; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .bag-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 8px 0 12px;
  }
  .bag-chip {
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 11px;
    font-weight: 600;
  }
  .signatures {
    display: flex;
    justify-content: space-between;
    margin-top: 32px;
    padding-top: 12px;
  }
  .sig-box {
    width: 42%;
    border-top: 1px solid #334155;
    padding-top: 6px;
    text-align: center;
    font-size: 11px;
    font-weight: 600;
  }
`;

async function outputPdfHtml(html: string, title: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      const printWin = window.open('', '_blank', 'width=900,height=700');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => {
          printWin.print();
        }, 250);
        return;
      }
    }
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: title,
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}

export async function exportProcurementSlipPdf(params: {
  farmer: Farmer;
  procurement: ProcurementRecord;
  advances: AdvanceRecord[];
  settings: BusinessSettings;
}): Promise<void> {
  const { farmer, procurement, advances, settings } = params;
  const sym = settings.currency_symbol || '₹';
  const contacts = getFarmerAllContacts(farmer);
  const { openItems } = getPendingAdvanceBreakdown(farmer.id, advances);
  const totalTare = round3(procurement.total_bags * procurement.tare_weight_per_bag_kg);
  const unpaidHarvest = Math.max(0, round2(procurement.net_payable - procurement.cash_paid_now));

  const bagChips = procurement.packet_weights
    .map(
      (w, idx) =>
        `<div class="bag-chip">#${idx + 1}: ${round3(w)} kg</div>`
    )
    .join('');

  const openAdvanceRows =
    openItems.length > 0
      ? openItems
          .map(
            (i) => `
          <tr>
            <td>${escapeHtml(formatDateTime(i.advance.recorded_at))}</td>
            <td>${escapeHtml(i.advance.category)}</td>
            <td>${escapeHtml(i.advance.reason)}</td>
            <td class="num">${escapeHtml(formatCurrency(i.remainingAmount, sym))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="4" class="muted">No remaining open advances.</td></tr>`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Weigh-In Slip - ${escapeHtml(getFarmerDisplayNames(farmer))}</title>
        <style>${BASE_CSS}</style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 class="brand-title">${escapeHtml(settings.business_name)}</h1>
            <div class="muted">${escapeHtml(settings.business_address || 'Paddy Procurement Center')}</div>
            <div class="muted">Collector: ${escapeHtml(settings.collector_name)} ${settings.collector_phone ? `(${escapeHtml(settings.collector_phone)})` : ''}</div>
          </div>
          <div style="text-align:right">
            <span class="badge">RICE WEIGH-IN SLIP</span>
            <div style="margin-top:6px; font-weight:700;">${escapeHtml(formatDateTime(procurement.recorded_at))}</div>
            <div class="muted">Slip ID: ${escapeHtml(procurement.id.slice(0, 8).toUpperCase())}</div>
          </div>
        </div>

        <div class="card">
          <strong>Account Holder(s):</strong> ${escapeHtml(getFarmerDisplayNames(farmer))}
          ${farmer.account_type === 'joint' ? '<span class="badge" style="margin-left:6px;">JOINT ACCOUNT</span>' : ''}<br/>
          <span class="muted">
            ${contacts.map((c) => `${escapeHtml(c.name)}: ${escapeHtml(c.phone)}`).join(' &nbsp;|&nbsp; ')}
          </span><br/>
          <span class="muted"><strong>Address:</strong> ${escapeHtml(farmer.address)}</span>
          ${procurement.paddy_variety ? `<br/><span class="muted"><strong>Paddy Variety:</strong> ${escapeHtml(procurement.paddy_variety)}</span>` : ''}
        </div>

        <h3>Bag-by-Bag Weight Grid (${procurement.total_bags} Bags)</h3>
        <div class="bag-grid">${bagChips}</div>

        <table>
          <thead>
            <tr>
              <th>Weight & Settlement Breakdown</th>
              <th class="num">Value</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Gross Paddy Weight (${procurement.total_bags} bags)</td><td class="num">${escapeHtml(formatWeightKg(procurement.gross_weight_kg))}</td></tr>
            <tr><td>Less: Tare Weight (${round3(procurement.tare_weight_per_bag_kg)} kg/bag)</td><td class="num">-${escapeHtml(formatWeightKg(totalTare))}</td></tr>
            <tr><td>Less: Moisture / Wastage Deduction</td><td class="num">-${escapeHtml(formatWeightKg(procurement.moisture_deduction_kg))}</td></tr>
            <tr><td><strong>Net Paddy Weight</strong></td><td class="num"><strong>${escapeHtml(formatWeightKg(procurement.net_weight_kg))} (${escapeHtml(formatQuintals(procurement.net_weight_kg))})</strong></td></tr>
            <tr><td>Rate Applied</td><td class="num">${escapeHtml(formatCurrency(procurement.rate_per_kg, sym))}/kg (${escapeHtml(formatCurrency(procurement.rate_per_kg * 100, sym))}/qtl)</td></tr>
            <tr><td><strong>Gross Earnings</strong></td><td class="num"><strong>${escapeHtml(formatCurrency(procurement.gross_earnings, sym))}</strong></td></tr>
            <tr><td>Less: Advance Deducted</td><td class="num">-${escapeHtml(formatCurrency(procurement.advance_deducted, sym))}</td></tr>
            <tr><td><strong>Net Payable to Farmer</strong></td><td class="num"><strong>${escapeHtml(formatCurrency(procurement.net_payable, sym))}</strong></td></tr>
            <tr><td>Cash Paid on the Spot</td><td class="num">${escapeHtml(formatCurrency(procurement.cash_paid_now, sym))}</td></tr>
            <tr><td><strong>Remaining Pending Advance After Weigh-In</strong></td><td class="num"><strong>${escapeHtml(formatCurrency(procurement.remaining_balance_after, sym))}</strong></td></tr>
            ${unpaidHarvest > 0 ? `<tr><td><strong>Balance Still Payable to Farmer</strong></td><td class="num"><strong>${escapeHtml(formatCurrency(unpaidHarvest, sym))}</strong></td></tr>` : ''}
          </tbody>
        </table>

        <h3>Remaining Advance Reasons Breakdown</h3>
        <table>
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Category</th>
              <th>Reason</th>
              <th class="num">Remaining</th>
            </tr>
          </thead>
          <tbody>${openAdvanceRows}</tbody>
        </table>

        <div class="signatures">
          <div class="sig-box">Collector Signature<br/><span class="muted">${escapeHtml(settings.collector_name)}</span></div>
          <div class="sig-box">Farmer / Joint Holder Signature<br/><span class="muted">${escapeHtml(getFarmerDisplayNames(farmer))}</span></div>
        </div>
      </body>
    </html>
  `;

  await outputPdfHtml(html, `WeighIn_Slip_${farmer.primary_name}`);
}

export async function exportFarmerStatementPdf(params: {
  farmer: Farmer;
  procurements: ProcurementRecord[];
  advances: AdvanceRecord[];
  settings: BusinessSettings;
}): Promise<void> {
  const { farmer, procurements, advances, settings } = params;
  const sym = settings.currency_symbol || '₹';
  const contacts = getFarmerAllContacts(farmer);
  const farmerProcs = [...procurements]
    .filter((p) => p.farmer_id === farmer.id)
    .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());
  const farmerAdvs = [...advances]
    .filter((a) => a.farmer_id === farmer.id)
    .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());

  const { totalPending, openItems } = getPendingAdvanceBreakdown(farmer.id, advances);
  const unpaidHarvest = computeFarmerUnpaidHarvestDue(farmer.id, procurements);
  const totalNetKg = round3(farmerProcs.reduce((s, p) => s + p.net_weight_kg, 0));
  const totalGrossVal = round2(farmerProcs.reduce((s, p) => s + p.gross_earnings, 0));
  const totalCashPaid = round2(farmerProcs.reduce((s, p) => s + p.cash_paid_now, 0));

  const procRows =
    farmerProcs.length > 0
      ? farmerProcs
          .map(
            (p) => `
          <tr>
            <td>${escapeHtml(formatDateOnly(p.recorded_at))}<br/><span class="muted">${escapeHtml(formatTimeOnly(p.recorded_at))}</span></td>
            <td>${p.total_bags} bags<br/><span class="muted">${escapeHtml(p.paddy_variety || '-')}</span></td>
            <td class="num">${escapeHtml(formatWeightKg(p.net_weight_kg))}</td>
            <td class="num">${escapeHtml(formatCurrency(p.rate_per_kg, sym))}</td>
            <td class="num">${escapeHtml(formatCurrency(p.gross_earnings, sym))}</td>
            <td class="num">${escapeHtml(formatCurrency(p.advance_deducted, sym))}</td>
            <td class="num">${escapeHtml(formatCurrency(p.cash_paid_now, sym))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="7" class="muted">No rice deliveries recorded yet.</td></tr>`;

  const advRows =
    farmerAdvs.length > 0
      ? farmerAdvs
          .map(
            (a) => `
          <tr>
            <td>${escapeHtml(formatDateOnly(a.recorded_at))}<br/><span class="muted">${escapeHtml(formatTimeOnly(a.recorded_at))}</span></td>
            <td>${a.type === 'debit' ? 'Advance Given' : 'Repaid / Adjusted'}</td>
            <td>${escapeHtml(a.category)}</td>
            <td>${escapeHtml(a.reason)}</td>
            <td class="num">${escapeHtml(formatCurrency(a.amount, sym))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="5" class="muted">No advance transactions recorded.</td></tr>`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Farmer Statement - ${escapeHtml(getFarmerDisplayNames(farmer))}</title>
        <style>${BASE_CSS}</style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 class="brand-title">${escapeHtml(settings.business_name)}</h1>
            <div class="muted">${escapeHtml(settings.business_address || 'Paddy Procurement Center')}</div>
            <div class="muted">Collector: ${escapeHtml(settings.collector_name)} ${settings.collector_phone ? `(${escapeHtml(settings.collector_phone)})` : ''}</div>
          </div>
          <div style="text-align:right">
            <span class="badge">FARMER KHATA STATEMENT</span>
            <div style="margin-top:6px; font-weight:700;">Generated: ${escapeHtml(formatDateTime(new Date()))}</div>
          </div>
        </div>

        <div class="card">
          <strong>Account Name(s):</strong> ${escapeHtml(getFarmerDisplayNames(farmer))}
          ${farmer.account_type === 'joint' ? '<span class="badge" style="margin-left:6px;">JOINT ACCOUNT</span>' : ''}<br/>
          <strong>Registered Phone(s):</strong> ${contacts.map((c) => `${escapeHtml(c.name)} (${escapeHtml(c.phone)})`).join(', ')}<br/>
          ${farmer.email ? `<strong>Email:</strong> ${escapeHtml(farmer.email)}<br/>` : ''}
          <strong>Address:</strong> ${escapeHtml(farmer.address)}
        </div>

        <div class="grid-4">
          <div class="stat"><div class="stat-label">Total Paddy (Net)</div><div class="stat-val">${escapeHtml(formatWeightKg(totalNetKg))}</div></div>
          <div class="stat"><div class="stat-label">Total Harvest Value</div><div class="stat-val">${escapeHtml(formatCurrency(totalGrossVal, sym))}</div></div>
          <div class="stat"><div class="stat-label">Cash Paid to Date</div><div class="stat-val">${escapeHtml(formatCurrency(totalCashPaid, sym))}</div></div>
          <div class="stat"><div class="stat-label">Pending Advance Due</div><div class="stat-val">${escapeHtml(formatCurrency(totalPending, sym))}</div></div>
        </div>

        ${unpaidHarvest > 0 ? `<div class="card"><strong>Unpaid Harvest Balance Payable to Farmer:</strong> ${escapeHtml(formatCurrency(unpaidHarvest, sym))}</div>` : ''}

        ${
          openItems.length > 0
            ? `<h3>Current Open Advance Reasons (${escapeHtml(formatCurrency(totalPending, sym))})</h3>
               <ul>${openItems.map((i) => `<li><strong>${escapeHtml(i.advance.category)}</strong> — ${escapeHtml(formatCurrency(i.remainingAmount, sym))}: ${escapeHtml(i.advance.reason)} <span class="muted">(${escapeHtml(formatDateTime(i.advance.recorded_at))})</span></li>`).join('')}</ul>`
            : ''
        }

        <h3>Rice Procurement History</h3>
        <table>
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Bags / Variety</th>
              <th class="num">Net Weight</th>
              <th class="num">Rate/kg</th>
              <th class="num">Gross</th>
              <th class="num">Adv. Deducted</th>
              <th class="num">Cash Paid</th>
            </tr>
          </thead>
          <tbody>${procRows}</tbody>
        </table>

        <h3>Advances & Cash Settlements Ledger</h3>
        <table>
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Type</th>
              <th>Category</th>
              <th>Reason</th>
              <th class="num">Amount</th>
            </tr>
          </thead>
          <tbody>${advRows}</tbody>
        </table>

        <div class="signatures">
          <div class="sig-box">Collector Signature</div>
          <div class="sig-box">Farmer / Joint Holder Signature</div>
        </div>
      </body>
    </html>
  `;

  await outputPdfHtml(html, `Statement_${farmer.primary_name}`);
}

export async function exportSummaryReportPdf(params: {
  farmers: Farmer[];
  procurements: ProcurementRecord[];
  advances: AdvanceRecord[];
  settings: BusinessSettings;
  rangeLabel: string;
}): Promise<void> {
  const { farmers, procurements, advances, settings, rangeLabel } = params;
  const sym = settings.currency_symbol || '₹';
  const farmerMap = new Map<string, Farmer>();
  farmers.forEach((f) => farmerMap.set(f.id, f));

  const sortedProcs = [...procurements].sort(
    (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
  );
  const totalBags = sortedProcs.reduce((s, p) => s + p.total_bags, 0);
  const totalNetKg = round3(sortedProcs.reduce((s, p) => s + p.net_weight_kg, 0));
  const totalGross = round2(sortedProcs.reduce((s, p) => s + p.gross_earnings, 0));
  const totalPending = round2(
    farmers.reduce((s, f) => s + Math.max(0, f.total_pending_advance), 0)
  );

  const procRows =
    sortedProcs.length > 0
      ? sortedProcs
          .map((p) => {
            const f = farmerMap.get(p.farmer_id);
            return `
            <tr>
              <td>${escapeHtml(formatDateOnly(p.recorded_at))}<br/><span class="muted">${escapeHtml(formatTimeOnly(p.recorded_at))}</span></td>
              <td>${escapeHtml(f ? getFarmerDisplayNames(f) : 'Unknown')}<br/><span class="muted">${escapeHtml(f?.primary_phone || '')}</span></td>
              <td class="num">${p.total_bags}</td>
              <td class="num">${escapeHtml(formatWeightKg(p.net_weight_kg))}</td>
              <td class="num">${escapeHtml(formatCurrency(p.gross_earnings, sym))}</td>
              <td class="num">${escapeHtml(formatCurrency(p.advance_deducted, sym))}</td>
              <td class="num">${escapeHtml(formatCurrency(p.cash_paid_now, sym))}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="7" class="muted">No procurements in selected range.</td></tr>`;

  const pendingFarmers = farmers
    .filter((f) => f.total_pending_advance > 0)
    .sort((a, b) => b.total_pending_advance - a.total_pending_advance);

  const pendingRows =
    pendingFarmers.length > 0
      ? pendingFarmers
          .map((f) => {
            const { openItems } = getPendingAdvanceBreakdown(f.id, advances);
            const reasonSummary = openItems
              .slice(0, 3)
              .map((i) => `${i.advance.category} (${formatCurrency(i.remainingAmount, sym)})`)
              .join(', ');
            return `
            <tr>
              <td>${escapeHtml(getFarmerDisplayNames(f))}</td>
              <td>${escapeHtml(f.primary_phone)}</td>
              <td>${escapeHtml(reasonSummary || '-')}</td>
              <td class="num"><strong>${escapeHtml(formatCurrency(f.total_pending_advance, sym))}</strong></td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="4" class="muted">All listed farmers have zero pending advance.</td></tr>`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(settings.business_name)} - Summary Report</title>
        <style>${BASE_CSS}</style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 class="brand-title">${escapeHtml(settings.business_name)}</h1>
            <div class="muted">${escapeHtml(settings.business_address || 'Paddy Procurement Summary')}</div>
          </div>
          <div style="text-align:right">
            <span class="badge">PROCUREMENT SUMMARY REPORT</span>
            <div style="margin-top:4px;">Period: <strong>${escapeHtml(rangeLabel)}</strong></div>
            <div class="muted">Generated: ${escapeHtml(formatDateTime(new Date()))}</div>
          </div>
        </div>

        <div class="grid-4">
          <div class="stat"><div class="stat-label">Total Bags</div><div class="stat-val">${totalBags}</div></div>
          <div class="stat"><div class="stat-label">Net Weight</div><div class="stat-val">${escapeHtml(formatWeightKg(totalNetKg))}<br/><span class="muted">${escapeHtml(formatQuintals(totalNetKg))}</span></div></div>
          <div class="stat"><div class="stat-label">Procurement Value</div><div class="stat-val">${escapeHtml(formatCurrency(totalGross, sym))}</div></div>
          <div class="stat"><div class="stat-label">Total Pending Advances</div><div class="stat-val">${escapeHtml(formatCurrency(totalPending, sym))}</div></div>
        </div>

        <h3>Procurement Log (${sortedProcs.length} Weigh-Ins)</h3>
        <table>
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Farmer(s)</th>
              <th class="num">Bags</th>
              <th class="num">Net Weight</th>
              <th class="num">Gross</th>
              <th class="num">Adv. Ded.</th>
              <th class="num">Cash Paid</th>
            </tr>
          </thead>
          <tbody>${procRows}</tbody>
        </table>

        <h3>Outstanding Farmer Advances</h3>
        <table>
          <thead>
            <tr>
              <th>Farmer / Joint Account</th>
              <th>Primary Phone</th>
              <th>Open Reasons</th>
              <th class="num">Pending Balance</th>
            </tr>
          </thead>
          <tbody>${pendingRows}</tbody>
        </table>

        <div class="signatures">
          <div class="sig-box">Prepared By (${escapeHtml(settings.collector_name)})</div>
          <div class="sig-box">Verified / Approved By</div>
        </div>
      </body>
    </html>
  `;

  await outputPdfHtml(html, 'Paddy_Khata_Summary_Report');
}
