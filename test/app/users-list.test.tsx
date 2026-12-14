import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { UsersList } from "@/app/(console)/users/users-list";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Page, User } from "@/core/management/schemas";

function user(changes: Partial<User> = {}): User {
  return {
    id: "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f",
    connection: "password",
    email: "ada@example.com",
    email_verified: true,
    is_active: true,
    has_password: true,
    password_changed_at: null,
    mfa_enrolled: false,
    passkey_count: 0,
    name: "Ada Lovelace",
    given_name: null,
    family_name: null,
    nickname: null,
    picture: null,
    locale: null,
    created_at: "2026-01-15T10:00:00Z",
    updated_at: "2026-01-15T10:00:00Z",
    app_metadata: {},
    ...changes,
  };
}

const page = (items: User[], total = items.length): Page<User> => ({ items, total, page: 1, per_page: 25 });
// The console's providers give the tooltips of the joined times their provider.
const render = (element: React.ReactElement) => renderToStaticMarkup(<TooltipProvider>{element}</TooltipProvider>);

describe("the users list", () => {
  it("has a header for every column", () => {
    const html = render(<UsersList users={page([user()])} search={undefined} canCreate />);

    for (const column of ["Person", "Sign-in method", "Status", "Second factor", "Joined"]) {
      expect(html).toContain(`<th scope="col">${column}</th>`);
    }
  });

  it("opens a person by their name, their address part of the link", () => {
    const html = render(<UsersList users={page([user()])} search={undefined} canCreate />);

    expect(html).toContain(
      '<a href="/users/3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f">Ada Lovelace<span class="cl-sub">ada@example.com</span></a>',
    );
    // The chevron is the same link again, for the pointer only.
    expect(html).toMatch(/<a class="cl-row-open" aria-hidden="true" tabindex="-1" href="\/users\/3f8e2d1c[^"]*">/);
  });

  it("names a person without a name by their address alone", () => {
    const html = render(<UsersList users={page([user({ name: null })])} search={undefined} canCreate />);

    expect(html).toContain('<a href="/users/3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f">ada@example.com</a>');
  });

  it("says each status in its one word", () => {
    const html = render(
      <UsersList
        users={page([
          user(),
          user({ id: "b", email_verified: false }),
          user({ id: "c", is_active: false, email_verified: false }),
        ])}
        search={undefined}
        canCreate
      />,
    );

    expect(html).toMatch(/cl-chip-in-place">.*Active<\/span>/);
    expect(html).toMatch(/cl-chip-attention">.*Address unconfirmed<\/span>/);
    expect(html).toMatch(/cl-chip-recommended">.*Deactivated<\/span>/);
  });

  it("shows the sign-in method and the second factor, or says there is none", () => {
    const html = render(
      <UsersList
        users={page([user({ connection: "staff", mfa_enrolled: true, passkey_count: 1 }), user({ id: "b" })])}
        search={undefined}
        canCreate
      />,
    );

    expect(html).toContain('<span class="cl-badge cl-badge-mono">staff</span>');
    expect(html).toContain("<td>Passkey</td>");
    expect(html).toContain('<span class="cl-sr-only">None</span>');
  });

  it("pages, keeping the search", () => {
    const html = render(<UsersList users={page([user()], 60)} search="ada" canCreate />);

    expect(html).toContain("1–25 of 60");
    expect(html).toContain('href="/users?q=ada&amp;page=2"');
  });

  it("says what was searched when nothing matches, with the way back", () => {
    const html = render(<UsersList users={page([])} search="grace" canCreate />);

    expect(html).toContain("No match");
    expect(html).toContain("No user&#x27;s email contains “grace”");
    expect(html).toContain('<a class="cl-btn cl-btn-secondary" href="/users">Clear the search</a>');
    expect(html).not.toContain("<table");
  });

  it("is empty for an operator who can create a user", () => {
    const html = render(<UsersList users={page([])} search={undefined} canCreate />);

    expect(html).toContain("No users yet");
    expect(html).toContain("Create the first one");
  });

  it("names the scope an operator who cannot create one lacks", () => {
    const html = render(<UsersList users={page([])} search={undefined} canCreate={false} />);

    expect(html).toContain("No users yet");
    expect(html).toContain('<code class="cl-word">create:users</code>');
    expect(html).not.toContain("Create the first one");
  });
});
