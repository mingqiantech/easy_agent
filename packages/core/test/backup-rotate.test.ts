import { describe, it, expect, beforeAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDatabase } from "../src/database.js";

/** 备份轮转（2026-11-23 体检项：39MB 无上限验证——实查 keep=3 生效中，补测试锁行为） */
describe("BackupManager 轮转", () => {
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ea-bkrot-"));
  beforeAll(() => {
    getDatabase(":memory:"); // 不碰生产库
  });

  it("keep=2：多轮备份后只留 2 份 .db，附属 MEMORY 文本连带清理", async () => {
    const { BackupManager } = await import("../src/backup/index.js");
    const fakeMem = path.join(DIR, "MEMORY.md");
    fs.writeFileSync(fakeMem, "# M\nv1\n");
    const bm = new BackupManager(path.join(DIR, "backups"), 2, [
      { label: "MEMORY.x", path: fakeMem },
    ]);
    const names: string[] = [];
    for (let i = 0; i < 4; i++) {
      fs.writeFileSync(fakeMem, `# M\nv${i + 2}\n`); // 变内容确保备份文件哈希不同名？名字带时间戳天然唯一
      const info = await bm.backup();
      names.push(info.name);
      await new Promise((r) => setTimeout(r, 20)); // 时间戳防重名
    }
    const left = (await bm.list()).map((b) => b.name);
    expect(left.length).toBe(2);
    // 最新两份在
    expect(left).toContain(names[3]);
    expect(left).toContain(names[2]);
    expect(left).not.toContain(names[0]);
    // 附属文件按 base 前缀连带清（旧份的 .MEMORY.x 不残留）
    const strays = fs
      .readdirSync(path.join(DIR, "backups"))
      .filter((f) => f.startsWith(names[0] + "."));
    expect(strays.length).toBe(0);
  });
});
