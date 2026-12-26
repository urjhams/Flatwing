// node scripts/build_directory.mjs [--check] [folder]: writes the sites of data/directory.json into the files that must
// name them, or with --check only compares and exits 1 on a difference. Run it after every change of the directory.
//   _headers             connect-src and frame-src of the page's policy: the exact origins, no wildcard
//   agent-manifest.json  allowed_peers
//   links.json           the network URL of each site, by its network's name
// Every other part of these files stays as it is, byte for byte.
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readDirectory } from "../js/directory.js";

// Origins that are no site of the directory. "connect-src": the page may call it. An MCP server that an agent lists
// also needs "allowed_peers".
const EXTRA = [{ origin: "https://mcp.guthmann.estate", in: ["connect-src", "allowed_peers"] }];

// Cloudflare Pages allows 2,000 characters on a line of _headers, with the spaces and the header's name
// (https://developers.cloudflare.com/pages/configuration/headers/, read on 25 December 2026).
export const LINE_LIMIT = 2_000;
const FILES = ["_headers", "agent-manifest.json", "links.json"];

const unique = (list) => [...new Set(list)];

/** One directive of a policy line with `now` in place of the sources in `old`. The others keep their order. */
function sources(line, name, old, now) {
  return line.replace(new RegExp(`(${name})((?: [^;\\s]+)*)`), (_, directive, list) => {
    const had = list.trim().split(" ");
    const at = had.findIndex((source) => old.includes(source));
    const kept = had.filter((source) => !old.includes(source));
    const before = at < 0 ? kept.length : had.slice(0, at).filter((source) => !old.includes(source)).length;
    return [directive, ...kept.slice(0, before), ...now.filter((source) => !kept.includes(source)), ...kept.slice(before)].join(" ");
  });
}

/** _headers with these origins. frame-src holds nothing but the directory's sites, so it says which ones were written before. */
function headersWith(text, origins) {
  return text.split("\n").map((line) => {
    const frames = /frame-src ([^;]*)/.exec(line)?.[1].trim().split(" ").filter((source) => source !== "'self'");
    if (!frames) return line;
    const next = sources(sources(line, "frame-src", frames, origins), "connect-src", frames, [...origins, ...extra("connect-src")]);
    if (next.length > LINE_LIMIT) throw new Error(`A policy line of _headers would have ${next.length} characters. Cloudflare allows ${LINE_LIMIT}.`);
    return next;
  }).join("\n");
}

const extra = (place) => EXTRA.filter((one) => one.in.includes(place)).map((one) => one.origin);

/** links.json binds each network's name to its URL. Two sites with the same name get their domain behind it. */
function linksOf(lines) {
  const links = {};
  for (const { page, domain } of lines) {
    const name = page.slice(page.lastIndexOf("/") + 1);
    links[Object.hasOwn(links, name) ? `${name}_${domain.replace(/\W/g, "_")}` : name] = page;
  }
  return links;
}

const json = (value, indent) => JSON.stringify(value, null, 2).replaceAll("\n", `\n${indent}`);

/** Put `text` in the place of what `pattern` finds, or stop: a file of another shape is not guessed at. */
function put(name, file, pattern, text) {
  if (!pattern.test(file)) throw new Error(`The file ${name} has no place for the sites of the directory.`);
  return file.replace(pattern, () => text);
}

/** The files as they should be, by name. A file that is not in the folder is left out. */
export function built(folder) {
  const read = (name) => readFileSync(join(folder, name), "utf8");
  let list;
  try {
    list = JSON.parse(read("data/directory.json"));
  } catch {
    throw new Error("The file data/directory.json could not be read.");
  }
  const { lines, faults } = readDirectory(list);
  if (faults.length) throw new Error(`The file data/directory.json has a wrong line. ${faults[0]}`);
  const asked = lines.filter((line) => line.agent);
  const origins = unique(asked.map((line) => new URL(line.page).origin));
  const next = {
    "_headers": (text) => headersWith(text, origins),
    "agent-manifest.json": (text) => put("agent-manifest.json", text, /"allowed_peers": *\[[^\]]*\]/, `"allowed_peers": ${json(unique([...origins, ...extra("allowed_peers")]), "  ")}`),
    "links.json": (text) => put("links.json", text, /"flatwing": *\{[^{}]*\}/, `"flatwing": ${json(linksOf(asked), "    ")}`),
  };
  return Object.fromEntries(FILES.filter((name) => existsSync(join(folder, name))).map((name) => [name, next[name](read(name))]));
}

/** The names of the files that do not say what the directory says. */
export const differences = (folder) => Object.entries(built(folder)).filter(([name, text]) => readFileSync(join(folder, name), "utf8") !== text).map(([name]) => name);

function main(args) {
  const folder = args.find((arg) => !arg.startsWith("--")) ?? fileURLToPath(new URL("..", import.meta.url));
  const other = differences(folder);
  if (args.includes("--check")) {
    if (other.length) throw new Error(`These files do not fit data/directory.json, so run build_directory.mjs: ${other.join(", ")}.`);
    return console.log("The files fit data/directory.json.");
  }
  const files = built(folder);
  for (const name of other) writeFileSync(join(folder, name), files[name]);
  console.log(other.length ? `Written: ${other.join(", ")}.` : "Nothing to write.");
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
