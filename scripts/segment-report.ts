/** Validates many instances of every segment design and reports how often each passes. */
import { TerrainGenerator } from "../src/game/sim/generator";
import { Course } from "../src/game/sim/course";
import { SEGMENTS } from "../src/game/sim/segments";
import { stageAt } from "../src/game/sim/config";

for (const seg of SEGMENTS) {
  for (const stageIdx of [seg.stages[0], 5 + seg.stages[0]]) {
    let ok = 0;
    const N = 30;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const g = new TerrainGenerator(1000 + i);
      const c = new Course();
      g.extendTo(c, 10); // opening
      // force this segment
      const b = new (require("../src/game/sim/segments").Builder)(g.rng, 0, stageAt(stageIdx).speed);
      seg.build(b);
      const it = (g as any).tryCommit(c, c.endX, b.layout(), seg.id, stageIdx);
      let n = it.next();
      while (!n.done) n = it.next();
      const r = n.value;
      if (r) ok++;
    }
    console.log(`${seg.id.padEnd(18)} stage ${String(stageIdx).padEnd(2)} speed ${stageAt(stageIdx).speed} pass ${ok}/${N}  ${((performance.now() - t0) / N).toFixed(1)} ms/try`);
  }
}
