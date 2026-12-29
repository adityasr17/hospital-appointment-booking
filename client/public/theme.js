const savedTheme = localStorage.getItem("medbook-theme");
document.documentElement.dataset.theme =
  savedTheme ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
