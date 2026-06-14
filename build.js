/* ============================================================
   Eternus — build: unbundle the self-contained artifact into a
   clean, Vercel-deployable static site under ./public

   - Extracts image + font assets to public/assets/<uuid>.<ext>
   - Precompiles the in-page JSX with the bundled Babel (drops the
     3MB runtime Babel; ships plain JS)
   - Copies React + ReactDOM as local vendor files
   - Rewrites the page template: asset UUIDs -> /assets paths,
     <script type=text/babel src=uuid> -> compiled /js files
   - Applies two source patches:
       * script_10 (Documents) -> src_patched/10_documents.jsx
       * script_12 (App) -> initial `view` reads ?view= from the URL
   ============================================================ */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const SRC_HTML = path.join(ROOT, 'Eternus_demo.html');
const OUT = path.join(ROOT, 'public');
const PATCH_DIR = path.join(ROOT, 'src_patched');

const BABEL_UUID = '3b583df8-f1b5-49eb-8055-dacfb1513dcd'; // babel-standalone in the bundle

const MIME_EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'image/svg+xml': 'svg', 'font/woff2': 'woff2', 'font/woff': 'woff',
  'application/javascript': 'js', 'text/javascript': 'js', 'text/jsx': 'js',
};

function rmrf(p) { if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }
function ensure(p) { fs.mkdirSync(p, { recursive: true }); }

// ---- read + parse the bundle -------------------------------------------------
const html = fs.readFileSync(SRC_HTML, 'utf8');
const grab = (tag) => {
  const m = html.match(new RegExp('<script type="__bundler/' + tag + '">\\s*([\\s\\S]*?)\\s*</script>'));
  if (!m) throw new Error('missing bundle section: ' + tag);
  return JSON.parse(m[1]);
};
const manifest = grab('manifest');
const extResources = grab('ext_resources');
let template = grab('template');

// ---- fresh output dir --------------------------------------------------------
rmrf(OUT);
ensure(path.join(OUT, 'assets'));
ensure(path.join(OUT, 'js', 'app'));
ensure(path.join(OUT, 'js', 'vendor'));
ensure(path.join(OUT, 'vendor'));

function decode(uuid) {
  const e = manifest[uuid];
  if (!e) return null;
  let buf = Buffer.from(e.data, 'base64');
  if (e.compressed) { try { buf = zlib.gunzipSync(buf); } catch (err) {} }
  return { buf, mime: e.mime };
}

// ---- load babel-standalone straight from the bundle (no scratch dir needed) --
const Babel = (() => {
  const src = decode(BABEL_UUID);
  if (!src) throw new Error('babel-standalone not found in bundle');
  const Module = require('module');
  const m = new Module('babel-standalone.js');
  m._compile(src.buf.toString('utf8'), 'babel-standalone.js');
  return m.exports;
})();

// ---- 1) write image + font assets, build uuid -> web path map ----------------
const uuidPath = {}; // uuid -> assets/<uuid>.<ext>
let assetCount = 0;
for (const [uuid, e] of Object.entries(manifest)) {
  if (!/^image\/|^font\//.test(e.mime)) continue;
  const { buf, mime } = decode(uuid);
  const ext = MIME_EXT[mime] || 'bin';
  const file = uuid + '.' + ext;
  fs.writeFileSync(path.join(OUT, 'assets', file), buf);
  uuidPath[uuid] = 'assets/' + file;
  assetCount++;
}

// ---- 2) the script load order (from the original template) -------------------
// vendor: React, ReactDOM, (Babel — dropped); then data(00); then app 01..12
const VENDOR = {
  react: 'aa7ed39d-93fd-40a0-8612-baa07efb2f7d',
  reactDom: 'f9050aaf-13da-41dc-9e2f-c6995600c93a',
  // babel '3b583df8-...' intentionally omitted — JSX is precompiled
};
const APP_SCRIPTS = [
  '9bba2d3b-0b16-4f3a-93dd-db906523af55', // 00 data (window.E)
  '3a74542e-6a08-4bc6-8b1b-aada88a6aeda', // 01 tweaks panel
  '07a1c1e5-ae69-4491-babb-aea4ebcc8984', // 02 primitives
  '8ffe1c69-a4c4-4133-83cc-9bfa2b831e41', // 03 charts
  '4c984c49-9c06-436f-8d7e-868cc31bf105', // 04 films/dashboard
  'a4c9abec-feef-457b-a313-d3870385189a', // 05 dashboards
  'ac058945-750b-4aac-b992-77b3d0dac3b6', // 06 my work
  'df9fcb95-5a78-499a-a639-32927528f6f5', // 07 finance/team/media
  '23621956-da53-4036-8e9e-324d53692cd8', // 08 leads
  '14555590-a100-488c-ae06-574d8d5f2fb3', // 09 profitability
  '6dfd7965-3c5d-4ba3-9856-ea7835849fa3', // 10 documents (PATCHED)
  'f7a0c472-b5ee-4a69-8e00-ddba3da43993', // 11 project detail
  '910d5bb5-8a83-439f-bdf0-69ad2585ac58', // 12 app shell + root render (PATCHED)
];
const DOCS_UUID = '6dfd7965-3c5d-4ba3-9856-ea7835849fa3';
const APP_UUID = '910d5bb5-8a83-439f-bdf0-69ad2585ac58';

// ---- 3) vendor React / ReactDOM + PDF libs ----------------------------------
fs.writeFileSync(path.join(OUT, 'js', 'vendor', 'react.js'), decode(VENDOR.react).buf);
fs.writeFileSync(path.join(OUT, 'js', 'vendor', 'react-dom.js'), decode(VENDOR.reactDom).buf);
// jsPDF + html2canvas (vendored locally so the deploy is self-contained)
for (const lib of ['jspdf.umd.min.js', 'html2canvas.min.js']) {
  const from = path.join(ROOT, 'vendor_src', lib);
  if (!fs.existsSync(from)) throw new Error('missing vendor lib: vendor_src/' + lib);
  fs.copyFileSync(from, path.join(OUT, 'vendor', lib));
}

// ---- 4) compile each app script ---------------------------------------------
function patchAppSource(uuid, code) {
  if (uuid === DOCS_UUID) {
    return fs.readFileSync(path.join(PATCH_DIR, '10_documents.jsx'), 'utf8');
  }
  if (uuid === APP_UUID) {
    // initial view honours ?view=<screen>
    const needle = "const [view, setView] = useS('overview');";
    const replacement =
      "const [view, setView] = useS(() => {\n" +
      "    try {\n" +
      "      const v = new URLSearchParams(window.location.search).get('view');\n" +
      "      const ok = ['overview','dashboards','tasks','leads','projects','pipeline','finance','profitability','documents','team','media','schedule'];\n" +
      "      return ok.indexOf(v) >= 0 ? v : 'overview';\n" +
      "    } catch (e) { return 'overview'; }\n" +
      "  });";
    if (!code.includes(needle)) throw new Error('script_12 view-init anchor not found — patch needs updating');
    return code.replace(needle, replacement);
  }
  return code;
}

const appFiles = [];
APP_SCRIPTS.forEach((uuid, i) => {
  const d = decode(uuid);
  let code = d.buf.toString('utf8');
  code = patchAppSource(uuid, code);
  const out = Babel.transform(code, { presets: ['react'], compact: false }).code;
  const name = String(i).padStart(2, '0') + '.js';
  fs.writeFileSync(path.join(OUT, 'js', 'app', name), out);
  appFiles.push('js/app/' + name);
});

// ---- 5) rewrite the template -------------------------------------------------
// (a) point every asset UUID reference at its /assets path
for (const [uuid, webPath] of Object.entries(uuidPath)) {
  template = template.split(uuid).join(webPath);
}
// (b) drop integrity/crossorigin (local files, no SRI)
template = template.replace(/\s+integrity="[^"]*"/gi, '').replace(/\s+crossorigin="[^"]*"/gi, '');

// (c) replace the whole original script block with our clean set:
//     from the first <script> after <div id="root"> through </body>
const rootIdx = template.indexOf('<div id="root">');
const firstScript = template.indexOf('<script', rootIdx);
const bodyEnd = template.lastIndexOf('</body>');
if (rootIdx < 0 || firstScript < 0 || bodyEnd < 0) throw new Error('template anchors not found');
const beforeScripts = template.slice(0, firstScript);
const afterScripts = template.slice(bodyEnd);

// the app resolves hero photos through window.__resources['hero'+n]
// (originally provided by the runtime bundler). Rebuild that id->path map.
const resourceMap = {};
for (const entry of extResources) {
  if (uuidPath[entry.uuid]) resourceMap[entry.id] = uuidPath[entry.uuid];
}
const resourcesTag = '<script>window.__resources = ' + JSON.stringify(resourceMap) + ';</script>';

const scriptTags = [
  resourcesTag,
  '<script src="js/vendor/react.js"></script>',
  '<script src="js/vendor/react-dom.js"></script>',
  '<script src="vendor/html2canvas.min.js"></script>',
  '<script src="vendor/jspdf.umd.min.js"></script>',
  ...appFiles.map(f => '<script src="' + f + '"></script>'),
].join('\n');

// print stylesheet so the "Print" fallback isolates the document sheet
const printCss =
  '<style>\n' +
  '@media print {\n' +
  '  body * { visibility: hidden !important; }\n' +
  '  #eternus-doc-sheet, #eternus-doc-sheet * { visibility: visible !important; }\n' +
  '  #eternus-doc-sheet { position: absolute !important; left: 0; top: 0; width: 100%; box-shadow: none !important; }\n' +
  '  .rail, .topbar, .subnav { display: none !important; }\n' +
  '}\n' +
  '</style>\n';

let outHtml = beforeScripts + scriptTags + '\n' + afterScripts;
outHtml = outHtml.replace(/<\/head>/i, printCss + '</head>');

fs.writeFileSync(path.join(OUT, 'index.html'), outHtml);

// ---- report ------------------------------------------------------------------
console.log('Build complete -> public/');
console.log('  assets written : ' + assetCount + ' (images + fonts)');
console.log('  app scripts    : ' + appFiles.length + ' compiled');
console.log('  index.html     : ' + (outHtml.length / 1024).toFixed(0) + ' KB');
