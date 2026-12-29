<?php
namespace App\Helpers;

/**
 * Pembatas percobaan login berbasis berkas.
 *
 * Dipakai untuk memperlambat brute force NIP/NIK pada endpoint login.
 * Penghitung disimpan per kunci (mis. "asn:196605011992031001|ip:1.2.3.4")
 * di direktori sementara, bukan di database, agar tidak memerlukan migrasi
 * dan tidak menambah beban tulis pada tabel utama.
 *
 * Aturan bawaan: 5 percobaan gagal per 15 menit, blokir 15 menit.
 * Nilai dapat diubah lewat environment LOGIN_MAX_ATTEMPTS dan
 * LOGIN_WINDOW_SECONDS bila diperlukan.
 */
class RateLimiter {
    private const DEFAULT_MAX_ATTEMPTS = 5;
    private const DEFAULT_WINDOW_SECONDS = 900;

    private static function dir(): string {
        $dir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'bais-ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        return $dir;
    }

    private static function file(string $key): string {
        return self::dir() . DIRECTORY_SEPARATOR . hash('sha256', $key) . '.json';
    }

    private static function maxAttempts(): int {
        $v = getenv('LOGIN_MAX_ATTEMPTS');
        return ($v !== false && ctype_digit((string)$v) && (int)$v > 0) ? (int)$v : self::DEFAULT_MAX_ATTEMPTS;
    }

    private static function windowSeconds(): int {
        $v = getenv('LOGIN_WINDOW_SECONDS');
        return ($v !== false && ctype_digit((string)$v) && (int)$v > 0) ? (int)$v : self::DEFAULT_WINDOW_SECONDS;
    }

    /**
     * Menyusun kunci pembatas dari beberapa bagian (mis. jenis login, NIP, IP).
     */
    public static function key(array $bagian): string {
        return implode('|', array_map(function ($b) {
            return is_string($b) ? trim($b) : (string)$b;
        }, $bagian));
    }

    /**
     * Membaca status tanpa mengubah apa pun.
     * @return array{diblokir:bool,sisa_detik:int,percobaan:int}
     */
    public static function status(string $key): array {
        $data = self::baca($key);
        $sisa = $data['blokir_sampai'] - time();
        return [
            'diblokir' => $sisa > 0,
            'sisa_detik' => max(0, $sisa),
            'percobaan' => $data['percobaan'],
        ];
    }

    /**
     * Mencatat satu percobaan gagal. Setelah melewati batas, kunci diblokir
     * selama satu jendela waktu.
     * @return array{diblokir:bool,sisa_detik:int,percobaan:int}
     */
    public static function catatGagal(string $key): array {
        $data = self::baca($key);
        $data['percobaan']++;
        if ($data['percobaan'] >= self::maxAttempts()) {
            $data['blokir_sampai'] = time() + self::windowSeconds();
        }
        self::tulis($key, $data);
        return self::status($key);
    }

    /**
     * Menghapus penghitung setelah login berhasil.
     */
    public static function reset(string $key): void {
        @unlink(self::file($key));
    }

    /**
     * @return array{percobaan:int,blokir_sampai:int}
     */
    private static function baca(string $key): array {
        $file = self::file($key);
        $kosong = ['percobaan' => 0, 'blokir_sampai' => 0];
        if (!is_file($file)) {
            return $kosong;
        }
        $isi = @file_get_contents($file);
        $data = $isi ? json_decode($isi, true) : null;
        if (!is_array($data)) {
            return $kosong;
        }
        $percobaan = isset($data['percobaan']) ? (int)$data['percobaan'] : 0;
        $blokir = isset($data['blokir_sampai']) ? (int)$data['blokir_sampai'] : 0;

        // Jendela sudah lewat dan tidak sedang diblokir: mulai dari nol.
        if ($blokir <= time() && $blokir !== 0) {
            return $kosong;
        }
        if ($blokir === 0) {
            $umur = time() - (int)(@filemtime($file) ?: 0);
            if ($umur > self::windowSeconds()) {
                return $kosong;
            }
        }
        return ['percobaan' => $percobaan, 'blokir_sampai' => $blokir];
    }

    private static function tulis(string $key, array $data): void {
        $file = self::file($key);
        @file_put_contents($file, json_encode($data), LOCK_EX);
        @chmod($file, 0600);
    }
}
