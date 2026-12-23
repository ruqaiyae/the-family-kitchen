// What the app keeps and why. Keep this true: update it whenever the app starts keeping
// something new (for example, when adding recipes from files or links arrives).
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy · The Family Kitchen" };

const REPO_ISSUES = "https://github.com/ruqaiyae/the-family-kitchen/issues";

export default function Page() {
  return (
    <main className="auth-page wide prose-page">
      <p className="eyebrow">Last updated December 22, 2026</p>
      <h1>Privacy</h1>
      <p className="lede">
        The Family Kitchen keeps only what it needs to show you your family&apos;s recipes, your meal planner and your
        grocery list. It has no ads and no tracking, and it doesn&apos;t sell or share your information.
      </p>

      <h2>What the app keeps</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your name and email address. If you sign in with a password, it&apos;s stored
          scrambled by our sign-in provider; nobody can read it.
        </li>
        <li>
          <strong>Your families:</strong> the families you start or join, and who is in them.
        </li>
        <li>
          <strong>Recipes and comments</strong> that you or your family members add.
        </li>
        <li>
          <strong>Your cooking log and dish photos:</strong> which recipes you made, on which day, and any photo you
          added. Your badges and the family scoreboard are worked out from these.
        </li>
        <li>
          <strong>Your meal planner and grocery list:</strong> the meals you plan, the servings you set, and the items
          you tick off or mark as already at home.
        </li>
        <li>
          <strong>Planner sync requests</strong> between you and your family members.
        </li>
        <li>
          <strong>Recipe drafts:</strong> recipes you&apos;ve added but not yet saved or discarded. Only you can see them.
        </li>
        <li>
          <strong>How many recipes you&apos;ve imported today,</strong> so the daily limit works. Counts are deleted after a
          week.
        </li>
        <li>
          <strong>The web addresses of recipes you&apos;ve imported,</strong> so the same recipe isn&apos;t added twice.
          Only you can see this list.
        </li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li>A family&apos;s recipes and comments are seen by the people in that family.</li>
        <li>
          The dishes you log, your photos and your place on the scoreboard are seen by the people in that family. Your
          badges are shown only to you. If you leave the family, the dishes and photos you added there stay with it,
          unless you delete them.
        </li>
        <li>
          If a photo is a recipe&apos;s cover, someone who shares a meal planner with that recipe on it can see it too.
        </li>
        <li>People in your families can see your name.</li>
        <li>
          Your meal planner and grocery list are yours alone, unless you sync them with someone. Then both of you see
          and change them, until either of you stops syncing.
        </li>
        <li>People who aren&apos;t signed in can&apos;t see anything you keep here.</li>
      </ul>

      <h2>Signing in with Google</h2>
      <p>
        If you choose Continue with Google, Google tells us your name, email address and profile picture. The app uses
        your name and email address to make your account. It doesn&apos;t get your Google password or anything else from
        your Google account.
      </p>

      <h2>Adding recipes from text, links, videos, photos and PDFs</h2>
      <p>
        When you add a recipe from a link, the app opens that page to read the recipe. Most recipe sites publish their
        recipes in a form the app can read directly. For pages that don&apos;t, and for pasted text, photos, screenshots
        and PDFs, what you add is sent to Google&apos;s Gemini to copy the recipe out. The app keeps only the draft recipe (and, for links, the address), never the text, file or page itself. Photos are made
        smaller in your browser before they&apos;re sent, which also leaves out where and how they were taken.
      </p>
      <p>
        For a YouTube link, the app sends Gemini the video&apos;s address, and Gemini reads the public video itself. The app
        keeps the draft recipe and the address, never the video.
      </p>
      <p>
        The app uses Gemini&apos;s free service. Under Google&apos;s terms for it, Google may use what&apos;s sent to improve
        its products, and people at Google may read it. So add recipes only, and nothing private.
      </p>
      <p>
        To add recipes from Instagram, you give Muse, Meta&apos;s AI, a prompt and paste its reply here, or connect Muse
        so it sends the recipes itself. Muse reads your posts in your own Meta account, under Meta&apos;s terms. The app
        reads what Muse sends without any AI and keeps the recipes and each post&apos;s address, so the same post
        isn&apos;t added twice.
      </p>
      <p>
        If you <Link href="/connect">connect Muse</Link>, it can add drafts for you to review and check which posts
        you&apos;ve already added. It also gets your account&apos;s name and email address as part of signing in. It
        can&apos;t see your recipes, comments, planner, grocery list or family, and it can&apos;t save, change or delete
        anything. You can disconnect it at any time.
      </p>

      <h2>Dish photos</h2>
      <p>
        When you add a photo of a dish, your browser makes it smaller first. That also removes hidden details, such as
        where it was taken. Unlike files you import, dish photos are kept, until you delete the dish. They aren&apos;t
        sent to any AI.
      </p>
      <p>
        Photos are private. The app shows them through temporary links that stop working after 12 hours. When you delete
        a dish, its photo is deleted too. Any photo file left behind is removed by a daily clean-up.
      </p>

      <h2>Guest visits</h2>
      <p>
        Explore as a guest gives you a temporary account and your own copy of a sample family. Nobody else sees it. The
        guest account and everything in it is deleted automatically after 24 hours. Any photo files are removed by the
        next daily clean-up.
      </p>

      <h2>What&apos;s kept in your browser</h2>
      <p>
        A sign-in cookie keeps you signed in. Your browser also remembers which family you last looked at, so the app
        opens on it next time. There are no advertising or analytics cookies.
      </p>

      <h2>Who runs the services behind the app</h2>
      <ul>
        <li>
          <strong>Supabase</strong> stores the information above and handles signing in.
        </li>
        <li>
          <strong>Google (Gemini)</strong> reads the text, photos, PDFs and some web pages you add, to copy the recipe out.
        </li>
        <li>
          <strong>Vercel</strong> hosts the website and, like any web host, may keep basic server logs such as when a
          page was requested.
        </li>
      </ul>

      <h2>Deleting your information</h2>
      <p>
        You can leave a family from the families page. If you&apos;re the last person in it, the family and its recipes
        are deleted. To have your whole account deleted, ask on the{" "}
        <a href={REPO_ISSUES} target="_blank" rel="noopener noreferrer">
          project&apos;s GitHub page
        </a>{" "}
        and it will be deleted along with everything that belongs only to you.
      </p>

      <p className="muted-note">
        <Link href="/">Back to The Family Kitchen</Link>
      </p>
    </main>
  );
}
