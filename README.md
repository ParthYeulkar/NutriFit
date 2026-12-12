# NutriFit

A beginner-friendly nutrition and fitness tracker that runs as a website on GitHub Pages.

## Features

- Food diary with manual food entry, Open Food Facts search, favorites, recent foods, and copy-yesterday logging
- Daily calorie, protein, carbohydrate, fat, and water summaries
- Phone motion-sensor step counter where supported, with manual step entry as a fallback
- Workout and exercise logging with a three-session starter plan
- Weight and waist measurements with progress charts
- Editable daily targets, food logging streaks, meal suggestions, and reports
- Responsive layout for phones, tablets, and computers
- Weekly activity summary plus downloadable and restorable JSON backups
- Optional shared weekly step leaderboard with anonymous nicknames

## Run the website

Open `index.html` in a modern browser. For food search and charts, use an internet connection. Open Food Facts provides food information, and Plotly renders the charts.

## Publish with GitHub Pages

1. Open this repository on GitHub and choose **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose the `main` branch and the `/(root)` folder, then select **Save**.
4. GitHub will publish the site at `https://parthyeulkar.github.io/NutriFit/`.

No paid domain or Python server is needed for this static website.

## Optional shared leaderboard setup

The leaderboard needs a shared database so visitors can see the same scores. It is off until you configure it. Supabase's free plan can provide the database; a free project may pause after a period of inactivity.

1. Create a Supabase project and enable **Anonymous sign-ins** in its Authentication settings.
2. Open **SQL Editor**, paste in `supabase/leaderboard.sql`, and run it.
3. In the Supabase project's API settings, copy the **Project URL** and **Publishable key** into `leaderboard-config.js` as `url` and `publishableKey`.
4. Commit and push the change to GitHub. Reload the Pages site and open **Leaderboard**.

Only use the browser-safe **Publishable key**. Never put a secret or service-role key in this public website. The SQL enables row-level security so each account can change only its own profile and step records; the public board exposes only nicknames and weekly step totals.

Joining is optional and requires consent. NutriFit creates an anonymous account in that browser; no email is collected. Its identity can be lost if browser data is cleared or a different device is used. Leaving removes the remote nickname and step records but keeps local step history. Scores are self-reported estimates and are not verified.

## Data and limitations

This demo stores food, workout, measurement, water, and other tracker entries in browser storage on the current device. They do not sync to the leaderboard or appear on other devices. Use **Download my data** to save a backup.

Open Food Facts values are crowdsourced estimates, usually shown per 100 g. Check package information where accuracy matters. This student project is for habit tracking and is not medical advice.

The step counter requests motion access when you press **Start sensor**. Browser support varies. Sensor counts are estimates, only update while the page remains open in the foreground, and can be corrected with manual entry.
