import { parseArgs } from "node:util";

export const DEFAULT_PORT = 4125;

export type CliOptions = {
  readonly port: number;
  readonly open: boolean;
};

export function parseCliArguments(argv: readonly string[]): CliOptions {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      port: { type: "string" },
      open: { type: "boolean", default: true },
    },
    allowNegative: true,
    strict: true,
  });

  return {
    port: values.port === undefined ? DEFAULT_PORT : parsePort(values.port),
    open: values.open,
  };
}

function parsePort(value: string): number {
  const port = Number(value);
  const isValidPort = /^\d+$/.test(value) && port >= 1 && port <= 65535;

  if (!isValidPort) {
    throw new Error(`invalid --port "${value}": expected an integer from 1 to 65535`);
  }

  return port;
}
