import { beforeEach, describe, expect, it, vi } from "vitest";

/** React's state, as one component keeps it across its renders: one cell per useState call, in order. */
const cells = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));

vi.mock("react", () => ({
  useState: <T>(initial: T) => {
    const at = cells.index++;
    if (!(at in cells.values)) cells.values[at] = initial;

    return [cells.values[at] as T, (next: T) => (cells.values[at] = next)] as const;
  },
}));

const { useStartOver } = await import("@/components/app/use-start-over");

/** A component calling the hook, rendered once each time it is called. */
function Form(version: string, startOver: () => void): void {
  cells.index = 0;
  useStartOver(version, startOver);
}

describe("starting a draft over when what Clavia holds changes", () => {
  beforeEach(() => {
    cells.values = [];
  });

  it("leaves the draft alone on the first render, and while the saved value stays the same", () => {
    const startOver = vi.fn();

    Form('[{"name":"plan"}]', startOver);
    Form('[{"name":"plan"}]', startOver);

    expect(startOver).not.toHaveBeenCalled();
  });

  it("starts it over once in the render that sees a new saved value, and not again after", () => {
    const startOver = vi.fn();

    Form("password", startOver);
    Form("password email", startOver);
    Form("password email", startOver);

    expect(startOver).toHaveBeenCalledTimes(1);
  });

  it("starts it over again for every later change, a change back included", () => {
    const startOver = vi.fn();

    Form("all", startOver);
    Form("granted", startOver);
    Form("all", startOver);

    expect(startOver).toHaveBeenCalledTimes(2);
  });
});
