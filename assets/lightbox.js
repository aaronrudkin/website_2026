(function () {
  const overlay = document.getElementById("lightbox");
  if (!overlay) return;

  const image = overlay.querySelector(".lightbox-image");
  const caption = overlay.querySelector(".lightbox-caption");
  const closeBtn = overlay.querySelector(".lightbox-close");
  let lastFocus = null;

  function open(source) {
    lastFocus = document.activeElement;
    image.src = source.currentSrc || source.src;
    image.alt = source.alt;
    caption.textContent = source.alt;
    caption.hidden = !source.alt;
    overlay.hidden = false;
    document.body.classList.add("lightbox-open");
    closeBtn.focus();
  }

  function close() {
    overlay.hidden = true;
    image.removeAttribute("src");
    document.body.classList.remove("lightbox-open");
    if (lastFocus instanceof HTMLElement) {
      lastFocus.focus();
    }
  }

  document.querySelectorAll(".sidenote img").forEach((thumb) => {
    thumb.tabIndex = 0;
    thumb.addEventListener("click", () => open(thumb));
    thumb.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open(thumb);
      }
    });
  });

  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !overlay.hidden) close();
  });
})();
