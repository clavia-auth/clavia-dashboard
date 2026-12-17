import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { SEED } from "./clavia";

/**
 * The zone of the end-to-end stack's own DNS (clavia's `test/e2e`, its `dns` service), authoritative for
 * `e2e-customer.test`, where a test publishes a custom domain's `TXT` record. The stack resolves Clavia's lookups
 * through it, and reads the zone again a second after it changes (its Corefile, `reload 1s`). The file is beside the
 * seed output, in `.work/dns`, as clavia's scenarios write it (`test/e2e/Context/Zone.php`).
 */
export const CUSTOMER_ZONE = "e2e-customer.test";

const file = () => {
  if (!SEED) throw new Error("E2E_CLAVIA_SEED names the stack's work directory, where its DNS zone is.");

  return join(dirname(SEED), "dns", `db.${CUSTOMER_ZONE}`);
};

/** Publish a `TXT` record at `name`, a name under the zone. */
export async function publish(name: string, value: string): Promise<void> {
  if (!/^[A-Za-z0-9=_-]+$/.test(value)) throw new Error("A record value of the zone's own alphabet.");
  await write([...records(), `${label(name)} IN TXT "${value}"`]);
}

/** Withdraw every `TXT` record at `name`. */
export async function withdraw(name: string): Promise<void> {
  const at = `${label(name)} `;
  await write(records().filter((record) => !record.startsWith(at)));
}

function label(name: string): string {
  const suffix = `.${CUSTOMER_ZONE}`;
  if (!name.endsWith(suffix)) throw new Error(`${name} is not under ${CUSTOMER_ZONE}.`);
  const relative = name.slice(0, -suffix.length);
  if (!/^[a-z0-9_-]+(\.[a-z0-9-]+)*$/.test(relative)) throw new Error(`${name} is no name of the zone.`);

  return relative;
}

function records(): string[] {
  return readFileSync(file(), "utf8")
    .split("\n")
    .filter((line) => line.includes(" IN TXT "));
}

/**
 * The whole zone written again under a new serial (RFC 1035 §3.3.13: the DNS reloads a zone whose serial grew), by a
 * rename, so the DNS never reads half of it; then the time it takes to read it.
 */
async function write(lines: readonly string[]): Promise<void> {
  // Tenths of a second since 2023, within the 32 bits a serial holds until 2036.
  const serial = Math.floor((Date.now() / 1000 - 1_700_000_000) * 10);
  const zone = CUSTOMER_ZONE;
  const text =
    `$ORIGIN ${zone}.\n$TTL 1\n@ IN SOA ns.${zone}. hostmaster.${zone}. ${serial} 1 1 1 1\n` +
    `@ IN NS ns.${zone}.\nns IN A 198.18.53.2\n${lines.join("\n")}\n`;
  const draft = `${file()}.draft`;
  writeFileSync(draft, text);
  renameSync(draft, file());
  await new Promise((resolve) => setTimeout(resolve, 2_500));
}
