// Public email confirmation landing page. Never consumes auth codes or credentials.
Deno.serve((req: Request) => {
  const headers = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'"
  };
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", {status:405,headers:{...headers,Allow:"GET, HEAD"}});
  return new Response(req.method === "HEAD" ? null : "星界档案 · ASTRAL ARCHIVE\n\n邮箱验证流程已返回。\n请关闭此页面，返回星界档案客户端，使用注册时的邮箱和密码登录。\n\n若登录仍提示邮箱未验证，请在客户端检查注册状态或重新申请验证邮件。\n本页面不会读取或保存登录凭证，也不单独证明验证成功。", {status:200,headers});
});
