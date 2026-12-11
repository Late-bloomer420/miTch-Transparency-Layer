import http from "node:http"; import fs from "node:fs";
http.createServer((req, res) => {
  if (req.url.startsWith("/index.html") || req.url === "/") { res.writeHead(200, {"content-type":"text/html"}); return res.end(fs.readFileSync(new URL("./site/index.html", import.meta.url))); }
  if (req.url.startsWith("/lib.js")) { res.writeHead(200, {"content-type":"text/javascript"}); return res.end("void 0;"); }
  if (req.url.startsWith("/tr")) { res.writeHead(200, {"content-type":"image/gif"}); return res.end(Buffer.from("R0lGODlhAQABAAAAACw=", "base64")); }
  res.writeHead(204); res.end();
}).listen(8080, "127.0.0.1");
