export const requireTestDatabase = (url: string | undefined): string => {
  if (!url) throw new Error("TEST_DATABASE_URL is not set.");
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!name.endsWith("_test")) {
    throw new Error(
      `Refusing to use "${name}": the name of a test database must end with "_test".`,
    );
  }
  return url;
};
