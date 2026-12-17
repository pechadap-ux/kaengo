import { outlook } from "@/lib/outlook";
export const dynamic = "force-dynamic";
export async function GET() {
  const { signals } = await outlook();
  return Response.json(
    { data: signals },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
