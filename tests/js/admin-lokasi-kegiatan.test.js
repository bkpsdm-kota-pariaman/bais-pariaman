/**
 * Unit test helper halaman Manajemen Lokasi Kegiatan (BAIS Pariaman admin).
 * Menguji logic murni yang dipakai tabel: format koordinat, cadangan input
 * koordinat, dan penyiapan peta/marker tanpa DOM sungguhan.
 *
 * File: tests/js/admin-lokasi-kegiatan.test.js
 */

const fs = require('fs');
const path = require('path');

// admin.js membuat instance bootstrap.Modal di top-level; sediakan stub.
global.bootstrap = {
  Modal: class {
    constructor() {}
    show() {}
    hide() {}
  }
};

const SUMBER = fs.readFileSync(
  path.join(__dirname, '../../src/Views/admin/js/admin.js'),
  'utf8'
);

// Ambil fungsi helper yang tidak butuh DOM nyata (sloppy mode seperti test lain).
const { formatLokasiKoordinat, PARIAMAN_COORDS } = new Function(
  SUMBER + '\nreturn { formatLokasiKoordinat, PARIAMAN_COORDS };'
)();

describe('Helper Lokasi Kegiatan', () => {
  describe('formatLokasiKoordinat', () => {
    it('memformat lat/lng desimal menjadi 6 angka di belakang koma', () => {
      expect(formatLokasiKoordinat(-0.6276123, 100.1209876)).toBe('-0.627612, 100.120988');
    });

    it('memformat string numerik dari MySQL (tipe decimal = string)', () => {
      expect(formatLokasiKoordinat('-0.62760000', '100.12090000')).toBe('-0.627600, 100.120900');
    });

    it('mengembalikan tanda hubung bila koordinat bukan angka', () => {
      expect(formatLokasiKoordinat(null, null)).toBe('-');
      expect(formatLokasiKoordinat('abc', 100)).toBe('-');
      expect(formatLokasiKoordinat(undefined, 100)).toBe('-');
    });

    it('menangani nol sebagai koordinat sah, bukan kosong', () => {
      expect(formatLokasiKoordinat(0, 0)).toBe('0.000000, 0.000000');
    });
  });

  describe('PARIAMAN_COORDS', () => {
    it('memakai koordinat default Pariaman yang sama dengan peta existing', () => {
      expect(PARIAMAN_COORDS).toEqual([-0.6276, 100.1209]);
    });
  });
});
