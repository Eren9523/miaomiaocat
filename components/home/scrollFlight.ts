// Scroll positions and the pencil tip share document space. Cache the poses on
// resize so scrolling, scroll restoration and reverse scrubbing run the same track.
type Pose = [time: number, x: number, y: number, width: number, bank: number];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const range = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);
const q = (x: number) => Math.round(x * 100) / 100;
function sample(keys: Pose[], t: number) {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < t) i++;
  const a = keys[i - 1],
    b = keys[i],
    prev = keys[i - 2] || a,
    next = keys[i + 1] || b;
  const u = range(t, a[0], b[0]),
    dt = b[0] - a[0];
  // Hermite tangents account for unequal durations between poses.
  return [1, 2, 3, 4].map((k) => {
    const out = prev === a ? 0 : (dt * (b[k] - prev[k])) / (b[0] - prev[0]);
    const into = next === b ? 0 : (dt * (next[k] - a[k])) / (next[0] - a[0]);
    return q(a[k] + (b[k] - a[k]) * smooth(u) + u * (1 - u) * ((1 - u) * out - u * into));
  });
}
function makeTrack(keys: Pose[], drawFrom: number) {
  const count = 264;
  const points = Array.from({ length: count + 1 }, (_, i) =>
    sample(keys, i / count)
      .slice(0, 2)
      .join(","),
  );
  return (t: number) => {
    const [x, y, width, bank] = sample(keys, t);
    // The tail retracts into the nib at landing, leaving the controls clear.
    const end = Math.floor(t * count);
    const begin = Math.floor(Math.max(Math.min(t, drawFrom), t - Math.min(0.34, (1 - t) * 1.9)) * count);
    const path = "M" + points.slice(begin, end + 1).join(" ") + " " + x + "," + y;
    return { x, y, width, bank, path };
  };
}

function layout(node: HTMLElement) {
  let x = 0,
    y = 0;
  for (let p: HTMLElement | null = node; p; p = p.offsetParent as HTMLElement | null) {
    x += p.offsetLeft;
    y += p.offsetTop;
  }
  return { x, y, w: node.offsetWidth, h: node.offsetHeight };
}
export function mountFlight(root: HTMLElement, stopped: boolean) {
  const find = (s: string) => root.querySelector<HTMLElement>(s)!;
  const carrier = find(".flight-cat"),
    cat = find(".dj-cat");
  const ink = root.querySelector<SVGPathElement>("#flight-ink")!;
  const sparks = Array.from(root.querySelectorAll<SVGGElement>(".ink-twinkle"));
  const flash = root.querySelector<SVGGElement>(".flight-flash")!;
  const rail = root.querySelector<SVGSVGElement>(".ink-rail")!;
  const cover = find(".pop-cover"),
    art = find(".pop-art");
  const acts = [".writing-film", ".lab", ".break-time"].map(find);
  const tape = find(".cinema");
  const scenes = acts.map((act, i) => {
    const cut = find(".cut-" + i);
    return {
      act,
      cut,
      glyphs: [...cut.querySelectorAll<SVGSVGElement>(".story-word svg")],
      heading: [...act.querySelectorAll<HTMLElement>("h2 .type-pop, h2 span")],
    };
  });
  const set = (el: HTMLElement, key: string, n: number) => {
    const value = (Math.round(n * 1000) / 1000).toString();
    if (el.style.getPropertyValue(key) !== value) el.style.setProperty(key, value);
  };
  const active = (el: HTMLElement, on: boolean) => {
    if (el.dataset.active !== String(on)) el.dataset.active = String(on);
  };
  const reduced = () => {
    [cover, tape, ...acts].forEach((el, i) => {
      set(el, "--p", i ? 1 : 0);
      active(el, true);
    });
    scenes.forEach(({ heading }) => heading.forEach((c) => c.style.removeProperty("transform")));
    cat.removeAttribute("tabindex");
    carrier.removeAttribute("style");
    carrier.classList.remove("after-dark");
    delete carrier.dataset.flying;
    ink.removeAttribute("d");
  };
  if (stopped) {
    reduced();
    return;
  }
  function measure() {
    const h = window.innerHeight,
      w = root.clientWidth;
    const small = matchMedia("(max-width:760px), (max-aspect-ratio:4/5)").matches;
    const hero = art.getBoundingClientRect(),
      hx = hero.left + (hero.width * 80) / 820,
      hy = hero.top + scrollY + (hero.width * 592) / 820;
    const start: Pose = [0, hx, hy, hero.width, 0];
    const max = Math.max(0, root.offsetHeight - h);
    const anchors = acts.map(layout);
    const player = layout(find(".film-player")),
      sheet = layout(find(".stack")),
      heading = layout(find(".break-heading"));
    const restW = small ? Math.min(115, w * 0.245) : Math.min(205, w * 0.137, h * 0.209);
    const land: Pose[] = [
      small
        ? [1, anchors[0].x + anchors[0].w - restW, anchors[0].y + Math.min(48, w * 0.1) + 4, restW, 8]
        : [1, player.x + player.w - restW * 1.1, player.y - 3, restW, 9],
      small
        ? [1, anchors[1].x + w * 0.67, anchors[1].y + 52, restW, 6]
        : [1, sheet.x + sheet.w * 0.47, sheet.y - 8, restW, 15],
      small
        ? [1, w * 0.39, heading.y - 6, restW, 13]
        : [1, heading.x + heading.w * 0.55, heading.y + heading.h * 0.7, restW * 1.19, 6],
    ];
    const rects = scenes.map(({ cut }) => layout(cut));
    const ends = anchors.map((a, i) => Math.min(max, a.y - (i === 2 ? 0.1 : 0.045) * h));
    const starts = rects.map((r, i) =>
      i
        ? Math.min(
            ends[i] - 0.46 * h,
            Math.max(ends[i - 1] + 0.034 * h, Math.min(r.y - h * 0.97, land[i - 1][2] - restW * 0.66)),
          )
        : Math.max(0, hy - 0.76 * h),
    );
    const tracks = rects.map(({ y, h: height }, i) => {
      const middle = y + height * 0.5;
      const size = small ? Math.min(w * 0.54, h * 0.38) : Math.min(w * 0.31, h * 0.47);
      const p = i ? land[i - 1] : start;
      const keys: Pose[] = [[0, p[1], p[2], p[3], p[4]]];
      // Launch from the previous chapter, bank into the type, then loop under it.
      if (i === 0) {
        keys.push([0.21, small ? w * 0.41 : w * 0.43, y - height * 0.15, size * 0.97, 18]);
      } else {
        keys.push(
          [0.14, w * (small ? 0.811 : 0.864), p[2] + (y - p[2]) * 0.36, restW * 0.74, 39],
          [0.29, w * (small ? 0.69 : 0.8), y - height * 0.04, size * 0.48, 20],
        );
      }
      if (i === 1) {
        keys.push(
          [0.38, w * (small ? 0.72 : 0.82), middle + height * 0.195, size * 0.51, 34],
          [0.448, w * 0.49, middle + height * 0.32, size * 0.79, 17],
          [0.55, w * 0.073, middle + height * 0.373, size * 0.927, 12],
          [0.66, w * 0.345, middle + height * 0.55, size * 0.89, 21],
          [0.74, w * 0.41, middle + height * 0.35, size * 0.69, 5],
          [0.83, w * 0.277, middle + height * 0.52, size * 0.64, 0],
        );
      } else if (i === 2) {
        keys.push(
          [0.383, w * 0.51, middle - height * 0.2, size * 0.71, 0],
          [0.462, w * 0.177, middle + height * 0.03, size * 0.79, 7],
          [0.545, w * 0.094, middle + height * 0.391, size * 0.94, 19],
          [0.67, w * 0.34, middle + height * 0.47, size * 0.84, 30],
          [0.753, w * 0.55, middle + height * 0.58, size * 0.67, 18],
          [0.848, w * 0.485, middle + height * 0.37, size * 0.5, -6],
          [0.9, w * 0.424, middle + height * 0.55, size * 0.49, 3],
        );
      } else {
        keys.push(
          [0.37, w * 0.092, middle - height * 0.228, size * 0.78, -3],
          [0.517, w * 0.045, middle + height * 0.388, size * 0.94, 12],
          [0.67, w * 0.426, middle + height * 0.516, size * 0.86, 26],
          [0.749, w * 0.546, middle + height * 0.34, size * 0.664, 12],
          [0.84, w * 0.44, middle + height * 0.515, size * 0.62, -1],
        );
      }
      keys.push(land[i]);
      return makeTrack(keys, [0.005, 0.385, 0.49][i]);
    });
    const first = layout(tape).y;
    return () => {
      const s = scrollY;
      const showing = (r: { y: number; h: number }) => r.y < s + h && r.y + r.h > s;
      const chapter = s < starts[1] ? 0 : s < starts[2] ? 1 : 2;
      const t = range(s, starts[chapter], ends[chapter]);
      const { x, y, width, bank, path } = tracks[chapter](t);
      carrier.style.transform =
        "translate3d(" +
        q(x - hx) +
        "px," +
        q(y - hy) +
        "px,0) rotate(" +
        bank +
        "deg) scale(" +
        width / hero.width +
        ")";
      carrier.classList.toggle("after-dark", chapter === 2 && t > 0.326);
      set(carrier, "--decor", chapter ? 0 : 1 - smooth(range(t, 0.01, 0.18)));
      const flying = s > starts[0] + 8;
      if (carrier.dataset.flying !== String(flying)) {
        carrier.dataset.flying = String(flying);
        cat.tabIndex = flying ? -1 : 0;
      }
      const power = Math.min(
        range(t, [0.025, 0.38, 0.487][chapter], [0.14, 0.425, 0.53][chapter]),
        range(1 - t, 0.018, 0.14),
      );
      rail.style.opacity = String(q(power));
      if (power > 0) {
        ink.setAttribute("d", path);
        sparks.forEach((star, k) => {
          const f = (t * 5.4 + k * 0.25) % 1,
            dir = k % 2 ? 1 : -1;
          const a = width * (0.02 + f * 0.16);
          star.setAttribute(
            "transform",
            "translate(" +
              q(x - a * (k < 2 ? 1.02 : 0.43)) +
              "," +
              q(y + a * dir) +
              ") rotate(" +
              q(dir * f * 125) +
              ") scale(" +
              q((Math.sin(Math.PI * f) * width) / 1460) +
              ")",
          );
        });
        flash.setAttribute(
          "transform",
          "translate(" +
            x +
            "," +
            y +
            ") rotate(" +
            q(t * 540) +
            ") scale(" +
            q(Math.min(0.78, width / 760) * (0.88 + 0.24 * Math.cos(t * 56))) +
            ")",
        );
        rail.style.setProperty("--line", ["var(--lemon)", "var(--coral)", "var(--bg)"][chapter]);
      }
      set(cover, "--p", range(s, 0, first));
      active(tape, s < anchors[1].y);
      set(tape, "--p", range(s, first - h, first));
      scenes.forEach(({ act, cut, glyphs, heading }, i) => {
        const r = rects[i],
          a = anchors[i],
          visible = showing(r);
        const progress = range(s, starts[i], ends[i]);
        const entrance = range(
          s,
          Math.min(a.y - 0.865 * h, ends[i] - 0.44 * h),
          ends[i] - (small && i !== 2 ? 0.108 : 0) * h,
        );
        active(act, showing(a));
        set(act, "--p", smooth(entrance));
        heading.forEach((c, k) => {
          const f = 1 - range(entrance, 0.13 + k * 0.035, 0.69 + k * 0.034);
          const v = f
            ? "translate3d(" +
              q(f * 32) +
              "px," +
              q(f * f * 146 - f * 28) +
              "%,0) rotate(" +
              q(f * (k % 2 ? 35 : -31)) +
              "deg) scale(" +
              q(1 - f * 0.93) +
              ")"
            : "";
          if (c.style.transform !== v) c.style.transform = v;
        });
        if (!visible) return;
        const passage = range(s, r.y - h, r.y + r.h);
        set(cut, "--travel", passage);
        set(cut, "--lift", smooth(range(passage, 0.03, 0.44)));
        set(cut, "--fold", smooth(range(passage, 0.56, 0.99)));
        glyphs.forEach((glyph, k) => {
          const j = i === 1 ? k : glyphs.length - 1 - k;
          const f = 1 - range(passage, 0.07 + j * 0.037, 0.29 + j * 0.033);
          const out = range(passage, 0.65 + k * 0.026, 0.875 + k * 0.022);
          const swing = (f - out) * (k % 2 ? -1 : 1);
          const wave = Math.sin(k * 1.21 + progress * 6 + i);
          const angle = (k % 2 ? 4 : -4) + swing * 54 + wave * 3;
          const offset = f * f * (i === 1 ? 52 : 123) - out * 95 + wave * 7;
          const turn =
            i === 1
              ? " perspective(600px) rotateY(" + q((f - out) * 128) + "deg)"
              : i === 2
                ? " rotateX(" + q(f * 160) + "deg)"
                : "";
          const scale = 1 + f * 0.85 - f * f * 1.7 - out * 0.48;
          glyph.style.transform =
            "translate(" +
            q(swing * 18) +
            "%," +
            q(offset) +
            "%) rotate(" +
            q(angle) +
            "deg) scale(" +
            q(scale) +
            ")" +
            turn;
        });
      });
    };
  }
  let paint = measure(),
    frame = 0;
  paint();
  const tick = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
  };
  const resize = () => {
    paint = measure();
    paint();
  };
  const observer = new ResizeObserver(resize);
  [root, art, ...acts].forEach((el) => observer.observe(el));
  window.addEventListener("resize", resize);
  window.addEventListener("scroll", tick, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("resize", resize);
    window.removeEventListener("scroll", tick);
    reduced();
  };
}
