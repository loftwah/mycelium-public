// Allow an explicit comparison against another installed WebKit. Never change
// pointer coordinates or retry a failed test with a different engine.
module.exports = async function launchBrowser(engine) {
  const executablePath =
    engine.name() === "webkit" ? process.env.TEST_WEBKIT_PATH : undefined;
  const browser = await engine.launch(executablePath ? { executablePath } : {});
  console.log(
    engine.name(),
    browser.version(),
    executablePath || engine.executablePath(),
  );
  return browser;
};
