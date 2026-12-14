'use strict';

/* =====================================================================
   CONFIG — everything you'll want to edit lives in this block
   ===================================================================== */

const BUSINESS = {
  name: 'Braxton Media Co',
  owner: 'Braxton Warrington',
  email: 'brax.warr@gmail.com',
  phone: '(308) 216-2441',
  web: 'braxtonmediaco.com',
  payment: 'Venmo (@braxtonmediaco), cash or check'
};

const TRAVEL_RATE = 0.5; // $ per round-trip mile over 30

const TERMS = {
  lateDays: 7,
  lateFee: 25,
  rescheduleNoticeDays: 7,
  freeCancelDays: 14,
  lateCancelPct: 50,
  galleryDays: 60,
  revisionRounds: 1,
  revisionWindowDays: 5,
  revisionRate: 50
};

const TIERS = {
  basic:    { label: 'Basic',    desc: 'Core coverage, standard turnaround' },
  standard: { label: 'Standard', desc: 'Extended coverage, priority edit' },
  premium:  { label: 'Premium',  desc: 'Full coverage, fastest turnaround' }
};

const SERVICES = {
  photo: {
    label: 'Photography',
    categories: {
      'Portrait Session':        { basic: 150,  standard: 250,  premium: 400 },
      'Family / Senior Session': { basic: 200,  standard: 300,  premium: 450 },
      'Real Estate':             { basic: 175,  standard: 275,  premium: 400 },
      'Sports / Events':         { basic: 150,  standard: 200,  premium: 300 },
      'Wedding Photography':     { basic: 1200, standard: 1800, premium: 2500 }
    }
  },
  video: {
    label: 'Videography',
    categories: {
      'Event Video':               { basic: 300,  standard: 500,  premium: 800 },
      'Wedding Video':             { basic: 1500, standard: 2200, premium: 3200 },
      'Promotional / Brand Video': { basic: 400,  standard: 700,  premium: 1100 },
      'Real Estate Video':         { basic: 250,  standard: 400,  premium: 600 }
    }
  }
};

const ADDONS = [
  { id: 'drone',         label: 'Drone Footage',                  price: 50 },
  { id: 'secondShooter', label: 'Second Shooter',                 price: 200 },
  { id: 'rush',          label: 'Rush Delivery (48hr)',           price: 150 },
  { id: 'extraHour',     label: 'Extra Hour of Coverage',         price: 100, qty: true },
  { id: 'extraPhotos',   label: 'Additional Edited Photos (25)',  price: 75,  qty: true },
  { id: 'rawFiles',      label: 'Raw Files / Footage',            price: 100 },
  { id: 'prints',        label: 'Printed Photo Package',          price: 120 }
];

const QUOTE_VALID_DAYS = 30;
const LOGO_PATHS = ['logos/dark/Bottom Third Logo.svg', 'logos/Bottom Third Logo.svg'];

/* =====================================================================
   SMALL HELPERS
   ===================================================================== */

const $ = id => document.getElementById(id);
const val = id => $(id).value.trim();

/** Read a number input, falling back and clamping. */
function num(id, { min = -Infinity, max = Infinity, fallback = 0, int = false } = {}) {
  const raw = int ? parseInt($(id).value, 10) : parseFloat($(id).value);
  return Math.min(Math.max(Number.isFinite(raw) ? raw : fallback, min), max);
}

const escapeHtml = str => String(str).replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const money = n => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const whole = n => `$${n.toLocaleString('en-US')}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const roundCents = n => Math.round((n + Number.EPSILON) * 100) / 100;

const LONG_DATE = { year: 'numeric', month: 'long', day: 'numeric' };
const fmtDate = iso => iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', LONG_DATE) : '';
const fmtTime = t => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

function makeDocRef(prefix, clientName) {
  const initials = ((clientName || '').match(/[A-Za-z]+/g) || ['X']).map(w => w[0].toUpperCase()).join('').slice(0, 3);
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${prefix}-${ymd}-${initials}`;
}

/* =====================================================================
   STATE
   ===================================================================== */

const initialState = () => ({
  services: {
    photo: { enabled: false, category: '', tier: '' },
    video: { enabled: false, category: '', tier: '' }
  },
  addons: {},        // { addonId: quantity }, 0 / missing = not selected
  customItems: []    // [{ label, price }]
});

let state = initialState();
let calc = null;     // latest result of computeQuote()

/** The chosen package for a service, or null until category + tier are picked. */
function selection(kind) {
  const { category, tier } = state.services[kind];
  if (!category || !tier) return null;
  return { category, tier, price: SERVICES[kind].categories[category][tier] };
}

/* =====================================================================
   PRICING
   ===================================================================== */

function getVideoExtras() {
  const video = selection('video');
  const count = num('videoCount', { min: 1, fallback: 1, int: true });
  const pct = num('extraVideoPct', { min: 0, max: 100 });
  const base = video ? video.price : 0;
  return { count, extra: count - 1, pct, each: roundCents(base * (pct / 100)) };
}

function getLineItems() {
  const lines = [];
  const photo = selection('photo');
  const video = selection('video');

  if (photo) {
    lines.push({ label: `Photography — ${photo.category} (${TIERS[photo.tier].label})`, price: photo.price });
  }
  if (video) {
    lines.push({ label: `Videography — ${video.category} (${TIERS[video.tier].label})`, price: video.price });
    const v = getVideoExtras();
    if (v.extra > 0) {
      lines.push({
        label: `Additional videos x${v.extra} (${v.pct}% of package, ${money(v.each)} each)`,
        price: roundCents(v.each * v.extra)
      });
    }
  }
  ADDONS.forEach(a => {
    const qty = state.addons[a.id] || 0;
    if (qty > 0) lines.push({ label: a.qty ? `${a.label} x${qty}` : a.label, price: a.price * qty });
  });
  state.customItems.forEach(item => lines.push({ ...item, price: roundCents(item.price) }));
  return lines;
}

function computeQuote() {
  const lines = getLineItems();
  const subtotal = roundCents(lines.reduce((sum, l) => sum + l.price, 0));
  const miles = num('travelMiles', { min: 0 });
  const travel = roundCents(miles * TRAVEL_RATE);
  const discount = roundCents(num('discountFlat', { min: 0 }));
  const taxPct = num('taxPercent', { min: 0 });
  const taxable = roundCents(Math.max(subtotal + travel - discount, 0));
  const tax = roundCents(taxable * (taxPct / 100));
  const total = roundCents(taxable + tax);
  const retainerPct = num('retainerPct', { min: 0, max: 100 });
  const retainer = roundCents(total * (retainerPct / 100));
  const balance = roundCents(total - retainer);
  return { lines, subtotal, miles, travel, discount, taxPct, tax, total, retainerPct, retainer, balance };
}

/** Rows shown above the total in both PDFs. */
function summaryRows(c) {
  const rows = [['Subtotal', c.subtotal]];
  if (c.miles > 0)    rows.push([`Travel (${c.miles} mi @ $${TRAVEL_RATE.toFixed(2)})`, c.travel]);
  if (c.discount > 0) rows.push(['Discount', -c.discount]);
  if (c.taxPct > 0)   rows.push([`Tax (${c.taxPct}%)`, c.tax]);
  return rows;
}

/* =====================================================================
   RENDERING (page UI)
   ===================================================================== */

function buildStaticUi() {
  for (const kind of Object.keys(SERVICES)) {
    const select = document.querySelector(`[data-category-for="${kind}"]`);
    select.innerHTML = '<option value="">Choose a category...</option>' +
      Object.keys(SERVICES[kind].categories)
        .map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }

  $('addonsList').innerHTML = ADDONS.map(a => `
    <div class="addon-row" data-addon="${a.id}">
      <label class="flex items-center gap-3 min-w-0 flex-1 py-1 cursor-pointer">
        <input type="checkbox" class="w-5 h-5 shrink-0 accent-brand-blue">
        <span class="font-bold text-white">${escapeHtml(a.label)}</span>
      </label>
      <div class="flex items-center gap-3">
        ${a.qty ? '<input type="number" inputmode="numeric" min="1" value="1" aria-label="Quantity" class="qty w-16 bg-brand-dark border border-brand-gray/40 rounded-lg px-2 py-1 text-base text-white hidden">' : ''}
        <span class="text-brand-blue font-bold text-sm">${whole(a.price)}${a.qty ? ' ea' : ''}</span>
      </div>
    </div>`).join('');

  $('travelRateHint').textContent = `$${TRAVEL_RATE.toFixed(2)}/mile`;
}

function renderServices() {
  for (const kind of Object.keys(SERVICES)) {
    const s = state.services[kind];
    document.querySelector(`[data-service="${kind}"]`).setAttribute('aria-pressed', String(s.enabled));
    $(`${kind}Section`).classList.toggle('hidden', !s.enabled);

    const tiers = s.category ? SERVICES[kind].categories[s.category] : null;
    $(`${kind}Packages`).innerHTML = tiers ? Object.entries(tiers).map(([tier, price]) => `
      <button type="button" class="pkg-card" data-kind="${kind}" data-tier="${tier}" aria-pressed="${s.tier === tier}">
        <span class="min-w-0">
          <span class="block font-black text-white text-lg">${TIERS[tier].label}</span>
          <span class="block text-slate-500 text-xs sm:mb-3">${TIERS[tier].desc}</span>
        </span>
        <span class="block text-brand-blue font-black text-xl sm:text-2xl shrink-0">${whole(price)}</span>
      </button>`).join('') : '';
  }
}

function renderAddons() {
  document.querySelectorAll('[data-addon]').forEach(row => {
    const on = (state.addons[row.dataset.addon] || 0) > 0;
    row.classList.toggle('selected', on);
    const qty = row.querySelector('.qty');
    if (qty) qty.classList.toggle('hidden', !on);
  });
}

function renderCustomItems() {
  $('customItemsList').innerHTML = state.customItems.map((item, i) => `
    <div class="flex items-center justify-between gap-3 bg-brand-dark border border-brand-gray/30 rounded-xl pl-4 pr-2 py-1">
      <span class="text-slate-300 text-sm min-w-0 break-words">${escapeHtml(item.label)}</span>
      <div class="flex items-center gap-1 shrink-0">
        <span class="text-brand-blue font-bold text-sm">${money(item.price)}</span>
        <button type="button" data-action="removeCustom" data-index="${i}" class="text-slate-500 hover:text-red-400 p-2" aria-label="Remove ${escapeHtml(item.label)}">
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>
    </div>`).join('');
  lucide.createIcons();
}

function renderSummary() {
  calc = computeQuote();

  $('summaryLines').innerHTML = calc.lines.length ? calc.lines.map(l => `
    <div class="flex justify-between gap-3 text-slate-300">
      <span class="min-w-0 break-words">${escapeHtml(l.label)}</span>
      <span class="font-bold shrink-0">${money(l.price)}</span>
    </div>`).join('') : '<p class="text-slate-500 italic">Select a package to begin...</p>';

  $('sumSubtotal').textContent = money(calc.subtotal);
  $('sumTravel').textContent = money(calc.travel);
  $('sumDiscount').textContent = money(-calc.discount);
  $('sumTax').textContent = money(calc.tax);
  $('sumTotal').textContent = money(calc.total);
  $('barTotal').textContent = money(calc.total);
  $('sumRetainer').textContent = money(calc.retainer);
  $('sumBalance').textContent = money(calc.balance);

  $('extraVideoHint').textContent = selection('video')
    ? `Each additional video: ${money(getVideoExtras().each)}`
    : 'Select a video package to see the per-video rate.';
}

function render() {
  renderServices();
  renderAddons();
  renderCustomItems();
  renderSummary();
  lucide.createIcons();
}

/* =====================================================================
   PAGE EVENTS
   ===================================================================== */

const form = $('quoteForm');
form.addEventListener('submit', e => e.preventDefault());

// Any field edit: re-read add-ons (if relevant) and refresh totals.
form.addEventListener('input', e => {
  if (e.target.closest('[data-addon]')) {
    syncAddonsFromDom();
    renderAddons();
  }
  renderSummary();
});

form.addEventListener('change', e => {
  const kind = e.target.dataset.categoryFor;
  if (!kind) return;
  Object.assign(state.services[kind], { category: e.target.value, tier: '' });
  renderServices();
  renderSummary();
});

function syncAddonsFromDom() {
  ADDONS.forEach(a => {
    const row = document.querySelector(`[data-addon="${a.id}"]`);
    const checked = row.querySelector('input[type=checkbox]').checked;
    const qtyEl = row.querySelector('.qty');
    const qty = qtyEl ? Math.max(1, parseInt(qtyEl.value, 10) || 1) : 1;
    state.addons[a.id] = checked ? qty : 0;
  });
}

form.addEventListener('click', e => {
  const serviceBtn = e.target.closest('[data-service]');
  if (serviceBtn) {
    const s = state.services[serviceBtn.dataset.service];
    s.enabled = !s.enabled;
    renderServices();
    renderSummary();
    return;
  }
  const pkg = e.target.closest('.pkg-card');
  if (pkg) {
    state.services[pkg.dataset.kind].tier = pkg.dataset.tier;
    renderServices();
    renderSummary();
  }
});

function addCustomItem() {
  const label = val('customLabel');
  const price = parseFloat($('customPrice').value);
  if (!label || !Number.isFinite(price) || price < 0) return;
  state.customItems.push({ label, price: roundCents(price) });
  $('customLabel').value = '';
  $('customPrice').value = '';
  renderCustomItems();
  renderSummary();
}

function removeCustomItem(index) {
  state.customItems.splice(index, 1);
  renderCustomItems();
  renderSummary();
}

function resetAll() {
  if (!confirm('Reset the entire quote?')) return;
  closePreview();
  form.reset();
  state = initialState();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const ACTIONS = {
  reset:             resetAll,
  addCustom:         addCustomItem,
  removeCustom:      el => removeCustomItem(Number(el.dataset.index)),
  previewQuote:      () => openPreview('quote'),
  downloadQuote:     () => downloadDoc('quote'),
  previewAgreement:  () => openPreview('agreement'),
  downloadAgreement: () => downloadDoc('agreement'),
  downloadPreview:   () => downloadDoc(previewKind),
  closePreview:      () => closePreview(),
  scrollSummary:     () => $('summaryCard').scrollIntoView({ behavior: 'smooth', block: 'start' })
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (el) ACTIONS[el.dataset.action]?.(el);
});

// Phone total bar: hide it while the summary card itself is on screen.
new IntersectionObserver(([entry]) => {
  $('mobileBar').classList.toggle('hidden', entry.isIntersecting);
}, { threshold: 0.15 }).observe($('summaryCard'));

/* =====================================================================
   PDF TOOLKIT (shared by quote + agreement)
   ===================================================================== */

const COLORS = {
  blue:  [42, 46, 229],
  dark:  [35, 35, 40],
  body:  [65, 68, 75],
  mid:   [115, 118, 126],
  soft:  [245, 246, 252],
  rule:  [220, 222, 235],
  foot:  [145, 148, 156]
};

/** Creates a letter-size jsPDF doc plus the cursor/helpers both builders share. */
function createPdf(bottomPad) {
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 50;

  const pdf = {
    doc, margin, pageH,
    right: pageW - margin,
    pageW,
    contentW: pageW - margin * 2,
    c: COLORS,
    y: 0,
    ensure(need) {
      if (pdf.y + need > pageH - bottomPad) { doc.addPage(); pdf.y = 55; }
    },
    font(style, size, color) {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
      doc.setTextColor(...color);
    },
    /** Draw text wrapped to a width at (x, y); returns the y after the last line. */
    wrap(text, x, y, width, lineH) {
      doc.splitTextToSize(text, width).forEach(line => { doc.text(line, x, y); y += lineH; });
      return y;
    },
    rule(x1, x2, y, color, width) {
      doc.setDrawColor(...color);
      doc.setLineWidth(width);
      doc.line(x1, y, x2, y);
    }
  };
  return pdf;
}

function loadImageAsDataURL(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = 4;
        const canvas = document.createElement('canvas');
        canvas.width = (img.naturalWidth || 400) * scale;
        canvas.height = (img.naturalHeight || 100) * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = reject;
    img.src = src;
  });
}

async function loadLogo() {
  for (const path of LOGO_PATHS) {
    try { return await loadImageAsDataURL(path); } catch { /* try the next path */ }
  }
  return null;
}

async function drawDocHeader(pdf, { docTitle, docNumber, metaLines }) {
  const { doc, margin, right, c } = pdf;
  const topY = 38;

  doc.setFillColor(...c.blue);
  doc.rect(0, 0, pdf.pageW, 6, 'F');

  let leftBottom;
  const logo = await loadLogo();
  if (logo) {
    const props = doc.getImageProperties(logo);
    const maxW = 210;
    let h = 38;
    let w = (props.width / props.height) * h;
    if (w > maxW) { w = maxW; h = (props.height / props.width) * w; }
    doc.addImage(logo, 'PNG', margin, topY, w, h);
    leftBottom = topY + h + 14;
  } else {
    pdf.font('bold', 20, c.dark);
    doc.text('BRAXTON MEDIA CO', margin, topY + 18);
    leftBottom = topY + 32;
  }

  pdf.font('normal', 9.5, c.mid);
  doc.text('Photography & Videography  |  Kearney, NE', margin, leftBottom);

  let rightY = topY + 14;
  pdf.font('bold', 16, c.blue);
  doc.text(docTitle, right, rightY, { align: 'right' });

  pdf.font('normal', 9.5, c.mid);
  rightY += 15;
  doc.text(docNumber, right, rightY, { align: 'right' });
  metaLines.forEach(line => { rightY += 13; doc.text(line, right, rightY, { align: 'right' }); });

  const dividerY = Math.max(leftBottom, rightY) + 16;
  pdf.rule(margin, right, dividerY, c.blue, 1.5);
  pdf.y = dividerY + 24;
}

function drawFooters(pdf, ref) {
  const { doc, margin, right, pageH, c } = pdf;
  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    pdf.rule(margin, right, pageH - 54, c.rule, 0.5);
    pdf.font('normal', 8.5, c.foot);
    doc.text(`${BUSINESS.name}  |  ${BUSINESS.email}  |  ${BUSINESS.phone}  |  ${BUSINESS.web}`, margin, pageH - 38);
    doc.text(`${ref}  |  Page ${i} of ${pages}`, right, pageH - 38, { align: 'right' });
  }
}

/** Everything typed into the form that either PDF needs. */
function readForm() {
  return {
    clientName: val('clientName'),
    company: val('clientCompany'),
    email: val('clientEmail'),
    phone: val('clientPhone'),
    eventDate: val('eventDate'),
    location: val('eventLocation'),
    notes: val('quoteNotes'),
    startTime: val('startTime'),
    endTime: val('endTime'),
    balanceDue: val('balanceDue'),
    turnaround: num('turnaroundDays', { min: 1, fallback: 14, int: true }),
    commercial: val('usageLicense') === 'commercial',
    specialRequests: val('specialRequests')
  };
}

/* =====================================================================
   QUOTE PDF
   ===================================================================== */

async function buildQuotePdf(f) {
  const pdf = createPdf(75);
  const { doc, margin, right, contentW, c } = pdf;

  const now = new Date();
  const validUntil = new Date(now.getTime() + QUOTE_VALID_DAYS * 24 * 60 * 60 * 1000);
  const quoteNo = makeDocRef('QTE', f.clientName);

  await drawDocHeader(pdf, {
    docTitle: 'PROJECT QUOTE',
    docNumber: `Quote No. ${quoteNo}`,
    metaLines: [
      `Issued: ${now.toLocaleDateString('en-US', LONG_DATE)}`,
      `Valid Through: ${validUntil.toLocaleDateString('en-US', LONG_DATE)}`
    ]
  });

  // --- Prepared for / project details
  const colGap = 24;
  const colW = (contentW - colGap) / 2;
  const rightColX = margin + colW + colGap;

  const clientLines = [f.clientName || 'Valued Client', f.company, f.email, f.phone].filter(Boolean);
  const scope = Object.keys(SERVICES).filter(k => selection(k)).map(k => SERVICES[k].label);
  const projectLines = [];
  if (f.eventDate) projectLines.push(`Shoot Date: ${fmtDate(f.eventDate)}`);
  if (f.location)  projectLines.push(`Location: ${f.location}`);
  if (scope.length) projectLines.push(`Scope: ${scope.join(' & ')}`);
  if (!projectLines.length) projectLines.push('Date & Location: To Be Confirmed');

  pdf.font('bold', 9.5, c.blue);
  doc.text('PREPARED FOR', margin, pdf.y);
  doc.text('PROJECT DETAILS', rightColX, pdf.y);
  pdf.y += 15;

  let leftY = pdf.y;
  clientLines.forEach((line, i) => {
    pdf.font(i === 0 ? 'bold' : 'normal', i === 0 ? 11 : 10, i === 0 ? c.dark : c.body);
    leftY = pdf.wrap(line, margin, leftY, colW, 14);
  });
  let rightY = pdf.y;
  pdf.font('normal', 10, c.body);
  projectLines.forEach(line => { rightY = pdf.wrap(line, rightColX, rightY, colW, 14); });
  pdf.y = Math.max(leftY, rightY) + 18;

  // --- Line items
  pdf.ensure(45);
  doc.setFillColor(...c.soft);
  doc.roundedRect(margin, pdf.y - 13, contentW, 24, 4, 4, 'F');
  pdf.font('bold', 9.5, c.dark);
  doc.text('SERVICE / DESCRIPTION', margin + 10, pdf.y + 2);
  doc.text('AMOUNT', right - 10, pdf.y + 2, { align: 'right' });
  pdf.y += 26;

  calc.lines.forEach((l, idx) => {
    pdf.font('normal', 10, c.dark);
    const wrapped = doc.splitTextToSize(l.label, contentW - 115);
    const rowH = wrapped.length * 14 + 10;
    pdf.ensure(rowH);

    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 253);
      doc.rect(margin, pdf.y - 11, contentW, rowH, 'F');
    }
    pdf.font('normal', 10, c.dark);
    wrapped.forEach((ln, i) => doc.text(ln, margin + 10, pdf.y + i * 14));
    doc.setFont('helvetica', 'bold');
    doc.text(money(l.price), right - 10, pdf.y, { align: 'right' });
    pdf.y += rowH;
  });

  pdf.y += 4;
  pdf.rule(margin, right, pdf.y, c.rule, 1);
  pdf.y += 20;

  // --- Totals
  const rows = summaryRows(calc);
  pdf.ensure(rows.length * 18 + (calc.retainerPct > 0 ? 64 : 40));

  const labelX = right - 190;
  rows.forEach(([label, amount]) => {
    pdf.font('normal', 10, c.mid);
    doc.text(label, labelX, pdf.y);
    doc.setTextColor(...c.dark);
    doc.text(money(amount), right - 10, pdf.y, { align: 'right' });
    pdf.y += 18;
  });

  pdf.y += 4;
  doc.setFillColor(...c.soft);
  doc.roundedRect(labelX - 12, pdf.y - 14, right - labelX + 12, 28, 5, 5, 'F');
  pdf.font('bold', 12, c.blue);
  doc.text('ESTIMATED TOTAL', labelX, pdf.y + 4);
  doc.text(money(calc.total), right - 10, pdf.y + 4, { align: 'right' });
  pdf.y += 26;

  if (calc.retainerPct > 0 && calc.total > 0) {
    pdf.font('normal', 9.5, c.mid);
    doc.text(`Retainer to reserve date (${calc.retainerPct}%):`, labelX, pdf.y);
    pdf.font('bold', 9.5, c.dark);
    doc.text(money(calc.retainer), right - 10, pdf.y, { align: 'right' });
    pdf.y += 18;
  }

  // --- Notes box
  if (f.notes) {
    pdf.y += 12;
    pdf.font('normal', 9.5, c.body);
    const noteLines = doc.splitTextToSize(f.notes, contentW - 20);
    const boxH = noteLines.length * 13 + 30;
    pdf.ensure(boxH);

    doc.setFillColor(249, 250, 252);
    doc.setDrawColor(...c.rule);
    doc.setLineWidth(0.75);
    doc.roundedRect(margin, pdf.y, contentW, boxH, 6, 6, 'FD');

    pdf.font('bold', 9, c.blue);
    doc.text('PROJECT NOTES', margin + 12, pdf.y + 16);
    pdf.font('normal', 9.5, c.body);
    noteLines.forEach((ln, i) => doc.text(ln, margin + 12, pdf.y + 31 + i * 13));
    pdf.y += boxH + 10;
  }

  // --- Next steps
  const nextSteps = [
    `1. Reply to ${BUSINESS.email} or call ${BUSINESS.phone} with any questions or changes.`,
    `2. Once approved, a signed agreement and ${calc.retainerPct}% retainer reserve your shoot date.`,
    `3. Accepted payment methods: ${BUSINESS.payment}.`
  ];
  pdf.ensure(28 + nextSteps.length * 12);
  pdf.y += 10;
  pdf.font('bold', 9.5, c.dark);
  doc.text('NEXT STEPS', margin, pdf.y);
  pdf.y += 14;
  pdf.font('normal', 9, c.mid);
  nextSteps.forEach(line => { pdf.y = pdf.wrap(line, margin, pdf.y, contentW, 12); });

  drawFooters(pdf, quoteNo);
  return doc;
}

/* =====================================================================
   AGREEMENT PDF
   ===================================================================== */

function buildTerms(ctx) {
  const T = TERMS;
  return [
    { title: 'Parties and Services', body:
      `${BUSINESS.name}, owned by ${BUSINESS.owner} ("Photographer"), is an independent contractor and will provide the services listed in this Agreement to ${ctx.clientLabel} ("Client"). Anything not listed, such as extra edited cuts, extra coverage time, raw files or prints, is quoted separately.` },
    { title: 'Booking and Payment', body:
      `The date is held only after Client signs this Agreement and pays the retainer, which is non-refundable and credited to the total. The balance is due as shown in the Payment Schedule. Payments more than ${T.lateDays} days late carry a $${T.lateFee} fee, and delivery may be held until paid in full. Round-trip miles beyond 30 are billed at $${TRAVEL_RATE.toFixed(2)} per mile.` },
    { title: 'Cancellation and Rescheduling', body:
      `Client may reschedule once at no charge with ${T.rescheduleNoticeDays} days of notice, and the retainer carries over to the new date. Cancelling ${T.freeCancelDays} or more days before the shoot forfeits the retainer only. Cancelling later, or not showing up, owes ${T.lateCancelPct}% of the total. If Photographer must cancel, he will offer a new date or refund all payments, including the retainer.` },
    { title: 'Weather and Events Beyond Control', body:
      'Outdoor shoots may be shortened or moved for unsafe weather. Drone flights follow FAA and venue rules and may be skipped for wind, weather or airspace limits, in which case any drone fee is refunded. Neither party is liable for delays caused by events outside its control.' },
    { title: 'Delivery and Revisions', body:
      `Finished files are delivered by online gallery link within ${ctx.turnaround} days of the shoot and stay available for ${T.galleryDays} days, so Client should download and back them up.` +
      (ctx.hasVideo ? ` Each video includes ${plural(T.revisionRounds, 'round')} of minor edits requested within ${T.revisionWindowDays} days of delivery. Further changes are billed at $${T.revisionRate} per hour.` : '') },
    { title: 'Ownership and License', body:
      `Photographer owns the copyright in all photos and video. After payment in full, Client receives a license to print, share and post the delivered files for ${ctx.licenseText}. Client may not resell the files or license them to others. ${ctx.rawText}` },
    { title: 'Portfolio Use', body:
      'Photographer may show selected work in his portfolio, website and social media.' },
    { title: 'Client Materials and Music', body:
      'Client is responsible for licensing any music, logos or footage Client supplies and will cover claims arising from them. Photographer will tell Client which music, if any, he has licensed and for what uses.' },
    { title: 'Client Responsibilities', body:
      'Client will provide accurate details, access to the location, and any permits or permission it needs. Photographer is not responsible for missed moments caused by late schedule changes, limited access or uncooperative guests.' },
    { title: 'Illness, Equipment and Liability', body:
      'If Photographer cannot perform because of illness, emergency or equipment failure, he will arrange a replacement of similar skill or a new date, and if neither works all payments are refunded. Photographer\'s total liability is limited to the amount Client has paid. Each party covers claims caused by its own acts, and Client covers claims caused by materials it supplies or use beyond the license above.' },
    { title: 'General', body:
      'This Agreement is the entire agreement and can be changed only in writing signed by both parties. If any part is unenforceable, the rest still applies. Nebraska law governs, disputes go to the courts of Buffalo County, Nebraska, and electronic signatures count as originals.' }
  ];
}

async function buildAgreementPdf(f) {
  const pdf = createPdf(70);
  const { doc, margin, right, contentW, c } = pdf;

  const hasVideo = !!selection('video');
  const hasPhoto = !!selection('photo');
  const rawIncluded = (state.addons.rawFiles || 0) > 0;
  const agreementNo = makeDocRef('BMC', f.clientName);
  const clientLabel = f.company ? `${f.clientName} (${f.company})` : f.clientName;

  await drawDocHeader(pdf, {
    docTitle: 'SERVICE AGREEMENT',
    docNumber: `Agreement No. ${agreementNo}`,
    metaLines: [`Date: ${new Date().toLocaleDateString('en-US', LONG_DATE)}`]
  });

  // --- Layout helpers local to this document
  const section = title => {
    pdf.ensure(50);
    pdf.font('bold', 10.5, c.blue);
    doc.text(title, margin, pdf.y);
    pdf.y += 6;
    pdf.rule(margin, right, pdf.y, c.rule, 0.75);
    pdf.y += 16;
  };

  /** One or two label/value pairs on a row; omit l2/v2 for a full-width row. */
  const kvRow = (l1, v1, l2, v2) => {
    const full = l2 === undefined;
    const colW = contentW / 2, labelW = 84, lh = 12;
    const lines1 = doc.splitTextToSize(v1 || '-', (full ? contentW : colW - 12) - labelW);
    const lines2 = full ? [] : doc.splitTextToSize(v2 || '-', colW - 12 - labelW);
    const rows = Math.max(lines1.length, lines2.length, 1);
    pdf.ensure(rows * lh + 6);

    const drawPair = (x, label, lines) => {
      pdf.font('bold', 9, c.dark);
      doc.text(label, x, pdf.y);
      pdf.font('normal', 9, c.body);
      lines.forEach((ln, i) => doc.text(ln, x + labelW, pdf.y + i * lh));
    };
    drawPair(margin, l1, lines1);
    if (!full) drawPair(margin + colW, l2, lines2);
    pdf.y += rows * lh + 5;
  };

  const paragraph = (text, gap = 4) => {
    const size = 9, lh = size * 1.4;
    pdf.font('normal', size, c.body);
    doc.splitTextToSize(text, contentW).forEach(ln => { pdf.ensure(lh); doc.text(ln, margin, pdf.y); pdf.y += lh; });
    pdf.y += gap;
  };

  // --- Parties
  section('PARTIES');
  kvRow('Photographer', `${BUSINESS.name} (${BUSINESS.owner})`, 'Client', f.company ? `${f.clientName}, ${f.company}` : f.clientName);
  kvRow('Email', BUSINESS.email, 'Email', f.email);
  kvRow('Phone', BUSINESS.phone, 'Phone', f.phone);
  pdf.y += 6;

  // --- Shoot details
  section('SHOOT DETAILS');
  const timeText = f.startTime && f.endTime
    ? `${fmtTime(f.startTime)} to ${fmtTime(f.endTime)}`
    : (f.startTime ? `Starts ${fmtTime(f.startTime)}` : '');
  kvRow('Shoot date', fmtDate(f.eventDate), 'Time', timeText);
  kvRow('Location', f.location);

  const services = [];
  const photo = selection('photo'), video = selection('video');
  if (hasPhoto) services.push(`Photography: ${photo.category} (${TIERS[photo.tier].label})`);
  if (hasVideo) services.push(`Videography: ${video.category} (${TIERS[video.tier].label}), ${plural(getVideoExtras().count, 'video')}`);
  kvRow('Services', services.join('; ') || 'See items below');
  kvRow('Delivery', `Online gallery link within ${f.turnaround} days of the shoot`, 'Usage license', f.commercial ? 'Commercial / marketing' : 'Personal use');
  if (f.specialRequests) kvRow('Special requests', f.specialRequests);
  pdf.y += 6;

  // --- Line items + totals
  section('WHAT CLIENT IS PAYING FOR');
  pdf.font('bold', 9, c.dark);
  doc.text('DESCRIPTION', margin, pdf.y);
  doc.text('AMOUNT', right, pdf.y, { align: 'right' });
  pdf.y += 14;

  calc.lines.forEach(l => {
    pdf.font('normal', 10, [60, 60, 60]);
    const wrapped = doc.splitTextToSize(l.label, contentW - 110);
    pdf.ensure(wrapped.length * 13 + 6);
    wrapped.forEach((ln, i) => doc.text(ln, margin, pdf.y + i * 13));
    doc.text(money(l.price), right, pdf.y, { align: 'right' });
    pdf.y += wrapped.length * 13 + 4;
  });
  pdf.y += 2;
  pdf.rule(margin, right, pdf.y, c.rule, 0.75);
  pdf.y += 16;

  const totalsRow = (label, value, bold) => {
    pdf.ensure(24);
    pdf.font(bold ? 'bold' : 'normal', bold ? 12 : 10, bold ? c.blue : c.mid);
    doc.text(label, right - 160, pdf.y);
    doc.text(money(value), right, pdf.y, { align: 'right' });
    pdf.y += bold ? 22 : 15;
  };
  summaryRows(calc).forEach(([label, amount]) => totalsRow(label, amount, false));
  pdf.y += 2;
  pdf.rule(right - 160, right, pdf.y - 12, c.blue, 1);
  totalsRow('TOTAL', calc.total, true);
  pdf.y += 4;

  // --- Payment schedule
  section('PAYMENT SCHEDULE');
  kvRow('Retainer', `${money(calc.retainer)} (${calc.retainerPct}% of total), due when this Agreement is signed`);
  kvRow('Balance', `${money(calc.balance)}, due ${f.balanceDue ? 'by ' + fmtDate(f.balanceDue) : 'on or before the shoot date'}`);
  kvRow('Pay by', BUSINESS.payment);
  pdf.y += 6;

  // --- Terms
  section('TERMS AND CONDITIONS');
  const terms = buildTerms({
    clientLabel,
    turnaround: f.turnaround,
    hasVideo,
    licenseText: f.commercial ? 'personal and commercial or marketing use' : 'personal use',
    rawText: rawIncluded
      ? 'Raw files and footage are included in this Agreement.'
      : 'Raw files and footage are delivered only if purchased as an add-on.'
  });
  terms.forEach((t, i) => {
    const isLast = i === terms.length - 1;
    if (isLast) {
      // Keep the final clause on the same page as the signature block.
      pdf.font('normal', 9, c.body);
      const lines = doc.splitTextToSize(t.body, contentW).length;
      pdf.ensure(13 + lines * 12.6 + 5 + 150);
    } else {
      pdf.ensure(46);
    }
    pdf.font('bold', 9.5, c.dark);
    doc.text(`${i + 1}. ${t.title}`, margin, pdf.y);
    pdf.y += 13;
    paragraph(t.body, 5);
  });

  // --- Signatures
  pdf.ensure(150);
  pdf.y += 10;
  section('SIGNATURES');
  paragraph('By signing below, Client and Photographer agree to the services, fees and terms in this Agreement.', 20);

  const sigW = (contentW - 30) / 2;
  const sigBlock = (x, who, printed, role) => {
    const y = pdf.y;
    pdf.rule(x, x + sigW, y, c.dark, 0.75);
    pdf.font('bold', 8.5, c.mid);
    doc.text(`${who} signature`, x, y + 12);
    pdf.font('normal', 10, c.dark);
    doc.text(printed, x, y + 34);
    pdf.font('normal', 8.5, c.mid);
    doc.text(role, x, y + 46);
    pdf.rule(x, x + sigW * 0.55, y + 68, c.dark, 0.75);
    doc.text('Date', x, y + 80);
  };
  sigBlock(margin, 'Client', f.clientName, f.company || 'Client');
  sigBlock(margin + sigW + 30, 'Photographer', BUSINESS.owner, `Owner, ${BUSINESS.name}`);
  pdf.y += 90;

  drawFooters(pdf, agreementNo);
  return doc;
}

/* =====================================================================
   PREVIEW + DOWNLOAD
   ===================================================================== */

const DOCS = {
  quote: {
    title: 'Quote',
    build: buildQuotePdf,
    problem: () => calc.lines.length ? '' : 'Select at least one package or line item first so the quote has items to display.'
  },
  agreement: {
    title: 'Agreement',
    build: buildAgreementPdf,
    problem: () => {
      if (!val('clientName')) return 'Add the client name first so it can go on the agreement.';
      if (!calc.lines.length) return 'Select at least one package or line item first so the agreement shows what the client is paying for.';
      return '';
    }
  }
};

let previewKind = 'quote';
let previewUrl = null;

/** Validates, then builds the PDF; returns null (after alerting) if something's missing. */
async function makeDoc(kind) {
  const spec = DOCS[kind];
  calc = computeQuote();
  const problem = spec.problem();
  if (problem) { alert(problem); return null; }
  try {
    return await spec.build(readForm());
  } catch (err) {
    console.error(err);
    alert('Sorry, the PDF could not be built. Check the console for details.');
    return null;
  }
}

function releasePreviewUrl() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
}

async function openPreview(kind) {
  const doc = await makeDoc(kind);
  if (!doc) return;
  previewKind = kind;
  releasePreviewUrl();
  previewUrl = doc.output('bloburl');

  $('previewTitle').textContent = `${DOCS[kind].title} Preview`;
  $('previewFrame').src = previewUrl;
  $('previewOpen').href = previewUrl;   // iOS Safari can't scroll PDFs inside an iframe, so offer a new tab
  $('previewModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closePreview() {
  $('previewModal').classList.add('hidden');
  $('previewFrame').src = 'about:blank';
  $('previewOpen').removeAttribute('href');
  releasePreviewUrl();
  document.body.style.overflow = '';
}

async function downloadDoc(kind) {
  const doc = await makeDoc(kind);
  if (!doc) return;
  const client = (val('clientName') || 'Client').replace(/[^a-z0-9]/gi, '_');
  doc.save(`BraxtonMediaCo_${DOCS[kind].title}_${client}.pdf`);
}

$('previewModal').addEventListener('click', e => { if (e.target === $('previewModal')) closePreview(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePreview(); });

/* =====================================================================
   INIT
   ===================================================================== */

buildStaticUi();
render();
