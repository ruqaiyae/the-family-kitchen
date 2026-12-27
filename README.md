# The Family Kitchen

A home for the recipes a family actually cooks: gathered from anywhere, checked before they're saved, and ready to turn into a week of dinners and one grocery list.

**Try it live:** https://the-family-kitchen-app.vercel.app

Choose "Explore as a guest. No sign up needed." You get your own private copy of a sample family, The Carter Family, with 28 recipes and a planned week. Nobody else sees what you change, and it's deleted after 24 hours.

## The idea

Family recipes are scattered across websites, screenshots, messages, PDFs and saved posts. The Family Kitchen brings them into one shared book.

The AI follows one rule: **it never fills gaps.** If a recipe doesn't give an amount, a step, a time or a serving size, that part stays empty. The recipe is marked "Incomplete", with a note saying what's missing.

## What it does

### Add a recipe from almost anywhere

| Source | How it's read |
|---|---|
| Pasted text | Google's Gemini copies the recipe out |
| Photo, screenshot or PDF | Gemini writes out the words it can read, then copies the recipe from them |
| Website link | Read from the recipe data most sites publish, with no AI. Other pages fall back to Gemini |
| YouTube link | Gemini reads the recipe from a public video, up to 20 minutes long |
| Instagram | Through Muse, Meta's AI: connect it once and it sends recipes itself, or copy a prompt and paste its reply |

Every recipe is saved straight to your family's book. Anything the source didn't say is marked, and you can fix it with the Edit button. A recipe with no name waits until you give it one. Links to websites and posts are kept as the source, and the same link isn't added twice.

### A shared recipe book

- Start a family, invite people with a link, and belong to more than one family.
- Search by name or ingredient, and filter by collection, cuisine or "Healthy only".
- Scale the ingredients to the number of people you're feeding.
- Only the person who added a recipe can edit or delete it. Everyone in the family can comment.

### A meal planner

- Plan breakfast, a main and a salad for each day, by week or by month.
- Your planner is your own. You can sync it with someone in your family, so you both plan from the same one.

### One grocery list

- Built from the week's meals and scaled to your servings.
- The same ingredient from different recipes becomes one line, and each line names the recipes it's for.
- Tick things off, mark what you already have at home, or copy the list.
- An ingredient with no amount is listed by name only, never with a guessed amount.

### Dish photos and rewards

- Tap "I made this" on a recipe and add a photo of your version. The first photo becomes the cover of a recipe that has no picture, with credit to the cook. The person who added the recipe can choose another.
- Keep a "Cooked by me" log of everything you've made, with or without a photo.
- Earn badges for cooking milestones, such as 10 dishes, 5 cuisines or a full planned week.
- See the family scoreboard and the Cook of the month. Only dishes with a photo count.

## Nutrition estimates

Each recipe shows calories, protein, carbs, fat, fibre, sugar and sodium for one serving, always labelled "Estimate". The app works them out with plain arithmetic, not AI, from public domain data by the US Department of Agriculture (FoodData Central, SR Legacy).

- An ingredient with no amount, or one the data doesn't cover, is left out and named.
- When too much of a recipe can't be counted, there's no estimate, and the page says why.
- Every match and weight is listed under "How this is worked out".

## How "never guess" works

Telling an AI not to guess isn't enough, so the app checks its work.

1. **The AI is asked only to copy.** Anything the source doesn't say comes back empty.
2. **Plain code compares the result with the source.** An ingredient that isn't there is dropped. An amount must appear on the same line as its ingredient, or it's cleared.
3. **Whatever is missing is listed** on the recipe.
4. **A person has the last word.** Recipes save straight to the book with their gaps marked, and whoever added one can edit it at any time.

There are three limits to that check:

- **Photos and PDFs** have no text to compare with, so the result is checked against what Gemini read.
- **YouTube videos** have no text either, so each one is read twice, separately. If the two readings disagree on an amount, it's left empty. Anything only one of them caught is marked to check in the video.
- **Instagram recipes** come with steps in Muse's own words, so they're labelled as Muse's summary. If a recipe is only spoken in the video, it's labelled as unchecked.

## Privacy and safety

- **Private by default.** The database's own access rules decide who can see each recipe, comment, planner and photo, so it doesn't depend on the page getting it right.
- **Secret keys stay on the server.** They are never sent to the browser or saved in this repository.
- **Files you import aren't kept.** Photos and PDFs added to import a recipe are read once and never stored.
- **Dish photos are kept, and private to the family.** They're made smaller in the browser first, which also removes where they were taken. Deleting a dish deletes its photo.
- **Daily limits.** 20 AI imports a day for each person, 3 for guests, and 200 for the whole site. Guests can add 3 dish photos, and everyone else 30 a day.
- **Safe links.** The importer opens public web pages only, and refuses private network addresses even when a link redirects to one.
- **Clear about AI.** The privacy page explains what's sent to Gemini, and that Google may use it to improve its products.

## What is coming next

1. A bot check on guest visits and email sign-in.

## Running costs

The Family Kitchen runs on the free plans of Vercel, Supabase and Google Gemini. No billing is attached to the Gemini project, so using up the free allowance pauses imports instead of creating a bill.

## How it was built

I designed and directed it, and it was built with [Claude](https://claude.com/claude-code), Anthropic's AI coding assistant. The product decisions, the rules the AI has to follow and the reviews at each step are mine.

## Tech

- [Next.js](https://nextjs.org) (App Router) with TypeScript
- Tailwind CSS, alongside the original hand-written styles
- [Supabase](https://supabase.com) for sign-in, the database and photo storage
- [Google Gemini](https://ai.google.dev) for reading recipes
- Hosted on [Vercel](https://vercel.com)

## Run it locally

You'll need your own free Supabase project and a Gemini API key.

1. Run the files in `supabase/migrations/` on your Supabase project, in order.
2. In Supabase, turn on anonymous sign-ins for guest visits.
3. Copy the settings file and fill in your own values. Remove the Turnstile line unless you've set up that bot check in Supabase:

   ```bash
   cp .env.example .env.local
   ```

4. Install and start:

   ```bash
   npm install
   npm run dev
   ```

Then open http://localhost:3000.

The database's access rules have their own tests. They need Postgres installed, and run on a temporary database that's deleted afterwards:

```bash
sh supabase/tests/run-local.sh
```

## Where things live

| Folder | What is in it |
|---|---|
| `app/` | The pages, and the server routes for importing recipes and cleaning up unused photos |
| `components/` | The pieces each page is built from, the pop-ups, and the shared app state |
| `lib/` | The recipe readers, the never-guess check, YouTube videos, dish photos and badges, dates, the grocery list logic and the nutrition estimates |
| `scripts/foods/` | Builds the nutrition food list from USDA data, and tests the estimates |
| `supabase/` | The database setup, its access rules, and their tests |
| `images/recipes/` | Photos for the sample family's recipes |
