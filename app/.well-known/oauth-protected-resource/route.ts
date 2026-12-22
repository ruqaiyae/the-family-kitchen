// Tells an app that wants to connect (Muse) where to sign in. Public, and the same for everyone.
import { resourceMetadata } from "@/lib/connector";

export async function GET(request: Request) {
  return Response.json(resourceMetadata(new URL(request.url).origin), { headers: { "Access-Control-Allow-Origin": "*" } });
}
