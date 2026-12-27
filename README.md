# NoonMoon

Random one-to-one video chat for adults. React, Spring Boot 4.1 (Java 21), Neon Postgres and WebRTC.

## Run it on your computer

You need Java 21, Maven 3.9+ and Node 22+.

1. Open the `noonmoon` project at console.neon.tech, press **Connect** and copy the connection string.
2. Start the server. It uses the tables that are there, or creates them if the database is empty.

   ```bash
   cd backend
   export DATABASE_URL='postgresql://...'      # Windows PowerShell: $env:DATABASE_URL='postgresql://...'
   mvn spring-boot:run
   ```

3. In a second terminal, start the website.

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

4. Open http://localhost:5173 in Chrome and in a private window. Make two accounts and press Start in both.

Browsers allow the camera only on `localhost` or `https`. To test on a phone, deploy first.

## Put it online

The quickest way is Render, using the `render.yaml` in this folder:

1. Open https://render.com/deploy?repo=https://github.com/mayurpatil70/monkey-webapp and log in.
2. Paste your Neon connection string as `DATABASE_URL`, then press Apply.
3. Open the `onrender.com` address it gives you. The website and the server both run there.

The free plan sleeps after 15 quiet minutes and is slow to wake. Use a paid plan before inviting people.

Vercel alone is not enough. It can show the pages, but the waiting queue lives in one server's memory and calls need
a connection that stays open. Any other host that runs a Docker container all the time also works:

1. Create a web service from this repository. The host finds the `Dockerfile`.
2. Add the values from `.env.example`. The health check address is `/api/health`.
3. Run **one** copy of the server. The waiting queue is in memory, so two copies would split your users.
4. Connect your domain, then set `APP_ORIGINS` to exactly that address.

## Make yourself a moderator

Sign up on the site, then run this in Neon's SQL Editor and open `/admin`:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com';
```

## Before you launch

- Fill in `frontend/src/site.js` and have a lawyer check `frontend/src/content.js`
- Set up TURN and `RELAY_ONLY=true`
- Decide who reviews reports, every day
- Set `RESEND_API_KEY` and `MAIL_FROM`. They turn on email verification and password reset. On your own computer,
  without them, the password reset link appears in the server's log
- Set the two `TURNSTILE_...` values to stop automated sign-ups
- Choose an age check provider for countries that require one. This isn't built yet

## Ads

Set the three `VITE_ADSENSE_...` values as Docker build arguments and edit `frontend/public/ads.txt`.
Ads show only on the home page and guides. Keep **Auto ads off** in AdSense. Google bans its ads on video chat screens.

## Where things are

| Part | File |
| --- | --- |
| Who gets matched with whom | `backend/.../match/Matchmaker.java` |
| Live connection and signalling | `backend/.../match/ChatSocket.java` |
| Reports and automatic pauses | `backend/.../moderation/ModerationService.java` |
| Database tables | `backend/src/main/resources/db/migration/V1__init.sql` |
| Video call logic | `frontend/src/call/engine.js` |
| Camera and mic permission | `frontend/src/call/media.js` |
| Nudity check on the viewer's device | `frontend/src/call/guard.js` |
| Ad placement | `frontend/src/AdSlot.jsx` |

## Changing the database later

Never edit a `V..` file after it has run. Add the next number beside it, such as `V3__what_changed.sql`. The server
runs new files by itself when it starts.
