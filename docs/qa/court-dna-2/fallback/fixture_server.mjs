// TEST-ONLY range-capable static server with switchable failure modes: mode file contains ok | down | slow
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const [root, port, modeFile] = process.argv.slice(2);
http.createServer((req, res) => {
  const mode = fs.existsSync(modeFile) ? fs.readFileSync(modeFile, "utf8").trim() : "ok";
  const dir = fs.readFileSync(path.join(root, "current"), "utf8").trim();
  fs.appendFileSync(path.join(root, "requests.log"), `${new Date().toISOString()} ${mode} ${req.method} ${req.url} ${req.headers.range ?? ""}\n`);
  if (mode === "down") { res.writeHead(503); return res.end("down"); }
  const file = path.join(root, dir, decodeURIComponent(req.url.split("?")[0]));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(file).size;
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
  if (m) { const s = +m[1], e = m[2] ? +m[2] : size - 1; res.writeHead(206, { "content-range": `bytes ${s}-${e}/${size}`, "content-length": e - s + 1, "accept-ranges": "bytes" }); if (req.method === "HEAD") return res.end(); return fs.createReadStream(file, { start: s, end: e }).pipe(res); }
  res.writeHead(200, { "content-length": size, "accept-ranges": "bytes" }); if (req.method === "HEAD") return res.end(); fs.createReadStream(file).pipe(res);
}).listen(+port, () => console.log("fixture source on", port));
