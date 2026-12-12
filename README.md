# NutriFit

## Browser website (GitHub Pages)

This repository also includes a browser-based NutriFit tracker in `index.html`. It can run as a website on GitHub Pages without a Python server.

To publish it, open **Settings → Pages**, select **Deploy from a branch**, then choose **main** and **/(root)**. The browser demo uses Open Food Facts for food search and Plotly for charts. It saves entries in the current browser on the current device; it does not have accounts or cloud sync.

The iPhone app documentation continues below.

---

A fitness and nutrition tracker for iPhone and iPad, built with SwiftUI, SwiftData and Swift Charts. No third-party dependencies, no account, no server.

## Features

| Area | What you get |
|---|---|
| Today | Calorie ring, macros, water, streak, meal idea, training and weight at a glance |
| Food | Diary by meal, built-in foods (with Indian staples), online search, barcode scan, custom foods, favourites, quick add, copy previous day |
| Train | Built-in and custom plans, set/rep/weight log, cardio, calorie estimate, records per exercise |
| Progress | Weight with 7-day average and goal line, body measurements, BMI, weekly pace |
| Goals | Calculated or custom targets, logging/water/training streaks, badges |
| Water | One-tap logging, daily ring, 7-day chart |
| Meal ideas | Fitted to remaining calories and protein, respects vegan/vegetarian/eggetarian diets |
| Reports | 7/30/90-day analytics, macro split, 12-week trends, CSV export |

Also: metric and imperial units, dark mode, optional reminders.

## Requirements

- macOS with Xcode 16 or later
- iOS 17 or later

## Run it

1. Open `NutriFit.xcodeproj`.
2. Select the NutriFit target, then **Signing & Capabilities**. Pick your Team and change the bundle identifier from `com.example.NutriFit` to your own.
3. Choose a simulator or your iPhone and press **Cmd R**.

Barcode scanning needs a real device; the simulator offers manual entry.

Before sharing the app, set your contact URL or email in `NutriFit/Services/Services.swift` (`FoodAPI`). Open Food Facts asks apps to identify themselves.

## Push to GitHub

Create an empty repository on GitHub, then in this folder:

```bash
git init
git add .
git commit -m "Initial NutriFit app"
git branch -M main
git remote add origin https://github.com/<you>/NutriFit.git
git push -u origin main
```

The workflow in `.github/workflows/ci.yml` then tests the core logic and builds the app on every push. macOS runner minutes on private repositories count against your GitHub plan.

## Structure

```
NutriFit/                  App: SwiftUI screens, SwiftData models, design system
Packages/NutriFitCore/     Logic with no UI: targets, streaks, analytics, food search
  Tests/                   Unit tests (swift test --package-path Packages/NutriFitCore)
```

## Notes

- Data is stored on the device. There is no sync; deleting the app deletes the data. Export CSV from Reports or Settings to keep a copy.
- Online search and barcode lookup use [Open Food Facts](https://world.openfoodfacts.org) (ODbL). It is crowd-sourced, so check values against the pack. Search is limited to 10 requests a minute, so it runs when you press Search.
- Built-in food values are typical estimates and vary with recipe.
- Targets use the Mifflin-St Jeor equation with minimum calorie floors, and no deficit for under-18s. This is general information, not medical advice.
- Changing a SwiftData model after release needs a migration plan.

## Ideas for later

HealthKit sync, home screen widgets, Apple Watch app, iCloud sync.
