import { readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const text = (file) => readFileSync(file, "utf8");
let html = text("template.html");
function inline(marker, content) {
  if (!html.includes(marker)) throw new Error("Missing marker " + marker);
  html = html.replace(marker, () => content);
}

inline("/*STUDIO*/", text("studio.css"));
inline("/*FORGE*/", text("forge.css"));

const licenses = [text("LICENSE"), text("node_modules/three/LICENSE")];
for (const [family, weight] of [["inter", 600], ["barlow-condensed", 700]]) {
  const dir = "node_modules/@fontsource/" + family;
  const data = readFileSync(
    dir + "/files/" + family + "-latin-" + weight + "-normal.woff2"
  );
  inline(family + ".woff2", "data:font/woff2;base64," + data.toString("base64"));
  licenses.push(text(dir + "/LICENSE"));
}

const result = await build({
  entryPoints: ["world.js"],
  bundle: true,
  minify: true,
  legalComments: "inline",
  write: false,
});
inline("/*GAME*/", result.outputFiles[0].text.replaceAll("</script", "<\\/script"));
writeFileSync("index.html", html + "\n<!--\n" + licenses.join("\n\n") + "\n-->\n");
