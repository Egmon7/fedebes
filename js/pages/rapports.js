(function () {
  const { moneyFc, moneyUsd, formatDate, formatOpMoney, escapeHtml } = AppCommon;
  let period = 'today';

  const label = () =>
    period === 'today'
      ? 'Rapport journalier'
      : period === 'week'
        ? 'Rapport hebdomadaire'
        : 'Rapport mensuel';

  function formatReportDateTime() {
    return new Date().toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function logo() {
    const img = document.getElementById('rapport-logo');
    img.src = typeof FEDEBES_LOGO_DATA === 'string' ? FEDEBES_LOGO_DATA : 'images/logo.png';
  }

  function render() {
    const r = Caisse.report(period);
    const settings = Caisse.getSettings();
    const ops = [...r.ops].reverse();
    const set = (id, v) => {
      document.getElementById(id).textContent = v;
    };

    set('rapport-company', settings.company || 'FEDEBES');
    set('rapport-cash-name', settings.cashName ? `Caisse : ${settings.cashName}` : '');
    set('rapport-title', label());
    set('rapport-date', formatReportDateTime());

    [
      ['rapport-nb-entrees', r.entryCountFc],
      ['rapport-nb-entrees-usd', r.entryCountUsd],
      ['rapport-nb-sorties', r.exitCountFc],
      ['rapport-nb-sorties-usd', r.exitCountUsd],
      ['rapport-total-in', moneyFc(r.totalIn)],
      ['rapport-total-in-usd', moneyUsd(r.totalInUsd)],
      ['rapport-total-out', moneyFc(r.totalOut)],
      ['rapport-total-out-usd', moneyUsd(r.totalOutUsd)],
      ['rapport-solde', moneyFc(r.balance)],
      ['rapport-solde-usd', moneyUsd(r.balanceUsd)],
    ].forEach(([id, v]) => set(id, v));

    document.getElementById('rapport-ops-empty').classList.toggle('hidden', !!ops.length);
    document.getElementById('rapport-ops-body').innerHTML = ops
      .map((op) => {
        const inc = op.type === 'entree';
        const a = formatOpMoney(op).main;
        return `<tr><td>${formatDate(op.date)}</td><td>${escapeHtml(op.time)}</td><td>${inc ? 'Entrée' : 'Sortie'}</td><td>${escapeHtml(op.category)}</td><td>${escapeHtml(op.person)}</td><td>${escapeHtml(op.label)}</td><td>${op.currency === 'USD' ? 'USD' : 'FC'}</td><td class="num">${inc ? a : '—'}</td><td class="num">${!inc ? a : '—'}</td></tr>`;
      })
      .join('');
    logo();
  }

  function printStyles() {
    return `
      @page { size: A4; margin: 1.5cm; }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: #fff;
        color: #000;
        font-family: Inter, Arial, Helvetica, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .rapport-doc-header {
        border-bottom: 1px solid #333;
        margin-bottom: 1rem;
        padding-bottom: 1rem;
      }
      .rapport-brand { text-align: center; }
      #rapport-company {
        margin: 0;
        text-align: center;
        font-size: 26pt;
        font-weight: 800;
        line-height: 1.1;
      }
      .rapport-logo {
        display: block;
        height: 85px;
        width: auto;
        max-width: 220px;
        margin: 14px auto 8px;
      }
      #rapport-cash-name {
        margin: 0;
        text-align: center;
        font-size: 11pt;
        color: #555;
      }
      .rapport-title-row {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        margin: 1.25rem 0 1.5rem;
      }
      #rapport-title {
        margin: 0;
        text-align: center;
        font-size: 16pt;
        font-weight: 700;
      }
      #rapport-date {
        margin: 0;
        text-align: right;
        font-size: 10pt;
      }
      .rapport-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11pt;
        border: 1px solid #333;
      }
      .rapport-table th,
      .rapport-table td {
        border: 1px solid #333;
        padding: 6px 8px;
      }
      .rapport-table thead { background: #f3f4f6; }
      .rapport-table th {
        text-align: left;
        font-size: 9pt;
        text-transform: uppercase;
      }
      .rapport-table .num,
      .rapport-table th.text-right { text-align: right; white-space: nowrap; }
      .rapport-ops-detail { display: none !important; }
      .table-wrap { overflow: visible; }
    `;
  }

  function printReport() {
    render();
    const source = document.getElementById('rapport-content');
    if (!source) return;

    const clone = source.cloneNode(true);
    clone.querySelectorAll('.rapport-ops-detail, .no-print').forEach((el) => el.remove());

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title></title>
  <style>${printStyles()}</style>
</head>
<body>${clone.outerHTML}</body>
</html>`;

    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);

    const win = frame.contentWindow;
    const doc = frame.contentDocument || win.document;
    doc.open();
    doc.write(html);
    doc.close();

    const cleanup = () => {
      frame.remove();
    };

    const trigger = () => {
      try {
        win.focus();
        win.print();
      } finally {
        setTimeout(cleanup, 1000);
      }
    };

    // laisser le logo base64 se peindre
    setTimeout(trigger, 300);
  }

  document.querySelectorAll('[data-report]').forEach((b) =>
    b.addEventListener('click', () => {
      period = b.dataset.report;
      document.querySelectorAll('[data-report]').forEach((x) => {
        x.className =
          'report-btn w-full sm:w-auto px-4 py-2.5 text-sm font-medium rounded-xl ' +
          (x === b ? 'bg-btn text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200');
      });
      render();
    })
  );

  document.getElementById('btn-print-report').addEventListener('click', printReport);

  render();
})();
