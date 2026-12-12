import "pixi.js/unsafe-eval";
import { Texture, TextureSource } from "pixi.js";
import type { PondWish } from "@/src/stores/useWishStore";
import { PondBoundary } from "../accepted-h/PondBoundary";
import { resolvePondBase } from "../accepted-h/pondScene";
import { distance, randomRange, type Point } from "../accepted-h/fishBehavior";
import { FlowField } from "../accepted-h/FlowField";
import { WishLeaf } from "../accepted-h/WishLeaf";
import { getVisibleWishLeafCount } from "../accepted-h/wishLeafFlow";
import { Fish } from "../h-lotus/Fish";
import { FoodPellet } from "../h-lotus/FoodPellet";
import { WaterRipples } from "../h-lotus/WaterRipples";
import { pushGrainsFromMouth, resolveGrainCollisions } from "../h-lotus/foodPhysics";
import { LotusFishCoupling } from "../h-lotus/lotusFishCoupling";
import { LOTUS_LAYOUT } from "../h-lotus/lotusLayout";
import { LotusSimulation, makeLotusBody } from "../h-lotus/lotusPhysics";
import { pondFishLength } from "../h-lotus/gardenPond";

const rect = { x: 0, y: 0, w: 1448, h: 1086 };
const expand = (p: Point) => ({ x: p.x * rect.w, y: p.y * rect.h });
export interface PondOptions {
  container: HTMLElement;
  onFeedRequest: (point: Point) => void;
  onWishLeafClick: (wish: PondWish) => void;
}

// Keep all simulation coordinates in the original artboard, independent of the
// camera. Pixi supplies dimensions to Fish and WishLeaf without a second GPU context.
export class PondLife {
  readonly fish: Fish[] = [];
  readonly foods: FoodPellet[] = [];
  readonly leaves: WishLeaf[] = [];
  readonly flow = new FlowField();
  readonly waves = new WaterRipples();
  readonly lotus = new LotusSimulation(
    LOTUS_LAYOUT.map((l) => makeLotusBody(l.id, { x: l.x, y: l.y }, l.radius)),
  );
  private readonly coupling = new LotusFishCoupling();
  private readonly proxy = new Texture({ source: new TextureSource({ width: 300, height: 138 }) });
  private readonly shade;
  readonly bounds;
  readonly lengths: number[] = [];
  elapsed = 0;
  constructor(
    readonly boundary: PondBoundary,
    readonly options: PondOptions,
  ) {
    boundary.setRect(rect);
    this.bounds = boundary.getBounds();
    const base = resolvePondBase();
    this.shade = (base.shadeSpots ?? []).map(expand);
    this.flow.setBounds(this.bounds);
    Object.assign(this.flow.inlet, expand(base.inlet));
    Object.assign(this.flow.outlet, expand(base.outlet));
    this.waves.resize(rect.w, rect.h);
    this.waves.setBoundary(boundary);
    const mobile = window.matchMedia("(max-width:760px)").matches;
    const speeds = mobile ? [42, 35, 39, 33, 44] : [48, 38, 44, 34, 52, 42, 36, 46];
    const count = mobile ? 5 : 7;
    const shadeFirst = Math.floor(Math.random() * count);
    for (let i = 0; i < count; i++) {
      const size = pondFishLength(rect.w, i, mobile);
      this.lengths.push(size);
      const angle = (i * Math.PI * 2) / count + randomRange(-0.26, 0.26);
      const { cx, cy, rx, ry } = this.bounds;
      let spawnPoint = boundary.clamp(
        {
          x: cx + Math.cos(angle) * rx * randomRange(0.18, 0.62),
          y: cy + Math.sin(angle) * ry * randomRange(0.18, 0.62),
        },
        54,
      );
      for (
        let attempt = 0;
        attempt < 36 && this.fish.some((f) => distance(f.position, spawnPoint) < (mobile ? 82 : 112));
        attempt++
      )
        spawnPoint = boundary.randomPoint(54);
      this.fish.push(
        new Fish(this.proxy, this.bounds, boundary, size / this.proxy.width, speeds[i % speeds.length], {
          spawnIndex: i,
          spawnCount: count,
          spawnPoint,
          shadeSeeker: i === shadeFirst || (!mobile && i === (shadeFirst + 3) % count),
          onTailWake: (p, s) => {
            if (boundary.contains(p)) this.waves.injectAt(p.x, p.y, s * 1.05);
          },
        }),
      );
    }
  }
  setWishes(wishes: PondWish[]) {
    this.leaves.splice(0).forEach((l) => l.destroy());
    const visible = wishes.filter((w) => w.visibility !== "private");
    visible.slice(0, getVisibleWishLeafCount(visible.length)).forEach((wish, i) => {
      this.leaves.push(
        new WishLeaf(
          wish,
          this.bounds,
          i,
          { drifting: this.proxy, fulfilled: this.proxy },
          (_, l) => this.open(l),
          this.flow,
        ),
      );
    });
  }
  resumeWishLeaves() {
    this.leaves.forEach((l) => l.setPaused(false));
  }
  open(leaf: WishLeaf) {
    this.resumeWishLeaves();
    leaf.setPaused(true);
    this.options.onWishLeafClick(leaf.wish);
  }
  getDefaultFeedPoint() {
    return this.boundary.clamp({ x: 724 + randomRange(-161, 161), y: 543 + randomRange(-64, 102) }, 54);
  }
  feedAt(p?: Point) {
    const origin = p && this.boundary.contains(p, 8) ? p : this.getDefaultFeedPoint();
    this.waves.injectAt(origin.x, origin.y, 2.7);
    const count = Math.floor(randomRange(5, 8));
    for (let i = 0; i < count; i++) this.foods.push(new FoodPellet(origin, this.bounds, this.boundary));
    this.fish.forEach((f) => f.seekFoodAt(origin, this.foods, this.bounds, this.boundary));
    return origin;
  }
  step(dt: number) {
    const { foods, flow, fish, bounds, boundary, leaves, waves } = this;
    const time = (this.elapsed += dt);
    for (let i = foods.length - 1; i >= 0; i--) {
      const pellet = foods[i],
        p = pellet.position;
      const drain = boundary.clamp(flow.outlet, pellet.collisionRadius + 6);
      if (distance(p, drain) < Math.min(bounds.rx, bounds.ry) * 0.12) pellet.retire();
      const falling = pellet.afloatSeconds < 0.32;
      if (pellet.update(dt, bounds, boundary, flow.getVelocity(p, bounds, time), waves.sampleAt(p))) {
        foods.splice(i, 1);
        pellet.destroy();
      } else if (falling && pellet.afloatSeconds >= 0.32) waves.injectAt(p.x, p.y, 0.65);
    }
    const settle = (passes: number) => {
      for (let i = 0; i < passes; i++) resolveGrainCollisions(foods);
      foods.forEach((f) => f.constrainAndSync(bounds, boundary));
    };
    settle(2);
    for (const f of fish) {
      const mouth = f.getMouthPosition();
      f.update(dt, time, bounds, boundary, foods, flow, fish, this.shade);
      pushGrainsFromMouth(
        foods.filter((g) => g.available && !f.isDrawingFood(g)),
        mouth,
        f.getMouthPosition(),
        f.getMouthRadius(),
        dt,
      );
    }
    settle(3);
    waves.update(dt);
    const contacts = fish.map((f) => this.coupling.sample(f, rect, dt));
    this.lotus.update(dt, contacts, (p) => {
      const w = waves.sampleAt(p);
      return {
        x: w.x + Math.sin(time * 0.42 + p.y * 0.01) * 0.018,
        y: w.y + Math.cos(time * 0.33 + p.x * 0.01) * 0.012,
        height: w.height,
      };
    });
    fish.forEach((f, i) => Object.assign(f.velocity, contacts[i].velocity));
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i];
      l.update(dt, time, bounds, flow, leaves);
      if (l.isArchivedVisual) leaves.splice(i, 1)[0].destroy();
    }
  }
  destroy() {
    [...this.fish, ...this.leaves, ...this.foods].forEach((o) => o.destroy());
    this.proxy.destroy(true);
    this.waves.destroy();
    this.boundary.destroy();
  }
}
