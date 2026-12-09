export async function onRequest(context) {
  var slug = context.params.slug;
  if (!slug || slug === "read") return context.next();
  var existing = await context.next();
  if (existing.status !== 404) return existing;
  var url = new URL(context.request.url);
  url.pathname = "/newsletter/read/index.html";
  url.search = "";
  if (context.env && context.env.ASSETS) {
    return context.env.ASSETS.fetch(new Request(url.toString(), { headers: context.request.headers }));
  }
  return fetch(url.toString());
}
