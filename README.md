# Church Roster

Make, print and share monthly ministers' rosters. Next.js and TypeScript on the front, plain PHP with SQLite behind it.

- Four templates: Ministers' Calendar (the default), Adire, Harvest and Hymn Board
- A super admin who runs templates, services and administrators
- Service admins who can only open their own services
- Edits by AI from a sentence or a screenshot, previewed before you keep them
- Export as PDF or picture, or print on one A4 page

## Run it

You need Node 20.9+ and PHP 8.2+ with `pdo_sqlite`, `curl` and `mbstring`.

```sh
npm install
npm start
```

Open http://127.0.0.1:8080. The terminal prints a setup code: enter it on the first screen to create the super admin. It works once.

For development with live reload, use `npm run dev` and open http://localhost:3000. Run the setup code with `php backend/bin/setup-code.php`.

## Turn on AI

1. Copy `backend/config.example.php` to `backend/config.php`.
2. Paste in a key from [console.groq.com/keys](https://console.groq.com/keys).

`config.php` is ignored by Git. Everything else works without a key. When someone uses AI, the sheet they are editing and any screenshot they add are sent to Groq.

If Groq retires a model, change its name in the same file. The model that reads screenshots is a Groq preview model, so this may happen without much notice.

## Put it on cPanel

The app needs its own domain or subdomain, with HTTPS. It will not work in a subfolder.

1. Run `npm run package`.
2. Upload what is inside `dist/public_html` to the domain's web folder, including the hidden `.htaccess` files.
3. Upload `dist/roster-app` **beside** that web folder, not inside it. It holds passwords and the Groq key.
4. In `roster-app`, copy `config.example.php` to `config.php` and add your Groq key.
5. Open the site, then read the setup code from `roster-app/data/setup-code.txt` in File Manager.

To update, upload both again. Your `config.php` and `data` folder are not in the package, so keep the ones on the server.

## Back up

Everything is in `data/roster.sqlite` (in `backend` locally, in `roster-app` on a host). Download a copy when nobody is saving. To restore, put it back.

## Test

```sh
npm test
npm run typecheck
```

The tests use a throwaway database and a stand-in for Groq.
