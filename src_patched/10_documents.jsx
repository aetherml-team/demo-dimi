/* ============================================================
   ETERNUS — Documents · contracts / quotes / receipts generator
   Fill a few fields → a finished, branded document. No more Word.

   PATCHED (deploy build):
   - Editable client fields (name / venue / city / date / ref) that
     override the project's data on the document sheet.
   - URL prefill: open with ?view=documents&type=Contract&a=Anna&b=Ben
     &venue=...&city=...&date=...&ref=... to fill it remotely.
   - "Copy share link" rebuilds that URL from the current form.
   - "Download PDF" exports the rendered sheet (jsPDF + html2canvas,
     vendored locally) with a graceful print() fallback.
   ============================================================ */
const { useState: useSDoc } = React;

/* read overrides from the page URL (?a=..&b=..&couple=..&venue=..&type=..) */
function readDocURL() {
  let p;
  try { p = new URLSearchParams(window.location.search); } catch (e) { p = new URLSearchParams(); }
  const g = (k) => { const v = p.get(k); return (v == null || v === '') ? undefined : v; };
  let a = g('a'), b = g('b');
  const couple = g('couple') || g('name');
  if (!a && !b && couple) {
    const parts = couple.split(/\s*(?:&|\band\b|\+)\s*/i).map(s => s.trim()).filter(Boolean);
    a = parts[0]; b = parts[1];
  }
  return {
    type: g('type'), project: g('project') || g('fid'), template: g('template') || g('tpl'),
    a, b, venue: g('venue'), city: g('city'), date: g('date'), ref: g('ref'),
  };
}

/* one-click PDF export of the ivory sheet; falls back to print dialog */
async function downloadDocPDF(filename) {
  const el = document.getElementById('eternus-doc-sheet');
  if (!el) return;
  const jspdf = window.jspdf || (window.jsPDF ? { jsPDF: window.jsPDF } : null);
  if (window.html2canvas && jspdf && jspdf.jsPDF) {
    try {
      const ivory = '#F3EFE7';
      const canvas = await window.html2canvas(el, { scale: 2, backgroundColor: ivory, useCORS: true, logging: false });
      const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const iw = pw;
      const ih = canvas.height * (pw / canvas.width);
      const fillPage = () => {
        pdf.setFillColor(243, 239, 231);
        pdf.rect(0, 0, pw, ph, 'F');
      };
      if (ih <= ph + 1) {
        const minH = Math.ceil(canvas.width * (ph / pw));
        const page = document.createElement('canvas');
        page.width = canvas.width;
        page.height = Math.max(canvas.height, minH);
        const ctx = page.getContext('2d');
        ctx.fillStyle = ivory;
        ctx.fillRect(0, 0, page.width, page.height);
        ctx.drawImage(canvas, 0, 0);
        fillPage();
        pdf.addImage(page.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, iw, ph);
      } else {
        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        let pos = 0, remaining = ih;
        while (remaining > 0) {
          fillPage();
          pdf.addImage(imgData, 'JPEG', 0, pos, iw, ih);
          remaining -= ph;
          if (remaining > 0) { pdf.addPage(); pos -= ph; }
        }
      }
      pdf.save(filename);
      return;
    } catch (e) {
      console.error('PDF export failed, falling back to print', e);
    }
  }
  window.print();
}

function Documents({ films, onOpen }) {
  const E = window.E;
  const URLP = React.useMemo(readDocURL, []);
  const validType = (v) => (['Contract', 'Quote', 'Receipt'].indexOf(v) >= 0 ? v : null);

  const [type, setType] = useSDoc(() => validType(URLP.type) || 'Contract');
  const [fid, setFid] = useSDoc(() => (films.find(x => x.id === URLP.project) ? URLP.project : films[0].id));
  const [tpl, setTpl] = useSDoc(() => URLP.template || 'Eternus Standard');
  const [ov, setOv] = useSDoc(() => ({
    a: URLP.a || '', b: URLP.b || '', venue: URLP.venue || '',
    city: URLP.city || '', date: URLP.date || '', ref: URLP.ref || '',
  }));
  const [copied, setCopied] = useSDoc(false);
  const setOvK = (k, v) => setOv(o => ({ ...o, [k]: v }));

  const f = films.find(x => x.id === fid) || films[0];
  const tplOpts = E.DOC_TEMPLATES.filter(d => d.for === type);
  // keep template valid for the selected type
  const tplName = tplOpts.find(d => d.name === tpl) ? tpl : (tplOpts[0] && tplOpts[0].name);

  // only non-empty overrides are applied to the sheet
  const ovClean = {};
  ['a', 'b', 'venue', 'city', 'date', 'ref'].forEach(k => { if (ov[k] && ov[k].trim()) ovClean[k] = ov[k].trim(); });

  const shareLink = () => {
    const p = new URLSearchParams();
    p.set('view', 'documents');
    p.set('type', type);
    if (tplName) p.set('template', tplName);
    if (fid) p.set('project', fid);
    Object.keys(ovClean).forEach(k => p.set(k, ovClean[k]));
    const url = window.location.origin + window.location.pathname + '?' + p.toString();
    const done = () => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(done);
    } else {
      try { window.prompt('Share link', url); } catch (e) {}
      done();
    }
  };

  const onDownload = () => {
    const a = ovClean.a || f.a, b = ovClean.b || f.b;
    const who = (a + (b ? ' & ' + b : '')) || f.couple;
    const fn = ('Eternus-' + type + '-' + who).replace(/[^\w\- &]/g, '').replace(/\s+/g, '-') + '.pdf';
    downloadDocPDF(fn);
  };

  return (
    <div className="screen screen--wide fade">
      <div className="screen-head">
        <div><div className="eyebrow">Generate from a project · branded, signed, sent</div><h1>Documents</h1></div>
        <div className="screen-head__spacer" />
        <span className="pill"><Ico name="sparkle" size={13} /> Stop editing Word</span>
      </div>

      <div className="grid" style={{ gridTemplateColumns: '340px 1fr', alignItems: 'start', marginBottom: 40 }}>
        {/* ---- builder (light form) ---- */}
        <Panel title="Build a document">
          <div className="field" style={{ marginBottom: 22 }}>
            <label className="sku" style={{ display: 'block', marginBottom: 10 }}>Type</label>
            <Seg value={type} onChange={(v) => setType(v)} options={[{ v: 'Contract', label: 'Contract' }, { v: 'Quote', label: 'Quote' }, { v: 'Receipt', label: 'Receipt' }]} />
          </div>

          <div className="field" style={{ marginBottom: 22 }}>
            <label className="sku" style={{ display: 'block', marginBottom: 10 }}>Source project</label>
            <DocSelect value={fid} onChange={setFid} options={films.map(x => ({ v: x.id, label: x.couple + ' · ' + x.city }))} />
            <div className="row__meta" style={{ marginTop: 10 }}>Auto-fills couple, date, venue, package, price &amp; schedule.</div>
          </div>

          <div className="field">
            <label className="sku" style={{ display: 'block', marginBottom: 10 }}>Template</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tplOpts.map(d => (
                <button key={d.key} onClick={() => setTpl(d.name)} style={{ textAlign: 'left', padding: '12px 14px', border: '1px solid ' + (tplName === d.name ? 'var(--beige)' : 'var(--line)'), background: tplName === d.name ? 'rgba(200,184,160,.05)' : 'transparent' }}>
                  <div style={{ fontSize: 13.5 }}>{d.name}</div>
                  <div className="row__meta" style={{ marginTop: 3 }}>{d.lines}</div>
                </button>
              ))}
            </div>
          </div>

          {/* ---- editable client overrides (also driven by URL params) ---- */}
          <div className="divider" style={{ margin: '24px 0' }} />
          <label className="sku" style={{ display: 'block', marginBottom: 13 }}>Client details · override</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 16px' }}>
            <DocInput label="Name (one)" value={ov.a} onChange={(v) => setOvK('a', v)} placeholder={f.a} />
            <DocInput label="Name (two)" value={ov.b} onChange={(v) => setOvK('b', v)} placeholder={f.b} />
            <DocInput label="Venue" value={ov.venue} onChange={(v) => setOvK('venue', v)} placeholder={f.venue} />
            <DocInput label="City" value={ov.city} onChange={(v) => setOvK('city', v)} placeholder={f.city} />
            <DocInput label="Date" value={ov.date} onChange={(v) => setOvK('date', v)} placeholder={f.shootLong} />
            <DocInput label="Reference" value={ov.ref} onChange={(v) => setOvK('ref', v)} placeholder={(f.id || '').toUpperCase()} />
          </div>
          <div className="row__meta" style={{ marginTop: 12 }}>Leave blank to use the project's data. Use <span style={{ color: 'var(--beige)' }}>Copy share link</span> to fill these remotely via the URL.</div>

          <div className="divider" style={{ margin: '24px 0' }} />
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn--ghost btn--sm" style={{ flex: 1 }}>Save draft</button>
            <button className="btn btn--solid btn--sm" style={{ flex: 1 }}><Ico name="arrow" size={13} /> {type === 'Receipt' ? 'Issue' : 'Send'}</button>
          </div>
        </Panel>

        {/* ---- live preview + actions ---- */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <button className="btn btn--ghost btn--sm" onClick={shareLink}>{copied ? 'Link copied' : 'Copy share link'}</button>
            <div style={{ flex: 1 }} />
            <button className="btn btn--ghost btn--sm" onClick={() => window.print()}>Print</button>
            <button className="btn btn--solid btn--sm" onClick={onDownload}><Ico name="arrow" size={13} /> Download PDF</button>
          </div>
          <DocSheet type={type} f={f} tpl={tplName} ov={ovClean} />
        </div>
      </div>

      {/* ---- recent documents ---- */}
      <div className="eyebrow" style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--line)' }}>Recent documents</div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th style={{ width: '28%' }}>Document</th><th>Type</th><th>Template</th><th>Created</th><th className="num">Value</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {E.documents.map(d => (
              <tr key={d.id} style={{ cursor: 'pointer' }} onClick={() => d.film && onOpen(d.film.id)}>
                <td className="name-cell">
                  <div className="plist__thumb" style={{ width: 40, height: 26, flex: '0 0 40px' }}><Atmo tone={d.film ? d.film.tone : E.tones.smoke} /></div>
                  <div><div>{d.couple}</div><div className="row__meta">{d.city}{d.milestone ? ' · ' + d.milestone : ''}</div></div>
                </td>
                <td>{d.type}</td>
                <td className="muted">{d.template}</td>
                <td className="muted">{d.createdShort}</td>
                <td className="num amt">{d.value ? E.money(d.value) : '—'}</td>
                <td><Badge status={d.status} /></td>
                <td style={{ textAlign: 'right' }}><button className="btn btn--ghost btn--sm">Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* styled native select (bottom-border, editorial) */
function DocSelect({ value, onChange, options }) {
  return (
    <div style={{ position: 'relative' }}>
      <select value={value} onChange={e => onChange(e.target.value)}
        style={{ width: '100%', appearance: 'none', background: 'transparent', color: 'var(--ivory)', border: 'none', borderBottom: '1px solid var(--line-strong)', padding: '9px 24px 9px 2px', fontFamily: 'var(--font-fn)', fontSize: 14, cursor: 'pointer' }}>
        {options.map(o => <option key={o.v} value={o.v} style={{ background: 'var(--soft-black)' }}>{o.label}</option>)}
      </select>
      <span style={{ position: 'absolute', right: 4, top: 12, pointerEvents: 'none', color: 'var(--muted)' }}><Ico name="chevDown" size={14} /></span>
    </div>
  );
}

/* editorial bottom-border text input */
function DocInput({ label, value, onChange, placeholder }) {
  return (
    <div>
      <label className="sku" style={{ display: 'block', marginBottom: 6, fontSize: 9 }}>{label}</label>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder || ''}
        style={{ width: '100%', background: 'transparent', color: 'var(--ivory)', border: 'none', borderBottom: '1px solid var(--line-strong)', padding: '7px 2px', fontFamily: 'var(--font-fn)', fontSize: 13.5, outline: 'none' }} />
    </div>
  );
}

/* ---------------- BRANDED DOCUMENT SHEET (ivory paper) ---------------- */
function DocSheet({ type, f, tpl, ov = {} }) {
  const E = window.E;
  const today = E.fmtDate(E.NOW);
  const lineRev = 'rgba(17,16,14,0.14)';
  const label = { Contract: 'Service agreement', Quote: 'Estimate', Receipt: 'Payment receipt' }[type];
  const short = tpl === 'Short-form';
  const nextPaid = f.payments.sched.find(s => s.status === 'Paid') || f.payments.sched[0];

  // overrides win over the project's data
  const aName = ov.a || f.a;
  const bName = ('b' in ov) ? (ov.b || '') : f.b;
  const coupleName = (ov.a || ov.b) ? [aName, bName].filter(Boolean).join(' & ') : f.couple;
  const venue = ov.venue || f.venue;
  const city = ov.city || f.city;
  const dateLong = ov.date || f.shootLong;
  const refDisplay = ov.ref ? ov.ref : (f.id.toUpperCase() + '-' + type[0] + (short ? 'S' : ''));

  const sheet = {
    background: 'var(--editorial-ivory)', color: 'var(--carbon)', padding: '52px 58px',
    fontFamily: 'var(--font-fn)', minHeight: 600, position: 'relative',
  };
  const H = { fontFamily: 'var(--font-ed)', fontWeight: 300 };
  const eyebrow = { fontSize: 10, letterSpacing: '.32em', textTransform: 'uppercase', color: '#5B554D', fontWeight: 500 };
  const kvRow = { display: 'flex', justifyContent: 'space-between', padding: '11px 0', borderBottom: '1px solid ' + lineRev, fontSize: 13 };

  return (
    <div style={{ border: '1px solid var(--line)' }}>
      <div id="eternus-doc-sheet" style={sheet}>
        {/* letterhead */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 44 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 30, height: 30, border: '1px solid var(--carbon)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ ...H, fontSize: 16 }}>Ē</span>
            </div>
            <div style={{ ...H, fontSize: 22, letterSpacing: '.30em', textTransform: 'uppercase' }}>Eternus</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={eyebrow}>{label}</div>
            <div style={{ fontSize: 11, color: '#5B554D', marginTop: 6 }}>{today}</div>
            <div style={{ fontSize: 11, color: '#5B554D' }}>Ref · {refDisplay}</div>
          </div>
        </div>

        {/* title */}
        <div style={{ marginBottom: 36 }}>
          <div style={eyebrow}>{type === 'Quote' ? 'Prepared for' : type === 'Receipt' ? 'Received from' : 'Between Eternus and'}</div>
          <h2 style={{ ...H, fontSize: 40, margin: '10px 0 0', lineHeight: 1 }}>{aName}{bName ? <React.Fragment> <span style={{ fontStyle: 'italic', color: '#6E4A32' }}>&amp;</span> {bName}</React.Fragment> : null}</h2>
          <div style={{ fontSize: 13, color: '#5B554D', marginTop: 10 }}>{venue}, {city} · {dateLong}</div>
        </div>

        {type === 'Receipt' ? (
          <div>
            <div style={{ ...eyebrow, marginBottom: 8 }}>Payment received</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 24 }}>
              <span style={{ ...H, fontSize: 46 }}>{E.money(nextPaid.amount)}</span>
              <span style={{ fontSize: 13, color: '#5B554D' }}>{nextPaid.label}</span>
            </div>
            <div style={kvRow}><span style={{ color: '#5B554D' }}>Paid on</span><span>{nextPaid.dueShort}</span></div>
            <div style={kvRow}><span style={{ color: '#5B554D' }}>Method</span><span>Bank transfer</span></div>
            <div style={kvRow}><span style={{ color: '#5B554D' }}>Contract total</span><span>{E.money(f.value)}</span></div>
            <div style={{ ...kvRow, borderBottom: 'none' }}><span style={{ color: '#5B554D' }}>Balance remaining</span><span>{E.money(f.payments.balance)}</span></div>
          </div>
        ) : (
          <div>
            {/* line items */}
            <div style={{ ...eyebrow, marginBottom: 8 }}>{type === 'Quote' ? 'Estimate' : 'The engagement'}</div>
            <div style={{ ...kvRow, fontSize: 14 }}><span>{f.pkg.name} package <span style={{ color: '#5B554D', fontSize: 12 }}>· {f.pkg.coverage}</span></span><span>{E.money(f.pkg.price)}</span></div>
            {f.addons.map((a, i) => <div key={i} style={kvRow}><span style={{ color: '#3A2518' }}>{a.label}</span><span>{E.money(a.price)}</span></div>)}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0', borderTop: '1px solid var(--carbon)', marginTop: 2 }}>
              <span style={{ ...eyebrow, alignSelf: 'center' }}>Total</span>
              <span style={{ ...H, fontSize: 26, color: '#6E4A32' }}>{E.money(f.value)}</span>
            </div>

            {/* payment schedule (contract) */}
            {type === 'Contract' && (
              <div style={{ marginTop: 30 }}>
                <div style={{ ...eyebrow, marginBottom: 8 }}>Payment schedule</div>
                {f.payments.sched.map((s, i) => (
                  <div key={i} style={kvRow}><span style={{ color: '#3A2518' }}>{s.label} <span style={{ color: '#5B554D', fontSize: 12 }}>· due {s.dueShort}</span></span><span>{E.money(s.amount)}</span></div>
                ))}
              </div>
            )}

            {type === 'Quote' && <p style={{ fontSize: 12, color: '#5B554D', marginTop: 24, lineHeight: 1.7 }}>This estimate is valid for 30 days. Acceptance converts it to a service agreement. A 35% retainer reserves your date.</p>}

            {/* clauses for full contract */}
            {type === 'Contract' && !short && (
              <p style={{ fontSize: 11.5, color: '#5B554D', marginTop: 26, lineHeight: 1.8 }}>
                Coverage, deliverables, cancellation terms, and usage rights are governed by the Eternus standard terms. Final films are delivered within {f.delivery.turnaround} of the event. The studio retains the right to use excerpts in its portfolio.
              </p>
            )}
          </div>
        )}

        {/* signature block */}
        {type !== 'Receipt' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, marginTop: 52 }}>
            {[['The couple', coupleName], ['Eternus', 'Camila Reyes · Founder']].map(([role, name], i) => (
              <div key={i}>
                <div style={{ borderBottom: '1px solid var(--carbon)', height: 38 }} />
                <div style={{ ...eyebrow, marginTop: 8 }}>{role}</div>
                <div style={{ fontSize: 12, color: '#5B554D', marginTop: 3 }}>{name}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ ...eyebrow, textAlign: 'center', marginTop: 48, color: '#8A8275', fontSize: 9 }}>Eternus · Wedding films · eternus.film · Lake Como · Ciudad de México</div>
      </div>
    </div>
  );
}

Object.assign(window, { Documents, DocSheet, DocSelect, DocInput });
