<?php
/**
 * Router / Front Controller for PHP's built-in web server.
 *
 * Start command:
 *   php -S localhost:3000 router.php
 */

declare(strict_types=1);

$pathname = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// Route all /api/* requests to api.php
if (str_starts_with($pathname, '/api/')) {
    require __DIR__ . '/api.php';
    return true;
}

// Serve static files from public/ safely (blocks path traversal)
$publicDir = realpath(__DIR__ . '/public');
if ($publicDir === false) {
    http_response_code(500);
    echo 'public/ directory missing';
    return true;
}

$rel = $pathname === '/' ? '/index.html' : $pathname;
$candidate = realpath($publicDir . $rel);

if ($candidate === false || !str_starts_with($candidate, $publicDir . DIRECTORY_SEPARATOR) || !is_file($candidate)) {
    http_response_code(404);
    echo 'Not found';
    return true;
}

$ext = strtolower(pathinfo($candidate, PATHINFO_EXTENSION));
$mimeTypes = [
    'html' => 'text/html; charset=utf-8',
    'css'  => 'text/css; charset=utf-8',
    'js'   => 'application/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'svg'  => 'image/svg+xml',
    'png'  => 'image/png',
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'webp' => 'image/webp',
    'ico'  => 'image/x-icon',
];

header('Content-Type: ' . ($mimeTypes[$ext] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($candidate));
readfile($candidate);
return true;
