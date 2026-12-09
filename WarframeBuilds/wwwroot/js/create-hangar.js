(() => {
    const page = document.querySelector(".create-hangar");
    const type = page.querySelector("[data-target-type]");
    const preview = page.querySelector(".hangar-window");
    const image = preview.querySelector("img");
    image.addEventListener("load", () => { image.hidden = false; });
    image.addEventListener("error", () => { image.hidden = true; });

    function render() {
        const field = type.value === "weapon" ? "Input.WeaponId" : "Input.WarframeId";
        const option = page.querySelector("form").elements[field].selectedOptions[0];
        preview.querySelector("strong").textContent = option?.dataset.name || "Снаряжение не выбрано";
        preview.querySelector("span").textContent = option?.dataset.spec || "";
        image.hidden = true;
        if (option?.dataset.image) {
            image.src = "https://cdn.warframestat.us/img/" + encodeURIComponent(option.dataset.image);
        } else {
            image.removeAttribute("src");
        }
    }

    page.querySelector(".hangar-fields").addEventListener("change", render);
    window.addEventListener("pageshow", render);
    render();
})();
