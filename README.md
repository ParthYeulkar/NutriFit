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

## Run the website

Open `index.html` in a modern browser. For food search and charts, use an internet connection. Open Food Facts provides food information, and Plotly renders the charts.

## Publish with GitHub Pages

1. Open this repository on GitHub and choose **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose the `main` branch and the `/(root)` folder, then select **Save**.
4. GitHub will publish the site at `https://parthyeulkar.github.io/NutriFit/`.

No paid domain or Python server is needed for this static website.

## Data and limitations

This demo stores entries in browser storage on the current device. It has no user accounts or cloud sync, so entries do not automatically appear on other devices. Use **Download my data** to save a backup.

Open Food Facts values are crowdsourced estimates, usually shown per 100 g. Check package information where accuracy matters. This student project is for habit tracking and is not medical advice.

The step counter requests motion access when you press **Start sensor**. Browser support varies. Sensor counts are estimates, only update while the page remains open in the foreground, and can be corrected with manual entry.
