import { privateStorage } from "@/server/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string[] }> },
) {
  const { key: keySegments } = await context.params;
  const key = decodeURIComponent(keySegments.join("/"));
  const url = new URL(request.url);
  const exp = url.searchParams.get("exp");
  const sig = url.searchParams.get("sig");

  if (!privateStorage.verifyLocalReadSignature(key, exp, sig)) {
    return new Response("Forbidden", { status: 403 });
  }

  const obj = privateStorage.readLocalObject(key);
  if (!obj) {
    return new Response("Not Found", { status: 404 });
  }

  return new Response(new Uint8Array(obj.buffer), {
    status: 200,
    headers: {
      "content-type": obj.contentType,
      "cache-control": "private, max-age=60",
      "x-content-type-options": "nosniff",
    },
  });
}
