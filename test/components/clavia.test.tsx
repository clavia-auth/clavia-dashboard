import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Route } from "next";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  Badge,
  Button,
  Card,
  ConsequenceDialog,
  EmptyState,
  EnvironmentBadge,
  Field,
  FilePicker,
  Identifier,
  Notice,
  PageSkeleton,
  Pager,
  PostureCheck,
  SecretOnce,
  StatusChip,
  Switch,
  TableSkeleton,
  Tabs,
  Verbatim,
  canConfirm,
  isState,
  maskSecret,
  MoreMenu,
  pageCount,
  pageFrom,
  pageHref,
  pageSummary,
  verbatimParts,
} from "@/components/clavia";

const DIR = fileURLToPath(new URL("../../src/components/clavia/", import.meta.url));
const SHELL = fileURLToPath(new URL("../../src/components/shell/", import.meta.url));
const read = (name: string) => readFileSync(DIR + name, "utf8");
const render = (element: React.ReactElement) => renderToStaticMarkup(element);
const noop = () => {};

describe("the rules", () => {
  it("lets a confirmation without a word go ahead at once", () => {
    expect(canConfirm(undefined, "")).toBe(true);
  });

  it("waits for the word typed exactly, case and spaces included", () => {
    expect(canConfirm("Billing admin", "")).toBe(false);
    expect(canConfirm("Billing admin", "billing admin")).toBe(false);
    expect(canConfirm("Billing admin", "Billing admin ")).toBe(false);
    expect(canConfirm("Billing admin", "Billing admin")).toBe(true);
  });

  it("masks a secret, keeping its first six and last four characters", () => {
    const secret = "cs_live_7hJ2kQ9vX4nB8mR1tY6pL3wZ0aE5sD2fG";
    const masked = maskSecret(secret);
    expect(masked.startsWith("cs_liv")).toBe(true);
    expect(masked.endsWith("D2fG")).toBe(true);
    expect(masked).not.toContain("7hJ2kQ9v");
    expect(masked).toHaveLength(secret.length);
  });

  it("shows nothing of a short secret", () => {
    expect(maskSecret("short")).toBe("••••••••");
  });

  it("keeps every hyphen with the character after it, so none can end a line", () => {
    const secret = "i3J-OEarUl--7P-3UJ-";
    const parts = verbatimParts(secret);
    expect(parts).toEqual(["i3J", "-O", "EarUl", "--7", "P", "-3", "UJ", "-"]);
    expect(parts.join("")).toBe(secret);
    expect(parts.slice(0, -1).every((part) => !part.endsWith("-"))).toBe(true);
    expect(verbatimParts("acme")).toEqual(["acme"]);
    expect(verbatimParts("")).toEqual([]);
  });

  it("knows the four states and no others", () => {
    expect(["in-place", "attention", "recommended", "irreversible"].every(isState)).toBe(true);
    expect(isState("warning")).toBe(false);
    expect(isState("toString")).toBe(false);
  });
});

describe("the styles", () => {
  const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/i;

  // The design system's own styles, and the console frame built on them.
  const STYLESHEETS = [DIR + "clavia.css", SHELL + "shell.css"];

  it("hold no raw colour outside tokens.css", () => {
    const files = readdirSync(DIR)
      .filter((name) => /\.(css|tsx?)$/.test(name) && name !== "tokens.css")
      .map((name) => DIR + name);
    for (const file of [...files, SHELL + "shell.css"]) {
      expect(COLOUR.test(readFileSync(file, "utf8")), file).toBe(false);
    }
  });

  it("use only tokens that tokens.css defines", () => {
    const defined = new Set([...read("tokens.css").matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));
    for (const file of STYLESHEETS) {
      const used = [...readFileSync(file, "utf8").matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]);
      expect(
        used.filter((name) => !defined.has(name)),
        file,
      ).toEqual([]);
    }
  });

  it("define every token in both schemes", () => {
    const tokens = read("tokens.css");
    const block = (selector: string) => tokens.split(selector)[1].split("}")[0];
    const names = (css: string) => [...css.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]).sort();
    expect(names(block('[data-theme="dark"] {'))).toEqual(names(block('[data-theme="light"] {')));
  });

  it("restyle no page that does not use them: class selectors only", () => {
    for (const file of STYLESHEETS) {
      const rules = readFileSync(file, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/@media[^{]*\{/g, "")
        .split("}")
        .map((rule) => rule.split("{")[0].trim())
        .filter(Boolean);
      for (const selector of rules.flatMap((rule) => rule.split(",")).map((part) => part.replace(/\s+/g, " ").trim())) {
        expect(selector.replace(/^:where\( /, ":where("), `${file}: ${selector}`).toMatch(
          /^(?::where\()?(?:\[data-theme="dark"\] |\.dark )?\.cl-/,
        );
      }
    }
  });
});

describe("the components", () => {
  it("say a state in words, its own or a more exact one", () => {
    expect(render(<StatusChip state="attention" />)).toContain("Needs attention");
    const active = render(<StatusChip state="in-place">Active</StatusChip>);
    expect(active).toContain("cl-chip-in-place");
    expect(active).toContain("Active");
    expect(active).toContain('aria-hidden="true"');
  });

  it("render a button, or a link that looks like one", () => {
    expect(render(<Button variant="primary">Create user</Button>)).toBe(
      '<button type="button" class="cl-btn cl-btn-primary">Create user</button>',
    );
    const link = render(
      <Button href="/users" size="sm">
        Users
      </Button>,
    );
    expect(link).toMatch(/^<a [^>]*class="cl-btn cl-btn-secondary cl-btn-sm"/);
  });

  it("mark the current tab, and show a count only when there is one", () => {
    const html = render(
      <Tabs
        items={[
          { label: "Profile", href: "/users/1" as Route, current: true },
          { label: "Roles", href: "/users/1/roles" as Route, count: 2 },
          { label: "Activity", href: "/users/1/activity" as Route },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Sections"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html.match(/cl-tab-count/g)).toHaveLength(1);
  });

  it("label a field's control and describe it by its help, or by its error", () => {
    const help = render(
      <Field label="Email" help="A new address starts unverified.">
        <input className="cl-input" />
      </Field>,
    );
    const id = /<input[^>]* id="([^"]+)"/.exec(help)?.[1];
    expect(id).toBeTruthy();
    expect(help).toContain(`for="${id}"`);
    expect(help).toContain(`aria-describedby="${id}-note"`);
    expect(help).not.toContain("aria-invalid");

    const error = render(
      <Field label="Email" error="Not an address.">
        <input className="cl-input" />
      </Field>,
    );
    expect(error).toContain('aria-invalid="true"');
    expect(error).toContain('class="cl-field-error"');
  });

  it("render a switch as a labelled checkbox with the switch role, sent with its name", () => {
    const html = render(<Switch label="Require DPoP" help="Tokens are bound to a key." name="dpop" defaultChecked />);
    expect(html).toContain('role="switch"');
    expect(html).toContain('name="dpop"');
    expect(html).toContain("checked");
    expect(html).toMatch(/<label for="[^"]+" class="cl-field-label">Require DPoP<\/label>/);
  });

  it("render a file picker as the browser's file input, hidden from sight only, labelled by its button", () => {
    const html = render(
      <FilePicker label="Choose a logo…" name="logo" accept="image/png,image/webp" aria-describedby="logo-help" />,
    );
    const input = /<input[^>]*>/.exec(html)?.[0] ?? "";
    const id = /id="([^"]+)"/.exec(input)?.[1];
    expect(id).toBeTruthy();
    // A real file input, sent with its form, taking only what it accepts, and kept in the tab order.
    expect(input).toContain('type="file"');
    expect(input).toContain('name="logo"');
    expect(input).toContain('accept="image/png,image/webp"');
    expect(input).toContain('class="cl-file-input"');
    expect(input).not.toContain("tabindex");
    expect(input).not.toContain("aria-hidden");
    // Named by the button's words, described by the file chosen and the help.
    expect(input).toContain(`aria-labelledby="${id}-button"`);
    expect(input).toContain(`aria-describedby="${id}-chosen logo-help"`);
    expect(input).not.toContain("aria-invalid");
    // The button is the input's label, so a click opens the picker; assistive technology hears the input instead.
    expect(html).toContain(
      `<label id="${id}-button" for="${id}" class="cl-btn cl-btn-secondary cl-btn-sm cl-file-button" aria-hidden="true">Choose a logo…</label>`,
    );
    expect(html).toContain(`<span id="${id}-chosen" class="cl-file-chosen cl-muted">No file chosen</span>`);
  });

  it("name a file picker by aria-label when given, and mark it invalid after a refusal", () => {
    const html = render(<FilePicker label="Upload…" aria-label="Upload the metadata document" aria-invalid />);
    expect(html).toContain('aria-label="Upload the metadata document"');
    expect(html).not.toContain("aria-labelledby");
    expect(html).toContain('aria-invalid="true"');
  });

  it("show a file picker's focus on its button, and keep its input out of sight but not out of reach", () => {
    const css = read("clavia.css");
    const rule = (selector: string) => css.split(`${selector} {`)[1]?.split("}")[0] ?? "";
    expect(rule(".cl-file-input:focus-visible + .cl-file-button")).toContain("outline: 2px solid var(--focus)");
    const hidden = rule(".cl-file-input");
    expect(hidden).toContain("position: absolute");
    expect(hidden).not.toMatch(/display:\s*none|visibility:\s*hidden/);
    // It wraps at a phone's width rather than overflowing.
    expect(rule(".cl-file-picker")).toContain("flex-wrap: wrap");
    expect(rule(".cl-file-chosen")).toContain("overflow-wrap: anywhere");
  });

  it("print a value copied by hand so that no line ends on a hyphen, and break it at any character", () => {
    expect(render(<Verbatim value="kQ9-vX4" />)).toBe(
      '<span class="cl-verbatim">kQ9<span class="cl-verbatim-keep">-v</span>X4</span>',
    );
    expect(render(<Identifier value="5Hn0-kid" />)).toContain('<span class="cl-verbatim-keep">-k</span>');
    const css = read("clavia.css");
    const rule = (selector: string) => css.split(`${selector} {`)[1]?.split("}")[0] ?? "";
    // A browser prefers to break after a hyphen; breaking anywhere, evenly, it no longer does.
    expect(rule(".cl-secret-value")).toContain("word-break: break-all");
    expect(rule(".cl-id-value")).toContain("word-break: break-all");
    expect(rule(".cl-verbatim-keep")).toContain("white-space: nowrap");
  });

  it("copy an identifier with a button that says what it copies", () => {
    expect(render(<Identifier value="acme-reports" label="Client ID" />)).toContain('aria-label="Copy Client ID"');
    expect(render(<Identifier value="acme-reports" copyable={false} />)).not.toContain("<button");
  });

  it("announce a danger notice, and only that one", () => {
    expect(render(<Notice tone="danger" title="Switched off" />)).toContain('role="alert"');
    expect(render(<Notice title="Read only" />)).toContain('role="note"');
  });

  it("render the plain parts", () => {
    expect(render(<Badge mono>acme-workforce</Badge>)).toBe(
      '<span class="cl-badge cl-badge-mono">acme-workforce</span>',
    );
    expect(render(<EnvironmentBadge name="Production" host="auth.acme.example" />)).toContain("auth.acme.example");
    expect(
      render(
        <Card title="Profile" footer="Save">
          body
        </Card>,
      ),
    ).toContain('<h2 class="cl-card-title">Profile</h2>');
    expect(render(<EmptyState title="No passkeys">They add them themselves.</EmptyState>)).toContain("cl-empty-text");
    expect(render(<PostureCheck state="in-place" title="PKCE everywhere" />)).toContain("In place");
  });
});

describe("a confirmation", () => {
  const base = {
    open: true,
    title: "Delete Grace Hopper?",
    confirmLabel: "Delete user",
    onConfirm: noop,
    onCancel: noop,
  };

  it("is not confirmable before the word is typed", () => {
    const html = render(<ConsequenceDialog {...base} irreversible confirmWord="grace@acme.example" />);
    expect(html).toMatch(/<button type="button" class="cl-btn cl-btn-danger" disabled="">Delete user<\/button>/);
    expect(html).toContain("Cannot be undone");
    expect(html).toContain('<span class="cl-word">grace@acme.example</span>');
  });

  it("is confirmable at once when there is no word, with the primary button", () => {
    const html = render(<ConsequenceDialog {...base} confirmLabel="End 3 sessions" />);
    expect(html).toMatch(/class="cl-btn cl-btn-primary">End 3 sessions<\/button>/);
    expect(html).not.toContain("disabled");
  });

  it("puts the focus on Cancel", () => {
    expect(render(<ConsequenceDialog {...base} />)).toMatch(
      /<button type="button" class="cl-btn cl-btn-secondary" data-autofocus="true">Cancel<\/button>/,
    );
  });

  it("says what stops and what keeps working", () => {
    const html = render(
      <ConsequenceDialog {...base} stops="Every session." keeps="The audit log." steps={["One", "Two"]} />,
    );
    expect(html).toContain("Stops working");
    expect(html).toContain("Keeps working");
    expect(html.match(/<li>/g)).toHaveLength(2);
  });

  it("renders nothing of itself while closed", () => {
    expect(render(<ConsequenceDialog {...base} open={false} />)).not.toContain("Delete Grace Hopper?");
  });
});

describe("a secret shown once", () => {
  const secret = "cs_live_7hJ2kQ9vX4nB8mR1tY6pL3wZ0aE5sD2fG";

  it("starts masked", () => {
    const html = render(<SecretOnce title="Store the client secret now" secret={secret} />);
    expect(html).not.toContain(secret);
    expect(html).toContain(maskSecret(secret));
  });

  it("prints the secret, masked or not, so that no line ends on a hyphen", () => {
    // Masked, it still shows its first six characters, hyphens included.
    const html = render(
      <SecretOnce title="Store the access token now" secret="Zy-w2F8W8pKOD-ihD5_b21Vti9vO9vWQOL6_1Ac" />,
    );
    expect(html).toContain(
      '<span class="cl-secret-value"><span class="cl-verbatim">Zy<span class="cl-verbatim-keep">-w</span>2F•',
    );
  });

  it("cannot be closed before the operator says it is stored", () => {
    const html = render(<SecretOnce title="Store the client secret now" secret={secret} onDone={noop} />);
    expect(html).toMatch(/<button type="button" class="cl-btn cl-btn-primary" disabled="">Done<\/button>/);
    expect(html).toContain("I have stored it somewhere safe");
  });
});

describe("a More menu", () => {
  it("is a button that says it opens a menu, closed until asked", () => {
    const html = render(<MoreMenu items={[{ label: "Delete user…", onSelect: noop, danger: true }]} />);

    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="menu"');
  });

  it("is nothing when there is nothing to do", () => {
    expect(render(<MoreMenu items={[]} />)).toBe("");
  });
});

describe("a pager", () => {
  it("keeps the list's query and changes only the page", () => {
    expect(pageHref("/users", { q: "ada", page: "3" }, 2)).toBe("/users?q=ada&page=2");
    expect(pageHref("/users", { q: "ada" }, 1)).toBe("/users?q=ada");
    expect(pageHref("/users", { q: "", other: undefined }, 1)).toBe("/users");
  });

  it("says where the page sits", () => {
    expect(pageSummary(1, 25, 213)).toBe("1–25 of 213");
    expect(pageSummary(9, 25, 213)).toBe("201–213 of 213");
    expect(pageSummary(1, 25, 18402)).toBe("1–25 of 18,402");
    expect(pageSummary(1, 25, 0)).toBe("No results");
  });

  it("reads the page from the query, page 1 for anything but a positive integer", () => {
    expect(pageFrom("3")).toBe(3);
    expect(pageFrom(["2", "5"])).toBe(2);
    for (const value of [undefined, "", "0", "-1", "1.5", "two", "02x"]) {
      expect(pageFrom(value), String(value)).toBe(1);
    }
  });

  it("counts at least one page", () => {
    expect(pageCount(25, 0)).toBe(1);
    expect(pageCount(25, 25)).toBe(1);
    expect(pageCount(25, 26)).toBe(2);
  });

  it("links the pages that exist, and disables the others", () => {
    const html = render(<Pager path="/users" query={{ q: "ada" }} page={1} perPage={25} total={60} />);
    expect(html).toContain('aria-label="Pages"');
    expect(html).toMatch(
      /<button type="button" class="cl-btn cl-btn-secondary cl-btn-sm" disabled="">Previous<\/button>/,
    );
    expect(html).toMatch(/<a class="cl-btn cl-btn-secondary cl-btn-sm" href="\/users\?q=ada&amp;page=2">Next<\/a>/);
  });
});

describe("what stands in while a page streams in", () => {
  it("is a page's head and its card, said to be loading", () => {
    const html = render(<PageSkeleton />);
    expect(html).toMatch(/^<div class="cl-loading" aria-busy="true" aria-label="Loading">/);
    expect(html).toContain(
      '<div class="cl-head"><div class="cl-head-text"><span class="cl-skeleton cl-skeleton-heading">',
    );
    expect(html).toContain('<section class="cl-card"><span class="cl-skeleton cl-skeleton-page"></span></section>');
  });

  it("is a table's rows, a bar per cell", () => {
    const html = render(<TableSkeleton columns={3} rows={2} />);
    expect(html).toMatch(/^<div class="cl-skeleton-table" aria-busy="true" aria-label="Loading">/);
    expect(html.match(/class="cl-skeleton-table-row"/g)).toHaveLength(2);
    expect(html.match(/class="cl-skeleton cl-skeleton-cell"/g)).toHaveLength(6);
  });
});

describe("the design system", () => {
  it("stands alone: no shadcn, Radix or Tailwind is a dependency", () => {
    const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as Record<
      string,
      Record<string, string> | undefined
    >;
    const names = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})];

    expect(
      names.filter((name) =>
        /^(?:shadcn|radix-ui|@radix-ui\/.*|tailwindcss|@tailwindcss\/.*|tw-animate-css|class-variance-authority|cmdk)$/.test(
          name,
        ),
      ),
    ).toEqual([]);
  });
});
