export async function onRequest(context) {
  var url = new URL(context.request.url);
  var slug = url.searchParams.get("slug") || "";
  if (!slug) return context.next();
  return Response.redirect(url.origin + "/articles/" + encodeURIComponent(slug) + "/", 301);
}
