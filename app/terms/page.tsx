// The ground rules for using the app. Keep this true to how the app really works.
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms · The Family Kitchen" };

const REPO_ISSUES = "https://github.com/ruqaiyae/the-family-kitchen/issues";

export default function Page() {
  return (
    <main className="auth-page wide prose-page">
      <p className="eyebrow">Last updated December 21, 2026</p>
      <h1>Terms of use</h1>
      <p className="lede">
        The Family Kitchen is a free, personal project. By using it, you agree to these simple terms.
      </p>

      <h2>Using the app</h2>
      <ul>
        <li>The app is free. There are no paid plans and nothing to buy.</li>
        <li>Keep your sign-in details to yourself. You&apos;re responsible for what&apos;s done with your account.</li>
        <li>Be kind to the people in your families. Don&apos;t use the app to harass anyone or to share anything unlawful.</li>
        <li>Don&apos;t try to break the app, get around its limits, or reach information that isn&apos;t yours.</li>
      </ul>

      <h2>Your recipes</h2>
      <ul>
        <li>Recipes and comments you add stay yours. Adding them lets your family members see them in the app.</li>
        <li>Only add recipes you have the right to share with your family.</li>
        <li>Only the person who added a recipe can change or delete it.</li>
      </ul>

      <h2>Guest visits</h2>
      <p>
        Exploring as a guest gives you a temporary copy of a sample family. It&apos;s deleted automatically after 24
        hours, along with any changes you made.
      </p>

      <h2>No guarantees</h2>
      <p>
        The app is offered as it is. It may sometimes be unavailable, change, or stop running, and information in it
        could be lost. Keep your own copy of any recipe you can&apos;t do without. Check recipes yourself before cooking,
        especially for allergies.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using the app at any time and ask for your account to be deleted. Accounts that break these terms
        may be removed.
      </p>

      <h2>Questions and changes</h2>
      <p>
        If these terms change, this page will show the new date at the top. Questions are welcome on the{" "}
        <a href={REPO_ISSUES} target="_blank" rel="noopener noreferrer">
          project&apos;s GitHub page
        </a>
        . See also the <Link href="/privacy">privacy page</Link>.
      </p>

      <p className="muted-note">
        <Link href="/">Back to The Family Kitchen</Link>
      </p>
    </main>
  );
}
