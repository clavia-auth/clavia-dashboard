import { PageSkeleton } from "@/components/clavia";

/**
 * Shown at once on every navigation inside the console, while the page streams in: a section with a narrower wait
 * of its own (an API's authorization) keeps its frame and waits in its card instead.
 */
export default function Loading() {
  return <PageSkeleton />;
}
