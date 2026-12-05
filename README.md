# Train Reservation System

This repository contains the Java desktop app and the Trackline website.

## Website

The website uses RailCore railway data for station search, trains between stations, schedules, seat availability, live running status, and coach formation. It no longer generates fictional departures or confirms pretend bookings. RailCore is an independent, read-only data provider; real tickets must be booked through IRCTC.

The RailCore key is used only by the server-side API proxy in `api/railcore.js`. Never place it in `web/`, the browser, or committed source files.

### Supabase authentication

The website supports email/password sign-up, sign-in, email confirmation, password reset, and sign-out through Supabase Auth. Create a separate Supabase project for Trackline, then set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env.local` before building. The build writes only these browser-safe values to `dist/supabase-config.js`; never use a Supabase secret or service-role key in this website.

Add the same two values as Vercel Environment Variables and redeploy. In Supabase Authentication → URL Configuration, set the Site URL to your deployed website and add both the local development URL and deployed URL to the allowed redirect URLs so email confirmation and password reset can return to Trackline. Email confirmation behavior is controlled by the project’s Supabase Auth settings.

### Local setup

1. Rotate any RailCore key that has been shared in chat or checked into source control.
2. Copy `.env.local.example` to `.env.local` and set `RAILCORE_KEY` to the rotated key. Growth, Scale, and Enterprise keys also need `RAILCORE_HMAC_SECRET`.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the values from the Trackline Supabase project. The publishable key is designed for browser use; do not use the secret key.
4. Build and start the local server:

```powershell
npm run build
npm run dev
```

Open `http://localhost:4173/`. The local server provides the same `/api/railcore` proxy used by Vercel.

### Vercel setup

Import this repository from its root. The checked-in Vercel configuration runs `npm run build` and serves `dist/`. In Vercel Project Settings → Environment Variables, add `RAILCORE_KEY` and, for a signed plan, `RAILCORE_HMAC_SECRET`. Redeploy after adding or changing variables.

RailCore search and formation endpoints provide information only; they cannot book, cancel, refund, or return PNR status. Data availability and freshness depend on the provider. Confirm important travel details through official railway sources.

## Java desktop app

The Java Swing app uses an embedded SQLite database. On first launch it creates `train_reservation.db` next to the app and initializes the tables from `database/schema.sql`. Its SQLite JDBC driver is under `lib/`.

```powershell
java -jar build\TrainReservationSystem.jar
```
