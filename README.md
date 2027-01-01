# RCCG Service Roster

A Next.js and TypeScript frontend and vanilla PHP API for publishing church service assignments. Each visitor sees the New Year countdown during the seven days before January 1, 2027. The celebration starts at their local midnight and ends when their calendar reaches January 2. Service times appear in the roster’s configured time zone.

## Run locally

Use Node.js 20.9 or later and PHP 8.1 or later.

```sh
npm ci
npm test
npm run typecheck
npm run build
npm run serve
```

Open [localhost:8080](http://127.0.0.1:8080). Rebuild after changing the frontend. Roster data updates on the next page load without a rebuild.

## Publish a roster

Edit `backend/data/roster.json`. It starts empty. Entries use the format below, with dates and times entered in the configured time zone. Only publish names that are intended for the public roster.

```json
{
  "timezone": "Africa/Lagos",
  "services": [
    {
      "title": "Example Sunday Service",
      "startsAt": "2027-01-03 09:00",
      "assignments": [
        { "team": "Welcome", "role": "Front entrance", "name": "Example Person" }
      ]
    }
  ]
}
```

## Deploy

1. Run `npm ci` and `npm run build`.
2. Serve `out/` as the public document root on a PHP-capable host.
3. Map `GET /api/roster` on that same origin to `backend/api/roster.php`. Keep the `backend/api/` and `backend/data/` layout intact outside the public document root so the endpoint can read the data file.
4. Verify that `/api/roster` returns JSON and that the homepage can load it.

The `npm run serve` command uses PHP’s development server for local checks.
