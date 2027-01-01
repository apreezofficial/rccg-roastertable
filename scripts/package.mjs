// Gathers what a PHP host needs: dist/public_html (the website) and dist/roster-app (private files).
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/roster-app', { recursive: true });
cpSync('out', 'dist/public_html', { recursive: true });
cpSync('backend/public', 'dist/public_html/api', { recursive: true });
for (const part of ['src', 'seed', 'bin', 'config.example.php']) cpSync(`backend/${part}`, `dist/roster-app/${part}`, { recursive: true });
writeFileSync('dist/roster-app/.htaccess', 'Require all denied\n');
writeFileSync('dist/public_html/api/.htaccess', 'RewriteEngine On\nRewriteRule ^ index.php [L]\n');
writeFileSync('dist/public_html/.htaccess', `Options -Indexes
DirectoryIndex index.html
ErrorDocument 404 /404.html
<IfModule mod_headers.c>
Header set X-Content-Type-Options "nosniff"
Header set Referrer-Policy "same-origin"
Header set Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
</IfModule>
`);
console.log('Ready in dist/: upload public_html and roster-app side by side.');
