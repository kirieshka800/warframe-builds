const homePage = document.querySelector(".home-page");
const hero = homePage.querySelector(".home-hero");
const arsenal = homePage.querySelector(".home-arsenal");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 760px)");
let frame = 0;

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => value * value * (3 - 2 * value);

function updateScene() {
    frame = 0;
    if (reducedMotion.matches) return;

    const height = window.innerHeight;
    const distance = Math.max(0, -hero.getBoundingClientRect().top);
    const arsenalTop = arsenal.getBoundingClientRect().top;
    const mobile = compact.matches;
    const title = ease(clamp(distance / (height * (mobile ? .32 : .48))));
    const travel = ease(clamp(distance / (height * 1.15)));
    const reveal = ease(clamp((height - arsenalTop) / (height * .38)));

    homePage.style.setProperty("--home-title-opacity", 1 - title * (mobile ? .55 : 1));
    homePage.style.setProperty("--home-title-x", `${title * (mobile ? -6 : -46)}px`);
    homePage.style.setProperty("--home-title-line-x", `${title * (mobile ? 12 : 84)}px`);
    homePage.style.setProperty("--home-planet-x", `${travel * (mobile ? -45 : -260)}px`);
    homePage.style.setProperty("--home-planet-y", `${travel * height * (mobile ? .13 : .34)}px`);
    homePage.style.setProperty("--home-stars-y", `${travel * height * -.07}px`);
    homePage.style.setProperty("--home-arsenal-y", `${(1 - reveal) * (mobile ? 8 : 24)}px`);
}

function scheduleUpdate() {
    if (!frame && !reducedMotion.matches) frame = requestAnimationFrame(updateScene);
}

window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", scheduleUpdate);
window.addEventListener("pageshow", scheduleUpdate);
reducedMotion.addEventListener("change", scheduleUpdate);
scheduleUpdate();
