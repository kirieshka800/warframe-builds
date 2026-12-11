(() => {
    const page = document.querySelector(".create-hangar");
    const type = page.querySelector("[data-target-type]");
    const preview = page.querySelector(".hangar-window");
    const image = preview.querySelector("img");
    const name = preview.querySelector("strong");
    const spec = preview.querySelector(".hangar-spec");
    const form = page.querySelector("form.build-form");

    function showArt() {
        image.hidden = image.naturalWidth === 0;
        preview.classList.toggle("hangar-art-ready", !image.hidden);
    }

    function render() {
        const field = type.value === "weapon" ? "Input.WeaponId" : "Input.WarframeId";
        const option = form.elements[field].selectedOptions[0];
        name.textContent = option?.dataset.name || "Снаряжение не выбрано";
        spec.textContent = option?.dataset.spec || "Выбери варфрейм или оружие";

        const source = option?.dataset.art;
        if (image.getAttribute("src") === source) return;
        image.hidden = true;
        preview.classList.remove("hangar-art-ready");
        if (source) image.src = source;
        else image.removeAttribute("src");
    }

    image.addEventListener("load", showArt);
    image.addEventListener("error", showArt);
    page.querySelector(".hangar-fields").addEventListener("change", render);
    window.addEventListener("pageshow", render);
    render();
})();
