import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export type TemporaryFolder = {
  readonly path: string;
  readonly write: (relativePath: string, content: string) => Promise<string>;
  readonly makeFolder: (relativePath: string) => Promise<string>;
};

export async function withTemporaryFolder(run: (folder: TemporaryFolder) => Promise<void>): Promise<void> {
  const path = await mkdtemp(join(tmpdir(), "minimal-skills-manager-"));

  try {
    await run({
      path,
      write: async (relativePath, content) => {
        const target = join(path, relativePath);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, content);
        return target;
      },
      makeFolder: async (relativePath) => {
        const target = join(path, relativePath);
        await mkdir(target, { recursive: true });
        return target;
      },
    });
  } finally {
    await rm(path, { recursive: true, force: true });
  }
}
