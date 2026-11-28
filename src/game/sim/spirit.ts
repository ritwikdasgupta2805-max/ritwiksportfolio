/** Level 7, the Spirit Realm: lays the hand-built floating-rock course (see scripts/build-spirit.ts). */
import type { Course } from "./course";
import { SPIRIT_DECOR, SPIRIT_FINISH, SPIRIT_FLOATS, SPIRIT_SPEED } from "./spiritLayout";

export function buildSpirit(course: Course) {
  course.floats = SPIRIT_FLOATS.map((f) => ({ ...f }));
  course.floatDecor = SPIRIT_DECOR;
  course.chunks = [{ id: course.nextId++, x0: -Infinity, x1: Infinity, stage: 0, speed: SPIRIT_SPEED, segment: "spirit", plan: [] }];
  course.finishX = SPIRIT_FINISH;
}
