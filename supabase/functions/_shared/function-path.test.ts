import { getFunctionPathSegments } from "./function-path.ts";

Deno.test("returns path segments after the function name", () => {
  const request = new Request(
    "https://example.test/functions/v1/profile/settings/avatar",
  );
  const actual = getFunctionPathSegments(request, "profile");

  if (actual.join("/") !== "settings/avatar") {
    throw new Error(`Unexpected path segments: ${actual.join("/")}`);
  }
});

Deno.test("returns all path segments when the function name is absent", () => {
  const request = new Request(
    "https://example.test/functions/v1/profile/settings",
  );
  const actual = getFunctionPathSegments(request, "account");

  if (actual.join("/") !== "functions/v1/profile/settings") {
    throw new Error(`Unexpected path segments: ${actual.join("/")}`);
  }
});
