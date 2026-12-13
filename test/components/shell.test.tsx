import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import NotFound from "@/app/(console)/not-found";
import { Restricted } from "@/components/app/restricted";
import { TopBar } from "@/components/shell/top-bar";

describe("the console's states", () => {
  it("name the scope that is missing, and offer the way back", () => {
    const html = renderToStaticMarkup(<Restricted scope="read:roles" what="roles" />).replaceAll("&#x27;", "'");

    expect(html).toContain("You can't see roles");
    expect(html).toContain("read:roles");
    expect(html).toContain("Back to the overview");
  });

  it("say a page was not found", () => {
    expect(renderToStaticMarkup(<NotFound />)).toContain(">Not found<");
  });
});

describe("the top bar", () => {
  it("names the deployment beside its host", () => {
    const html = renderToStaticMarkup(
      <TopBar environment="Production" host="auth.acme.example" deadline={null} idleMinutes={60} />,
    );

    expect(html).toContain("Production");
    expect(html).toContain("auth.acme.example");
  });

  it("says the host alone for a deployment without a name", () => {
    const html = renderToStaticMarkup(
      <TopBar environment={null} host="auth.acme.example" deadline={null} idleMinutes={60} />,
    );

    expect(html).toContain("auth.acme.example");
    expect(html).not.toContain("cl-env-name");
  });

  it("leaves the session's time to the browser's clock", () => {
    const html = renderToStaticMarkup(
      <TopBar environment={null} host="auth.acme.example" deadline={Date.now() + 3_600_000} idleMinutes={60} />,
    );

    expect(html).not.toContain("Your session ends");
  });
});
