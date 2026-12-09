{
    const workbench = document.querySelector(".build-workbench");
    const capacity = workbench.querySelector("[data-draft-capacity] strong");
    const mobileCapacity = workbench.querySelector(".workbench-capacity strong");
    const stats = workbench.querySelector("[data-draft-stats]");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const orbit = document.querySelector(".workbench-orbit");
    const pause = workbench.querySelector("[data-orbit-pause]");
    const symbols = {
        None: ["∅", "Без полярности"], Madurai: ["Ⅴ", "Мадурай"], Vazarin: ["Ⅾ", "Вазарин"],
        Naramon: ["╴", "Нарамон"], Zenurik: ["〓", "Зенурик"], Unairu: ["⊥", "Унайру"],
        Umbra: ["⟁", "Умбра"], Universal: ["✦", "Универсальная"]
    };

    // Ignore formatting differences between Razor and the existing draft renderer.
    const statValue = item => item.textContent.replace(/\s/g, "").replace(",", ".");
    const values = new Map(Array.from(stats.querySelectorAll("[data-stat]"), item => [item, statValue(item)]));
    const highlights = new Map();
    let activeSlot;
    let closePolarity;

    orbit.classList.add("workbench-orbit-ready");
    pause.hidden = false;
    pause.addEventListener("click", () => {
        const paused = orbit.classList.toggle("workbench-orbit-paused");
        pause.setAttribute("aria-pressed", String(paused));
    });

    function highlight(item) {
        if (reducedMotion.matches) return;
        highlights.get(item)?.cancel();
        const animation = item.animate(
            [{ backgroundColor: "#f5bb6555", color: "#ffe0aa" }, { backgroundColor: "transparent" }],
            { duration: 1050, easing: "ease-out" }
        );
        highlights.set(item, animation);
        animation.onfinish = () => highlights.delete(item);
    }

    function selectSlot(event) {
        if (event.type === "keydown" && !["Enter", " "].includes(event.key)) return;
        const surface = event.target.closest("[data-slot-content]");
        const slot = event.type === "drop"
            ? event.target.closest("[data-drop-slot], [data-drop-arcane]")
            : (surface ?? event.target.closest("[data-workbench-rank], .workbench-polarity"))?.closest(".slot");
        if (!slot || slot === activeSlot) return;
        activeSlot?.classList.remove("workbench-slot-active");
        activeSlot = slot;
        activeSlot.classList.add("workbench-slot-active");
    }

    workbench.addEventListener("click", selectSlot);
    workbench.addEventListener("keydown", selectSlot);
    workbench.addEventListener("drop", selectSlot);

    let flyingCharge;
    function pulseCapacity(slot) {
        if (reducedMotion.matches || !slot?.isConnected) return;
        const progress = workbench.querySelector("[data-testid=build-statistics] progress");
        const visible = node => {
            if (!node) return false;
            const r = node.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth &&
                r.bottom > 0 && r.top < innerHeight;
        };
        const target = visible(progress) ? progress : visible(mobileCapacity) ? mobileCapacity : null;
        const color = capacity.classList.contains("over-capacity") ? "#ff8f87" : "#ffd28f";
        if (!target || !visible(slot) || innerWidth <= 760) {
            if (visible(slot)) highlight(slot.querySelector(".slot-heading"));
            return;
        }
        flyingCharge?.cancel();
        const from = slot.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const x = from.left + from.width / 2;
        const y = Math.max(12, Math.min(innerHeight - 12, from.top + Math.min(from.height / 2, 55)));
        const dx = to.left + to.width / 2 - x;
        const dy = Math.max(12, Math.min(innerHeight - 12, to.top + to.height / 2)) - y;
        const spark = document.createElement("span");
        spark.className = "workbench-capacity-pulse";
        spark.setAttribute("aria-hidden", "true");
        spark.style.cssText = "left:" + x + "px;top:" + y + "px;color:" + color;
        document.body.append(spark);
        const point = (fraction, lift, opacity) => ({
            transform: "translate(" + dx * fraction + "px," + (dy * fraction - lift) + "px)", opacity
        });
        const lift = Math.min(20, Math.max(0, Math.min(y, y + dy) - 12));
        const animation = spark.animate([
            point(0, 0, .45), point(.28, lift, 1), point(.75, lift * .67, 1), point(1, 0, .8)
        ], { duration: 360, easing: "ease-out" });
        flyingCharge = animation;
        animation.oncancel = () => spark.remove();
        animation.onfinish = () => {
            spark.remove();
            if (flyingCharge === animation) flyingCharge = undefined;
            if (reducedMotion.matches || !visible(target)) return;
            target.animate([{ boxShadow: "0 0 14px " + color }, { boxShadow: "none" }],
                { duration: 440, easing: "ease-out" });
        };
    }
    workbench.addEventListener("workbench:mod-installed", event => pulseCapacity(event.detail.slot));


    let previousCapacity = statValue(capacity);
    new MutationObserver(() => {
        const value = capacity.textContent;
        if (mobileCapacity.textContent !== value) mobileCapacity.textContent = value;
        mobileCapacity.classList.toggle("over-capacity", capacity.classList.contains("over-capacity"));
        const current = statValue(capacity);
        if (current === previousCapacity) return;
        previousCapacity = current;
        highlight(capacity);
        highlight(mobileCapacity);
    }).observe(capacity, { characterData: true, childList: true, subtree: true, attributes: true });

    new MutationObserver(() => {
        for (const [item, previous] of values) {
            const value = statValue(item);
            if (value === previous) continue;
            values.set(item, value);
            highlight(item);
        }
    }).observe(stats, { characterData: true, childList: true, subtree: true });

    // Pricing comes from the Razor view's calls to the existing calculator.
    const costs = new Map(Array.from(workbench.querySelectorAll("[data-workbench-costs]"), card => [
        card.dataset.catalogMod, JSON.parse(card.dataset.workbenchCosts)
    ]));
    const busy = () => workbench.dataset.busy === "true";
    const updateSlots = Array.from(workbench.querySelectorAll("[data-drop-slot]"), slot => {
        const label = slot.querySelector(".slot-heading > span").textContent;
        const fallbackPolarity = slot.querySelector("[name=polarity]");
        const rank = slot.querySelector("[data-rank]");
        const mod = slot.querySelector("[data-mod-select]");
        const picker = document.createElement("button");
        picker.type = "button";
        picker.className = "workbench-polarity";
        picker.setAttribute("aria-expanded", "false");
        slot.querySelector(".slot-heading").append(picker);

        const face = document.createElement("div");
        face.className = "workbench-slot-face";
        const surface = slot.querySelector("[data-slot-content]");
        surface.before(face);
        face.append(surface);

        const panel = document.createElement("div");
        panel.className = "workbench-polarity-options";
        panel.id = `workbench-polarities-${slot.dataset.slotIndex}`;
        panel.hidden = true;
        panel.setAttribute("role", "group");
        panel.setAttribute("aria-label", `Полярность, ${label}`);
        picker.setAttribute("aria-controls", panel.id);
        face.append(panel);

        const options = new Map();
        for (const option of fallbackPolarity.options) {
            const [symbol, name] = symbols[option.value];
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.polarity = option.value;
            button.setAttribute("aria-label", name);
            const glyph = document.createElement("span");
            glyph.setAttribute("aria-hidden", "true");
            glyph.textContent = symbol;
            const caption = document.createElement("span");
            caption.textContent = option.value === "None" ? "Без знака"
                : option.value === "Universal" ? "Универс." : name;
            button.append(glyph, caption);
            panel.append(button);
            options.set(option.value, button);
            button.addEventListener("click", () => {
                if (busy()) return;
                close();
                if (fallbackPolarity.value === option.value) return;
                fallbackPolarity.value = option.value;
                fallbackPolarity.dispatchEvent(new Event("change"));
            });
        }

        function close(restoreFocus = true) {
            panel.hidden = true;
            surface.inert = false;
            face.classList.remove("workbench-polarity-open");
            picker.setAttribute("aria-expanded", "false");
            if (restoreFocus) picker.focus({ preventScroll: true });
            closePolarity = undefined;
        }

        picker.addEventListener("click", () => {
            if (!panel.hidden) {
                close();
                return;
            }
            if (busy()) return;
            closePolarity?.(false);
            panel.hidden = false;
            surface.inert = true;
            face.classList.add("workbench-polarity-open");
            picker.setAttribute("aria-expanded", "true");
            closePolarity = close;
            options.get(fallbackPolarity.value)?.focus({ preventScroll: true });
        });

        slot.addEventListener("keydown", event => {
            if (event.key !== "Escape" || panel.hidden) return;
            event.preventDefault();
            close();
        });

        const controls = document.createElement("div");
        controls.className = "workbench-rank";
        controls.dataset.workbenchRank = "";
        controls.innerHTML = `
            <button type="button" class="button">−</button>
            <span class="workbench-rank-value"></span>
            <button type="button" class="button">+</button>
            <span class="workbench-cost"></span>`;
        slot.querySelector(".slot-controls").before(controls);
        const [minus, plus] = controls.querySelectorAll("button");
        const rankValue = controls.querySelector(".workbench-rank-value");
        const cost = controls.querySelector(".workbench-cost");
        minus.setAttribute("aria-label", `Снизить ранг, ${label}`);
        plus.setAttribute("aria-label", `Повысить ранг, ${label}`);
        const step = (button, delta) => button.addEventListener("click", () => {
            if (busy() || button.getAttribute("aria-disabled") === "true") return;
            rank.selectedIndex += delta;
            rank.dispatchEvent(new Event("change"));
        });
        step(minus, -1);
        step(plus, 1);
        let lastMod;
        let lastPolarity = fallbackPolarity.value;
        function synchronize() {
            if (busy()) return;
            lastPolarity = fallbackPolarity.value;
            const [symbol, name] = symbols[lastPolarity];
            picker.textContent = symbol;
            picker.title = name;
            picker.setAttribute("aria-label", `Полярность, ${label}: ${name}`);
            for (const [polarity, button] of options) {
                button.setAttribute("aria-pressed", String(polarity === lastPolarity));
            }
            controls.hidden = !slot.classList.contains("equipped");
            if (controls.hidden) {
                lastMod = undefined;
                return;
            }
            const maximum = rank.options.length - 1;
            rankValue.textContent = `Ранг ${rank.value}/${maximum}`;
            rankValue.setAttribute("aria-label", `Ранг ${rank.value} из ${maximum}`);
            minus.setAttribute("aria-disabled", String(rank.selectedIndex <= 0));
            plus.setAttribute("aria-disabled", String(rank.selectedIndex >= maximum));
            const amount = costs.get(mod.value)?.[lastPolarity]?.[Number(rank.value)];
            const text = amount === undefined ? "" : `${Number(slot.dataset.slotIndex) === 8 ? "+" : ""}${amount} вмест.`;
            if (text !== cost.textContent) {
                cost.textContent = text;
                if (lastMod === mod.value) highlight(cost);
            }
            lastMod = mod.value;
        }
        synchronize();
        slot.classList.add("workbench-enhanced");
        return synchronize;
    });
    // The existing draft handler completes or restores the selects before clearing data-busy.
    new MutationObserver(() => updateSlots.forEach(update => update()))
        .observe(workbench, { attributes: true, attributeFilter: ["data-busy"] });

    reducedMotion.addEventListener("change", () => {
        if (!reducedMotion.matches) return;
        highlights.forEach(highlight => highlight.cancel());
        highlights.clear();
    });
}
