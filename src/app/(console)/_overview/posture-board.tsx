"use client";

import type { Route } from "next";
import { useState } from "react";

import { Button, PostureCheck } from "@/components/clavia";
import type { PostureLine } from "@/core/posture";

/**
 * The security posture's lines: what needs attention first, each with its one action, and every check on demand. With
 * nothing needing attention, every check shows at once. `footnote` says what the checks could not cover.
 */
export function PostureBoard({ lines, footnote }: { lines: readonly PostureLine[]; footnote: React.ReactNode }) {
  const attention = lines.filter((line) => line.state === "attention");
  const [all, setAll] = useState(attention.length === 0);
  const shown = all ? lines : attention;

  return (
    <section className="cl-card" aria-labelledby="posture-title">
      <div className="cl-card-head">
        <div className="cl-card-heading">
          <h2 id="posture-title" className="cl-card-title">
            Security posture
          </h2>
          <p className="cl-card-desc">Checked as this page loaded, against what Clavia’s Management API reports.</p>
        </div>
        {lines.length === 0 ? null : (
          <div className="cl-segmented" role="group" aria-label="Show">
            <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>
              Needs attention · {attention.length}
            </button>
            <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
              All checks · {lines.length}
            </button>
          </div>
        )}
      </div>
      <div className="cl-card-body cl-flush">
        {shown.length === 0 ? (
          <p className="cl-posture-quiet">
            {lines.length === 0 ? "No check could be run." : "Nothing needs your attention."}
          </p>
        ) : (
          shown.map((line) => (
            <PostureCheck
              key={line.key}
              state={line.state}
              title={line.title}
              action={
                line.action === null ? undefined : (
                  <Button
                    href={line.action.href as Route}
                    size="sm"
                    variant={line.state === "attention" ? "primary" : "secondary"}
                  >
                    {line.action.label}
                  </Button>
                )
              }
            >
              {line.body}
            </PostureCheck>
          ))
        )}
        {footnote === null ? null : <p className="cl-posture-note">{footnote}</p>}
      </div>
    </section>
  );
}
