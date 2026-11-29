// The preview's Web Animations timeline, unchanged except that it runs on demand.
export function startFrontMotion() {
  const hero = document.querySelector(".hero"),
    row = document.querySelector(".row"),
    pill = document.querySelector(".pill"),
    needle = document.querySelector(".needle"),
    paper = document.querySelector(".paper"),
    nav = document.querySelector(".nav"),
    foot = document.querySelector(".foot"),
    rule = document.querySelector(".rule"),
    icons = document.querySelectorAll(".pi, .north"),
    video = pill.querySelector("video"),
    btn = document.querySelector(".pi.r");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = () => matchMedia("(max-width: 720px)").matches;
  const fs = () => parseFloat(getComputedStyle(hero).fontSize);
  const dims = () => {
    const F = fs();
    if (phone()) {
      const W = innerWidth - 40;
      return { F, W, H: W / 1.85 };
    }
    return { F, W: 3 * F, H: 1.5 * F };
  };
  const D = 2600,
    all = [];
  function finalState() {
    all.forEach((a) => a.cancel());
    all.length = 0;
    const { W, H } = dims();
    pill.style.height = H + "px";
    pill.style.width = W + "px";
    pill.style.clipPath = "inset(0 0 round 999px)";
    pill.style.transform = "none";
    row.style.gap = phone() ? ".1em" : ".085em";
    needle.style.opacity = 0;
    paper.style.opacity = 1;
    nav.style.transform = "none";
    foot.style.transform = "none";
    rule.style.transform = "none";
    icons.forEach((i) => (i.style.opacity = 0.9));
  }
  function play() {
    const { F, W, H } = dims(),
      hair = Math.max(1.5, 0.012 * F) + "px",
      o = { duration: D, fill: "forwards" };
    pill.style.height = H + "px";
    all.push(
      pill.animate(
        [
          {
            width: hair,
            clipPath: "inset(50% 0 round 999px)",
            transform: "rotate(0deg)",
            offset: 0,
            easing: "cubic-bezier(.5,0,.3,1)",
          },
          {
            width: hair,
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(0deg)",
            offset: 0.1,
            easing: "cubic-bezier(.45,0,.55,1)",
          },
          {
            width: hair,
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(-24deg)",
            offset: 0.18,
            easing: "cubic-bezier(.45,0,.55,1)",
          },
          {
            width: hair,
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(14deg)",
            offset: 0.25,
            easing: "cubic-bezier(.45,0,.55,1)",
          },
          {
            width: hair,
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(-5deg)",
            offset: 0.3,
            easing: "cubic-bezier(.3,0,.2,1)",
          },
          {
            width: hair,
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(0deg)",
            offset: 0.35,
            easing: "cubic-bezier(.5,0,.3,1)",
          },
          {
            width: 0.16 * F + "px",
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(0deg)",
            offset: 0.47,
            easing: "cubic-bezier(.45,0,.3,1)",
          },
          {
            width: H + "px",
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(0deg)",
            offset: 0.69,
            easing: "cubic-bezier(.4,0,.2,1)",
          },
          {
            width: W + "px",
            clipPath: "inset(0% 0 round 999px)",
            transform: "rotate(0deg)",
            offset: 1,
          },
        ],
        o,
      ),
    );
    const g = phone()
      ? [".03em", ".06em", ".1em"]
      : [".026em", ".05em", ".085em"];
    all.push(
      row.animate(
        [
          { gap: g[0], offset: 0 },
          { gap: g[0], offset: 0.35 },
          { gap: g[1], offset: 0.69 },
          { gap: g[2], offset: 1 },
        ],
        o,
      ),
    );
    all.push(
      needle.animate(
        [
          { opacity: 1, offset: 0 },
          { opacity: 1, offset: 0.36 },
          { opacity: 0, offset: 0.5 },
          { opacity: 0, offset: 1 },
        ],
        o,
      ),
    );
    all.push(
      paper.animate(
        [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: 0.45 },
          { opacity: 1, offset: 0.78 },
          { opacity: 1, offset: 1 },
        ],
        o,
      ),
    );
    const ease = "cubic-bezier(.2,.8,.2,1)";
    all.push(
      nav.animate(
        [
          { transform: "translateY(-140%)", offset: 0 },
          { transform: "translateY(-140%)", offset: 0.5, easing: ease },
          { transform: "none", offset: 0.86 },
          { transform: "none", offset: 1 },
        ],
        o,
      ),
    );
    all.push(
      foot.animate(
        [
          { transform: "translateY(160%)", offset: 0 },
          { transform: "translateY(160%)", offset: 0.52, easing: ease },
          { transform: "none", offset: 0.9 },
          { transform: "none", offset: 1 },
        ],
        o,
      ),
    );
    all.push(
      rule.animate(
        [
          { transform: "scaleX(0)", offset: 0 },
          { transform: "scaleX(0)", offset: 0.4, easing: ease },
          { transform: "scaleX(1)", offset: 0.95 },
          { transform: "scaleX(1)", offset: 1 },
        ],
        o,
      ),
    );
    icons.forEach((i) =>
      all.push(
        i.animate(
          [
            { opacity: 0, offset: 0 },
            { opacity: 0, offset: 0.8 },
            { opacity: 0.9, offset: 1 },
          ],
          o,
        ),
      ),
    );
  }
  btn.addEventListener("click", () => {
    const pause = !video.paused;
    if (pause) video.pause();
    else void video.play();
    btn.setAttribute("aria-pressed", String(pause));
    btn.setAttribute(
      "aria-label",
      pause ? "Play background video" : "Pause background video",
    );
    btn
      .querySelector(".pz")
      .setAttribute("d", pause ? "M8 5l11 7-11 7z" : "M9 5v14M15 5v14");
  });
  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(finalState, 120);
  });
  if (reduce) {
    video.removeAttribute("autoplay");
    video.pause();
    finalState();
  } else document.fonts.ready.then(play);
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.15 },
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
}
