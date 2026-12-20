# The Family Kitchen

A home for the recipes a family actually cooks: organised into collections, searchable in seconds, and ready to turn into a week of dinners and one grocery list.

## What it does today

- **Recipes:** 28 recipes, searchable by name or ingredient, filterable by collection, cuisine and "Healthy only". Each recipe opens with ingredients that scale to the number of servings.
- **Meal planner:** a week view (or a month view) with three slots a day (breakfast, main and salad). Add, change or remove meals and set servings. The app asks before it replaces a meal.
- **Groceries:** a Monday-to-Sunday list built from the meal planner. Amounts scale with servings, the same ingredient from different recipes is combined into one line, and every line names the recipes it is for. Tick items off, mark what you already have at home, and copy the list.
- **Incomplete recipes:** a recipe with missing amounts is marked "Incomplete", and its ingredients appear on the grocery list by name only, never with guessed amounts.

## What is coming next

1. Accounts, family spaces, calendar sync between people who share a home, and a guest account to explore the app without signing up.
2. "Add recipe": import a recipe from a website link, pasted text, a PDF or a photo. The AI extracts only what the source says and marks anything missing instead of filling the gap.
3. YouTube and Instagram links.

## How it was built

I designed and directed The Family Kitchen. It was built with [Claude](https://claude.com/claude-code), Anthropic's AI coding assistant, working from my designs, decisions and reviews at each step.

## Tech

- [Next.js](https://nextjs.org) (App Router) with TypeScript
- Tailwind CSS, alongside the original hand-written styles
- Hosted on [Vercel](https://vercel.com)

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Where things live

| Folder | What is in it |
|---|---|
| `app/` | The three pages (Recipes, Meal planner, Groceries) and the shared layout |
| `components/` | The pieces each page is built from, the pop-ups, and the shared app state |
| `lib/` | Recipe data, dates, and the grocery list logic |
| `images/recipes/` | Recipe photos |
