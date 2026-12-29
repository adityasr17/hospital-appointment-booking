// The existing Render web service runs npm install with server/ as its root.
if (process.env.RENDER === "true") {
  require("node:child_process").execFileSync(
    process.execPath,
    [process.env.npm_execpath, "run", "build:client"],
    { stdio: "inherit" },
  );
}
