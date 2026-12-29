<?php
namespace App\Helpers;

/**
 * Pengaturan CORS terpusat.
 *
 * Origin yang diizinkan dibaca dari environment (CORS_ALLOWED_ORIGINS, dipisah
 * koma) agar daftar untuk produksi/pengembangan tidak perlu ditulis di kode.
 * Bila variabel tidak diisi, dipakai daftar bawaan domain resmi aplikasi.
 *
 * Origin yang tidak terdaftar TIDAK menerima header Access-Control-Allow-Origin,
 * sehingga browser memblokir permintaan lintas-origin tersebut.
 */
class Cors {
    private const DEFAULT_ORIGINS = [
        'https://bais-pariaman.pariamankota.go.id',
        'https://lila.pariamankota.go.id',
    ];

    /**
     * Menentukan daftar origin yang diizinkan.
     * @return string[]
     */
    public static function allowedOrigins(): array {
        $raw = getenv('CORS_ALLOWED_ORIGINS');
        if ($raw === false || trim($raw) === '') {
            return self::DEFAULT_ORIGINS;
        }
        $daftar = array_map('trim', explode(',', $raw));
        $daftar = array_values(array_filter($daftar, function ($o) {
            return $o !== '';
        }));
        return $daftar ?: self::DEFAULT_ORIGINS;
    }

    /**
     * Mengirim header CORS hanya bila origin pemanggil terdaftar.
     * @return string|null Origin yang diizinkan, atau null bila ditolak/tanpa Origin.
     */
    public static function kirimHeader(): ?string {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $origin = is_string($origin) ? trim($origin) : '';

        // Permintaan tanpa header Origin (klien non-browser, curl, server-ke-server)
        // tidak memerlukan header CORS.
        if ($origin === '') {
            return null;
        }

        if (in_array($origin, self::allowedOrigins(), true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, Authorization');
            return $origin;
        }

        // Origin asing: sengaja tidak mengirim Access-Control-Allow-Origin.
        header('Vary: Origin');
        return null;
    }
}
