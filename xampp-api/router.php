<?php
// Router for `php -S 127.0.0.1:8001 xampp-api/router.php` used with Vite's /api proxy.
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$candidate = __DIR__ . $path;
if ($path !== '/api' && str_starts_with($path, '/api/') && is_file($candidate)) return false;
require __DIR__ . '/index.php';
