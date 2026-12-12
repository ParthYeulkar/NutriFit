# NutriFit

A nutrition and fitness tracker with a Python Flask backend, SQLite storage, and the existing responsive web interface.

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
- Flask API for private saved data, nutrition summaries, food search, and the shared leaderboard

## Run the Python version

Install Python 3, open a terminal in this folder, then run:

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe app.py
```

Open `http://127.0.0.1:5000`. Flask serves the NutriFit interface and its Python API. SQLite saves each browser's private tracker data in `instance/nutrifit.sqlite3`. When the Python app is hosted on one shared server, the weekly leaderboard uses that server's SQLite database and needs no Supabase setup. Open Food Facts and Plotly still need an internet connection.

The Python app gives each browser an anonymous private session, with no email or password. Its signed session cookie is stored for up to a year. Clearing browser data loses access to that browser's saved profile and leaderboard nickname. For a hosted deployment, set a private `NUTRIFIT_SECRET_KEY` environment variable and use storage that persists across restarts.

## What the Python code handles

`app.py` is the Flask server. It creates the SQLite tables, saves each browser's food and activity data, calculates daily totals, searches Open Food Facts, and serves the opt-in weekly leaderboard. The page still uses HTML, CSS, and a little JavaScript for the buttons, charts, and phone motion sensor; those run in the browser while Python handles the app's data and server logic.

- `GET` and `PUT /api/state` load and save the current browser's data.
- `GET /api/summary?date=YYYY-MM-DD` calculates that day's calories, macros, water, steps, and workout minutes in Python.
- `GET /api/foods/search?q=...` searches Open Food Facts through the Python server.
- `GET /api/leaderboard/me`, `POST /api/leaderboard/join`, `GET /api/leaderboard?week_start=...`, and `DELETE /api/leaderboard/me` manage consent, nicknames, and weekly step rankings in SQLite.

## Static GitHub Pages version

The current GitHub Pages URL still serves `index.html` as a static site; GitHub Pages does not run Python. Open it directly for the browser-only version. It stores tracker data in that browser and the shared leaderboard remains optional through the Supabase setup below. Use `python app.py` to run the Python-backed version for your course project.

## Publish with GitHub Pages

1. Open this repository on GitHub and choose **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose the `main` branch and the `/(root)` folder, then select **Save**.
4. GitHub will publish the site at `https://parthyeulkar.github.io/NutriFit/`.

No paid domain or Python server is needed for this static website.

## Optional leaderboard setup for GitHub Pages

The leaderboard needs a shared database so visitors can see the same scores. It is off until you configure it. Supabase's free plan can provide the database; a free project may pause after a period of inactivity.

1. Create a Supabase project and enable **Anonymous sign-ins** in its Authentication settings.
2. Open **SQL Editor**, paste in `supabase/leaderboard.sql`, and run it.
3. In the Supabase project's API settings, copy the **Project URL** and **Publishable key** into `leaderboard-config.js` as `url` and `publishableKey`.
4. Commit and push the change to GitHub. Reload the Pages site and open **Leaderboard**.

Only use the browser-safe **Publishable key**. Never put a secret or service-role key in this public website. The SQL enables row-level security so each account can change only its own profile and step records; the public board exposes only nicknames and weekly step totals.

Joining is optional and requires consent. NutriFit creates an anonymous account in that browser; no email is collected. Its identity can be lost if browser data is cleared or a different device is used. Leaving removes the remote nickname and step records but keeps local step history. Scores are self-reported estimates and are not verified.

## Data and limitations

On the GitHub Pages version, food, workout, measurement, water, and other tracker entries stay in browser storage on the current device. The Python version saves these entries in SQLite on the server and keeps each browser's data private. Use **Download my data** to save a backup.

Open Food Facts values are crowdsourced estimates, usually shown per 100 g. Check package information where accuracy matters. This student project is for habit tracking and is not medical advice.

The step counter requests motion access when you press **Start sensor**. Browser support varies. Sensor counts are estimates, only update while the page remains open in the foreground, and can be corrected with manual entry.
