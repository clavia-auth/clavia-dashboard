import "server-only";

import { cache } from "react";

/** The render's clock, read once per request: how long a webhook has failed, whether a rotated secret still signs. */
export const renderedAt = cache(() => Date.now());
