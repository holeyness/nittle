// the single machine-readable product identity. runtime labels, binary/package names, and
// manifest metadata all read from here. there are no command aliases: the binary is `name` only.
// the legacy name is only read to carry over old browser preferences.

const name = "nittle";
const legacyName = "diffle";

export const PRODUCT = {
  name,
  legacyName,
  displayName: "Nittle Review",
  description: "Local git diff viewer with inline comments and structured agent feedback",
  envPrefix: "NITTLE_",
  dataDir: ".nittle",
  accent: "38;5;105", // nittle indigo (ansi 256)
  author: { name: "Cody Williamson", url: "https://github.com/codywilliamson" },
  site: "https://nittle.dev", // docs site + the `curl https://nittle.dev/install | sh` host
  repository: "https://github.com/codywilliamson/nittle",
} as const;
