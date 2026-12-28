#!/usr/bin/env node
/**
 * Build lokal untuk pengujian di localhost.
 *
 * Menjalankan `npm run build` seperti biasa (source tidak diubah), lalu
 * mengarahkan URL API pada ARTEFAK HASIL BUILD (docs/) ke backend PHP lokal.
 *
 * PENTING:
 * - Hanya untuk pengujian lokal. Jangan commit docs/ hasil script ini.
 * - Kembalikan ke konfigurasi produksi dengan `npm run build`.
 *
 * Pemakaian:
 *   node scripts/build-local.js                       # default http://127.0.0.1:8081
 *   node scripts/build-local.js http://127.0.0.1:9000  # origin lain
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PRODUCTION_ORIGIN = 'https://lila.pariamankota.go.id/bais-pariaman';
const PRODUCTION_WORKER = 'https://absensi-kegiatan-asn-worker.bidpp-bkpsdm.workers.dev';
const localOrigin = (process.argv[2] || 'http://127.0.0.1:8081').replace(/\/+$/, '');

const projectRoot = path.join(__dirname, '..');
const targets = [
    'docs/pwa/js/app.min.js',
    'docs/admin/js/admin.min.js',
];

console.log('[1/2] Build frontend ke docs/ ...');
execSync('npm run build', { cwd: projectRoot, stdio: 'inherit' });

console.log(`[2/2] Mengarahkan artefak build ke backend lokal: ${localOrigin}`);
for (const rel of targets) {
    const file = path.join(projectRoot, rel);
    if (!fs.existsSync(file)) {
        console.log(`  - lewati (tidak ada): ${rel}`);
        continue;
    }
    let isi = fs.readFileSync(file, 'utf8');
    const sebelum = isi;
    isi = isi.split(PRODUCTION_ORIGIN).join(localOrigin);
    isi = isi.split(PRODUCTION_WORKER).join(localOrigin);
    fs.writeFileSync(file, isi);
    console.log(`  - ${rel}: ${sebelum === isi ? 'tidak berubah' : 'diarahkan ke lokal'}`);
}

console.log('\nSelesai. Sajikan docs/ (mis. node tests/server.js) lalu buka http://localhost:8080/pwa/');
console.log('Kembalikan ke produksi dengan: npm run build');
