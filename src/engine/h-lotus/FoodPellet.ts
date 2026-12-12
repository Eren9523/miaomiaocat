import { FoodPellet as HistoricalFoodPellet } from "../accepted-h/FoodPellet";
import { clampToEllipse, randomRange, type Point, type PondBounds } from "../accepted-h/fishBehavior";
import type { PondBoundary } from "../accepted-h/PondBoundary";
import { sweptGrainContact } from "./foodPhysics";
import type { WaterSample } from "./lotusPhysics";

export class FoodPellet extends HistoricalFoodPellet {
  private floatingAge = 0;
  private fadeAt = randomRange(22, 29);
  private bob = 0;
  private owner: object | null = null;
  private claimUntil = 0;
  expired = false;
  readonly surfaceVelocity = { x: randomRange(-9, 9), y: randomRange(-7, 7) };
  readonly previousPosition: Point;
  private readonly driftPhase = randomRange(0, Math.PI * 2);
  private readonly tumble = randomRange(-0.15, 0.15);
  readonly grainRadius = randomRange(3.1, 4.1);

  get collisionRadius() { return this.grainRadius; }
  get afloatSeconds() { return this.floatingAge; }
  get available() { return !this.eaten && !this.expired && this.floatingAge >= 0.32 && this.floatingAge < this.fadeAt; }

  availableFor(owner: object) { return this.available && (!this.owner || this.owner === owner || this.floatingAge >= this.claimUntil); }
  claim(owner: object) { this.owner = owner; this.claimUntil = this.floatingAge + 0.5; }
  release(owner: object) { if (this.owner === owner) this.owner = null; }
  retire() { this.fadeAt = Math.min(this.fadeAt, this.floatingAge); this.owner = null; }

  constructor(origin: Point, bounds: PondBounds, boundary: PondBoundary | null = null) {
    super(origin, bounds, boundary);
    this.previousPosition = { ...this.position };
    const radius = this.grainRadius;
    const colors = [0x9a693d, 0xac7b47, 0x885a35, 0xb78651];
    const color = colors[Math.floor(Math.random() * colors.length)];
    this.view.clear()
      .ellipse(0.5, 1.2, radius * 1.12, radius * 0.78).fill({ color: 0x163d32, alpha: 0.2 })
      .roundPoly(0, 0, radius, 7, radius * 0.38, 0.2).fill(color)
      .ellipse(-radius * 0.2, -radius * 0.24, radius * 0.6, radius * 0.35).fill({ color: 0xe1bb7c, alpha: 0.48 })
      .circle(radius * 0.32, radius * 0.18, radius * 0.13).fill({ color: 0x69482d, alpha: 0.55 });
    this.view.rotation = randomRange(0, Math.PI * 2);
    this.view.eventMode = "none";
  }

  override update(deltaSeconds: number, bounds: PondBounds, boundary: PondBoundary | null = null, current: Point = { x: 0, y: 0 }, wave: WaterSample = { x: 0, y: 0, height: 0 }) {
    if (this.eaten || this.expired) return true;
    const duration = Math.max(0, Math.min(deltaSeconds, 0.05));
    this.floatingAge += duration;
    const fade = Math.max(0, Math.min(1, (this.floatingAge - this.fadeAt) / 3));
    this.view.alpha = 1 - fade * fade * (3 - 2 * fade);
    this.expired = fade >= 1;
    this.bob = Math.sin(this.floatingAge * 2.2 + this.driftPhase) * 0.5 + Math.max(-1.5, Math.min(1.5, wave.height * 0.65));
    const landing = Math.max(0, 1 - this.floatingAge / 0.32);
    this.bob -= landing * landing * 12;
    this.view.scale.set(1 + Math.sin(this.floatingAge * 2 + this.driftPhase) * 0.025, 1 - fade * 0.18);
    Object.assign(this.previousPosition, this.position);
    const blend = 1 - Math.exp(-duration * 1.8);
    const targetX = current.x * 0.16 + Math.sin(this.floatingAge * 0.71 + this.driftPhase) * 0.8 + Math.max(-3, Math.min(3, wave.x * 0.65));
    const targetY = current.y * 0.16 + Math.cos(this.floatingAge * 0.53 + this.driftPhase) * 0.6 + Math.max(-3, Math.min(3, wave.y * 0.65));
    this.surfaceVelocity.x += (targetX - this.surfaceVelocity.x) * blend;
    this.surfaceVelocity.y += (targetY - this.surfaceVelocity.y) * blend;
    this.position.x += this.surfaceVelocity.x * duration;
    this.position.y += this.surfaceVelocity.y * duration;
    this.view.rotation += this.tumble * duration;
    this.constrainAndSync(bounds, boundary);
    return this.expired;
  }

  constrainAndSync(bounds: PondBounds, boundary: PondBoundary | null = null) {
    const padding = this.collisionRadius + 6;
    const position = boundary ? boundary.clamp(this.position, padding) : clampToEllipse(this.position, bounds, padding);
    const correctionX = position.x - this.position.x;
    const correctionY = position.y - this.position.y;
    const correctionLength = Math.hypot(correctionX, correctionY);
    if (correctionLength > 0.001) {
      const inwardX = correctionX / correctionLength;
      const inwardY = correctionY / correctionLength;
      const incoming = this.surfaceVelocity.x * inwardX + this.surfaceVelocity.y * inwardY;
      if (incoming < 0) {
        this.surfaceVelocity.x -= incoming * inwardX * 1.2;
        this.surfaceVelocity.y -= incoming * inwardY * 1.2;
      }
    }
    this.position.x = position.x;
    this.position.y = position.y;
    this.view.position.set(this.position.x, this.position.y + this.bob);
  }

  tryConsume(previousMouth: Point, mouth: Point, mouthRadius: number) {
    if (!this.available || !sweptGrainContact(this.previousPosition, this.position, previousMouth, mouth, this.collisionRadius + mouthRadius)) return false;
    this.markEaten();
    this.view.visible = false;
    return true;
  }
}
