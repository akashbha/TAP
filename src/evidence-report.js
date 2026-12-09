const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function downloadEvidenceReport(rows, batch) {
  const completed = rows.filter(row => row.finished).reverse();
  const learner = rows[0]?.learnerName || 'Learner';
  const attempts = completed.map(row => `<article>
    <h2>${escapeHtml(row.name)}</h2>
    <p>${escapeHtml(new Date(row.finished).toLocaleString())} · ${row.result.met ? 'Placement met' : 'Needs practice'} · ${row.hinted ? 'Hint used' : 'Unassisted'}</p>
    <p>${row.result.missed} required cells missed · ${row.result.extra} extra selections</p>
    <p><strong>Selected coordinates</strong> ${escapeHtml(row.marks.join(' · ') || 'None')}</p>
    <p><strong>Trainer feedback</strong> ${escapeHtml(row.feedback || 'Awaiting feedback')}</p>
    <p><strong>Next practice</strong> ${escapeHtml(row.coach.advice)} ${escapeHtml(row.coach.nextPart)}</p>
    ${row.delayedCheck ? '<p>Delayed check linked to baseline '+escapeHtml(row.delayedCheck.baseline_id)+'</p>' : ''}
  </article>`).join('');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <title>TAP learner evidence</title><style>
    body{font:16px/1.6 system-ui,sans-serif;color:#222;max-width:850px;margin:40px auto;padding:24px}
    h1{font-size:32px}h2{font-size:20px}article{border-top:1px solid #ccc;padding:16px 0;break-inside:avoid}
    p{overflow-wrap:anywhere}small{color:#555}@media print{body{margin:0;padding:0}}
    </style><h1>TAP learning evidence</h1><p>${escapeHtml(learner)} · Batch ${escapeHtml(batch)}</p>
    <small>Generated ${escapeHtml(new Date().toLocaleString())}. Use your browser's Print command to save a PDF.</small>
    <p>Results describe the simplified support-placement exercise.</p>${attempts || '<p>No completed attempts yet.</p>'}
    </html>`;
  const url = URL.createObjectURL(new Blob([html], {type:'text/html;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'TAP-learner-report.html';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

