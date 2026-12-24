// The address people give Muse, Meta's AI, so it can send recipes from their saved Instagram posts.
// It speaks MCP, the standard way AI assistants use other apps. Muse can do two things here: ask
// which posts have been added already, and add recipes, which go straight into the family's recipe
// book. Every recipe goes through the same checks as a pasted reply.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult, type Tool } from "@modelcontextprotocol/sdk/types.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connectedClient } from "@/lib/connector";
import { instagramPost, MAX_MUSE_RECIPES, readMuseRecipes } from "@/lib/museImport";
import { saveMuseImports } from "@/lib/saveImports";
import { knownPosts, MAX_DRAFTS, saveMuseDrafts } from "@/lib/museSave";

export const maxDuration = 30;

const MAX_BODY = 300_000;
const MAX_POSTS = 50;

const text = (description: string) => ({ type: "string" as const, description });

const TOOLS: Tool[] = [
  {
    name: "check_saved_posts",
    title: "Check which posts are already added",
    description:
      "Says which Instagram posts this person has already added to The Family Kitchen. Use it before reading a collection, so only new posts are read.",
    inputSchema: {
      type: "object",
      properties: {
        post_urls: { type: "array", items: { type: "string" }, minItems: 1, maxItems: MAX_POSTS, description: "Links to Instagram posts or reels" },
      },
      required: ["post_urls"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "add_recipe_drafts",
    title: "Add recipes",
    description:
      "Adds recipes from the person's Instagram posts to their family's recipe book in The Family Kitchen. " +
      `Send up to ${MAX_MUSE_RECIPES} at a time, and keep going until every new post is covered. ` +
      "Give each recipe exactly as the creator gave it. Don't add, guess, convert, round or fix anything. " +
      'If an amount, step, time or serving size isn\'t given, send "" and never fill it in. ' +
      "Amounts that aren't in source_text are removed. Posts already added are skipped.",
    inputSchema: {
      type: "object",
      properties: {
        recipes: {
          type: "array",
          minItems: 1,
          maxItems: MAX_MUSE_RECIPES,
          items: {
            type: "object",
            properties: {
              post_url: text("The post's link"),
              creator: text("The account's @handle"),
              source_text: text("Every word of the recipe, word for word, as the creator wrote or said it, with each ingredient on its own line"),
              title: text('The dish name as the post gives it, or ""'),
              servings: text('As given, or ""'),
              total_time: text('As given, or ""'),
              cuisine: text('As given, or ""'),
              ingredients: {
                type: "array",
                items: {
                  type: "object",
                  properties: { amount: text('Exactly as given, for example "2 cups", or ""'), name: text("The ingredient") },
                  required: ["amount", "name"],
                },
              },
              steps: { type: "array", items: { type: "string" }, description: "One step per item, only steps the post gives" },
            },
            required: ["post_url", "source_text", "title", "ingredients", "steps"],
          },
        },
      },
      required: ["recipes"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const say = (message: string, isError = false): CallToolResult => ({ content: [{ type: "text", text: message }], isError });

async function checkPosts(supabase: SupabaseClient, args: Record<string, unknown>): Promise<CallToolResult> {
  const given = Array.isArray(args.post_urls) ? args.post_urls.filter((u): u is string => typeof u === "string") : [];
  if (!given.length) return say("Send post_urls: a list of links to Instagram posts.", true);
  if (given.length > MAX_POSTS) return say(`Check up to ${MAX_POSTS} posts at a time.`, true);
  const posts = given.map((url) => ({ url, post: instagramPost(url) }));
  const known = await knownPosts(supabase, [...new Set(posts.map((p) => p.post).filter((p): p is string => !!p))]);
  return say(
    JSON.stringify({
      already_added: posts.filter((p) => p.post && known.has(p.post)).map((p) => p.url),
      new: posts.filter((p) => p.post && !known.has(p.post)).map((p) => p.url),
      not_instagram_posts: posts.filter((p) => !p.post).map((p) => p.url),
    }),
  );
}

async function addDrafts(supabase: SupabaseClient, args: Record<string, unknown>, origin: string): Promise<CallToolResult> {
  const list = Array.isArray(args.recipes) ? args.recipes : [];
  if (!list.length) return say("Send recipes: a list of recipes from Instagram posts.", true);
  if (list.length > MAX_MUSE_RECIPES) return say(`Add up to ${MAX_MUSE_RECIPES} recipes at a time.`, true);
  const read = readMuseRecipes(list);
  // Without the post's link, the person couldn't check the recipe and we couldn't spot repeats.
  if (read.drafts.some((d) => !d.sourceUrl)) return say("Nothing was added. Every recipe needs post_url: the link to its Instagram post.", true);
  if (!read.drafts.length) return say("Nothing was added. None of these had any ingredients or steps.", true);

  const waiting = await supabase.rpc("my_draft_count");
  if (waiting.error) throw new Error(waiting.error.message);
  if ((waiting.data as number) + read.drafts.length > MAX_DRAFTS) {
    return say(`Nothing was added. Too many recipes are waiting to be saved. Ask the person to save or discard some first: ${origin}/add`, true);
  }

  const { added, skipped } = await saveMuseDrafts(supabase, read.drafts);
  // If saving fails, the recipes aren't lost: they wait on the Add page.
  const saved = added.length ? await saveMuseImports(supabase) : null;
  const unsaved = !added.length ? 0 : saved ? saved.waiting : added.length;
  const reason =
    saved?.why === "no_family" ? "The person needs to start or join a family first"
    : saved?.why === "choose_family" ? `The person is in more than one family and needs to choose which one gets Muse's recipes: ${origin}/connect. The recipes already sent can be saved`
    : saved?.why === "daily_limit" ? "Today's limit of 300 new recipes is reached. The rest can be saved"
    : saved ? "They have no name, and one is needed to save them. The person can add it"
    : "They couldn't be saved just now. The person can save them";
  const lines = added.map((d) => `- ${d.title ?? "Untitled recipe"}${d.missingNote ? `. ${d.missingNote}` : ""}`);
  return say(
    [
      added.length ? `Received ${added.length} ${added.length === 1 ? "recipe" : "recipes"}:\n${lines.join("\n")}` : "Nothing new to add.",
      skipped.length ? `Skipped ${skipped.length} already added.` : "",
      read.empty ? `Left out ${read.empty} with no ingredients or steps.` : "",
      saved?.saved ? `${saved.saved} saved to the family's recipe book: ${origin}` : "",
      unsaved ? `${unsaved} not saved yet. ${reason} here: ${origin}/add` : "",
    ].filter(Boolean).join("\n\n"),
  );
}

function serverFor(supabase: SupabaseClient, origin: string) {
  const server = new Server(
    { name: "the-family-kitchen", title: "The Family Kitchen", version: "1.0.0" },
    {
      capabilities: { tools: {} },
      instructions:
        "The Family Kitchen keeps a family's recipes. To save recipes from someone's Instagram posts, first use check_saved_posts, " +
        "then read only the new posts, then send them with add_recipe_drafts, in batches, until the whole collection is covered. Copy only what each post says and leave anything missing empty.",
    },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const args = params.arguments ?? {};
    try {
      if (params.name === "check_saved_posts") return await checkPosts(supabase, args);
      if (params.name === "add_recipe_drafts") return await addDrafts(supabase, args, origin);
      return say("There's no such tool.", true);
    } catch {
      return say("Something went wrong at The Family Kitchen, and nothing was added. Try again in a moment.", true);
    }
  });
  return server;
}

function refuse(status: number, message: string, headers: Record<string, string> = {}) {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32000, message }, id: null },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );
}

export async function POST(request: Request) {
  const { origin } = new URL(request.url);
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  let supabase: SupabaseClient | null = null;
  if (token) {
    try {
      supabase = await connectedClient(token);
    } catch {
      return refuse(503, "Signing in isn't working right now. Try again in a moment.", { "Retry-After": "30" });
    }
  }
  if (!supabase) {
    // This header is how the app finds out where to sign in.
    const where = `resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`;
    return refuse(401, "Connect your Family Kitchen account first.", {
      "WWW-Authenticate": `Bearer ${token ? 'error="invalid_token", ' : ""}${where}`,
    });
  }

  // Each request stands alone: nothing about a connection is remembered between them.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: MAX_BODY,
  });
  await serverFor(supabase, origin).connect(transport);
  return transport.handleRequest(request);
}

// Nothing to listen to and no session to end, which the MCP standard answers with "not allowed".
const notAllowed = async () => refuse(405, "Send requests here with POST.", { Allow: "POST" });
export { notAllowed as GET, notAllowed as DELETE };
