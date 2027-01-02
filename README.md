# Church Roster

Make, print and share monthly ministers' rosters. Next.js and TypeScript on the front, plain PHP with SQLite behind it.

- Templates: Ministers' Calendar (the default), Adire, Harvest, Hymn Board and Wednesday Calendar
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

## Put it online

### PHP on cPanel

Clone into your home folder, **not** a web folder, then link the web folder to it. In the cPanel Terminal:

```sh
git clone https://github.com/apreezofficial/rccg-roastertable.git ~/rccg-roastertable
php ~/rccg-roastertable/backend/bin/install.php ~/api.preciousadedokun.com.ng/api/roster
```

It prints the setup code for the super admin. Put the Groq key in `~/rccg-roastertable/backend/config.php`.

To update:

```sh
git -C ~/rccg-roastertable pull
```

The database and `config.php` are ignored by Git, so a pull never touches them.

### Website on Vercel

Import the repo. `vercel.json` sends `/api` to the PHP folder above, so browsers see one site. Change the address there if the PHP moves.

### Everything on one cPanel domain

`npm run package` makes `dist/public_html` for the web folder, and `dist/roster-app` to upload beside it, not inside it. This needs its own domain or subdomain. Copy `config.example.php` to `config.php` in `roster-app`. The setup code is in `roster-app/data/setup-code.txt` after you first open the site.

## Back up

Everything is in `data/roster.sqlite` inside `backend`, or `roster-app` if you uploaded the package. Download a copy when nobody is saving. To restore, put it back.

## Test

```sh
npm test
npm run typecheck
```

The tests use a throwaway database and a stand-in for Groq.
