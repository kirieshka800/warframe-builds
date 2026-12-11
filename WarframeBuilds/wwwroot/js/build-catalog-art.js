document.querySelectorAll(".build-catalog-portrait [data-build-art]").forEach(image => {
    const updateArt = () => {
        if (!image.complete) return;
        image.hidden = image.naturalWidth === 0;
        image.parentElement.classList.toggle("archive-portrait-ready", !image.hidden);
    };

    image.addEventListener("load", updateArt);
    image.addEventListener("error", updateArt);
    updateArt();
});
